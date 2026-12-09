"""payload_save 시험(네트워크·열쇠 없음): 공통 단계(업종·직업분류·공고 정책·연락처) 결과와 저장 안 함 조건."""
import json
import sys
import tempfile
from pathlib import Path
sys.path.insert(0, str(Path(__file__).parent))
import payload_save as ps
import sites_extract as x
import marketplace_parse as mp
from test_sites_extract import PAGE

# sites_extract 공고 1건 → 등록 입구 값(source_url 포함) → 공통 단계
rec = x.html_record(17, "CareerLink", "https://www.careerlink.vn/tim-viec-lam/cong-nhan-san-xuat/3700001", PAGE)
payload = mp.to_ingest_job({k: v for k, v in rec.items() if not k.startswith("_")})
job, problems = ps.prepare(payload, hidden=True)
assert problems == [], problems
assert job["admin_hidden"] is True and job["active"] is True and job["origin"] == "crawler", job
assert job["category"] and "occupation_code" not in job, job  # 직업코드는 입구가 AI로(ingest_gateway.ai_occupation) — 준비 단계는 키워드로 정하지 않는다
assert job["source_url"].startswith("https://") and job["application_deadline"] == "2026-12-31" and job["employment_type"] == "full_time"
assert ps.prepare(payload)[0]["admin_hidden"] is False

# 연락처 없음(Lee 2026-12-05 핵심 정보 먼저): 분류·정책 판정 없이 no_contact 하나 — 저장 실행은 등록 없이 보류함(review)에 원문 보관(영구 제외 아님)
nc_job, nc_problems = ps.prepare({**payload, "employer_phone": None, "description": "Đứng máy", "source_text": "Đứng máy"})
assert nc_problems == [ps.NO_CONTACT] and "category" not in nc_job and "occupation_code" not in nc_job, (nc_problems, nc_job.get("category"))
assert ps.prepare({**payload, "employer_phone": None, "description": "Đứng máy — hr@example.com", "source_text": "Đứng máy"})[1] == []  # 원문 이메일도 연락처
# 저장하지 않는 경우: 원본 식별 칸 없음 / 공고 정책 제외(금융 영업)
assert "source_url 없음" in ps.prepare({**payload, "source_url": None})[1]
loan = {**payload, "title": "Nhân viên tư vấn vay tiêu dùng", "description": "Tư vấn khoản vay tín chấp, thu hồi nợ", "company": "Công ty Tài chính Mẫu"}
assert any(p.startswith("posting policy skip") for p in ps.prepare(loan)[1]), ps.prepare(loan)[1]

# 확인 모드(--confirm-write 없음)는 열쇠 없이 끝나고 저장하지 않음
with tempfile.NamedTemporaryFile("w", suffix=".json", delete=False, encoding="utf-8") as f:
    json.dump(payload, f, ensure_ascii=False)
assert ps.main([f.name]) == 0
assert ps.main([f.name, "--confirm-write"]) == 1  # 열쇠 없음
with tempfile.NamedTemporaryFile("w", suffix=".json", delete=False, encoding="utf-8") as g:
    json.dump([payload], g)
assert ps.main([g.name]) == 1  # 1건(객체)만

# sites_extract payload 모드는 PAYLOAD_OUT에 source_url 포함 값을 쓰고, 로그에는 원본 주소를 안 찍음
import io, os, contextlib
out = Path(tempfile.mkdtemp()) / "p.json"
os.environ["PAYLOAD_OUT"] = str(out)
x.v.get = lambda url: (200, PAGE)
buf = io.StringIO()
with contextlib.redirect_stdout(buf):
    assert x.payload("https://www.careerlink.vn/tim-viec-lam/cong-nhan-san-xuat/3700001") == 0
saved = json.loads(out.read_text(encoding="utf-8"))
assert saved["source_url"].endswith("/3700001") and "careerlink.vn/tim-viec-lam" not in buf.getvalue().split("== payload")[1], buf.getvalue()
print("payload_save: common steps, no-save conditions, artifact file passed")

