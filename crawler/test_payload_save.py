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
assert job["category"] and "occupation_code" in job and "occupation_evidence" in job, job
assert job["source_url"].startswith("https://") and job["application_deadline"] == "2026-12-31" and job["employment_type"] == "full_time"
assert ps.prepare(payload)[0]["admin_hidden"] is False

# 저장하지 않는 경우: 연락처 없음 / 원본 식별 칸 없음 / 공고 정책 제외(금융 영업)
assert any("연락처 없음" in p for p in ps.prepare({**payload, "employer_phone": None, "description": "Đứng máy", "source_text": "Đứng máy"})[1])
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
calls = {"ingest": [], "hold": []}
ig.ingest_job = lambda c, j: calls["ingest"].append(j) or 101
ig.hold_job = lambda c, j, r, st: calls["hold"].append((j["title"], r, st))
items = [{"route": "ingest", "reason": "", "job": payload},
         {"route": "hold_review", "reason": "no_contact", "job": {**payload, "title": "Không số", "employer_phone": None}},
         {"route": "ingest", "reason": "", "job": {**payload, "employer_phone": None, "description": "x", "source_text": "x"}}]
assert ps.save_batch(items, confirm=False, hidden=True) == 0 and calls == {"ingest": [], "hold": []}  # 확인만
assert ps.save_batch(items, confirm=True, hidden=True, client=object()) == 0
assert len(calls["ingest"]) == 1 and calls["ingest"][0]["admin_hidden"] is True, calls
assert calls["hold"] == [("Không số", "no_contact", ig.REVIEW_STATUS)], calls
ig.ingest_job = lambda c, j: (_ for _ in ()).throw(RuntimeError("location_precheck_failed: not_found"))
assert ps.save_batch(items[:1], confirm=True, hidden=False, client=object()) == 3  # 입구 거부는 실패로 셈(보류함 보관은 입구가 함)
assert ps.save_batch([items[0]] * 21, confirm=False, hidden=True) == 1  # 하루 상한 20건 넘게 한 번에 저장 안 함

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