# 여러 건(sites_extract 추출 결과): ingest → 입구, hold_review → 보류함 review, 한 건 실패는 그 건만
import ingest_gateway as ig
calls = {"ingest": [], "hold": [], "archive": []}
ig.ingest_job = lambda c, j: calls["ingest"].append(j) or 101
ig.hold_job = lambda c, j, r, st: calls["hold"].append((j["title"], r, st))
_real_archive = ig.archive_source
ig.archive_source = lambda c, j, ev: calls["archive"].append((j["title"], ev.get("outcome"), ev.get("job_id"))) or "n"
items = [{"route": "ingest", "reason": "", "job": payload},
         {"route": "hold_review", "reason": "no_contact", "job": {**payload, "title": "Không số", "employer_phone": None}},
         {"route": "ingest", "reason": "", "job": {**payload, "employer_phone": None, "description": "x", "source_text": "x"}}]
assert ps.save_batch(items, confirm=False, hidden=True) == 0 and calls == {"ingest": [], "hold": [], "archive": []}  # 확인만(보관도 없음)
assert ps.save_batch(items, confirm=True, hidden=True, client=object()) == 0
assert len(calls["ingest"]) == 1 and calls["ingest"][0]["admin_hidden"] is True, calls
# 1차 판정이 ingest여도 연락처가 없으면 등록 입구로 보내지 않고 보류함(review, no_contact) — 핵심 정보 사전 검사(Lee 2026-12-05)
assert calls["hold"] == [("Không số", "no_contact", ig.REVIEW_STATUS), (payload["title"], "no_contact", ig.REVIEW_STATUS)], calls
# 등록·보류 모두 원본 보관 + 처리 이력(Lee 2026-12-05)
assert [c[1] for c in calls["archive"]] == ["ingested", "held", "held"] and calls["archive"][0][2] == 101, calls["archive"]
ig.ingest_job = lambda c, j: (_ for _ in ()).throw(RuntimeError("location_precheck_failed: not_found"))
assert ps.save_batch(items[:1], confirm=True, hidden=False, client=object()) == 3  # 입구 거부는 실패로 셈(보류함 보관은 입구가 함)
assert ps.save_batch([items[0]] * 21, confirm=False, hidden=True) == 1  # 하루 상한 20건 넘게 한 번에 저장 안 함
assert calls["archive"][-1][1] == "ingest_rejected", calls["archive"]  # 입구 거부도 이력에 남음
ig.archive_source = lambda c, j, ev: (_ for _ in ()).throw(ig.SourceStoreError("source_store_failed"))
ig.ingest_job = lambda c, j: 102
assert ps.save_batch(items[:1], confirm=True, hidden=False, client=object()) == 3  # 원본 보관 실패는 실행 실패(숨기지 않음)

# 원본 보관 자체(가짜 표): 처음은 원문 그대로 한 줄, 다시 오면 payload는 그대로 두고 이력만 더함, 글자가 바뀌면 바뀐 글자를 이력에 남김.
# 보류함과 다른 종류(crawl-source)라 재확인 대기열이 읽지 않음. 같은 원문의 다른 지점은 다른 줄.
ig.archive_source = _real_archive
class _Q:
    def __init__(self, db, op=None, row=None):
        self.db, self.op, self.row, self.f = db, op, row, {}
    def select(self, *_): self.op = "select"; return self
    def eq(self, k, v): self.f[k] = v; return self
    def limit(self, *_): return self
    def update(self, row): self.op, self.row = "update", row; return self
    def upsert(self, row, **_): self.op, self.row = "upsert", row; return self
    def execute(self):
        class R: data = None
        r = R()
        if self.op == "select":
            r.data = [v for (k, n), v in self.db.items() if k == self.f["kind"] and n == self.f["name"]]
        elif self.op == "update":
            self.db[(self.f["kind"], self.f["name"])]["meta"] = self.row["meta"]
        else:
            self.db.setdefault((self.row["kind"], self.row["name"]), {"payload": self.row["payload"], "meta": self.row["meta"]})
        return r
class _C:
    def __init__(self): self.db = {}
    def table(self, name): assert name == "research_artifacts"; return _Q(self.db)
cl = _C()
src = {"source": "site4", "source_id": "9", "source_url": "https://example.invalid/j/9", "source_text": "Tuyển công nhân", "title": "T", "_tmp": 1}
n = ig.archive_source(cl, src, {"stage": "collected", "route": "hold_review", "reason": "no_contact", "run_id": "1"})
row = cl.db[(ig.SOURCE_KIND, n)]
assert ig.SOURCE_KIND == "crawl-source" != ig.HOLD_KIND and row["payload"]["source_text"] == "Tuyển công nhân" and "_tmp" not in row["payload"]
ig.archive_source(cl, src, {"stage": "save", "outcome": "skipped", "reason": "연락처 없음", "run_id": "2"})
ig.archive_source(cl, {**src, "source_text": "Tuyển công nhân (sửa)"}, {"stage": "collected", "run_id": "3"})
row = cl.db[(ig.SOURCE_KIND, n)]
h = row["meta"]["history"]
assert len(cl.db) == 1 and row["payload"]["source_text"] == "Tuyển công nhân" and [e.get("outcome") or e["stage"] for e in h] == ["collected", "skipped", "collected"], h
v = row["meta"]["versions"]
assert all("source_text" not in e for e in h) and h[0]["reason"] == "no_contact", h  # 글자는 이력이 아니라 원문 판에만
assert [x.get("source_text") for x in v] == [None, "Tuyển công nhân (sửa)"], v  # 최초 판 글자는 payload, 바뀐 판은 글자 한 번
# 같은 바뀐 원문을 다시 수집해도 글자를 또 저장하지 않음(중복 보관 방지), 같은 사건 반복은 이력 한 줄로 접힘(횟수)
for k in range(60):
    ig.archive_source(cl, {**src, "source_text": "Tuyển công nhân (sửa)"}, {"stage": "collected", "run_id": "3"})
row = cl.db[(ig.SOURCE_KIND, n)]
assert len(row["meta"]["versions"]) == 2 and len(row["meta"]["history"]) == 3 and row["meta"]["history"][-1]["count"] == 61, row["meta"]
# 이력이 한도(50)를 넘을 만큼 서로 다른 사건이 쌓여도 최초·바뀐 원문은 그대로(이력 한도와 무관), 첫 사건 줄도 남음
for k in range(70):
    ig.archive_source(cl, src if k % 2 else {**src, "source_text": "Tuyển công nhân (sửa)"}, {"stage": "save", "outcome": "skipped", "reason": f"r{k}"})
ig.archive_source(cl, {**src, "source_text": "Tuyển công nhân (sửa 2)"}, {"stage": "collected"})
row = cl.db[(ig.SOURCE_KIND, n)]
h, v = row["meta"]["history"], row["meta"]["versions"]
assert len(h) == ig.SOURCE_HISTORY_LIMIT and h[0]["reason"] == "no_contact" and row["payload"]["source_text"] == "Tuyển công nhân", h[0]
assert [x.get("source_text") for x in v] == [None, "Tuyển công nhân (sửa)", "Tuyển công nhân (sửa 2)"], v
assert ig.source_stored(cl, src) and ig.source_stored(cl, {**src, "source_text": "Tuyển công nhân (sửa)"}) and ig.source_stored(cl, {**src, "source_text": "Tuyển công nhân (sửa 2)"})
# #1416 첫 판으로 보관된 줄(versions 없음, 바뀐 글자가 이력 속)도 판으로 읽고, 다음 보관 때 versions로 옮김(글자 유실 없음)
old_meta = {"first_at": "t0", "text_sha256": ig._text_hash(src), "history": [{"at": "t1", "text_sha256": ig._text_hash({"source_text": "cũ 2"}), "source_text": "cũ 2"}]}
assert [x.get("source_text") for x in ig._versions(old_meta)] == [None, "cũ 2"]
ig.archive_source(cl, {**src, "branch_location": "KCN Quế Võ"}, {"stage": "collected"})
assert len(cl.db) == 2  # 다른 지점은 다른 줄
class _Bad:
    def table(self, _): raise RuntimeError("db down")
try:
    ig.archive_source(_Bad(), src, {"stage": "collected"}); raise AssertionError("보관 실패를 숨기면 안 됨")
except ig.SourceStoreError:
    pass
# --archive-only: 판정·등록 없이 전부 보관, 원문 없는 줄은 실패로 셈, 로그에 원문·원본 주소 없음
cl2 = _C()
buf2 = io.StringIO()
with contextlib.redirect_stdout(buf2):
    assert ps.archive_only([{"route": "ingest", "job": src}, {"route": "hold_review", "reason": "x", "job": {**src, "source_id": "10", "source_url": "https://example.invalid/j/10"}}], client=cl2) == 0
    assert ps.archive_only([{"route": "ingest", "job": {**src, "source_text": ""}}], client=cl2) == 3
assert len(cl2.db) == 2 and "example.invalid" not in buf2.getvalue() and "Tuyển" not in buf2.getvalue(), buf2.getvalue()
assert buf2.getvalue().count("보관 확인: site4:") == 2 and "15자" in buf2.getvalue(), buf2.getvalue()
assert ig.source_stored(cl2, src) and not ig.source_stored(cl2, {**src, "source_text": "khác"}) and not ig.source_stored(_C(), src)
assert ps._items_of(src) == [{"route": "ingest", "reason": "", "job": src}] and ps._items_of([1]) is None
with tempfile.NamedTemporaryFile("w", suffix=".json", delete=False, encoding="utf-8") as h2:
    json.dump({"items": []}, h2)
assert ps.main([h2.name, "--archive-only"]) == 1  # 열쇠 없음
# 수집 결과 세 형식을 같은 보관 목록으로(crawl.yml 상세·Facebook 미리 보기) — 수집기 쪽 변환은 저장 경로와 같은 함수(가짜 모듈로 대신)
import types as _types
_fake_topcv = _types.ModuleType("crawl_topcv")
def _bjr(url, detail, hint):
    if detail.get("bad"):
        raise ValueError("bad")
    return {"source": "vieclam24h", "source_url": url, "source_text": detail["text"], "_skip": True}
_fake_topcv.build_job_record = _bjr
_fake_fb = _types.ModuleType("crawl_facebook")
_fake_fb.to_db_payload = lambda j: {"source": "facebook", "source_url": f"https://fb.invalid/{j['fb_post_key']}", "source_text": j["source_text"]}
sys.modules["crawl_topcv"], sys.modules["crawl_facebook"] = _fake_topcv, _fake_fb
v24 = ps._archive_items_of([{"url": "https://v/1", "detail": {"text": "A"}}, {"url": "https://v/2", "detail": {"bad": 1, "t": "Tuyển"}}])
assert [i["job"]["source_text"] for i in v24] == ["A", json.dumps({"bad": 1, "t": "Tuyển"}, ensure_ascii=False)] and "_skip" not in v24[0]["job"], v24
fbi = ps._archive_items_of({"jobs": [{"fb_post_key": "k1", "source_text": "B"}], "groups": []})
assert fbi == [{"route": "facebook_dryrun", "reason": "", "job": {"source": "facebook", "source_url": "https://fb.invalid/k1", "source_text": "B"}}], fbi
assert ps._archive_items_of({"items": [1]}) == [1] and ps._archive_items_of([1]) is None
del sys.modules["crawl_topcv"], sys.modules["crawl_facebook"]
print("source archive (crawl-source) passed")

# 이미 본 공고 상태 파일(seen_state, vieclam24h 정기 수집과 같은 형식): 본 주소는 상세를 다시 열지 않음
import seen_state
st = Path(tempfile.mkdtemp()) / "seen.tsv"
os.environ["CRAWL_SEEN_FILE"] = str(st)
x.remember(["https://a/1", "https://a/2"])
assert x.fresh(["https://a/1", "https://a/3"]) == ["https://a/3"] and "https://a/2" in seen_state.load_seen_hrefs(str(st))
del os.environ["CRAWL_SEEN_FILE"]
assert x.fresh(["https://a/1"]) == ["https://a/1"]  # 읽기 시험(상태 파일 없음)은 그대로
print("payload_save batch + seen_state passed")

# 수집원 전체 합산 하루 상한(상태 파일 오늘 줄 수) + 새 수집원 몫
from datetime import date
assert seen_state.CAP_ENABLED is False and seen_state.daily_allowance("sites", 10, "/nonexistent") == seen_state.NO_CAP  # 시험 기간 해제(Lee 2026-12-03)
seen_state.CAP_ENABLED = True  # 아래는 기능 자체 시험(정식 운영 때 다시 켬)
d = Path(tempfile.mkdtemp())
(d / "vieclam24h").mkdir(); (d / "sites").mkdir()
t = date.today().isoformat()
(d / "vieclam24h" / "seen_hrefs.tsv").write_text("".join(f"{t}\thttps://v/{i}\n" for i in range(8)) + "2020-01-01\thttps://old\n", encoding="utf-8")
(d / "sites" / "seen_hrefs.tsv").write_text("".join(f"{t}\thttps://s/{i}\n" for i in range(3)), encoding="utf-8")
assert seen_state.opened_today(str(d)) == 11 and seen_state.opened_today(str(d), only="sites") == 3
assert seen_state.daily_allowance("sites", 10, str(d)) == 7  # 몫 10-3
assert seen_state.daily_allowance("sites", 14, str(d)) == 9  # 전체 20-11
(d / "vieclam24h" / "seen_hrefs.tsv").write_text("".join(f"{t}\thttps://v/{i}\n" for i in range(20)), encoding="utf-8")
assert seen_state.daily_allowance("sites", 10, str(d)) == 0  # 전체 상한 다 씀
print("daily cap (all sources) passed")

# 기존 수집기(vieclam24h crawl_topcv)도 같은 합산 상한: 오늘 전체 20건을 이미 열었으면 브라우저를 열지 않고 0건
import asyncio
import crawl_topcv as ct
d2 = Path(tempfile.mkdtemp()); (d2 / "vieclam24h").mkdir(); (d2 / "sites").mkdir()
(d2 / "sites" / "seen_hrefs.tsv").write_text("".join(f"{t}\thttps://s/{i}\n" for i in range(12)), encoding="utf-8")
(d2 / "vieclam24h" / "seen_hrefs.tsv").write_text("".join(f"{t}\thttps://v/{i}\n" for i in range(8)), encoding="utf-8")
os.environ["CRAWL_SEEN_FILE"] = str(d2 / "vieclam24h" / "seen_hrefs.tsv")
_sd = seen_state.STATE_DIR
seen_state.STATE_DIR = str(d2)
ct.supabase = None
def _no_browser():
    raise AssertionError("상한을 다 쓴 날 브라우저를 열면 안 됨")
ct.browser_page = _no_browser
import functools
ct.daily_allowance = functools.partial(seen_state.daily_allowance, state_dir=str(d2))
ct.opened_today = functools.partial(seen_state.opened_today, str(d2))
assert asyncio.run(ct.crawl_vieclam24h(target_count=10)) == []
seen_state.STATE_DIR = _sd
seen_state.CAP_ENABLED = False
del os.environ["CRAWL_SEEN_FILE"]
print("existing collector shares daily cap passed")
