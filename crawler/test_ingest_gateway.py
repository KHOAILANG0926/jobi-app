"""수집 첫 단계 = 위치 확인(Lee 2026-11-06 최우선) — 크롤러 등록 입구 시험. 네트워크 없이 판정을 넣는다."""
from __future__ import annotations

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))

import ingest_gateway as g  # noqa: E402
# 수집원 전환 스위치(#1503 7-1)는 run_intake_switch에서 따로 본다. 다른 시험은 옛 입구의 판정 자체를 보므로 '전환한 수집원 없음'으로 둔다(실제 Muaban 원문 사례 포함).
SWITCH_FILE_CHANNELS = g.INTAKE_CHANNELS
g.INTAKE_CHANNELS = frozenset()
g.INTAKE_SOURCES = ()
# 시험용 가짜 연락처 — 아래 시험들은 핵심 정보 사전 검사(연락처, Lee 2026-12-05) 뒤의 위치·보류·등록 단계를 본다. 연락처 없는 경우는 run_core_precheck_gate가 따로 본다.
TEST_PHONE = "0912345678"
from source_fields import rule_code  # noqa: E402

# 회사 이름 AI 읽기(2026-12-07)는 아래 run_company_agreement에서 따로 본다. 다른 시험은 'AI가 늘 같은 이름을 읽는다'로 둔다(네트워크·열쇠 없음).
AI_NAME = lambda text: {"name": "AI NAME", "reason": "ok"}  # noqa: E731
g.READ_COMPANY = AI_NAME
# 직업분류 AI 읽기(2026-12-09)는 run_ai_occupation에서 따로 본다. 다른 시험은 'AI가 늘 같은 코드를 읽는다'로 둔다(네트워크·열쇠 없음).
AI_OCC = lambda title, text: {"code": "94", "evidence": "AI", "reason": "ok", "calls": 2, "ms": 1, "tokens_in": 1, "tokens_out": 1}  # noqa: E731
g.READ_OCCUPATION = AI_OCC
# 실제 근무지 이름 AI 읽기(2026-12-09, reread_once)는 run_workplace_name에서 따로 본다. 다른 시험은 '일하는 곳 이름이 따로 없다'로 둔다.
g.READ_WORKPLACE = lambda text, company="": {"name": "", "reason": "ai_none"}  # noqa: E731
# 근무일 AI 읽기(2026-12-10)는 run_ai_work_days에서 따로 본다. 다른 시험은 '원문에 근무일이 없다'로 둔다(네트워크·열쇠 없음).
g.READ_WORK_DAYS = lambda text: {"work_days": "", "reason": "ai_none"}  # noqa: E731
# 근무지 주소 AI 읽기(2026-12-10)는 run_ai_addresses에서 따로 본다. 다른 시험은 'AI가 찾아갈 곳 주소를 못 읽었다'로 둔다(가짜 PRECHECK는 주소를 보지 않음).
g.READ_ADDRESSES = lambda text, site: {"addresses": [], "reason": "ai_none"}  # noqa: E731


class Client:
    def __init__(self):
        self.calls = []

    def rpc(self, name, params):
        self.calls.append((name, params))
        return type("Q", (), {"execute": lambda _s: type("R", (), {"data": 77})()})()

    def table(self, name):  # 보류함(가짜, 매번 빈 저장소) — 이 시험들은 입구 판정만 본다
        return HoldClient().table(name)


def run():
    job = {"employer_phone": TEST_PHONE, "title": "Công nhân", "company": "NEW TEAM ROBOTICS VIETNAM", "location": "Bắc Ninh",
           "work_locations": [{"raw_address": "NX 2-2, KCN Yên Phong (khu mở rộng), xã Yên Trung, Bắc Ninh"}, {"x": 1}, "bad"]}
    seen = []
    g.PRECHECK = lambda j: (seen.append(g.precheck_input(j)), {"findable": True, "reason": "google_company_place"})[1]
    c = Client()
    assert g.ingest_job(c, job) == 77 and len(c.calls) == 1, "찾을 수 있으면 등록"
    assert seen[0]["addresses"] == ["NX 2-2, KCN Yên Phong (khu mở rộng), xã Yên Trung, Bắc Ninh"] and seen[0]["company"] == "NEW TEAM ROBOTICS VIETNAM", seen

    assert c.calls[0][1]["p"]["location"] == "Bắc Ninh", "주소 칸이 있는 소스는 위치 글자를 바꾸지 않는다"

    # 2026-11-07 주소 읽기 한 곳: 주소 칸이 없는 소스(페이스북)는 원문을 보내고, 서버가 읽은 "주소, 지역"을 위치로 저장
    fb = {"employer_phone": TEST_PHONE, "title": "Tài xế", "company": "NETCO POST", "location": "Bắc Ninh", "source_text": "📍 Tiểu KCN Ba Bên, Từ Sơn, Bắc Ninh"}
    seen.clear()
    g.PRECHECK = lambda j: (seen.append(g.precheck_input(j)), {"findable": True, "location": "Tiểu KCN Ba Bên, Từ Sơn, Bắc Ninh, Bắc Ninh"})[1]
    c = Client()
    assert g.ingest_job(c, fb) == 77 and seen[0]["source_text"] == fb["source_text"] and seen[0]["addresses"] == [], seen
    assert c.calls[0][1]["p"]["location"] == "Tiểu KCN Ba Bên, Từ Sơn, Bắc Ninh, Bắc Ninh", c.calls
    assert "work_locations" not in c.calls[0][1]["p"], "매장 한 곳이면 근무지 줄을 따로 넣지 않는다"

    # 2026-11-11 Lee 매장 여러 곳(KRIK): 서버가 읽은 매장마다 근무지 줄로 등록(새 공고만)
    krik_src = {"employer_phone": TEST_PHONE, "title": "Bán hàng", "company": "KRIK", "location": "Bắc Ninh", "source_text": "Địa chỉ: 152 Trần Hưng Đạo - Kinh Bắc - Bắc Ninh\n148 Trần Phú - Từ Sơn - Bắc Ninh"}
    krik = dict(krik_src)
    first, second = "152 Trần Hưng Đạo - Kinh Bắc - Bắc Ninh, Bắc Ninh", "148 Trần Phú, Từ Sơn, Bắc Ninh, Bắc Ninh"
    g.PRECHECK = lambda j: {"findable": True, "location": first, "stores": [first, second]}
    c = Client()
    assert g.ingest_job(c, krik) == 77
    # 2026-11-23 Lee 「지점별 독립 공고」: 지점마다 공고 하나(입구 호출 지점 수만큼), 각 공고의 근무지 줄은 그 지점 하나뿐
    assert len(c.calls) == 2, c.calls
    assert [x[1]["p"]["location"] for x in c.calls] == [first, second], c.calls
    assert [x[1]["p"]["work_locations"] for x in c.calls] == [[{"raw_address": first}], [{"raw_address": second}]], c.calls
    assert [x[1]["p"]["branch_location"] for x in c.calls] == [first, second], "입구가 (원문, 지점 위치) 쌍으로 같은 공고를 판정하도록 지점 위치 식별자를 보낸다"
    assert all(x[1]["p"]["source_text"] == krik_src["source_text"] for x in c.calls), "원문 글자는 지점마다 그대로"
    # 같은 지점 여러 직무는 공고 1개: 직무 칸을 지점 수만큼 나누지 않는다(원문 한 번 → 지점별 공고, 각 공고가 직무 전체를 가짐)
    assert all(x[1]["p"]["title"] == krik_src["title"] for x in c.calls)
    # 첫 매장이 위치 글자와 다르면(서버 응답 이상) 근무지 줄을 만들지 않는다
    g.PRECHECK = lambda j: {"findable": True, "location": first, "stores": [second, first]}
    c = Client()
    assert g.ingest_job(c, dict(krik_src)) == 77 and "work_locations" not in c.calls[0][1]["p"]

    # 2026-11-18 #916(#6255 El Gaucho): 수집기가 따로 쓰던 근무지 줄은 입구와 같은 트랜잭션으로 — 위치 확인 입력(주소)은 그대로, 위치 글자는 서버가 읽은 것
    v24 = {"employer_phone": TEST_PHONE, "title": "Phục vụ", "company": "[Nhà Hàng El Gaucho] - Công Ty TNHH Cao Bồi Nam Mỹ", "location": "TP.HCM"}
    rows = [{"raw_address": "Hikari Bình Dương, Phường Bình Dương (Thành phố Thủ Dầu Một | Thị xã Tân Uyên, Bình Dương cũ)", "lat": None, "lng": None}]
    seen.clear()
    g.PRECHECK = lambda j: (seen.append(g.precheck_input(j)), {"findable": True, "location": "Hikari Bình Dương, TP.HCM"})[1]
    c = Client()
    assert g.ingest_job(c, dict(v24), hold=False, work_location_rows=rows) == 77
    assert seen[0]["addresses"] == [], "위치 확인 입력은 예전과 같음(근무지 줄은 확인 뒤에 붙임)"
    assert c.calls[0][1]["p"]["work_locations"] == rows and c.calls[0][1]["p"]["location"] == "Hikari Bình Dương, TP.HCM", c.calls
    # 위치 확인이 매장 여러 곳을 정했으면 그쪽이 먼저
    g.PRECHECK = lambda j: {"findable": True, "location": first, "stores": [first, second]}
    c = Client()
    assert g.ingest_job(c, dict(krik_src), work_location_rows=rows) == 77
    assert [x[1]["p"]["work_locations"] for x in c.calls] == [[{"raw_address": first}], [{"raw_address": second}]], c.calls

    g.PRECHECK = lambda j: {"findable": False, "reason": "approximate_only"}
    c = Client()
    try:
        g.ingest_job(c, {"employer_phone": TEST_PHONE, "title": "Tuyển gấp", "company": "Cty ABC", "location": "Bắc Ninh"})
        raise AssertionError("못 찾으면 등록하면 안 됨")
    except g.LocationNotFound as exc:
        assert rule_code(exc) == "location_precheck_failed" and "approximate_only" in str(exc), exc
    assert c.calls == [], "못 찾으면 입구를 부르지 않는다(수집 안 함)"

    g.PRECHECK = lambda j: {"findable": False, "reason": "precheck_unavailable"}
    c = Client()
    try:
        g.ingest_job(c, job)
        raise AssertionError("확인 못 하면 등록 안 함")
    except g.LocationNotFound:
        pass
    assert c.calls == [], "확인 서버가 안 되면 등록하지 않는다"

    # 이미 있는 공고 다시 수집·칸 고침은 이 확인을 거치지 않는다(기존 공고는 자동으로 숨기지 않음)
    called = []
    g.PRECHECK = lambda j: called.append(1) or {"findable": False}
    c = Client()
    assert g.ingest_job(c, job, job_id=5438) == 77 and g.ingest_job(c, job, update_fields=["title"]) == 77 \
        and g.ingest_job(c, {**job, "job_id": 5438, "refresh": True}) == 77 and called == [], "기존 공고 다시 수집은 확인 안 함"

    g.PRECHECK = g.http_precheck
    import os
    saved = os.environ.pop("SUPABASE_SERVICE_ROLE_KEY", None)
    try:
        assert g.http_precheck(job)["reason"] == "precheck_not_configured"
        assert g.http_read_location("x").get("location") is None, "키 없으면 읽은 위치 없음"
    finally:
        if saved is not None:
            os.environ["SUPABASE_SERVICE_ROLE_KEY"] = saved

    # 2026-11-07 페이스북 사진을 우리 저장소로 복사(위치 확인 통과 뒤, 새 공고만)
    class Storage:
        def __init__(self):
            self.saved = []
        def from_(self, bucket):
            outer = self
            class B:
                def upload(self, path, data, opts):
                    outer.saved.append((bucket, path, opts["content-type"]))
            return B()
    class SClient(Client):
        def __init__(self):
            super().__init__()
            self.storage = Storage()
    g.PRECHECK = lambda j: {"findable": True, "location": "Bắc Ninh"}
    g.DOWNLOAD_IMAGE = lambda url: (b"img-" + url.encode(), "image/jpeg")
    c = SClient()
    fb_images = ["https://scontent.fhan2-1.fna.fbcdn.net/v/a.jpg?x=1", "https://scontent.fhan2-1.fna.fbcdn.net/v/b.jpg"]
    fbjob = {"employer_phone": TEST_PHONE, "title": "x", "company": "A", "location": "Bắc Ninh", "source_text": "t",
             "images": ["https://scontent.fhan2-1.fna.fbcdn.net/v/a.jpg?x=1", "https://scontent.fhan2-1.fna.fbcdn.net/v/b.jpg"]}
    assert g.ingest_job(c, fbjob) == 77
    sent = c.calls[0][1]["p"]
    assert all(p.startswith("facebook/") and p.endswith(".jpg") for p in sent["images"]) and len(c.storage.saved) == 2, sent
    assert sent["image_url"].endswith("/storage/v1/object/public/job-images/" + sent["images"][0]), sent["image_url"]
    # 다른 출처 사이트 그림은 복사하지 않는다(10-06 출처 노출 금지)
    c = SClient()
    other = {**fbjob, "images": ["https://cdn.vieclam24h.vn/logo.png"]}
    g.ingest_job(c, other)
    assert c.storage.saved == [] and c.calls[0][1]["p"]["images"] == ["https://cdn.vieclam24h.vn/logo.png"]
    # 내려받기 실패 → 원래 값 그대로, 등록은 계속
    g.DOWNLOAD_IMAGE = lambda url: None
    c = SClient()
    g.ingest_job(c, {**fbjob, "images": list(fb_images), "image_url": None})
    assert c.storage.saved == [] and c.calls[0][1]["p"]["images"][0].startswith("https://scontent")

    # 2026-11-07 회사 이름: 원문에 없으면 포스터 글자를 읽어 다시 묻고, 서버가 읽은 이름·소개소 표시를 저장
    calls = []
    def pre(j):
        calls.append(g.precheck_input(j))
        if not j.get("_poster_text"):
            return {"findable": False, "reason": "no_company_text"}
        return {"findable": True, "location": "KCN Quế Võ, Bắc Ninh", "company": "Công ty Nhân lực Minh Anh", "agency": True, "workplace_key": "kcn que vo"}
    g.PRECHECK = pre
    g.READ_POSTER = lambda url: "Công ty Nhân lực Minh Anh tuyển LĐPT KCN Quế Võ"
    g.READ_COMPANY = lambda text: {"name": "Công ty Nhân lực Minh Anh" if "Minh Anh" in text else "", "reason": "ok"}  # 글에는 이름이 없고 포스터에만 있다
    c = SClient()
    job = {"employer_phone": TEST_PHONE, "title": "x", "company": "Nhà tuyển dụng Facebook", "_company_from_text": True, "location": "", "source_text": "Tuyển gấp",
           "images": ["https://scontent.fhan2-1.fna.fbcdn.net/v/p.jpg"]}
    assert g.ingest_job(c, job) == 77
    assert len(calls) == 1 and calls[0]["company"] == "Công ty Nhân lực Minh Anh" and calls[0]["poster_text"].startswith("Công ty"), calls  # AI가 포스터 글자까지 읽어 이름을 정한 뒤 위치를 한 번 묻는다
    sent = c.calls[0][1]["p"]
    assert sent["company"] == "Công ty Nhân lực Minh Anh" and sent["recruitment_type"] == "agency" and sent["agency_workplace_key"] == "kcn que vo" and "recruiter_agency" not in sent and "_poster_text" not in sent, sent
    # 포스터 판독 실패는 "회사 이름 없음"과 구분
    g.PRECHECK = lambda j: {"findable": False, "reason": "no_company_text"}
    g.READ_POSTER = lambda url: None
    try:
        g.ingest_job(SClient(), {**job, "images": ["https://scontent.fhan2-1.fna.fbcdn.net/v/p.jpg"]})
        raise AssertionError("must reject")
    except g.LocationNotFound as e:
        assert "poster_read_failed" in str(e), e
    g.READ_COMPANY = AI_NAME
    print("test_ingest_gateway: location-first gate passed")


class HoldClient:
    """보류함(research_artifacts)을 흉내 내는 가짜 저장소 — 지우기 기능이 없다(지우면 시험이 실패하도록)."""

    def __init__(self):
        self.rows = {}
        self.sources = {}  # 수집 원본 보관(crawl-source) 줄 — 보류함과 같은 표, 다른 종류(같은 이름이어도 다른 줄)
        self.calls = []

    def rpc(self, name, params):
        self.calls.append((name, params))
        return type("Q", (), {"execute": lambda _s: type("R", (), {"data": 90 + len(self.calls)})()})()

    def table(self, name):
        assert name == "research_artifacts", name
        outer = self

        class T:
            def __init__(self):
                self.op, self.filters, self.data = None, {}, None

            def upsert(self, row, on_conflict=None, ignore_duplicates=False):
                assert on_conflict == "kind,name" and ignore_duplicates is True, "이미 있는 보류 줄은 덮어쓰지 않는다"
                self.op, self.data = "upsert", row
                return self

            def in_(self, k, v):
                self.filters[k] = list(v)
                return self

            def lt(self, k, v):
                self.filters[k + "<"] = v
                return self

            def update(self, data):
                self.op, self.data = "update", data
                return self

            def select(self, _cols):
                self.op = "select"
                return self

            def eq(self, k, v):
                self.filters[k] = v
                return self

            def order(self, c):
                self.filters["order"] = c
                return self

            def limit(self, _n):
                return self

            def execute(self):
                if (self.data or {}).get("kind") == g.SOURCE_KIND or self.filters.get("kind") == g.SOURCE_KIND:
                    if self.op == "upsert":
                        outer.sources.setdefault(self.data["name"], dict(self.data))
                    elif self.op == "update":
                        outer.sources[self.filters["name"]]["meta"] = self.data["meta"]
                    else:
                        return type("R", (), {"data": [r for n, r in outer.sources.items() if n == self.filters["name"]]})()
                    return type("R", (), {"data": []})()
                if self.op == "upsert":
                    outer.rows.setdefault(self.data["name"], dict(self.data))
                    return type("R", (), {"data": [self.data]})()
                if self.op == "update":
                    outer.rows[self.filters["name"]]["meta"] = self.data["meta"]
                    if "payload" in self.data:
                        outer.rows[self.filters["name"]]["payload"] = self.data["payload"]
                    return type("R", (), {"data": []})()
                held = [r for r in outer.rows.values() if r["meta"].get("status") in self.filters["meta->>status"]
                        and r["meta"].get("next_at", "") < self.filters["meta->>next_at<"]]
                if self.filters.get("order") == "meta->>next_at":
                    held.sort(key=lambda r: r["meta"].get("next_at", ""))
                return type("R", (), {"data": held})()

        return T()


def run_hold():
    """Lee 2026-11-09: Google 한도 초과는 '위치 없음'과 다르다 — 공고를 버리지 않고 보류, 다음 수집 때 자동으로 다시 확인."""
    g._HOLDS_RETRIED = False
    c = HoldClient()
    g.PRECHECK = lambda j: {"findable": False, "reason": "google_quota"}
    jobs = [{"employer_phone": TEST_PHONE, "title": f"Công nhân {i}", "company": f"Cty {i}", "location": "Bắc Ninh", "source": "facebook",
             "source_url": f"https://example.invalid/p/{i}", "source_text": "Tuyển", "_poster_text": "x"} for i in range(3)]
    for job in jobs:
        try:
            g.ingest_job(c, dict(job))
            raise AssertionError("한도 초과면 지금 등록하지 않는다")
        except g.LocationDeferred as exc:
            assert rule_code(exc) == "location_precheck_held" and "google_quota" in str(exc), exc
    assert c.calls == [] and len(c.rows) == 3, "한도 초과 공고 3건은 보류함에, 입구는 부르지 않음"
    assert all(r["meta"]["status"] == "held" and r["meta"]["reason"] == "google_quota" and "_poster_text" not in r["payload"] for r in c.rows.values())
    # 같은 공고가 다시 와도 한 줄(중복 보류 없음)
    try:
        g.ingest_job(c, dict(jobs[0]))
    except g.LocationDeferred:
        pass
    assert len(c.rows) == 3

    # '못 찾음'(Lee 2026-12-06 2단계 B6 — 11-09·11-30 '7일 뒤 다시 확인' 폐기): 공고 목록(입구)에는 넣지 않고, 보류하지 않고 제외(rejected).
    # 원문·사유·제외 기록(location_check: 제외 사유·실패 단계·지도 후보)은 같은 보류함 줄에 남는다(지우지 않음).
    g.PRECHECK = lambda j: {"findable": False, "reason": "approximate_only"}
    try:
        g.ingest_job(c, {"employer_phone": TEST_PHONE, "title": "y", "company": "Cty Y", "location": "Bắc Ninh", "source_url": "https://example.invalid/y"})
        raise AssertionError
    except g.LocationDeferred:
        raise AssertionError("못 찾음은 한도 초과와 구분")
    except g.LocationNotFound as exc:
        assert rule_code(exc) == "location_precheck_failed"
    assert c.calls == [] and len(c.rows) == 4
    y = c.rows[g._hold_name({"source_url": "https://example.invalid/y"})]
    assert y["meta"]["status"] == "rejected" and y["payload"]["company"] == "Cty Y", y
    assert y["meta"]["location_check"] == {"exclusion": "no_location_evidence", "stage": "query", "codes": [], "candidates": [], "reread": False}, y["meta"]
    # 수집 금지 사유(수수료 소개소·회사 이름 없음)는 보관하지 않는다
    for reason in ("agency_fee", "no_company"):
        g.PRECHECK = lambda j, r=reason: {"findable": False, "reason": r}
        try:
            g.ingest_job(c, {"employer_phone": TEST_PHONE, "title": reason, "company": "Z", "location": "Bắc Ninh", "source_url": f"https://example.invalid/{reason}"})
        except g.LocationNotFound:
            pass
    assert len(c.rows) == 4
    # 이미 제외된 공고가 다시 수집돼도 줄의 상태를 되돌리지 않는다(한 줄, 덮어쓰지 않음)
    g.PRECHECK = lambda j: {"findable": False, "reason": "google_quota"}
    try:
        g.ingest_job(c, {"employer_phone": TEST_PHONE, "title": "y", "company": "Cty Y", "location": "Bắc Ninh", "source_url": "https://example.invalid/y"})
    except g.LocationNotFound:
        pass
    assert c.rows[g._hold_name({"source_url": "https://example.invalid/y"})]["meta"]["status"] == "rejected"

    # 다음 수집 실행: 아직 한도 초과면 첫 건만 묻고 멈춘다(한도 낭비 없음), 줄은 그대로
    g._HOLDS_RETRIED = False
    asked = []
    g.PRECHECK = lambda j: (asked.append(j["title"]), {"findable": False, "reason": "google_quota"})[1]
    out = g.retry_held(c)
    assert len(asked) == 1 and out["held"] == 1 and out["registered"] == 0 and len(c.rows) == 4, (asked, out)

    # 한도가 풀린 실행: 첫 새 공고 전에 보류 공고부터 등록. 하나는 이제 '못 찾음' → 바로 제외(rejected, 기록 남김 — 7일 뒤 다시 없음)
    g._HOLDS_RETRIED = False
    def pre(j):
        if j["company"] == "Cty 1":
            return {"findable": False, "reason": "not_found", "location": "Lô CN5, KCN Quế Võ, Bắc Ninh",
                    "trace": {"source": "none", "external_attempts": {"vietmap": 1, "goong": 1, "google": 2}, "reasons": ["google:no_core_name"],
                              "google_candidates": ["KCN Quế Võ | Quế Võ, Bắc Ninh | 21.15000,106.15000"]}}
        return {"findable": True, "location": "KCN Quế Võ, Bắc Ninh"}
    g.PRECHECK = pre
    new_id = g.ingest_job(c, {"employer_phone": TEST_PHONE, "title": "Mới", "company": "Cty Mới", "location": "Bắc Ninh", "source_url": "https://example.invalid/new"})
    status = sorted(r["meta"]["status"] for r in c.rows.values())
    assert status == ["registered", "registered", "rejected", "rejected"], status
    assert len(c.calls) == 3 and c.calls[-1][1]["p"]["title"] == "Mới" and new_id > 0, c.calls
    assert all(r["meta"].get("job_id") for r in c.rows.values() if r["meta"]["status"] == "registered")
    assert len(c.rows) == 4, "보류함 줄은 지우지 않는다"
    cty1 = next(r for r in c.rows.values() if r["payload"].get("company") == "Cty 1")
    # 자세한 주소가 있는데 못 찾음(조사 대상) · 지도 결과는 왔지만 판정에서 맞지 않음 · 따르지 않은 후보(이름·주소·좌표)
    assert cty1["meta"]["location_check"] == {"exclusion": "address_not_found", "stage": "judge", "codes": ["google:no_core_name"],
                                              "candidates": ["KCN Quế Võ | Quế Võ, Bắc Ninh | 21.15000,106.15000"], "reread": False}, cty1["meta"]
    # 오류 기록 축적(Lee 2026-11-25): 같은 줄에 판정이 바뀐 이력이 남는다
    assert [h["status"] for h in cty1["meta"]["history"]][-1] == "held" and cty1["meta"]["reason"] == "not_found", cty1["meta"]
    assert all(len(r["meta"].get("history") or []) <= g.HOLD_HISTORY_LIMIT for r in c.rows.values())
    # 끝난 줄(registered·rejected)은 다시 보지 않는다
    before = len(c.calls)
    g._HOLDS_RETRIED = False
    g.retry_held(c)
    assert len(c.calls) == before
    # 보류 공고도 같은 입구·같은 위치 확인으로만 등록된다(별도 경로 없음)
    assert {p["p"]["company"] for _n, p in c.calls[:2]} == {"Cty 0", "Cty 2"}

    # 검증 저장(숨김) 공고는 보류하지 않는다
    g.PRECHECK = lambda j: {"findable": False, "reason": "precheck_unavailable"}
    c2 = HoldClient()
    try:
        g.ingest_job(c2, {"employer_phone": TEST_PHONE, "title": "v", "company": "V", "location": "Hà Nội", "admin_hidden": True, "active": False})
    except g.LocationDeferred:
        pass
    assert c2.rows == {}
    # 검증 저장은 보류 대기열을 처리하지 않는다(다른 공고를 건드리지 않음)
    g._HOLDS_RETRIED = False
    c3 = HoldClient()
    g.PRECHECK = lambda j: {"findable": False, "reason": "not_found"}
    try:
        g.ingest_job(c3, {"employer_phone": TEST_PHONE, "title": "w", "company": "W", "location": "Hà Nội", "admin_hidden": True, "active": False})
    except g.LocationNotFound:
        pass
    assert g._HOLDS_RETRIED is False and c3.calls == []
    g._HOLDS_RETRIED = True
    print("test_ingest_gateway: quota hold/retry passed")


def run_poster_hold():
    """Codex #619: 포스터 판독 실패는 그 공고만의 문제 — 보류 대기열의 다른 공고 재확인을 막지 않는다.
    한도 초과(모든 공고에 같음)는 그대로 첫 건에서 멈춘다."""
    c = HoldClient()
    old = "2000-01-01T00:00:00+00:00"
    for i, name in enumerate(["poster", "ok", "ok2"]):
        payload = {"employer_phone": TEST_PHONE, "title": name, "company": "" if name == "poster" else f"Cty {name}", "location": "Bắc Ninh",
                   "source_url": f"https://example.invalid/{name}", "images": ["https://example.invalid/p.jpg"] if name == "poster" else []}
        c.rows[g._hold_name(payload)] = {"name": g._hold_name(payload), "payload": payload,
                                          "meta": {"status": "held", "reason": "google_quota", "held_at": g._now(), "attempts": 0,
                                                   "next_at": f"2000-01-0{i + 1}T00:00:00+00:00"}}
    saved_read = g.READ_POSTER
    g.READ_POSTER = lambda _url: None  # 포스터 그림을 못 읽음
    g.PRECHECK = lambda j: {"findable": False, "reason": "no_company_text"} if not j.get("company") else {"findable": True, "location": "KCN Quế Võ, Bắc Ninh"}
    try:
        out = g.retry_held(c)
    finally:
        g.READ_POSTER = saved_read
    st = {r["payload"]["title"]: r["meta"] for r in c.rows.values()}
    assert out["registered"] == 2 and out["held"] == 1, out
    assert st["poster"]["status"] == "held" and st["poster"]["reason"] == "poster_read_failed", st["poster"]
    assert st["ok"]["status"] == "registered" and st["ok2"]["status"] == "registered", st
    assert st["poster"]["next_at"] > old, "미룬 공고는 다음 실행에서 뒤로(다시 볼 때 순서)"
    # 한도 초과는 여전히 첫 건에서 멈춘다
    c2 = HoldClient()
    for i in range(3):
        payload = {"employer_phone": TEST_PHONE, "title": f"q{i}", "company": f"Cty q{i}", "location": "Bắc Ninh", "source_url": f"https://example.invalid/q{i}"}
        c2.rows[g._hold_name(payload)] = {"name": g._hold_name(payload), "payload": payload,
                                           "meta": {"status": "held", "reason": "google_quota", "held_at": g._now(), "attempts": 0, "next_at": old}}
    asked = []
    g.PRECHECK = lambda j: (asked.append(j["title"]), {"findable": False, "reason": "google_quota"})[1]
    out = g.retry_held(c2)
    assert len(asked) == 1 and out["held"] == 1, (asked, out)
    print("test_ingest_gateway: poster failure does not block other held jobs passed")


def run_hold_without_new_jobs():
    """Codex #619: 새 공고가 없는 수집 실행에서도 보류 공고를 다시 확인한다(수집 입구가 retry_held_once를 부름) — 실행마다 한 번만."""
    c = HoldClient()
    payload = {"employer_phone": TEST_PHONE, "title": "h", "company": "Cty H", "location": "Bắc Ninh", "source_url": "https://example.invalid/h"}
    c.rows[g._hold_name(payload)] = {"name": g._hold_name(payload), "payload": payload,
                                      "meta": {"status": "held", "reason": "google_quota", "held_at": g._now(), "attempts": 0,
                                               "next_at": "2000-01-01T00:00:00+00:00"}}
    g.PRECHECK = lambda j: {"findable": True, "location": "KCN Quế Võ, Bắc Ninh"}
    g._HOLDS_RETRIED = False
    out = g.retry_held_once(c)
    assert out and out["registered"] == 1 and len(c.calls) == 1, out
    assert g.retry_held_once(c) is None and len(c.calls) == 1, "같은 실행에서 두 번 돌지 않음"
    # 선택 저장(미리 막음)은 다른 보류 공고를 건드리지 않는다
    c2 = HoldClient()
    c2.rows.update({k: {**v, "meta": {**v["meta"], "status": "held"}} for k, v in c.rows.items()})
    g._HOLDS_RETRIED = True
    assert g.retry_held_once(c2) is None and c2.calls == []
    print("test_ingest_gateway: holds retried even without new jobs passed")


def run_unfound_recheck_fresh():
    """Codex #619: '못 찾음' 7일 뒤 다시 확인은 서버에 recheck 표시를 보내 저장된 Google '없음'을 다시 쓰지 않게 한다.
    한도 초과(held) 다시 확인은 저장 결과를 그대로 써도 된다(recheck 없음)."""
    c = HoldClient()
    for name, status in (("u", "unfound"), ("q", "held")):
        payload = {"employer_phone": TEST_PHONE, "title": name, "company": f"Cty {name}", "location": "Bắc Ninh", "source_url": f"https://example.invalid/{name}"}
        c.rows[g._hold_name(payload)] = {"name": g._hold_name(payload), "payload": payload,
                                          "meta": {"status": status, "reason": "not_found", "held_at": g._now(), "attempts": 0,
                                                   "next_at": "2000-01-01T00:00:00+00:00"}}
    sent = {}
    g.PRECHECK = lambda j: (sent.__setitem__(j["title"], g.precheck_input(j)["recheck"]), {"findable": True, "location": "KCN Quế Võ, Bắc Ninh"})[1]
    g.retry_held(c)
    assert sent == {"u": True, "q": False}, sent
    assert all("_recheck" not in r["payload"] for r in c.rows.values()), "보류함 원본은 그대로"
    # Codex #619 P2: '못 찾음' 다시 확인이 한도에 막혀 held가 돼도, 한도가 풀린 다음 확인은 여전히 새로 묻는다
    c2 = HoldClient()
    payload = {"employer_phone": TEST_PHONE, "title": "r", "company": "Cty r", "location": "Bắc Ninh", "source_url": "https://example.invalid/r"}
    c2.rows[g._hold_name(payload)] = {"name": g._hold_name(payload), "payload": payload,
                                      "meta": {"status": "unfound", "reason": "not_found", "held_at": g._now(), "attempts": 0,
                                               "next_at": "2000-01-01T00:00:00+00:00"}}
    flags = []
    g.PRECHECK = lambda j: (flags.append(g.precheck_input(j)["recheck"]), {"findable": False, "reason": "google_quota"})[1]
    g.retry_held(c2)
    g.PRECHECK = lambda j: (flags.append(g.precheck_input(j)["recheck"]), {"findable": True, "location": "KCN Quế Võ, Bắc Ninh"})[1]
    g.retry_held(c2)
    meta = c2.rows[g._hold_name(payload)]["meta"]
    assert flags == [True, True] and meta["status"] == "registered" and "refresh" not in meta, (flags, meta)
    # Codex #619 P1: 보류함 저장이 실패하면 거부(건너뛰기)가 아니라 실패 — 수집기가 본 글로 표시하지 않음
    class BrokenHold(HoldClient):
        def table(self, name):
            t = super().table(name)
            def boom(*_a, **_k):
                raise RuntimeError("storage down")
            t.upsert = boom
            return t
    g._HOLDS_RETRIED = True
    g.PRECHECK = lambda j: {"findable": False, "reason": "google_quota"}
    try:
        g.ingest_job(BrokenHold(), {"employer_phone": TEST_PHONE, "title": "b", "company": "Cty b", "location": "Bắc Ninh", "source_url": "https://example.invalid/b"})
        raise AssertionError("must fail")
    except g.LocationNotFound:
        raise AssertionError("저장 실패를 거부로 넘기면 공고를 잃는다")
    except g.HoldStoreError as exc:
        assert rule_code(exc) is None, exc
    # Codex #619: hold=False(TopCV 계열, 등록 뒤 근무지 따로 씀)는 보류함에 넣지 않고 예전처럼 거부만
    hc = HoldClient()
    for reason, err in (("google_quota", g.LocationDeferred), ("not_found", g.LocationNotFound)):
        g.PRECHECK = lambda j, r=reason: {"findable": False, "reason": r}
        try:
            g.ingest_job(hc, {"employer_phone": TEST_PHONE, "title": reason, "company": "Cty t", "location": "Bắc Ninh", "source_url": f"https://example.invalid/t/{reason}"}, hold=False)
            raise AssertionError
        except err:
            pass
    # 지도 정상화 C: API 장애·한도(provider_failed·provider_quota)도 '못 찾음'이 아니라 보류 사유
    for reason in ("provider_quota", "provider_failed"):
        g.PRECHECK = lambda j, r=reason: {"findable": False, "reason": r}
        try:
            g.ingest_job(hc, {"employer_phone": TEST_PHONE, "title": reason, "company": "Cty t", "location": "Bắc Ninh", "source_url": f"https://example.invalid/t2/{reason}"}, hold=False)
            raise AssertionError
        except g.LocationDeferred:
            pass
    assert hc.rows == {} and hc.calls == [], "hold=False → 보류 없음"
    print("test_ingest_gateway: unfound recheck asks Google again passed")


def run_company_agreement():
    """Lee 2026-12-07: 원문에서 읽는 회사 이름은 AI가 정한다(원문 글자 그대로 있는 이름만 인정). 이름은 위치 확인보다 먼저 정해 회사 칸으로 보낸다."""
    g._HOLDS_RETRIED = True  # 이 시험은 새 공고만 본다
    fb = {"employer_phone": TEST_PHONE, "title": "Phục vụ", "company": "Nhà tuyển dụng Facebook", "_company_from_text": True, "location": "",
          "source_url": "https://example.invalid/joy", "description": "[source:facebook] JOY THÁI",
          "source_text": "JOY THÁI BẮC NINH TUYỂN DỤNG\nJOY THÁI – THAI CUISINE"}
    # ① AI가 읽은 이름이 위치 확인의 회사 이름(= 상세 Google 버튼과 같은 검색어의 이름)이 된다. AI에는 원문을 넘기고, 이름이 있으면 포스터는 읽지 않는다.
    sent_company, asked, posters = [], [], []
    g.PRECHECK = lambda j: (sent_company.append(g.precheck_input(j)["company"]), {"findable": True, "location": "Kinh Bắc, Bắc Ninh", "company": j["company"]})[1]
    g.READ_COMPANY = lambda text: (asked.append(text), {"name": "JOY THÁI", "reason": "ok"})[1]
    g.READ_POSTER = lambda url: (posters.append(url), "POSTER")[1]
    c = HoldClient()
    assert g.ingest_job(c, {**fb, "images": ["https://scontent.fhan2-1.fna.fbcdn.net/v/p.jpg"]}) > 0
    assert c.calls[0][1]["p"]["company"] == "JOY THÁI" and "_company_from_text" not in c.calls[0][1]["p"], c.calls
    assert asked == [fb["source_text"]] and sent_company == ["JOY THÁI"] and posters == [], (asked, sent_company, posters)
    # ② 글에 이름이 없으면 포스터 글자까지 읽어 AI에 한 번 더 묻는다. 그래도 없으면 '회사 이름 없음'(등록 안 함, 기존 규정)
    asked.clear()
    g.READ_COMPANY = lambda text: (asked.append(text), {"name": "", "reason": "ai_none"})[1]
    c = HoldClient()
    try:
        g.ingest_job(c, {**fb, "images": ["https://scontent.fhan2-1.fna.fbcdn.net/v/p.jpg"]})
        raise AssertionError("AI가 이름을 못 읽으면 등록하지 않는다")
    except g.LocationNotFound as exc:
        assert rule_code(exc) == "location_precheck_failed" and "no_company_text" in str(exc), exc
    assert c.calls == [] and asked == [fb["source_text"], fb["source_text"] + "\nPOSTER"], (c.calls, asked)
    # ③ AI를 못 부름(열쇠 없음·오류) → 지금 확인 못 함(held, 다음 수집 때 바로)
    g.READ_COMPANY = lambda text: None
    c = HoldClient()
    try:
        g.ingest_job(c, dict(fb))
        raise AssertionError("AI를 못 부르면 등록하지 않는다")
    except g.LocationDeferred as exc:
        assert "company_ai_unavailable" in str(exc), exc
    row = next(iter(c.rows.values()))
    assert c.calls == [] and row["meta"]["status"] == "held" and row["meta"]["reason"] == "company_ai_unavailable", row
    # 보류함은 원문 회사 표시를 남긴다 → 다시 확인 때도 AI가 원문에서 이름을 다시 읽는다(회사 칸으로 보내지 않음)
    assert row["payload"]["_company_from_text"] is True and g.precheck_input(row["payload"])["company"] == "", row["payload"]
    assert "_poster_text" not in row["payload"]
    # ④ 보류함 다시 확인: '_' 칸이 빠진 Facebook 공고도 다시 AI가 읽는다. AI를 못 부른 공고는 그 공고만 보류(다음 공고 계속)
    seen = []
    g.READ_COMPANY = lambda text: (seen.append(text), {"name": "JOY THÁI", "reason": "ok"} if "CTY ABC" not in text else None)[1]
    g.PRECHECK = lambda j: {"findable": True, "location": "Bắc Ninh", "company": j["company"]}
    c = HoldClient()
    for i, (comp, body) in enumerate([("Nhà tuyển dụng Facebook", fb["source_text"]), ("CTY ABC", "CTY ABC tuyển")]):
        payload = {**{k: v for k, v in fb.items() if not k.startswith("_")}, "company": comp, "source_text": body, "source_url": f"https://example.invalid/r{i}"}
        c.rows[g._hold_name(payload)] = {"name": g._hold_name(payload), "payload": payload,
                                          "meta": {"status": "held", "reason": "company_ai_unavailable", "held_at": g._now(), "attempts": 0,
                                                   "next_at": f"2000-01-0{i + 1}T00:00:00+00:00"}}
    out = g.retry_held(c)
    assert seen == [fb["source_text"], "CTY ABC tuyển"] and out["held"] == 1 and out["registered"] == 1, (seen, out)
    # ⑤ 사이트 회사 칸 공고(TopCV 등)는 AI를 부르지 않는다(회사 칸 그대로)
    called = []
    g.READ_COMPANY = lambda text: called.append(text)
    g.PRECHECK = lambda j: {"findable": True, "location": "Bắc Ninh", "company": "CTY TOPCV"}
    assert g.ingest_job(HoldClient(), {"employer_phone": TEST_PHONE, "title": "x", "company": "CTY TOPCV", "location": "Bắc Ninh", "source_url": "https://example.invalid/t"}) > 0
    assert called == [], called
    # ⑥ 실제 실행기(scripts/ocr/read-company-ai.mjs): 열쇠가 없으면 None(→ 보류)
    import os
    key = os.environ.pop("ANTHROPIC_API_KEY", None)
    try:
        assert g.http_read_company("JOY THÁI tuyển") is None
    finally:
        if key is not None:
            os.environ["ANTHROPIC_API_KEY"] = key
    g.READ_COMPANY = AI_NAME
    print("test_ingest_gateway: company name read by AI (원문 글자 대조·포스터 재시도·AI 오류 보류) passed")


def run_review_hold():
    """판단 보류(Lee 2026-11-22 크롤링 정상화): 부적합이라는 근거가 없고 지금 근거로 판정 못 한 공고는 보류함(review)에 보관하고,
    다시 볼 때마다 지금의 판정 코드로 다시 판정한다 — 허용이면 기존 보류 경로(위치 확인 → 같은 입구)로, 명백한 부적합이면 종결(줄은 남김)."""
    saved_checkers = dict(g.REVIEW_RECHECK)
    g.REVIEW_RECHECK.clear()
    old = "2000-01-01T00:00:00+00:00"
    try:
        def tagged(name, **extra):
            return {"employer_phone": TEST_PHONE, "title": name, "company": f"Cty {name}", "location": "Bắc Ninh", "description": "[source:facebook] Tuyển " + name,
                    "source_text": f"Cty {name} tuyển {name}", "source_url": f"https://example.invalid/{name}", **extra}

        # ① 보관: 비공개 보류함에 status review, 첫 재판정은 하루 뒤(같은 줄은 덮어쓰지 않음)
        c = HoldClient()
        g.hold_job(c, tagged("a"), "incomplete_role_evidence", g.REVIEW_STATUS)
        row = c.rows[g._hold_name(tagged("a"))]
        assert row["meta"]["status"] == "review" and row["meta"]["reason"] == "incomplete_role_evidence" and row["meta"]["next_at"] > g._now(), row["meta"]
        assert c.calls == [], "보관만 한다 — 입구(공고 목록)를 부르지 않는다"

        # ② 아직 못 정함: 보류 유지, 하루 뒤로 미룸, 입구 안 부름, 위치 확인(Google)도 안 씀
        row["meta"]["next_at"] = old
        asked = []
        g.PRECHECK = lambda j: asked.append(j) or {"findable": True, "location": "KCN"}
        g.REVIEW_RECHECK["facebook"] = lambda payload: (payload, "still_vague", False)
        out = g.retry_held(c)
        assert out["review"] == 1 and out["registered"] == 0 and c.calls == [] and asked == [], (out, c.calls, asked)
        assert row["meta"]["status"] == "review" and row["meta"]["reason"] == "still_vague" and row["meta"]["next_at"] > g._now(), row["meta"]

        # ③ 명백한 부적합으로 판정이 바뀜: 종결(rejected), 줄은 남음, 입구 안 부름
        row["meta"]["next_at"] = old
        g.REVIEW_RECHECK["facebook"] = lambda payload: (payload, "dedicated_debt_collection", True)
        out = g.retry_held(c)
        assert out["rejected"] == 1 and row["meta"]["status"] == "rejected" and row["meta"]["reason"] == "dedicated_debt_collection" and c.calls == [], (out, row["meta"])
        assert len(c.rows) == 1, "보류함 줄은 지우지 않는다"
        before = len(c.calls)
        g.retry_held(c)
        assert len(c.calls) == before, "끝난 줄은 다시 보지 않는다"

        # ④ 고친 판정 코드가 허용으로 풀고 칸을 다시 읽어 옴: 위치 확인을 거쳐 같은 입구로 등록, 다시 읽은 칸이 입구로 간다
        c = HoldClient()
        g.hold_job(c, tagged("b"), "professional_incentive_sales", g.REVIEW_STATUS)
        (rowb,) = c.rows.values()
        rowb["meta"]["next_at"] = old
        g.REVIEW_RECHECK["facebook"] = lambda payload: ({**payload, "title": "Tuyển b (다시 읽음)"}, None, False)
        g.PRECHECK = lambda j: {"findable": True, "location": "KCN Quế Võ, Bắc Ninh"}
        out = g.retry_held(c)
        assert out["registered"] == 1 and rowb["meta"]["status"] == "registered" and rowb["meta"].get("job_id"), (out, rowb["meta"])
        assert len(c.calls) == 1 and c.calls[0][0] == "ingest_job" and c.calls[0][1]["p"]["title"] == "Tuyển b (다시 읽음)", c.calls

        # ⑤ 허용으로 풀렸지만 위치 확인이 한도 초과: 기존 위치 보류(held)로 이어지고, 다시 읽은 칸은 보류함 원본에 반영된다
        c = HoldClient()
        g.hold_job(c, tagged("c"), "incomplete_role_evidence", g.REVIEW_STATUS)
        (rowc,) = c.rows.values()
        rowc["meta"]["next_at"] = old
        calls = []
        g.REVIEW_RECHECK["facebook"] = lambda payload: (calls.append(1), {**payload, "title": "Tuyển c (다시 읽음)"})[1], None, False
        g.REVIEW_RECHECK["facebook"] = lambda payload: (calls.append(1) or {**payload, "title": "Tuyển c (다시 읽음)"}, None, False)
        g.PRECHECK = lambda j: {"findable": False, "reason": "google_quota"}
        out = g.retry_held(c)
        assert out["held"] == 1 and c.calls == [] and rowc["meta"]["status"] == "held" and rowc["meta"]["reason"] == "google_quota", (out, rowc["meta"])
        assert rowc["payload"]["title"] == "Tuyển c (다시 읽음)", "다시 읽은 칸이 보류함 원본에 남는다"
        rowc["meta"]["next_at"] = old
        g.PRECHECK = lambda j: {"findable": True, "location": "KCN Quế Võ, Bắc Ninh"}
        out = g.retry_held(c)
        assert out["registered"] == 1 and len(calls) == 1, "위치 보류로 넘어간 뒤에는 판정을 다시 돌리지 않는다(기존 위치 재시도 그대로)"
        assert c.calls[-1][1]["p"]["title"] == "Tuyển c (다시 읽음)"

        # ⑥ 판정은 보류를 만든 소스의 함수만 한다 — 이 실행에 그 함수가 없으면(예: vieclam24h 수집 실행) review 줄은 아예 건드리지 않는다
        #    (다른 기준으로 대신 풀어 주면 Facebook 직무 불분명·제목 읽기 실패 보류가 기준 없이 등록된다)
        g.REVIEW_RECHECK.clear()
        c = HoldClient()
        g.PRECHECK = lambda j: {"findable": True, "location": "KCN Quế Võ, Bắc Ninh"}
        g.hold_job(c, tagged("e"), "직무/연락처가 불분명한 일반 모집글", g.REVIEW_STATUS)
        g.hold_job(c, {**tagged("f"), "description": "Tuyển f"}, "x", "held")
        for r in c.rows.values():
            r["meta"]["next_at"] = old
        out = g.retry_held(c, limit=10)
        got = {r["payload"]["title"]: r["meta"]["status"] for r in c.rows.values()}
        assert got == {"e": "review", "f": "registered"}, got
        assert out["review"] == 0 and len(c.calls) == 1, "함수가 없으면 review 줄은 대상에서 빠진다(위치 보류 줄만 처리)"
        assert next(r for r in c.rows.values() if r["payload"]["title"] == "e")["meta"]["attempts"] == 0, "건드리지 않음"
        # 다른 소스 함수만 등록된 실행에서도 그 소스가 아닌 review 줄은 풀리지 않는다
        g.REVIEW_RECHECK["other"] = lambda payload: (payload, None, False)
        g.retry_held(c, limit=10)
        e = next(r for r in c.rows.values() if r["payload"]["title"] == "e")["meta"]
        assert e["status"] == "review" and e["reason"] == "checker_unavailable" and len(c.calls) == 1, e

        # ⑦ 기간이 지난 보류(14일)는 종결(expired), 줄은 남음
        c = HoldClient()
        g.hold_job(c, tagged("d"), "incomplete_role_evidence", g.REVIEW_STATUS)
        (rowd,) = c.rows.values()
        rowd["meta"].update({"next_at": old, "held_at": "2000-01-01T00:00:00+00:00"})
        out = g.retry_held(c)
        assert out["expired"] == 1 and rowd["meta"]["status"] == "expired" and c.calls == [], (out, rowd["meta"])
    finally:
        g.REVIEW_RECHECK.clear()
        g.REVIEW_RECHECK.update(saved_checkers)
    print("test_ingest_gateway: review hold/recheck passed")


class _PoisonClient(HoldClient):
    """제목이 poison인 공고만 입구(rpc)가 계속 DB 오류를 내는 가짜 — 규칙 거부가 아닌 오류(네트워크·DB)."""

    def rpc(self, name, params):
        if params["p"].get("title") == "poison":
            self.calls.append((name, params))
            raise RuntimeError("503 upstream connect error")
        return super().rpc(name, params)


def run_retry_error_does_not_block_queue():
    """보류 공고를 다시 넣다가 규칙 거부가 아닌 오류가 난 줄이 대기열 맨 앞에 그대로 남아 매번 같은 곳에서 멈추면(예전 동작)
    뒤의 정상 공고가 영영 확인되지 않는다 — 오류 줄은 하루 뒤로 미루고, 같은 줄이 RETRY_ERROR_LIMIT번 오류면 종결한다(줄은 남김)."""
    old = "2000-01-01T00:00:00+00:00"
    c = _PoisonClient()
    for i, name in enumerate(["poison", "healthy"]):
        payload = {"employer_phone": TEST_PHONE, "title": name, "company": f"Cty {name}", "location": "Bắc Ninh", "source_url": f"https://example.invalid/{name}"}
        c.rows[g._hold_name(payload)] = {"name": g._hold_name(payload), "payload": payload,
                                          "meta": {"status": "held", "reason": "google_quota", "held_at": g._now(), "attempts": 0,
                                                   "next_at": f"2000-01-0{i + 1}T00:00:00+00:00"}}
    g.PRECHECK = lambda j: {"findable": True, "location": "KCN Quế Võ, Bắc Ninh"}
    by = lambda: {r["payload"]["title"]: r["meta"] for r in c.rows.values()}
    out = g.retry_held(c)
    assert out["registered"] == 0, "첫 실행: 오류 줄에서 멈춘다(DB 문제일 수 있어 헛호출 방지)"
    st = by()
    assert st["poison"]["errors"] == 1 and st["poison"]["reason"] == "retry_error" and st["poison"]["next_at"] > g._now(), st["poison"]
    assert st["poison"]["status"] == "held", "아직 종결 아님 — 보관 내용은 그대로"
    out = g.retry_held(c)
    assert out["registered"] == 1 and by()["healthy"]["status"] == "registered", ("다음 실행에서는 오류 줄이 뒤로 가서 정상 공고가 확인된다", out, by())
    # 같은 줄이 계속 오류: 한도에서 종결(rejected/retry_error_limit), 줄은 남음
    for _ in range(g.RETRY_ERROR_LIMIT):
        for r in c.rows.values():
            if r["payload"]["title"] == "poison" and r["meta"]["status"] == "held":
                r["meta"]["next_at"] = old
        g.retry_held(c)
    st = by()["poison"]
    assert st["status"] == "rejected" and st["reason"] == "retry_error_limit" and st["errors"] == g.RETRY_ERROR_LIMIT, st
    assert len(c.rows) == 2, "보류함 줄은 지우지 않는다"
    print("test_ingest_gateway: retry error does not block the queue passed")


def run_review_status_stored():
    """인식 실패(review, Lee 2026-11-22): 원문·출처·사유가 그대로 같은 보류함에 비공개로 보존된다. 이 상태를 다시 판정·해소하는 로직은 없다(후속 그룹) —
    다시 확인하는 재시도(retry_held)는 review 줄을 건드리지 않고, 입구(공고 목록)도 부르지 않는다."""
    g._HOLDS_RETRIED = False
    c = HoldClient()
    job = {"employer_phone": TEST_PHONE, "title": "Tuyển gấp", "company": "Cty A", "location": "Bắc Ninh", "source_url": "https://example.invalid/r",
           "source_text": "Tuyển gấp 5 bạn. Không có số", "description": "[source:facebook] Tuyển gấp 5 bạn"}
    g.hold_job(c, job, "연락처 없음", g.REVIEW_STATUS)
    (row,) = c.rows.values()
    assert row["meta"]["status"] == g.REVIEW_STATUS == "review" and row["meta"]["reason"] == "연락처 없음", row["meta"]
    assert row["payload"]["source_text"] == job["source_text"] and row["payload"]["source_url"] == job["source_url"], "원문·출처 보존"
    assert c.calls == [], "보존만 한다 — 입구(공고 목록)를 부르지 않는다"
    # 같은 글을 다시 보존해도 한 줄(덮어쓰지 않음)
    g.hold_job(c, job, "다른 사유", g.REVIEW_STATUS)
    assert len(c.rows) == 1 and next(iter(c.rows.values()))["meta"]["reason"] == "연락처 없음"
    # 다시 확인(retry_held)은 이 줄을 건드리지 않는다
    row["meta"]["next_at"] = "2000-01-01T00:00:00+00:00"
    g.PRECHECK = lambda j: {"findable": True, "location": "KCN Quế Võ, Bắc Ninh"}
    out = g.retry_held(c)
    assert c.calls == [] and row["meta"]["status"] == "review" and out["registered"] == 0, (out, row["meta"])
    g._HOLDS_RETRIED = True
    print("test_ingest_gateway: review status stored passed")


def run_db_rule_rejection_kept():
    """1-C(Lee 2026-11-22): Facebook 등 hold=True 수집기가 DB 규칙(job_rule_R*·정책 제외)으로 거부당하면 원문·출처·규칙 코드·사유를 보류함에
    rejected(종결, 자동 재시도 없음)로 남긴다. hold=False(TopCV 계열)·이미 있는 공고 다시 수집·규칙 코드 없는 오류는 그대로다."""
    from source_fields import rule_code

    class RejectClient(HoldClient):
        def __init__(self, message):
            super().__init__()
            self.message = message

        def rpc(self, name, params):
            self.calls.append((name, params))
            raise RuntimeError(self.message)

    g._HOLDS_RETRIED = True
    g.PRECHECK = lambda j: {"findable": True, "reason": "google_company_place", "location": "KCN Quế Võ, Bắc Ninh"}
    job = {"employer_phone": TEST_PHONE, "title": "Công nhân may", "company": "CTY A", "location": "Bắc Ninh", "source": "facebook",
           "source_url": "https://example.invalid/p/9", "source_text": "ORIGINAL TEXT 9", "description": "[source:facebook] ORIGINAL TEXT 9"}
    # 1) 근거 규칙 거부(R5): 예외는 그대로 올라가고(수집기가 거부로 센다), 보류함에 rejected로 남는다
    c = RejectClient("job_rule_R5: company \"CTY A\" 가 source_text에 같은 글자로 없음")
    try:
        g.ingest_job(c, dict(job))
        raise AssertionError("거부는 예외로 올라가야 한다")
    except RuntimeError as exc:
        assert rule_code(exc) == "job_rule_R5", exc
    (row,) = c.rows.values()
    assert row["kind"] == g.HOLD_KIND and row["meta"]["status"] == "rejected", row["meta"]
    assert row["meta"]["reason"].startswith("job_rule_R5") and "CTY A" in row["meta"]["reason"], row["meta"]
    assert row["payload"]["source_text"] == "ORIGINAL TEXT 9" and row["payload"]["source"] == "facebook" and row["payload"]["source_url"] == job["source_url"], row["payload"]
    # 2) 자동 재시도 없음: 다시 확인(retry_held)은 rejected 줄을 고르지 않는다
    row["meta"]["next_at"] = "2000-01-01T00:00:00+00:00"
    calls_before = len(c.calls)
    out = g.retry_held(c)
    assert len(c.calls) == calls_before and row["meta"]["status"] == "rejected" and sum(out.values()) == 0, (out, row["meta"])
    # 3) 정책 제외도 같은 방식
    c = RejectClient("job_posting_policy_excluded: exclude:dedicated_debt_collection@2026-10-12-v3")
    try:
        g.ingest_job(c, dict(job))
        raise AssertionError
    except RuntimeError as exc:
        assert rule_code(exc) == "job_posting_policy_excluded"
    (row,) = c.rows.values()
    assert row["meta"]["status"] == "rejected" and "dedicated_debt_collection" in row["meta"]["reason"], row["meta"]
    # 4) 보류함 저장 실패 → 거부로 넘기지 않고 HoldStoreError(규칙 코드 없음) — 수집기가 그 글을 '처리 완료'로 표시하지 않는다
    class BrokenRejectClient(RejectClient):
        def table(self, name):
            t = super().table(name)
            def boom(*_a, **_k):
                raise RuntimeError("storage down")
            t.upsert = boom
            return t
    try:
        g.ingest_job(BrokenRejectClient("job_rule_R3: source_text(원문)가 비어 있음"), dict(job))
        raise AssertionError("보관 실패는 예외여야 한다")
    except g.HoldStoreError as exc:
        assert rule_code(exc) is None, exc
    # 5) hold=False(TopCV 계열)·이미 있는 공고 다시 수집·규칙 코드 없는 오류는 보류함에 넣지 않는다(예전 그대로)
    c = RejectClient("job_rule_R5: x")
    try:
        g.ingest_job(c, dict(job), hold=False)
    except RuntimeError:
        pass
    assert c.rows == {}, "hold=False는 보관하지 않는다"
    c = RejectClient("job_rule_R5: x")
    try:
        g.ingest_job(c, dict(job), job_id=5)
    except RuntimeError:
        pass
    assert c.rows == {}, "이미 있는 공고 다시 수집은 보관하지 않는다"
    c = RejectClient("503 upstream connect error")
    try:
        g.ingest_job(c, dict(job))
    except RuntimeError:
        pass
    assert c.rows == {}, "규칙 코드가 없는 오류(DB·네트워크)는 보관하지 않는다 — 수집기가 오류로 세고 다음 실행에서 다시 한다"
    # 6) 위치 못 찾음은 보류하지 않고 제외(Lee 2026-12-06 2단계 B6) — 같은 보류함 줄에 rejected + 제외 기록
    g.PRECHECK = lambda j: {"findable": False, "reason": "not_found"}
    c = RejectClient("never called")
    try:
        g.ingest_job(c, dict(job))
    except g.LocationNotFound:
        pass
    (row,) = c.rows.values()
    assert row["meta"]["status"] == "rejected" and row["meta"]["location_check"]["exclusion"] and c.calls == [], row["meta"]
    print("test_ingest_gateway: DB rule rejection kept as rejected passed")


def run_site_rows_kept_in_hold():
    """vieclam24h(Lee 2026-11-25): 위치를 못 찾은 새 공고는 수집기가 정한 근무지 줄과 함께 보류함에 보관되고(원문 유실 없음),
    같은 원문의 지점별 공고는 지점마다 다른 보류 줄이다. 다시 확인 때 보관된 근무지 줄로 입구에 간다."""
    g._HOLDS_RETRIED = True
    g.PRECHECK = lambda j: {"findable": False, "reason": "not_found"}
    row_a = {"raw_address": "35/5 Nguyễn Trung Trực, Phường Bến Thành", "normalized_address": "a"}
    job = {"employer_phone": TEST_PHONE, "title": "Kỹ thuật viên spa", "company": "Sol Group", "source": "vieclam24h",
           "source_url": "https://example.invalid/x.html", "source_text": "원문 그대로", "description": "[source:vieclam24h] x"}
    c = HoldClient()
    try:
        g.ingest_job(c, dict(job), work_location_rows=[row_a])
    except g.LocationNotFound:
        pass
    (held,) = c.rows.values()
    assert held["meta"]["status"] == "rejected" and c.calls == [], held["meta"]  # 못 찾음은 제외(2단계 B6) — 원문·근무지 줄은 그대로 남는다
    assert held["payload"]["work_locations"] == [row_a] and held["payload"]["source_text"] == "원문 그대로", held["payload"]
    c = HoldClient()
    for address in ("A street", "B street"):
        try:
            g.ingest_job(c, {**job, "location": address, "branch_location": address, "work_locations": [{"raw_address": address}]})
        except g.LocationNotFound:
            pass
    assert len(c.rows) == 2, "같은 원문의 지점별 공고는 지점마다 보류 줄"
    assert g._hold_name({"source_url": "u"}) == g._hold_name({"source_url": "u", "branch_location": ""}), "지점 없는 보류 줄 이름은 예전 그대로"
    print("test_ingest_gateway: site rows kept in hold passed")


def run_past_deadline_kept_not_registered():
    """#973(Lee 2026-11-25): 마감일이 분명히 지난 새 공고는 수집원 공통으로 등록하지 않고(위치 확인 전 — Google 한도를 쓰지 않음)
    원문을 보류함에 rejected(deadline_expired, 자동 재시도 없음)로 남긴다. 마감 당일·마감 없음·날짜 아닌 값은 그대로 진행, 기존 공고 다시 수집은 건드리지 않는다."""
    from source_fields import rule_code
    g._HOLDS_RETRIED = True
    asked = []
    g.PRECHECK = lambda j: asked.append(j) or {"findable": False, "reason": "not_found"}
    job = {"employer_phone": TEST_PHONE, "title": "Công nhân", "company": "CTY B", "location": "Bắc Ninh", "source": "vieclam24h",
           "source_url": "https://example.invalid/d/1", "source_text": "ORIGINAL 1", "description": "[source:vieclam24h] ORIGINAL 1"}
    from job_criteria import today_vn
    today = today_vn()
    from datetime import date as _d, timedelta as _t
    past = (_d.fromisoformat(today) - _t(days=1)).isoformat()
    c = HoldClient()
    try:
        g.ingest_job(c, {**job, "application_deadline": past}, work_location_rows=[{"raw_address": "A"}])
        raise AssertionError("마감 지난 새 공고는 등록되지 않아야 한다")
    except g.DeadlinePassed as exc:
        assert rule_code(exc) == "deadline_expired", exc
    (row,) = c.rows.values()
    assert row["meta"]["status"] == "rejected" and row["meta"]["reason"] == f"deadline_expired: {past}", row["meta"]
    assert row["payload"]["source_text"] == "ORIGINAL 1" and row["payload"]["work_locations"] == [{"raw_address": "A"}], row["payload"]
    assert asked == [] and c.calls == [], "위치 확인·입구를 부르지 않는다"
    row["meta"]["next_at"] = "2000-01-01T00:00:00+00:00"
    assert sum(g.retry_held(c).values()) == 0 and row["meta"]["status"] == "rejected", "자동 재시도 없음"
    # 마감 당일·마감 없음·날짜 모양이 아닌 값은 거르지 않는다(위치 확인까지 감 — 여기서는 못 찾음으로 끝남)
    for value in (today, None, "", "Thỏa thuận"):
        c = HoldClient()
        try:
            g.ingest_job(c, {**job, "application_deadline": value})
        except g.DeadlinePassed:
            raise AssertionError(f"{value!r}는 마감 지남이 아니다")
        except g.LocationNotFound:
            pass
    assert len(asked) == 4, asked
    # 기존 공고 다시 수집(job_id)은 이 판정을 거치지 않는다(갱신 여부는 수집기 쪽 판단)
    c = HoldClient()
    g.ingest_job(c, {**job, "application_deadline": past}, job_id=7)
    assert c.rows == {} and c.calls and c.calls[0][0] == "ingest_job", c.calls
    print("test_ingest_gateway: past deadline kept, not registered passed")


def run_trace_line():
    """위치 근거 한 줄(#1086 운영 실증, Lee 2026-11-27): 근거 종류와 외부 호출 시도 횟수만 — 주소·회사·키는 담지 않는다."""
    v = {"findable": True, "location": "Số 1 Lô A, KCN X", "company": "Công ty ABC",
         "trace": {"source": "site_memory", "external_attempts": {"vietmap": 0, "goong": 0, "google": 0}}}
    line = g.trace_line(v)
    assert line == "📍 위치 확인 근거: site_memory — 외부 호출 시도 VietMap 0·Goong 0·Google 0", line
    assert "KCN" not in line and "ABC" not in line, "주소·회사는 로그에 남기지 않는다"
    assert "Google 2" in g.trace_line({"trace": {"source": "google", "external_attempts": {"google": 2}}})
    assert g.trace_line({"findable": True}) == "" and g.trace_line({"trace": {"source": ""}}) == "" and g.trace_line({"trace": "x"}) == "", "trace 없으면 빈 글자(옛 서버 응답 호환)"
    # 못 찾은 이유 코드(단계:이유 꼴만) — 주소·회사 같은 글자는 출력하지 않는다
    why = g.trace_line({"trace": {"source": "none", "external_attempts": {}, "reasons": ["google:not_configured", "Số 1 KCN X", "vietmap:no_verified_match"]}})
    assert why == "📍 위치 확인 근거: none — 외부 호출 시도 VietMap 0·Goong 0·Google 0 — 사유 google:not_configured,vietmap:no_verified_match", why
    assert g.trace_line(None) == ""  # type: ignore[arg-type]
    print("trace line: 근거·외부 호출 시도만, 주소·회사 없음, 옛 응답 호환 통과")


def run_retry_only_one():
    """Lee 2026-11-29 단건 승인: only(회사 이름 정확히 일치)면 다시 볼 때가 된 그 한 줄만 같은 경로로 처리하고 다른 줄은 그대로(상태·확인 횟수 불변)."""
    import copy
    g._HOLDS_RETRIED = False
    c = HoldClient()
    def seed(name, company, url):
        c.rows[name] = {"name": name, "payload": {"employer_phone": TEST_PHONE, "title": "t", "company": company, "location": "Bắc Ninh", "source": "facebook", "source_url": url, "source_text": "Tuyển"},
                        "meta": {"status": "unfound", "reason": "not_found", "attempts": 1, "checks": 1, "next_at": "2000-01-01T00:00:00+00:00"}}
    seed("a", "SIÊU THỊ ĐIỆN MÁY MEDIAMART", "https://example.invalid/a")
    seed("b", "Cty B", "https://example.invalid/b")
    seed("c", "Cty C", "https://example.invalid/c")
    other_before = copy.deepcopy({k: c.rows[k] for k in ("b", "c")})
    asked = []
    g.PRECHECK = lambda j: (asked.append(j["company"]), {"findable": True, "location": "KCN Quế Võ, Bắc Ninh"})[1]
    out = g.retry_held(c, only="  siêu thị điện máy mediamart ")
    assert out["registered"] == 1 and asked == ["SIÊU THỊ ĐIỆN MÁY MEDIAMART"], (out, asked)
    assert c.rows["a"]["meta"]["status"] == "registered" and {k: c.rows[k] for k in ("b", "c")} == other_before, "다른 줄은 바뀌지 않음"
    # 같은 회사 이름 줄이 2개거나 0개면 아무것도 하지 않는다
    seed("d", "Cty B", "https://example.invalid/d")
    calls = len(c.calls)
    asked.clear()
    for who in ("cty b", "없는 회사"):
        assert g.retry_held(c, only=who) == {"registered": 0, "unfound": 0, "rejected": 0, "held": 0, "expired": 0, "review": 0} and not asked and len(c.calls) == calls, who
    print("retry_held only: 지정한 1줄만 처리, 나머지·모호한 지정은 그대로 통과")


def run_retry_only_matches_real_company_name():
    """Lee 2026-12-09: 보류 줄의 회사 칸이 옛 규칙이 잘못 읽은 이름이어도, 로그·원문의 실제 회사 이름(성조·대소문자·띄어쓰기만 다름)으로 그 한 줄을 찾는다.
    회사 칸이 같은 줄이 있으면 그 줄이 먼저, 여러 줄이면 아무것도 하지 않는 기존 규칙은 그대로."""
    g._HOLDS_RETRIED = False
    c = HoldClient()
    def seed(name, company, title, text):
        c.rows[name] = {"name": name, "payload": {"employer_phone": TEST_PHONE, "title": title, "company": company, "location": "Hà Nội", "source": "facebook", "source_url": f"https://example.invalid/{name}", "source_text": text},
                        "meta": {"status": "unfound", "reason": "not_found", "attempts": 1, "checks": 1, "next_at": "2000-01-01T00:00:00+00:00"}}
    seed("h", "Tuyển nhân viên phục vụ", "Tuyển dụng nhân viên", "Nhà hàng HAIDILAO tuyển phục vụ tại Hà Nội")
    seed("j", "Cty khác", "Tuyển bốc xếp", "Công ty JANGWON VINA tuyển công nhân")
    asked = []
    g.PRECHECK = lambda j: (asked.append(j["title"]), {"findable": True, "location": "Cầu Giấy, Hà Nội"})[1]
    out = g.retry_held(c, only="Haidilao")
    assert out["registered"] == 1 and asked == ["Tuyển dụng nhân viên"] and c.rows["j"]["meta"]["status"] == "unfound", (out, asked)
    # 같은 이름이 원문에 두 줄 이상이면 모호 → 아무것도 하지 않는다
    seed("k", "Cty khác 2", "Tuyển phục vụ", "Haidilao Hà Đông tuyển")
    seed("m", "Cty khác 3", "Tuyển phục vụ 2", "HAIDILAO Cầu Giấy tuyển")
    asked.clear()
    assert g.retry_held(c, only="haidilao") == {"registered": 0, "unfound": 0, "rejected": 0, "held": 0, "expired": 0, "review": 0} and not asked
    # 성조·đ가 달라도 같은 이름
    assert [r["name"] for r in g._select_hold_only([c.rows["j"]], "JANGWON vina")] == ["j"]
    assert [r["name"] for r in g._select_hold_only([{"name": "x", "payload": {"company": "Cơm Thố Hà Nội"}}], "com tho ha noi")] == ["x"]
    print("retry_held only: 보류 줄 회사 칸과 실제 이름이 달라도 제목·원문으로 한 줄을 찾음, 모호하면 처리 안 함")


def run_retry_only_ignores_due_time():
    """Lee 2026-11-30 Foster 단건 승인: 회사를 지정한 단건 실행은 '다음 확인 날짜'가 아직 안 됐어도 그 한 줄을 처리한다(7일 일정은 자동 재확인용).
    자동 재확인(only 없음)은 예전처럼 다시 볼 때가 된 줄만 본다."""
    g._HOLDS_RETRIED = False
    c = HoldClient()
    c.rows["f"] = {"name": "f", "payload": {"employer_phone": TEST_PHONE, "title": "t", "company": "Cty Foster", "location": "Bắc Ninh", "source": "facebook", "source_url": "https://example.invalid/f", "source_text": "Tuyển"},
                   "meta": {"status": "unfound", "reason": "not_found", "attempts": 0, "checks": 0, "next_at": "2999-01-01T00:00:00+00:00"}}
    g.PRECHECK = lambda j: {"findable": True, "location": "KCN Quế Võ, Bắc Ninh"}
    assert g.retry_held(c)["registered"] == 0 and c.rows["f"]["meta"]["status"] == "unfound", "자동 재확인은 아직 때가 안 된 줄을 건드리지 않음"
    out = g.retry_held(c, only="cty foster")
    assert out["registered"] == 1 and c.rows["f"]["meta"]["status"] == "registered", (out, c.rows["f"]["meta"])
    print("retry_held only: 다음 확인 날짜가 안 됐어도 지정한 한 줄은 처리, 자동 재확인은 그대로")


def run_branch_failure_isolated():
    """한 지점 등록이 예외로 실패해도 나머지 지점은 계속 등록하고(지점별 격리), 실패한 지점은 지점별 보류 줄로 남겨 다음 보류함 다시 확인이 등록한다."""
    class FlakyHold(HoldClient):
        healed = False

        def rpc(self, name, params):
            if params["p"].get("location") == "B" and not self.healed:
                raise RuntimeError("db 5xx")
            return super().rpc(name, params)

    saved, saved_pre = g.store_facebook_images, g.PRECHECK
    g.store_facebook_images = lambda client, job: None
    job = {"employer_phone": TEST_PHONE, "title": "t", "company": "c", "location": "A", "source": "facebook", "source_url": "https://example.invalid/p/1", "source_text": "Tuyển"}
    try:
        c = FlakyHold()
        first = g.ingest_branches(c, dict(job), ["A", "B", "C"])
        assert first > 0 and [p["p"]["location"] for _, p in c.calls] == ["A", "C"], "B 실패 뒤에도 C 등록"
        held = list(c.rows.values())
        assert len(held) == 1 and held[0]["meta"]["status"] == "held" and held[0]["meta"]["reason"].startswith("branch_register_failed"), held
        assert held[0]["payload"]["branch_location"] == "B" and held[0]["name"] == g._hold_name({**job, "branch_location": "B"}), "실패한 지점만 지점별 보류 줄"
        # 다음 수집 실행: 보류함 다시 확인이 실패했던 지점을 같은 입구로 등록한다(글은 이미 본 글로 기록돼 다시 읽히지 않는다)
        c.healed = True
        g._HOLDS_RETRIED = False
        g.PRECHECK = lambda j: {"findable": True, "location": j.get("location")}
        out = g.retry_held(c)
        assert out["registered"] == 1 and [p["p"]["location"] for _, p in c.calls][-1] == "B" and held[0]["meta"]["status"] == "registered", (out, held[0]["meta"])
        c2 = FlakyHold()
        assert g.ingest_branches(c2, dict(job), ["B", "C"]) > 0, "첫 지점이 실패해도 다음 지점 번호"
        assert len(c2.rows) == 1
        c3 = FlakyHold()
        try:
            g.ingest_branches(c3, dict(job), ["B"])
            raise AssertionError("전부 실패하면 예외")
        except RuntimeError:
            assert not c3.rows, "전부 실패는 보류로 돌리지 않고 호출자가 오류로 기록(본 글로 표시 안 함)"
    finally:
        g.store_facebook_images, g.PRECHECK = saved, saved_pre
    print("ingest_branches: 지점 실패 격리 + 실패 지점 보류함 재등록")


def run_company_unconfirmed_not_terminal():
    """정책 복구(Lee 2026-11-29 전수 대조): 회사 이름 미확정 보류는 위치 못 찾음처럼 2번 만에 종결(rejected)하지 않고 기간(UNFOUND_MAX_DAYS)까지 보류로 둔다."""
    g._HOLDS_RETRIED = False
    c = HoldClient()
    c.rows["m"] = {"name": "m", "payload": {"employer_phone": TEST_PHONE, "title": "t", "company": "Cty M", "location": "Bắc Ninh", "source": "facebook", "source_url": "https://example.invalid/m", "source_text": "Tuyển"},
                   "meta": {"status": "unfound", "reason": "company_unconfirmed", "attempts": 2, "checks": 1, "held_at": g._now(), "next_at": "2000-01-01T00:00:00+00:00"}}
    def still(j):
        raise g.LocationNotFound("location_precheck_failed: company_unconfirmed (회사: Cty M, disagree)")
    orig = g._ingest_new
    g._ingest_new = lambda client, payload, *a, **k: still(payload)
    try:
        for _ in range(3):  # 확인 횟수가 한도(2)를 넘어도 종결하지 않는다
            c.rows["m"]["meta"]["next_at"] = "2000-01-01T00:00:00+00:00"
            g._HOLDS_RETRIED = False
            g.retry_held(c)
            assert c.rows["m"]["meta"]["status"] == "unfound" and c.rows["m"]["meta"]["reason"] == "company_unconfirmed", c.rows["m"]["meta"]
        # 위치 못 찾음은 예전처럼 한도 뒤 종결
        c.rows["m"]["meta"].update({"reason": "not_found", "checks": 1, "next_at": "2000-01-01T00:00:00+00:00"})
        g._ingest_new = lambda client, payload, *a, **k: (_ for _ in ()).throw(g.LocationNotFound("location_precheck_failed: not_found"))
        g.retry_held(c)
        assert c.rows["m"]["meta"]["status"] == "rejected", c.rows["m"]["meta"]
    finally:
        g._ingest_new = orig
    print("company_unconfirmed 보류: 한도로 종결하지 않음, 위치 못 찾음은 기존대로 통과")


def run_decisions_1130():
    """대표 결정 2026-11-30 반영 시험: ① 소개소(도급사) 공고도 AI가 읽는다(소개소가 올렸으면 소개소 이름 — 소개소 판정·표시는 서버가 원문으로 그대로, 2026-12-07 변경) ② 종결된 company_unconfirmed 줄 복구는 숨김 등록 ③ 최초 미확정 판정은 횟수에서 제외."""
    # ① 소개소 공고: AI가 소개소 이름을 읽으면 그 이름이 회사 칸으로 간다
    g.READ_COMPANY = lambda text: {"name": "CTY NHÂN LỰC A", "reason": "ok"}
    job = {"description": "[source:facebook] x", "source_text": "CTY NHÂN LỰC A tuyển cho nhà máy B"}
    g.ai_company(job)
    assert job["company"] == "CTY NHÂN LỰC A" and job["_company_from_text"] is False, job
    g.READ_COMPANY = AI_NAME

    # ② 종결된 company_unconfirmed 줄은 한 번 다시 평가되고, 등록돼도 비활성·숨김(자동 공개 안 함). 다른 종결 사유·다른 줄은 건드리지 않음
    class RecoverClient(HoldClient):
        def __init__(self):
            super().__init__()
            self.updates = []
            self.hidden_ids = []

        def table(self, name):
            if name == "local_jobs":
                outer = self

                class L:
                    def update(self, data):
                        self.data = data
                        return self

                    def eq(self, k, v):
                        outer.hidden_ids.append((v, self.data))
                        return self

                    def execute(self):
                        return type("R", (), {"data": []})()
                return L()
            return super().table(name)

        def rpc(self, name, params):  # 판정 칸 쓰기 입구(#1171 B단계): 등록 뒤 숨김은 job_judgment_write로
            if name == "job_judgment_write":
                self.hidden_ids.append((params["p_job"], params["p"]))
                return type("Q", (), {"execute": lambda _s: type("R", (), {"data": 1})()})()
            return super().rpc(name, params)

    g._HOLDS_RETRIED = False
    c = RecoverClient()
    base = {"employer_phone": TEST_PHONE, "title": "t", "location": "Bắc Ninh", "source": "facebook", "source_text": "Tuyển"}
    c.rows["m"] = {"name": "m", "payload": {**base, "company": "SIÊU THỊ M", "source_url": "https://example.invalid/m"},
                   "meta": {"status": "rejected", "reason": "company_unconfirmed", "attempts": 3, "checks": 2, "next_at": "2000-01-01T00:00:00+00:00"}}
    c.rows["x"] = {"name": "x", "payload": {**base, "company": "CTY X", "source_url": "https://example.invalid/x"},
                   "meta": {"status": "rejected", "reason": "not_found", "attempts": 3, "checks": 2, "next_at": "2000-01-01T00:00:00+00:00"}}
    asked = []
    saved_pre = g.PRECHECK
    g.PRECHECK = lambda j: (asked.append(j["company"]), {"findable": True, "location": "KCN Quế Võ, Bắc Ninh"})[1]
    try:
        out = g.retry_held(c, only="siêu thị m")
        assert out["registered"] == 1 and asked == ["SIÊU THỊ M"], (out, asked)
        assert c.rows["m"]["meta"]["recoveries"] == 1
        m = c.rows["m"]["meta"]
        assert m["status"] == "registered" and m["hidden_registered"] is True and m["recovered_at"], m
        job_id = m["job_id"]
        assert (job_id, {"admin_hidden": True, "active": False}) in c.hidden_ids, "등록 뒤 숨김"
        assert c.calls[-1][1]["p"]["active"] is False, "숨김 전에도 비활성으로 등록"
        assert c.rows["x"]["meta"]["status"] == "rejected" and c.rows["x"]["meta"]["checks"] == 2, "다른 종결 줄은 그대로"
        before_calls = len(c.calls)
        g._HOLDS_RETRIED = False
        g.retry_held(c)
        assert len(c.calls) == before_calls, "복구한 줄·다른 종결 줄은 다시 보지 않음"
        # 일반 실행(회사 지정 없음)은 종결·만료된 줄을 복구하지 않는다 — 복구는 회사를 지정한 한 줄 실행에서만
        c.rows["e"] = {"name": "e", "payload": {**base, "company": "SIÊU THỊ E", "source_url": "https://example.invalid/e"},
                       "meta": {"status": "expired", "reason": "company_unconfirmed", "attempts": 4, "checks": 1, "held_at": (__import__("datetime").datetime.now(__import__("datetime").timezone.utc) - __import__("datetime").timedelta(days=20)).isoformat(), "next_at": "2000-01-01T00:00:00+00:00"}}
        g._HOLDS_RETRIED = False
        g.retry_held(c)
        assert c.rows["e"]["meta"]["status"] == "expired" and len(c.calls) == before_calls, "일반 실행은 만료된 줄을 건드리지 않음"
        # 14일이 지난 줄도 복구 때는 30일 기준(만료 규칙 실수로 복구가 만료로 끝나지 않게) — 지정 실행에서만 복구
        g._HOLDS_RETRIED = False
        out = g.retry_held(c, only="siêu thị e")
        assert out["registered"] == 1 and c.rows["e"]["meta"]["status"] == "registered" and c.rows["e"]["meta"]["recoveries"] == 1 and c.rows["e"]["meta"]["hidden_registered"] is True, (out, c.rows["e"]["meta"])
    finally:
        g.PRECHECK = saved_pre

    # ③ (Lee 2026-12-06 2단계 B6이 11-30 '이후 재확인 2번'을 대체) held에서 다시 확인해 '못 찾음'이면 바로 제외 — 다시 보류하지 않고, 끝난 줄은 다시 보지 않는다
    g._HOLDS_RETRIED = False
    c3 = HoldClient()
    c3.rows["h"] = {"name": "h", "payload": {**base, "company": "CTY H", "source_url": "https://example.invalid/h"},
                    "meta": {"status": "held", "reason": "google_quota", "attempts": 0, "checks": 0, "next_at": "2000-01-01T00:00:00+00:00"}}
    saved_pre = g.PRECHECK
    g.PRECHECK = lambda j: {"findable": False, "reason": "not_found"}
    try:
        seen = []
        for _ in range(4):
            c3.rows["h"]["meta"]["next_at"] = "2000-01-01T00:00:00+00:00"
            g._HOLDS_RETRIED = False
            g.retry_held(c3)
            seen.append((c3.rows["h"]["meta"]["status"], c3.rows["h"]["meta"]["checks"]))
        assert seen == [("rejected", 0)] * 4 and c3.rows["h"]["meta"]["attempts"] == 1, (seen, c3.rows["h"]["meta"])
    finally:
        g.PRECHECK = saved_pre
    print("2026-11-30 결정: 소개소 AI 확인 제외·종결 줄 숨김 복구·최초 판정 횟수 제외 통과")


def run_label_tail_cleaned_for_held_rows():
    """2026-11-30 Foster Electric 운영 입력: 근무지 줄 raw_address 끝에 다른 모집지역 꼬리(Lạng Sơn cũ)가 남아 서버 원래 성 판정이 실패했다.
    #1389 C: 꼬리는 서버 주소 읽기 한 곳(addressReader.readSiteAddresses)이 떼고, 수집기는 원문 줄을 보낸 뒤 응답 addresses를 근무지 줄에 쓴다(파이썬 꼬리 규칙 없음).
    보류함에 보관하는 원문 줄은 바뀌지 않는다. 읽은 값이 원문 줄의 앞부분이 아니면(엉뚱한 응답) 쓰지 않는다."""
    core = "Số 1, đường 11, Khu đô thị & Dịch vụ VSIP Bắc Ninh, phường Từ Sơn, tỉnh Bắc Ninh"
    tailed = core + ", Xã Ba Sơn (Huyện Cao Lộc, Lạng Sơn cũ)"
    rows = [{"raw_address": tailed, "normalized_address": tailed.lower(), "matched_recruitment_regions": ["Bắc Ninh", "Lạng Sơn"]}]
    job = {"work_locations": rows}
    assert g.precheck_input(job)["addresses"] == [tailed], "the collector sends the original row text"
    assert g.precheck_input(job)["label_merged"] == [True], "a merged row (2+ recruitment regions) is marked for the server reader"
    # 2026-12-02 실제 수집분: 같은 앞부분 + 서로 다른 동 라벨이 붙은 따로 된 근무지 줄(모집지역 하나씩)은 표시하지 않는다 — 서버가 동 이름을 그대로 둔다
    apart = {"work_locations": [{"raw_address": f"Cửa hàng xe máy, xe điện trong toàn tỉnh, {w}", "matched_recruitment_regions": ["Bắc Giang"]}
                                for w in ("Phường Việt Yên (Huyện Việt Yên, Bắc Giang cũ)", "Xã Lạng Giang (Huyện Lạng Giang, Bắc Giang cũ)")]}
    assert g.precheck_input(apart)["label_merged"] == [False, False], g.precheck_input(apart)
    out = g.with_read_addresses(rows, [core])
    assert out[0]["raw_address"] == core and out[0]["normalized_address"] == core.lower() and out[0]["matched_recruitment_regions"], out
    assert rows[0]["raw_address"] == tailed, "the held original rows are not mutated"
    assert g.with_read_addresses(rows, ["Số 9, đường khác, Hà Nội"])[0]["raw_address"] == tailed, "a read value that is not the row prefix is ignored"
    assert g.with_read_addresses(rows, None) is rows and g.with_read_addresses(None, [core]) is None
    single = "45 Trần Mai Ninh, Phường Tân Bình (Quận Tân Bình, Hà Nội cũ)"
    assert g.with_read_addresses([{"raw_address": single}], [single])[0]["raw_address"] == single, "a single address keeps its real old-district name"
    # 위치 확인 응답의 addresses가 새 공고 근무지 줄에 쓰인다(require_location)
    old = g.PRECHECK
    g.PRECHECK = lambda j: {"findable": True, "kind": "exact", "location": "", "company": "Foster", "addresses": [core]}
    try:
        held_copy = {"company": "Foster", "work_locations": rows}
        live = {**held_copy}
        g.require_location(live)
        assert live["work_locations"][0]["raw_address"] == core and held_copy["work_locations"][0]["raw_address"] == tailed, live
    finally:
        g.PRECHECK = old
    print("ingest_gateway: 근무지 줄 주소는 서버가 읽은 값으로(보류함 원문 줄은 그대로)")

def run_ingest_outcomes_keep_source():
    """원본 보존(Lee 2026-12-05): 등록 입구 결과별로 원문이 어딘가에 남는지. 정상 등록은 DB 원문 기록(job_ingest_raw, 같은 트랜잭션),
    보류·규칙 거부는 보류함, 그 밖에 예외로 끝나 DB가 원문 기록까지 되돌리는 경우(입력 확인 실패·규칙이 건너뜀·처리 오류·보류 안 하는 위치 단계 거부·
    hold=False·숨김 검증 저장·다시 수집 실패)는 crawl-source에 보관. 이미 다른 곳에 남은 원본은 다시 보관하지 않는다(중복 없음)."""
    class Gate(HoldClient):
        def __init__(self, message=None):
            super().__init__()
            self.message = message

        def rpc(self, name, params):
            self.calls.append((name, params))
            if self.message:
                raise RuntimeError(self.message)
            return type("Q", (), {"execute": lambda _s: type("R", (), {"data": 501})()})()

    g._HOLDS_RETRIED = True
    found = {"findable": True, "reason": "google_company_place", "location": "KCN Quế Võ, Bắc Ninh"}
    base = {"employer_phone": TEST_PHONE, "title": "Công nhân", "company": "CTY B", "location": "Bắc Ninh", "source": "facebook",
            "source_url": "https://example.invalid/p/31", "source_text": "ORIGINAL 31"}

    def call(client, job, **kw):
        try:
            return g.ingest_job(client, dict(job), **kw)
        except Exception as exc:  # noqa: BLE001
            return exc

    def outcome(client):
        (row,) = client.sources.values()
        assert row["payload"]["source_text"] == "ORIGINAL 31" and row["payload"]["source_url"] == base["source_url"], row["payload"]
        return row["meta"]["history"][-1]["outcome"], row["meta"]["history"][-1].get("reason", "")

    g.PRECHECK = lambda j: found
    c = Gate()
    assert call(c, base) == 501 and not c.sources and not c.rows  # 정상 등록: 원문은 DB 원문 기록(입구 트랜잭션)
    c = Gate("job_rule_R5: company 없음")
    assert isinstance(call(c, base), RuntimeError) and not c.sources and list(c.rows.values())[0]["meta"]["status"] == "rejected"  # 정책 거부: 보류함
    g.PRECHECK = lambda j: {"findable": False, "reason": "not_found"}
    c = Gate()
    assert isinstance(call(c, base), g.LocationNotFound) and not c.sources and list(c.rows.values())[0]["meta"]["status"] == "rejected"  # 위치 못 찾음: 보류함 줄에 제외(2단계 B6)
    g.PRECHECK = lambda j: found
    c = Gate("ingest: source_text(원문) 필요")  # 유효성 검증 실패(규칙 코드 없음) — DB가 원문 기록까지 되돌림
    assert isinstance(call(c, base), RuntimeError) and not c.rows and outcome(c) == ("error", "RuntimeError: ingest: source_text(원문) 필요")
    c = Gate("ingest: 공고가 저장되지 않음(규칙이 건너뜀)")
    assert isinstance(call(c, base), RuntimeError) and outcome(c)[0] == "error"
    c = Gate("connection reset")  # 처리 오류
    assert isinstance(call(c, base), RuntimeError) and outcome(c)[0] == "error"
    c = Gate("job_rule_R5: company 없음")  # hold=False 수집기의 정책 거부
    assert isinstance(call(c, base, hold=False), RuntimeError) and not c.rows and outcome(c) == ("rejected", "job_rule_R5")
    c = Gate("job_rule_R5: company 없음")  # 숨김 검증 저장은 보류함에 넣지 않음 → 원본 보관
    assert isinstance(call(c, {**base, "admin_hidden": True}), RuntimeError) and not c.rows and outcome(c)[0] == "not_held_hidden"
    g.PRECHECK = lambda j: {"findable": False, "reason": "no_company"}  # 보류하지 않는 위치 단계 거부
    c = Gate()
    assert isinstance(call(c, base), g.LocationNotFound) and not c.rows and outcome(c)[0] == "rejected"
    c = Gate("ingest: 다시 수집 대상 공고 7 없음")  # 다시 수집 실패 — 바뀐 원문도 되돌려지므로 보관
    assert isinstance(call(c, base, job_id=7, update_fields=["title"]), RuntimeError) and outcome(c)[0] == "refresh_failed"

    class NoStore(Gate):  # 보관까지 실패하면 규칙 코드 없는 SourceStoreError — 수집기가 '처리 완료'로 표시하지 않음
        def table(self, name):
            raise RuntimeError("db down")
    g.PRECHECK = lambda j: found
    exc = call(NoStore("connection reset"), base)
    assert isinstance(exc, g.SourceStoreError) and g.rule_code(exc) is None, exc
    print("원본 보존: 등록·보류·유효성 실패·정책 거부·처리 오류·다시 수집 실패 모두 원문이 남음(중복 없음) 통과")



def run_core_precheck_gate():
    """크롤링 공통 규정(Lee 2026-12-05 #872 댓글 7438323406): 신규·정기·시험 모든 수집 경로의 새 공고는 등록 입구(ingest_job) 하나에서
    핵심 정보 사전 검사(job_criteria.core_hold_reason — 마감 → 연락처)를 먼저 받고, 걸리면 위치 확인(Google·회사 이름 AI·포스터 판독)·등록으로 넘어가지 않는다.
    연락처 없음은 부적합이 아니라 공개 불가 — 보류함(review)에 원문 보관(CLAUDE.md 공고 수집 소스 규칙 1). 검증 저장(숨김)도 예외 없음."""
    import re
    from pathlib import Path
    from source_fields import rule_code
    saved_pre = g.PRECHECK
    asked = []
    g.PRECHECK = lambda job: (asked.append(job.get("title")), {"findable": True, "reason": "test", "location": "KCN Quế Võ, Bắc Ninh"})[1]
    g._HOLDS_RETRIED = True
    base = {"title": "Công nhân", "company": "CTY B", "location": "Bắc Ninh", "source": "vieclam24h",
            "source_url": "https://example.invalid/core/1", "source_text": "Tuyển công nhân, liên hệ phòng nhân sự", "description": "[source:vieclam24h] Tuyển"}
    try:
        # ① 연락처 없음 → 보류함 review(no_contact), 위치 확인·입구 호출 없음, 규칙 코드 no_contact
        c = HoldClient()
        try:
            g.ingest_job(c, dict(base))
            raise AssertionError("연락처 없는 새 공고가 등록됨")
        except g.NoContact as exc:
            assert rule_code(exc) == "no_contact", exc
        assert asked == [] and c.calls == [], (asked, c.calls)
        (row,) = c.rows.values()
        assert row["meta"]["status"] == "review" and row["meta"]["reason"] == "no_contact" and row["payload"]["source_text"] == base["source_text"], row
        # ② 검증 저장(숨김)도 같은 보류함(시험 예외 없음) — 숨김 표시는 보류 줄에 남기지 않는다
        c = HoldClient()
        try:
            g.ingest_job(c, {**base, "admin_hidden": True, "active": False})
            raise AssertionError("숨김 검증 저장이 연락처 없이 등록됨")
        except g.NoContact:
            pass
        (row,) = c.rows.values()
        assert row["meta"]["reason"] == "no_contact" and "admin_hidden" not in row["payload"] and c.calls == [] and asked == [], row
        # ③ hold=False(보관하지 않는 호출)는 원본만 crawl-source에 남긴다
        c = HoldClient()
        try:
            g.ingest_job(c, dict(base), hold=False)
        except g.NoContact:
            pass
        assert c.rows == {} and len(c.sources) == 1 and asked == [] and c.calls == [], (c.rows, c.sources)
        # ④ 순서: 마감 지남이 먼저(rejected), 연락처는 그 뒤
        c = HoldClient()
        try:
            g.ingest_job(c, {**base, "application_deadline": "2020-01-01"})
        except g.DeadlinePassed:
            pass
        (row,) = c.rows.values()
        assert row["meta"]["status"] == "rejected" and row["meta"]["reason"].startswith("deadline_expired") and asked == [], row
        # ⑤ 연락처 인정 기준(전화·Zalo 8자리 이상 또는 원문 이메일)이면 다음 단계(위치 확인 → 입구)로
        for extra in ({"employer_phone": "0912 345 678"}, {"contact_zalo": "0912345678"}, {"zalo": "0912345678"},
                      {"source_text": base["source_text"] + " email: hr@example.com"}):
            c = HoldClient()
            asked.clear()
            assert g.ingest_job(c, {**base, **extra}) > 0 and asked == ["Công nhân"] and [n for n, _ in c.calls] == ["ingest_job"], extra
        c = HoldClient()
        asked.clear()
        try:
            g.ingest_job(c, {**base, "employer_phone": "1234567"})  # 7자리 — 공개 기준 미달
        except g.NoContact:
            pass
        assert asked == [] and c.calls == [], "7자리는 연락처 아님"
        # ⑥ 보류함 다시 확인도 같은 기준: 연락처 없는 held 줄은 위치 확인·등록 없이 review(no_contact)로
        c = HoldClient()
        c.rows["n"] = {"name": "n", "payload": dict(base), "meta": {"status": "held", "reason": "google_quota", "held_at": g._now(), "attempts": 0, "next_at": g._now()}}
        g._HOLDS_RETRIED = False
        asked.clear()
        out = g.retry_held(c)
        assert out["review"] == 1 and out["registered"] == 0 and asked == [] and c.calls == [], (out, asked)
        assert c.rows["n"]["meta"]["status"] == "review" and c.rows["n"]["meta"]["reason"] == "no_contact", c.rows["n"]["meta"]
        # ⑦ 기계 강제(모든 수집 경로): 새 공고 등록은 ingest_gateway.ingest_job 한 곳만 DB 입구를 부르고,
        #    수집기는 연락처 판정을 공통 함수(job_criteria.has_contact·core_hold_reason)로만 한다 — 수집기별 따로 쓴 연락처 식이 다시 생기면 실패.
        here = Path(__file__).resolve().parent
        collectors = sorted(p for p in here.glob("*.py") if not p.name.startswith("test_"))
        direct = [p.name for p in collectors if re.search(r"""rpc\(\s*["']ingest_job["']""", p.read_text("utf-8")) and p.name != "ingest_gateway.py"]
        assert direct == [], f"등록 입구를 직접 부르는 수집 경로(핵심 정보 사전 검사 우회): {direct}"
        inline = [p.name for p in collectors if p.name not in ("job_criteria.py", "job_quality.py", "seen_state_check.py")
                  and re.search(r"\bhas_(?:enough|email)_contact\(", p.read_text("utf-8"))]
        assert inline == [], f"공통 연락처 기준(job_criteria.has_contact) 대신 따로 쓴 연락처 판정: {inline}"
        # vieclam24h·VietnamWorks 상세 처리: 핵심 정보 사전 검사가 근무지 좌표 조회(외부 지도 API)보다 먼저
        topcv = (here / "crawl_topcv.py").read_text("utf-8")
        for fn in ("def build_job_record(", "def build_vietnamworks_job_record("):
            body = topcv[topcv.index(fn):]
            body = body[:body.index("\ndef ", 1)]
            assert "core_hold_reason(" in body and body.index("core_hold_reason(") < body.index("resolve_work_locations("), fn
        # 수집원 공통 단건 등록(payload_save): 연락처 판정이 분류보다 먼저
        ps = (here / "payload_save.py").read_text("utf-8")
        prep = ps[ps.index("def prepare("):]
        assert prep.index("has_contact(") < prep.index("classify("), "payload_save.prepare: 연락처 먼저"
    finally:
        g.PRECHECK = saved_pre
        g._HOLDS_RETRIED = True
    print("핵심 정보 사전 검사: 연락처 없음·마감 지남은 위치 확인·등록 전 보류(검증 저장 포함), 보류함 재확인도 같은 기준, 모든 수집 경로가 같은 입구·같은 판정 통과")


def run_existing_before_contact():
    """기존 DB 중복 검사가 핵심 정보(마감·연락처) 검사보다 먼저(Lee 2026-12-05) — 등록 입구 known_job 한 곳, 모든 수집 경로 공통.
    같은 공고 = 같은 원본 글 + 같은 지점(「지점별 독립 공고」): 같은 글의 다른 지점은 새 공고. 기존 공고 조회는 실행 안에서 수집원마다 한 번."""
    from source_fields import rule_code
    import payload_save
    old = {"id": 501, "title": "Công nhân", "company": "CTY B", "location": "KCN Quế Võ, Bắc Ninh",
           "source_url": "https://site.invalid/tin/1", "description": "Tuyển", "occupation_code": "93"}

    class DupClient(HoldClient):
        def __init__(self, rows):
            super().__init__()
            self.job_rows, self.lookups = rows, []

        def table(self, name):
            if name != "local_jobs":
                return HoldClient.table(self, name)
            outer = self

            class Q:
                def select(self, _c):
                    return self

                def like(self, col, pat):
                    self.col, self.pat = col, pat.strip("%")
                    return self

                def execute(self):
                    outer.lookups.append((self.col, self.pat))
                    hit = [r for r in outer.job_rows if (r.get(self.col) or "").startswith(self.pat) or (self.col == "description" and self.pat in (r.get("description") or ""))]
                    return type("R", (), {"data": hit})()
            return Q()

    saved_pre = g.PRECHECK
    asked = []
    g.PRECHECK = lambda job: (asked.append(job.get("title")), {"findable": True, "reason": "test", "location": "KCN Quế Võ, Bắc Ninh"})[1]
    g._HOLDS_RETRIED = True
    base = {"title": "Công nhân", "company": "CTY B", "location": "KCN Quế Võ, Bắc Ninh", "source": "siteX",
            "source_url": "https://site.invalid/tin/1", "source_text": "Tuyển công nhân", "description": "Tuyển"}
    try:
        # ① 이미 있는 같은 공고(같은 글·같은 지점) — 연락처가 없어도 보류함(no_contact)으로 가지 않고 existing_job, 위치 확인·입구 호출 없음
        g._LOOKUP.clear()
        c = DupClient([old])
        try:
            g.ingest_job(c, dict(base))
            raise AssertionError("기존 공고가 다시 처리됨")
        except g.AlreadyRegistered as exc:
            assert rule_code(exc) == "existing_job" and "#501" in str(exc), exc
        assert c.rows == {} and asked == [] and c.calls == [], (c.rows, asked, c.calls)
        (src,) = c.sources.values()
        assert src["meta"]["history"][-1]["reason"] == "existing_job", src["meta"]
        # ② 조회는 실행 안에서 수집원마다 한 번(공고마다 DB를 다시 묻지 않음) — 두 번째 공고는 조회 없이 판정
        n = len(c.lookups)
        try:
            g.ingest_job(c, {**base, "employer_phone": TEST_PHONE})
        except g.AlreadyRegistered:
            pass
        assert len(c.lookups) == n == 2, c.lookups
        # ③ 같은 글의 다른 지점은 새 공고(지점별 독립 공고) — 기존 판정대로 다음 단계(연락처 → 위치 확인 → 입구)
        other = {**base, "location": "KCN VSIP, Từ Sơn, Bắc Ninh", "employer_phone": TEST_PHONE}
        assert g.ingest_job(c, other) > 0 and asked == ["Công nhân"], asked
        # ④ 이번 실행에 등록한 공고는 맵에 더해져 같은 실행의 같은 공고를 조회 없이 거른다
        try:
            g.ingest_job(c, dict(other))
            raise AssertionError("같은 실행에서 같은 공고 두 번 등록")
        except g.AlreadyRegistered:
            pass
        assert len(c.lookups) == 2, c.lookups
        # ⑤ 조회 실패는 막지 않는다(DB 입구의 원본 글+위치 판정이 마지막에 있음)
        g._LOOKUP.clear()
        asked.clear()
        assert g.ingest_job(HoldClient(), {**base, "employer_phone": TEST_PHONE}) > 0 and asked == ["Công nhân"]
        # ⑥ 수집원 공통 단건 등록(payload_save): 저장 실행에서 기존 중복이 연락처 보류보다 먼저 — 보류함에 넣지 않음
        g._LOOKUP.clear()
        c = DupClient([old])
        out = payload_save.save_batch([{"route": "ingest", "job": dict(base)}, {"route": "hold_review", "reason": "no_contact", "job": dict(base)}],
                                      confirm=True, hidden=False, client=c)
        assert out == 0 and c.rows == {} and c.calls == [], (out, c.rows)
        assert [e["outcome"] for s in c.sources.values() for e in s["meta"]["history"]].count("existing") == 2, c.sources
        # ⑦ Facebook 저장: 기존 공고 대조(filter_new_jobs)가 필수 정보(연락처 포함, missing_required) 검사보다 먼저
        from pathlib import Path
        fb = (Path(__file__).resolve().parent / "crawl_facebook.py").read_text("utf-8")
        body = fb[fb.index("def save_to_supabase("):]
        assert body.index("filter_new_jobs(") < body.index("missing_required("), "crawl_facebook.save_to_supabase: 기존 대조 먼저"
    finally:
        g.PRECHECK = saved_pre
        g._HOLDS_RETRIED = True
        g._LOOKUP.clear()
    print("기존 DB 중복: 연락처 검사보다 먼저, 같은 글·같은 지점만 같은 공고, 조회는 수집원당 한 번")

def run_refresh_known():
    """기존 공고 보완·마감 연장(Lee 2026-12-09): 같은 공고(원본 글+지점)는 새로 등록하지 않고, 새 원문이 더 주는 정보만 입구의 job_id·update_fields로 보완한다.
    ① 큰 지역→상세 주소는 위치 확인을 거쳐서만 ② 같은 글의 다른 실제 근무지는 독립 새 공고 ③ 여러 지점 중 한 지점만 바뀌면 그 지점만 갱신
    ④ 마감 연장이면 닫힌 줄을 다시 시도, 연장 없으면 되살리지 않음 ⑤ 빈 값·짧아진 글로 덮지 않음 ⑥ 새 글 마감이 이미 지났으면 갱신 안 함 ⑦ 관리자 숨김은 active를 보내지 않음(입구가 막음)."""
    saved_pre = g.PRECHECK
    g.PRECHECK = lambda job: {"findable": True, "reason": "test", "location": job.get("location")}
    g._HOLDS_RETRIED = True

    class RC(HoldClient):
        def __init__(self, rows):
            super().__init__()
            self.job_rows = rows

        def table(self, name):
            if name != "local_jobs":
                return HoldClient.table(self, name)
            outer = self

            class Q:
                def select(self, _c):
                    return self

                def like(self, col, pat):
                    self.col, self.pat = col, pat.strip("%")
                    return self

                def execute(self):
                    return type("R", (), {"data": [r for r in outer.job_rows if (r.get(self.col) or "").startswith(self.pat)]})()
            return Q()

    def row(i, loc, **kw):
        return {"id": i, "title": "Công nhân", "company": "CTY R", "location": loc, "source_url": "https://site.invalid/tin/9", "description": "Tuyển công nhân",
                "occupation_code": "93", "active": True, "origin": "crawler", "admin_hidden": False, "application_deadline": "2099-01-01", **kw}

    base = {"title": "Công nhân", "company": "CTY R", "location": "KCN Quế Võ, Bắc Ninh", "source": "siteX", "source_url": "https://site.invalid/tin/9",
            "source_text": "Tuyển công nhân", "description": "Tuyển công nhân", "employer_phone": TEST_PHONE}

    def updated(c):
        return [(p["p"]["job_id"], sorted(p["p"]["update_fields"])) for n, p in c.calls if p["p"].get("job_id")]
    try:
        # 보완할 게 없으면 existing_job(기존 동작 그대로)
        g._LOOKUP.clear()
        c = RC([row(1, "KCN Quế Võ, Bắc Ninh")])
        try:
            g.ingest_job(c, dict(base))
            raise AssertionError("보완할 게 없으면 existing_job")
        except g.AlreadyRegistered:
            pass
        assert updated(c) == [], c.calls
        # 더 충분한 설명·새 급여는 보완, 짧은 설명·빈 값은 기존 유지
        g._LOOKUP.clear()
        c = RC([row(1, "KCN Quế Võ, Bắc Ninh", salary="10 triệu")])
        longer = {**base, "description": "Tuyển công nhân nam nữ, làm ca ngày, có cơm trưa", "salary": ""}
        assert g.ingest_job(c, longer) > 0 and updated(c) == [(1, ["description"])], updated(c)
        g._LOOKUP.clear()
        c = RC([row(1, "KCN Quế Võ, Bắc Ninh", description="Tuyển công nhân nam nữ, làm ca ngày, có cơm trưa")])
        try:
            g.ingest_job(c, dict(base))
            raise AssertionError("짧아진 글로 덮지 않음")
        except g.AlreadyRegistered:
            pass
        # ④ 마감으로 닫힌 줄: 연장되면 active 다시 시도, 연장 없으면 되살리지 않음
        g._LOOKUP.clear()
        c = RC([row(1, "KCN Quế Võ, Bắc Ninh", active=False, application_deadline="2020-01-01")])
        assert g.ingest_job(c, {**base, "application_deadline": "2099-06-30"}) > 0
        assert updated(c) == [(1, ["active", "application_deadline"])], updated(c)
        g._LOOKUP.clear()
        c = RC([row(1, "KCN Quế Võ, Bắc Ninh", active=False, application_deadline="2020-01-01")])
        try:
            g.ingest_job(c, {**base, "application_deadline": ""})
            raise AssertionError("연장 근거 없이 되살리지 않음")
        except g.AlreadyRegistered:
            pass
        # ⑥ 새 글 마감이 이미 지남 → 갱신 안 함
        g._LOOKUP.clear()
        c = RC([row(1, "KCN Quế Võ, Bắc Ninh", active=False, application_deadline="2020-01-01")])
        try:
            g.ingest_job(c, {**base, "application_deadline": "2021-01-01", "description": "Tuyển công nhân nam nữ, làm ca ngày, có cơm trưa"})
            raise AssertionError("지난 마감은 갱신 안 함")
        except g.AlreadyRegistered:
            pass
        assert updated(c) == [], c.calls
        # ⑦ 관리자 숨김·다른 출처 줄은 active를 보내지 않는다
        g._LOOKUP.clear()
        c = RC([row(1, "KCN Quế Võ, Bắc Ninh", active=False, admin_hidden=True, application_deadline="2020-01-01")])
        try:
            g.ingest_job(c, {**base, "application_deadline": "2099-06-30"})
        except g.AlreadyRegistered:
            pass
        assert all("active" not in f for _, f in updated(c)), updated(c)
        # ① 큰 지역 → 상세 주소: 위치 확인을 거친 주소로 보완(못 찾으면 위치만 건너뜀)
        g._LOOKUP.clear()
        c = RC([row(1, "Bắc Ninh")])
        detail = "Lô 5, KCN Quế Võ, Bắc Ninh"
        assert g.ingest_job(c, {**base, "location": detail}) > 0 and updated(c) == [(1, ["location"])], updated(c)
        assert c.calls[-1][1]["p"]["work_locations"] == [{"raw_address": detail}], c.calls[-1]
        g._LOOKUP.clear()
        g.PRECHECK = lambda job: {"findable": False, "reason": "not_found", "location": job.get("location")}
        c = RC([row(1, "Bắc Ninh")])
        try:
            g.ingest_job(c, {**base, "location": detail})
            raise AssertionError("못 찾으면 위치 보완 없음")
        except g.AlreadyRegistered:
            pass
        assert updated(c) == [], c.calls
        g.PRECHECK = lambda job: {"findable": True, "reason": "test", "location": job.get("location")}
        # ② 같은 글의 다른 실제 근무지 = 독립 새 공고(기존 줄은 건드리지 않음)
        g._LOOKUP.clear()
        c = RC([row(1, "KCN Quế Võ, Bắc Ninh")])
        new_id = g.ingest_job(c, {**base, "location": "KCN VSIP, Từ Sơn, Bắc Ninh"})
        assert new_id > 0 and updated(c) == [], (updated(c), c.calls)
        # ③ 여러 지점 중 한 지점만 바뀜 → 그 지점 줄만 갱신
        g._LOOKUP.clear()
        c = RC([row(1, "KCN Quế Võ, Bắc Ninh"), row(2, "KCN VSIP, Từ Sơn, Bắc Ninh")])
        assert g.ingest_job(c, {**base, "location": "KCN VSIP, Từ Sơn, Bắc Ninh", "salary": "12 triệu"}) > 0
        assert updated(c) == [(2, ["salary"])], updated(c)
        # 기존 다중 지점 글에 새 지점이 생김 → 새 지점만 지점별 독립 공고로 등록, 같은 원문 글자로는 다시 점검 안 함, 못 찾은 새 지점은 기록
        g._LOOKUP.clear()
        saved_ra = g.READ_ADDRESS
        g.READ_ADDRESS = lambda p: {"location": "KCN Quế Võ, Bắc Ninh", "locations": ["KCN Quế Võ, Bắc Ninh", "KCN VSIP, Từ Sơn, Bắc Ninh"]}
        asked2 = []
        g.PRECHECK = lambda j: (asked2.append(1), {"findable": True, "reason": "test", "location": (j.get("work_locations") or [{}])[0].get("raw_address") or j.get("location")})[1]
        c = RC([row(1, "KCN Quế Võ, Bắc Ninh")])
        try:
            g.ingest_job(c, dict(base))
        except g.AlreadyRegistered:
            pass
        news = [p["p"] for n, p in c.calls if not p["p"].get("job_id")]
        assert len(news) == 1 and news[0].get("branch_location") == "KCN VSIP, Từ Sơn, Bắc Ninh", news
        assert len(asked2) == 1, asked2
        try:
            g.ingest_job(c, dict(base))
        except g.AlreadyRegistered:
            pass
        assert len(asked2) == 1, "같은 원문 글자는 새 지점 점검을 되풀이하지 않음"
        g._LOOKUP.clear()
        c = RC([row(1, "KCN Quế Võ, Bắc Ninh")])
        g.PRECHECK = lambda j: {"findable": False, "reason": "not_found", "location": "Bắc Ninh"}
        try:
            g.ingest_job(c, {**dict(base), "source_url": "https://site.invalid/tin/9"})
        except (g.AlreadyRegistered, g.LocationNotFound):
            pass
        assert not [1 for n, p in c.calls if not p["p"].get("job_id")], "못 찾은 새 지점은 등록하지 않음"
        assert any(e.get("outcome") == "branches_scanned" and "못 찾음" in e.get("reason", "") for r in c.sources.values() for e in r["meta"]["history"]), c.sources
        g.READ_ADDRESS = saved_ra
    finally:
        g.PRECHECK = saved_pre
        g._LOOKUP.clear()
    print("기존 공고 보완: 더 충분한 정보만·마감 연장만 재개·빈 값/지난 마감 보호·지점별 독립")


def run_location_stage2():
    """2단계 주소 판독·위치 검색(Lee 2026-12-06): ① 못 찾으면 원문(+포스터 글자)을 한 번 다시 판독해 새 주소가 나올 때만 한 번 더 묻는다
    ② 새 주소가 없으면 다시 묻지 않고 제외 ③ 기술 장애는 유형별 상한(그 밖의 장애 3번, 한도 초과는 기간 상한 그대로) ④ 본문 근무지 줄이 사이트 칸을 대신."""
    saved = (g.PRECHECK, g.READ_POSTER, g.READ_ADDRESS)
    try:
        g._HOLDS_RETRIED = True
        job = {"employer_phone": TEST_PHONE, "title": "Công nhân kho", "company": "CTY P", "location": "Bắc Ninh", "images": ["https://example.invalid/p.jpg"],
               "source_url": "https://example.invalid/p", "source_text": "Tuyển công nhân"}
        # ① 포스터에서 새 주소 → 한 번 더 확인해 찾음
        prechecks = []
        g.PRECHECK = lambda j: (prechecks.append(bool(j.get("_poster_text"))), {"findable": bool(j.get("_poster_text")), "reason": "exact_address" if j.get("_poster_text") else "not_found",
                                                                                "location": "Lô 5, KCN Quế Võ, Bắc Ninh" if j.get("_poster_text") else "Bắc Ninh"})[1]
        g.READ_POSTER = lambda url: "Địa điểm làm việc: Lô 5, KCN Quế Võ, Bắc Ninh"
        g.READ_ADDRESS = lambda p: {"location": "Lô 5, KCN Quế Võ, Bắc Ninh" if p.get("poster_text") else "Bắc Ninh"}
        c = HoldClient()
        assert g.ingest_job(c, dict(job)) > 0 and prechecks == [False, True], prechecks
        # ② 포스터에도 새 주소 없음 → 다시 묻지 않고 제외(다시 판독 표시 없음)
        prechecks.clear()
        g.PRECHECK = lambda j: (prechecks.append(1), {"findable": False, "reason": "not_found", "location": "Bắc Ninh"})[1]
        g.READ_ADDRESS = lambda p: {"location": "Bắc Ninh"}
        c = HoldClient()
        try:
            g.ingest_job(c, dict(job, source_url="https://example.invalid/p2"))
            raise AssertionError("못 찾으면 등록하지 않는다")
        except g.LocationNotFound:
            pass
        (row,) = c.rows.values()
        assert prechecks == [1] and row["meta"]["status"] == "rejected" and row["meta"]["location_check"]["reread"] is False, (prechecks, row["meta"])
        # 한도·장애는 다시 판독하지 않는다(보류 그대로)
        posters = []
        g.READ_POSTER = lambda url: posters.append(url) or "x"
        g.PRECHECK = lambda j: {"findable": False, "reason": "google_quota"}
        c = HoldClient()
        try:
            g.ingest_job(c, dict(job, source_url="https://example.invalid/p3"))
        except g.LocationDeferred:
            pass
        assert posters == [] and list(c.rows.values())[0]["meta"]["status"] == "held"
        # ③ 기술 장애(지도 공급자 오류)는 3번 뒤 종결, 한도 초과는 기간 상한 그대로(횟수로 종결하지 않음)
        g.PRECHECK = lambda j: {"findable": False, "reason": "provider_failed"}
        c = HoldClient()
        c.rows["t"] = {"name": "t", "payload": dict(job, source_url="https://example.invalid/t"), "meta": {"status": "held", "reason": "provider_failed", "attempts": 0, "held_at": g._now(), "next_at": "2000-01-01T00:00:00+00:00"}}
        for _ in range(g.TECH_FAILURE_LIMIT):
            c.rows["t"]["meta"]["next_at"] = "2000-01-01T00:00:00+00:00"
            g.retry_held(c)
        assert c.rows["t"]["meta"]["status"] == "rejected" and c.rows["t"]["meta"]["reason"] == "technical_failure", c.rows["t"]["meta"]
        g.PRECHECK = lambda j: {"findable": False, "reason": "google_quota"}
        c.rows["q"] = {"name": "q", "payload": dict(job, source_url="https://example.invalid/q"), "meta": {"status": "held", "reason": "google_quota", "attempts": 0, "held_at": g._now(), "next_at": "2000-01-01T00:00:00+00:00"}}
        for _ in range(5):
            c.rows["q"]["meta"]["next_at"] = "2000-01-01T00:00:00+00:00"
            g.retry_held(c)
        assert c.rows["q"]["meta"]["status"] == "held", c.rows["q"]["meta"]
        # ④ 서버가 읽은 본문 근무지 줄(같은 곳을 빠짐없이 적음)이 사이트 칸을 대신한다 — 다른 곳·다른 번지는 칸 그대로
        site = "Kho Mappletree, Đường Số 6, KCN VSIP, Phù Chẩn, Từ Sơn, Bắc Ninh"
        body = "Kho Maersk, Mappletree, Đường Số 6, KCN VSIP, Phù Chẩn, Thành phố Từ Sơn, Bắc Ninh"
        assert g.with_read_addresses([{"raw_address": site}], [body]) == [{"raw_address": body}]
        assert g.with_read_addresses([{"raw_address": "Lô 5, KCN Quế Võ, Bắc Ninh"}], ["Lô 5, Lô 7, KCN Quế Võ, Bắc Ninh"]) == [{"raw_address": "Lô 5, KCN Quế Võ, Bắc Ninh"}]
        assert g.with_read_addresses([{"raw_address": "KCN Quế Võ, Bắc Ninh"}], ["KCN Yên Phong, Bắc Ninh"]) == [{"raw_address": "KCN Quế Võ, Bắc Ninh"}]
        # 같은 곳 비교 원칙(Lee 2026-12-08): TS와 같은 사례표 — 표기 변형은 같고 실제 지역·번지·lô·공단 차이는 다르다
        import json as _json, pathlib as _pl
        for a, b, same, why in _json.loads((_pl.Path(__file__).resolve().parent.parent / "src" / "lib" / "addressSamePlace.cases.json").read_text(encoding="utf-8")):
            assert g.same_place(a, b) is same and g.same_place(b, a) is same, (why, a, b, same)
        assert g.with_read_addresses([{"raw_address": "Huyện Thuận Thành, Bắc Ninh"}], ["Kho hàng A, Cụm CN Xuân Lâm, Song Liễu, Thuận Thành, Bắc Ninh"]) == [{"raw_address": "Kho hàng A, Cụm CN Xuân Lâm, Song Liễu, Thuận Thành, Bắc Ninh"}]
        assert g.with_read_addresses([{"raw_address": "Huyện Yên Phong, Bắc Ninh"}], ["Kho hàng A, Cụm CN Xuân Lâm, Song Liễu, Thuận Thành, Bắc Ninh"]) == [{"raw_address": "Huyện Yên Phong, Bắc Ninh"}]
    finally:
        g.PRECHECK, g.READ_POSTER, g.READ_ADDRESS = saved
    print("2단계 주소 판독·위치 검색: 원문 1회 다시 판독·새 근거 있을 때만 재검색·제외 기록·기술 장애 상한·본문 근무지 줄 통과")


def run_muaban_workplaces():
    """2026-12-09 #1421 후속 — 실제 Muaban 원문(src/lib/addressWorkplaces.cases.json, TS 시험과 같은 사례표)으로 수집 → 주소 전달 → 지점 분리 → 등록·제외 → 재처리.
    기대값은 원문과 확정 규정(지점별 독립 공고·찾은 지점만 등록·제외 기록 보존)에서 정한다. 위치 확인 서버는 가짜(사례표의 근무지 목록을 그대로 돌려줌)."""
    import json as _json, pathlib as _pl
    cases = _json.loads((_pl.Path(__file__).resolve().parent.parent / "src" / "lib" / "addressWorkplaces.cases.json").read_text(encoding="utf-8"))
    case = next(x for x in cases if "jollibee" in x["name"])
    wanted = case["workplaces"]
    assert len(wanted) == 4, "원문의 4개 매장 모두가 기대값"
    saved = g.PRECHECK

    def job_of(extra=None):
        return {"employer_phone": TEST_PHONE, "title": case["title"], "company": case["company"], "location": case["location"], "source": "muaban",
                "source_id": case["source_id"], "source_url": f"https://example.invalid/muaban/{case['source_id']}", "source_text": case["source_text"],
                "work_locations": [{"raw_address": case["site_address"]}], "_company_from_text": not case["company"], **(extra or {})}
    try:
        # ① 수집기 → 서버로 가는 입력: 사이트 지역 칸(근무지 줄)과 원문 전체가 그대로 간다(서버가 둘 다 읽는다)
        sent = []

        def server(found, overflow=None):
            def pre(j):
                sent.append(g.precheck_input(j))
                return {"findable": True, "location": found[0], "stores": list(found), **({"overflow": overflow} if overflow else {})}
            return pre
        # ② 4곳 모두 찾음 → 지점별 독립 공고 4개, 각 공고의 근무지 줄은 그 지점 하나, 원문은 지점마다 그대로
        g._HOLDS_RETRIED = False
        g.PRECHECK = server(wanted)
        c = HoldClient()
        assert g.ingest_job(c, job_of()) > 0
        assert sent[0]["addresses"] == [case["site_address"]] and sent[0]["source_text"] == case["source_text"], "사이트 칸과 원문이 서버로 그대로 간다"
        assert len(c.calls) == 4, [x[1]["p"].get("branch_location") for x in c.calls]
        assert [x[1]["p"]["work_locations"] for x in c.calls] == [[{"raw_address": w}] for w in wanted], c.calls
        assert [x[1]["p"]["branch_location"] for x in c.calls] == wanted and all(x[1]["p"]["source_text"] == case["source_text"] for x in c.calls)
        # ③ 쇼핑몰 지점만 못 찾음(서버가 찾은 3곳만 돌려줌) → 못 찾은 지점은 넣지 않는다(지도 위치 절대 원칙)
        found3 = [w for w in wanted if "Trung tâm" not in w]
        g._HOLDS_RETRIED = False
        g.PRECHECK = server(found3)
        c = HoldClient()
        assert g.ingest_job(c, job_of()) > 0 and [x[1]["p"]["branch_location"] for x in c.calls] == found3
        # ④ 한 곳만 찾음 → 사이트 지역 칸 줄이 근무지로 남지 않고 찾은 지점이 근무지(공고 1개)
        g._HOLDS_RETRIED = False
        g.PRECHECK = server([wanted[2]])
        c = HoldClient()
        assert g.ingest_job(c, job_of()) > 0 and len(c.calls) == 1
        assert c.calls[0][1]["p"]["work_locations"] == [{"raw_address": wanted[2]}] and c.calls[0][1]["p"]["location"] == wanted[2], c.calls
        # ⑤ 상한 초과(판정하지 않은 근무지)는 조용히 사라지지 않고 원본 이력에 남는다
        g._HOLDS_RETRIED = False
        g.PRECHECK = server(wanted, overflow=["99 Lý Thường Kiệt, P. Kinh Bắc"])
        c = HoldClient()
        assert g.ingest_job(c, job_of()) > 0
        history = [h for r in c.sources.values() for h in (r.get("meta") or {}).get("history", [])]
        assert any(h.get("outcome") == "stores_over_limit" and "99 Lý Thường Kiệt" in str(h.get("skipped")) for h in history), history
        # ⑥ 재처리: 먼저 제외(rejected)된 같은 글을 고친 뒤 다시 처리해도 이미 본 글 기록(보류함 줄)에 막히지 않고, 중복 없이 지점별로 등록된다
        g._HOLDS_RETRIED = False
        g.PRECHECK = lambda j: {"findable": False, "reason": "not_found", "company": "JOLLIBEE"}
        c = HoldClient()
        try:
            g.ingest_job(c, job_of())
            raise AssertionError("못 찾으면 제외")
        except g.LocationNotFound:
            pass
        assert c.calls == [] and any(r["meta"]["status"] == "rejected" for r in c.rows.values()), "제외 줄은 남는다(지우지 않음)"
        g._HOLDS_RETRIED = False
        g.PRECHECK = server(wanted)
        assert g.ingest_job(c, job_of()) > 0 and len(c.calls) == 4, "제외 기록이 같은 글의 재처리를 막지 않음"
        assert len({x[1]["p"]["branch_location"] for x in c.calls}) == 4, "지점이 서로 다른 공고(중복 없음)"
        # ⑦ 보류함에 사이트 지역 칸 줄로 저장된 기존 보류 공고의 재확인: 근무지 누락 없이 지점별로 등록
        g._HOLDS_RETRIED = False
        c = HoldClient()
        held = job_of()
        c.rows[g._hold_name(held)] = {"name": g._hold_name(held), "payload": held, "meta": {"status": "held", "reason": "google_quota", "held_at": g._now(), "attempts": 0, "next_at": "2000-01-01T00:00:00+00:00"}}
        g.PRECHECK = server(wanted)
        out = g.retry_held_once(c)
        assert out and out["registered"] == 1 and [x[1]["p"]["branch_location"] for x in c.calls] == wanted, (out, c.calls)
        # ⑧ 사이트 칸이 이미 여러 줄인 기존 다중 근무지 공고는 나누지 않는다(한 공고에 지점 행을 새로 묶거나 늘리지 않음 — 전환은 별도 작업)
        g._HOLDS_RETRIED = False
        g.PRECHECK = lambda j: {"findable": True, "location": "Bắc Ninh"}
        c = HoldClient()
        multi = job_of({"work_locations": [{"raw_address": "1 A, Bắc Ninh"}, {"raw_address": "2 B, Bắc Ninh"}]})
        assert g.ingest_job(c, multi) > 0 and len(c.calls) == 1 and len(c.calls[0][1]["p"]["work_locations"]) == 2
    finally:
        g.PRECHECK = saved
        g._HOLDS_RETRIED = False
    print("2026-12-09 근무지 연결: 실제 Muaban 원문 — 4곳 지점 등록·일부만 찾음·한 곳만 찾음·상한 초과 기록·제외 뒤 재처리·보류 줄 재확인·다중 근무지 유지 통과")


def run_ai_occupation():
    """Lee 2026-12-09: 신규 공고의 공식 직업코드는 AI가 직무명·실제 업무를 읽고 정한다(키워드 규칙이 대신 확정하지 않는다).
    위치 확인 뒤·지점 분할 전 한 번. AI 장애는 '분류 불가'가 아니라 보류(복구 뒤 같은 보류함 경로로 다시 판정). 같은 원문은 AI를 다시 부르지 않는다."""
    g._HOLDS_RETRIED = True
    g.PRECHECK = lambda j: {"findable": True, "location": "Kinh Bắc, Bắc Ninh", "company": j["company"]}
    job = {"employer_phone": TEST_PHONE, "title": "Jollibee tuyển nhân viên bếp", "company": "Jollibee", "location": "Bắc Ninh", "source": "muaban",
           "source_url": "https://example.invalid/j1", "source_text": "Jollibee tuyển nhân viên bếp: sơ chế, chế biến món ăn"}
    # ① AI가 읽은 코드·근거가 입구 값으로 간다(제목에 키워드가 없어도, 있어도 AI 판단 그대로)
    asked = []
    g.READ_OCCUPATION = lambda title, text: (asked.append((title, text)), {"code": "94112", "evidence": "sơ chế, chế biến món ăn", "reason": "ok", "calls": 2})[1]
    c = HoldClient()
    assert g.ingest_job(c, dict(job)) > 0
    sent = c.calls[0][1]["p"]
    assert (sent["occupation_code"], sent["occupation_evidence"]) == ("94112", "sơ chế, chế biến món ăn"), sent
    assert asked == [(job["title"], job["source_text"])], asked
    # ② 같은 원문은 AI를 다시 부르지 않는다(다른 공고 번호여도 같은 제목·원문이면 읽은 결과 재사용), 이미 코드·근거가 있는 공고(보류 뒤 재확인)도 부르지 않는다
    assert g.ingest_job(c, {**job, "company": "Jollibee 2", "source_url": "https://example.invalid/j1b"}) > 0
    assert g.ingest_job(c, {**job, "company": "Jollibee 3", "source_url": "https://example.invalid/j1c", "title": "다른 제목", "occupation_code": "5120", "occupation_evidence": "bếp"}) > 0
    assert len(asked) == 1 and c.calls[2][1]["p"]["occupation_code"] == "5120", (asked, c.calls[2])
    # ③ 분류 불가(AI가 업무를 특정 못 함·목록에 없음)는 코드 없음 그대로 등록 — 공개는 DB 게이트(R8)가 막는다. 장애와 다르다
    g.READ_OCCUPATION = lambda title, text: {"code": "", "evidence": "", "reason": "ai_none", "calls": 1}
    c = HoldClient()
    assert g.ingest_job(c, {**job, "source_url": "https://example.invalid/j2", "source_text": "Tuyển người làm việc"}) > 0
    assert c.calls[0][1]["p"].get("occupation_code") is None, c.calls
    # ④ AI 장애(열쇠 없음·한도·오류)는 키워드로 대신 확정하지 않고 보류 — 복구 뒤 보류함 다시 확인이 같은 입구로 등록하며 그때 AI가 읽는다
    g.READ_OCCUPATION = lambda title, text: None
    c = HoldClient()
    try:
        g.ingest_job(c, {**job, "source_url": "https://example.invalid/j3", "source_text": "Tuyển nhân viên bếp, nấu ăn"})
        raise AssertionError("AI 장애면 등록하지 않는다")
    except g.LocationDeferred as exc:
        assert rule_code(exc) == "location_precheck_held" and "occupation_ai_unavailable" in str(exc), exc
    assert c.calls == [] and len(c.rows) == 1, "입구를 부르지 않고 보류함에 남김"
    row = next(iter(c.rows.values()))
    assert row["meta"]["status"] == "held" and row["meta"]["reason"] == "occupation_ai_unavailable", row["meta"]
    assert g.JOB_ONLY_DEFERRED_REASONS >= {"occupation_ai_unavailable"}, "그 공고만 보류 — 다른 보류 공고까지 멈추지 않는다"
    g.READ_OCCUPATION = lambda title, text: {"code": "94112", "evidence": "nấu ăn", "reason": "ok", "calls": 2}
    g._HOLDS_RETRIED = False
    out = g.retry_held(c)
    assert out["registered"] == 1 and c.calls[-1][1]["p"]["occupation_code"] == "94112", (out, c.calls)
    # ⑤ 지점이 여럿이어도 같은 코드를 받는다(분할 전에 한 번만 읽음)
    g._HOLDS_RETRIED = True
    n = []
    g.READ_OCCUPATION = lambda title, text: (n.append(1), {"code": "94112", "evidence": "bếp", "reason": "ok", "calls": 2})[1]
    g.PRECHECK = lambda j: {"findable": True, "location": "A", "company": "Jollibee", "stores": [{"address": "A, Bắc Ninh", "status": "found"}, {"address": "B, Bắc Ninh", "status": "found"}]}
    c = HoldClient()
    g.ingest_job(c, {**job, "source_url": "https://example.invalid/j5", "source_text": "Jollibee bếp A. Jollibee bếp B", "title": "Tuyển bếp"})
    codes = [p["p"].get("occupation_code") for _, p in c.calls if _ == "ingest_job"]
    assert len(n) == 1 and codes and set(codes) == {"94112"}, (n, codes)
    print("2026-12-09 직업분류 AI 읽기: 코드·근거 전달·같은 원문 재사용·분류 불가≠장애·장애 보류→복구 뒤 재판정·지점 공통 시험 통과")


def run_workplace_name():
    """Lee 2026-12-09: 소개소·위탁 모집 글은 고용주와 일하는 곳(브랜드·매장)이 다르다. 실제 근무지 이름은 첫 위치 확인 전에 한 번 읽는다(회사 이름 AI 읽기와 같은 모듈·원문 대조) —
    못 찾은 뒤에야 처음 읽던 구조가 아니다. 재판독은 포스터 글자가 새로 생겼을 때만 합친 원문으로 다시 읽는다. 원문 회사 이름·소개소 표시는 바꾸지 않고, 이름은 위치 확인 입력(workplace)으로만 간다. AI 장애는 못 찾음이 아니라 보류."""
    g._HOLDS_RETRIED = True
    g._WORKPLACE_READ.clear()
    job = {"employer_phone": TEST_PHONE, "title": "Vinamilk - NV Hỗ Trợ Cửa Hàng Tại Ninh Xá Bắc Ninh", "company": "Công ty TNHH Sức Bật - Spiral", "location": "TP. Bắc Ninh, Bắc Ninh",
           "source": "muaban", "source_url": "https://example.invalid/vina", "source_text": "Vinamilk - NV Hỗ Trợ Cửa Hàng Tại Ninh Xá Bắc Ninh\nCông ty TNHH Sức Bật - Spiral\nLàm việc tại Ninh Xá, TP. Bắc Ninh"}
    sent = []

    def precheck(j):
        sent.append(g.precheck_input(j)["workplace"])
        return {"findable": True, "location": "Ninh Xá, TP. Bắc Ninh", "company": j["company"]} if sent[-1] == "Vinamilk" else {"findable": False, "reason": "not_found"}
    g.PRECHECK = precheck
    asked = []
    g.READ_WORKPLACE = lambda text, company="": (asked.append(company), {"name": "Vinamilk", "reason": "ok"})[1]
    c = HoldClient()
    assert g.ingest_job(c, dict(job)) > 0
    assert sent == ["Vinamilk"] and asked == ["Công ty TNHH Sức Bật - Spiral"], (sent, asked)  # 첫 위치 확인부터 근무지 이름을 쓴다 — 못 찾은 뒤 다시 읽고 다시 검색하지 않음
    p = c.calls[0][1]["p"]
    assert p["company"] == job["company"] and "workplace" not in p and "_workplace_name" not in p, p  # 원문 회사 이름은 그대로, 근무지 이름은 저장 칸이 아니다
    # 근무지 이름이 원문에 없으면(없음 답) 새 근거 없음 → 다시 묻지 않고 못 찾음 그대로(제외)
    sent.clear(); g._WORKPLACE_READ.clear()
    g.READ_WORKPLACE = lambda text, company="": {"name": "", "reason": "ai_none"}
    c = HoldClient()
    try:
        g.ingest_job(c, {**job, "source_url": "https://example.invalid/vina2"})
        raise AssertionError("새 근거가 없으면 등록하지 않는다")
    except g.LocationDeferred:
        raise AssertionError("못 찾음은 장애와 구분")
    except g.LocationNotFound as exc:
        assert "not_found" in str(exc), exc
    assert sent == [""], sent
    # 포스터 글자가 새로 읽히고 거기에 근무지 이름이 있으면 그때만 한 번 더(합친 원문으로 다시 읽기)
    sent.clear(); g._WORKPLACE_READ.clear()
    g.READ_POSTER = lambda url: "Cửa hàng Vinamilk Ninh Xá"
    g.READ_WORKPLACE = lambda text, company="": {"name": "Vinamilk", "reason": "ok"} if "Cửa hàng Vinamilk" in text else {"name": "", "reason": "ai_none"}
    c = HoldClient()
    assert g.ingest_job(c, {**job, "source_url": "https://example.invalid/vina4", "images": ["https://example.invalid/p.jpg"]}) > 0
    assert sent == ["", "Vinamilk"], sent
    # AI 장애는 못 찾음으로 확정하지 않고 보류(복구 뒤 같은 보류함 경로)
    g._WORKPLACE_READ.clear()
    g.READ_WORKPLACE = lambda text, company="": None
    c = HoldClient()
    try:
        g.ingest_job(c, {**job, "source_url": "https://example.invalid/vina3"})
        raise AssertionError
    except g.LocationDeferred as exc:
        assert "company_ai_unavailable" in str(exc), exc
    assert len(c.rows) == 1 and next(iter(c.rows.values()))["meta"]["status"] == "held"
    g.READ_WORKPLACE = lambda text, company="": {"name": "", "reason": "ai_none"}
    g._WORKPLACE_READ.clear()
    print("2026-12-09 실제 근무지 이름: 첫 위치 확인 전에 한 번 읽음·포스터가 새로 생길 때만 재판독·원문 회사 이름 유지·AI 장애는 보류 시험 통과")


def run_ai_addresses():
    """Lee 2026-12-10: 근무지 주소는 AI가 원문 전체를 읽고 정한다(회사 이름 AI 읽기·결정 0010과 같은 틀). 첫 위치 확인부터 AI 주소를 서버에 보내고,
    같은 원문은 한 번만 읽으며, AI를 못 부르면 '지금 확인 못 함'으로 그 공고만 보류한다(규칙 결과로 대신 확정하지 않음)."""
    job = {"title": "NV bán hàng", "company": "CÔNG TY TNHH SỨC BẬT", "location": "TP. Bắc Ninh", "category": "ban-hang", "salary_display": "8 triệu",
           "employer_phone": "0900000000", "source": "muaban", "source_url": "https://example.invalid/sb1",
           "source_text": "CÔNG TY TNHH SỨC BẬT tuyển NV bán hàng\nKhu vực làm việc: NPP Minh Đức - gần Cầu Ngà, TP Bắc Ninh (đi tuyến TP, Từ Sơn, Yên Phong)"}
    sent, asked = [], []

    def precheck(j):
        sent.append(g.precheck_input(j).get("ai_addresses"))
        return {"findable": True, "location": "NPP Minh Đức - gần Cầu Ngà, TP Bắc Ninh, TP. Bắc Ninh", "company": j["company"]}
    g.PRECHECK = precheck
    g._ADDRESSES_READ.clear()
    g.READ_ADDRESSES = lambda text, site: (asked.append(site), {"addresses": ["NPP Minh Đức - gần Cầu Ngà, TP Bắc Ninh"], "reason": "ok"})[1]
    c = HoldClient()
    assert g.ingest_job(c, dict(job)) > 0
    assert sent == [["NPP Minh Đức - gần Cầu Ngà, TP Bắc Ninh"]] and asked == [[]], (sent, asked)  # 첫 확인부터 AI 주소
    p = c.calls[0][1]["p"]
    assert "ai_addresses" not in p and "_ai_addresses" not in p, p  # 저장 칸이 아니다
    # 같은 원문은 다시 부르지 않는다
    sent.clear()
    assert g.ingest_job(HoldClient(), {**job, "source_url": "https://example.invalid/sb2"}) > 0
    assert len(asked) == 1 and sent == [["NPP Minh Đức - gần Cầu Ngà, TP Bắc Ninh"]], (asked, sent)
    # AI 장애는 못 찾음으로 확정하지 않고 그 공고만 보류
    g._ADDRESSES_READ.clear()
    g.READ_ADDRESSES = lambda text, site: None
    c = HoldClient()
    try:
        g.ingest_job(c, {**job, "source_url": "https://example.invalid/sb3"})
        raise AssertionError
    except g.LocationDeferred as exc:
        assert "address_ai_unavailable" in str(exc), exc
    assert len(c.rows) == 1 and next(iter(c.rows.values()))["meta"]["status"] == "held"
    assert g.JOB_ONLY_DEFERRED_REASONS >= {"address_ai_unavailable"}
    g.READ_ADDRESSES = lambda text, site: {"addresses": [], "reason": "ai_none"}
    g._ADDRESSES_READ.clear()
    print("2026-12-10 근무지 주소 AI: 첫 위치 확인부터 AI 주소·같은 원문 재사용·저장 칸 아님·AI 장애는 그 공고만 보류 시험 통과")


def run_ai_work_days():
    """Lee 2026-12-10: 근무일은 표현 규칙이 아니라 AI가 원문 전체의 문맥을 읽고 정한다(회사 이름·직업분류 AI 읽기와 같은 틀). 원문에 없으면 빈칸, 이미 값이 있으면 다시 읽지 않고,
    같은 원문(지점 형제)은 한 번만 읽으며, AI를 못 부르면 등록을 막지 않고 빈칸으로 둔다(저장 뒤 보완이 같은 읽기로 채움)."""
    asked = []
    text = "Jollibee tuyển nhân viên phục vụ. Ca sáng 7h-15h, làm 6 ngày/tuần. Phỏng vấn thứ 2 hàng tuần."
    g._WORK_DAYS_READ.clear()
    g.READ_WORK_DAYS = lambda t: (asked.append(t), {"work_days": "làm 6 ngày/tuần", "reason": "ok"})[1]
    a = {"source_text": text}
    g.ai_work_days(a)
    assert a["work_days"] == "làm 6 ngày/tuần" and len(asked) == 1, (a, asked)
    b = {"source_text": text}
    g.ai_work_days(b)
    assert b["work_days"] == "làm 6 ngày/tuần" and len(asked) == 1, "같은 원문은 AI를 다시 부르지 않음"
    kept = {"source_text": text, "work_days": "T2-T6"}
    g.ai_work_days(kept)
    assert kept["work_days"] == "T2-T6" and len(asked) == 1, "이미 값이 있으면 읽지 않음"
    g.READ_WORK_DAYS = lambda t: {"work_days": "", "reason": "ai_none"}
    g._WORK_DAYS_READ.clear()
    none = {"source_text": "Tuyển nhân viên. Liên hệ 0900000000"}
    g.ai_work_days(none)
    assert "work_days" not in none, "원문에 없으면 채우지 않음"
    g.READ_WORK_DAYS = lambda t: None
    g._WORK_DAYS_READ.clear()
    down = {"source_text": text}
    g.ai_work_days(down)
    assert "work_days" not in down, "AI를 못 부르면 빈칸(등록을 막지 않음)"
    g.READ_WORK_DAYS = lambda t: {"work_days": "", "reason": "ai_none"}
    g._WORK_DAYS_READ.clear()
    print("2026-12-10 근무일 AI 읽기: 원문 전체를 AI가 읽음·원문에 없으면 빈칸·있는 값 유지·같은 원문 한 번·AI 장애는 빈칸 시험 통과")


def run_unfound_stores_recorded():
    """2026-12-09: 일부 지점만 찾으면 못 찾은 지점이 원본 이력에 남는다(주소·실패 사유 코드, 조용한 누락 금지)."""
    g._HOLDS_RETRIED = True
    c = HoldClient()
    job = {"employer_phone": TEST_PHONE, "title": "JOLLIBEE", "company": "JOLLIBEE", "source": "muaban", "source_url": "https://example.invalid/jb", "source_text": "JOLLIBEE tuyển"}
    g._record_overflow(c, job, {"unfound": ["Trung tâm thương mại, P. Kinh Bắc"], "unfound_kinds": ["no_street_address"], "trace": {"reasons": ["vietmap:no_verified_match", "google:no_core_name"]}})
    ev = [e for r in c.sources.values() for e in (r.get("meta", {}).get("history") or [])]
    assert any(e.get("outcome") == "stores_not_found" and e.get("skipped") == ["Trung tâm thương mại, P. Kinh Bắc"] and "vietmap:no_verified_match" in (e.get("codes") or []) and e.get("kinds") == ["no_street_address"] for e in ev), ev
    c2 = HoldClient()
    g._record_overflow(c2, job, {})  # 찾지 못한 지점이 없으면 기록 없음
    assert not c2.sources, c2.sources
    print("2026-12-09 못 찾은 지점 기록: 주소·사유 코드가 원본 이력에 남음 시험 통과")


def run_intake_switch():
    """수집원 전환 스위치(#1503 7-1): 받는 곳으로 전환한 수집원의 새 공고는 옛 입구가 처리하지 않는다(등록·보류·조회 0번). 전환 안 한 수집원·기존 공고 고치기는 그대로."""
    import json
    g.INTAKE_CHANNELS = SWITCH_FILE_CHANNELS  # 이 시험만 스위치 파일 값 그대로 본다(끝나면 아래 finally가 되돌림)
    assert g.INTAKE_CHANNELS == frozenset(json.loads((Path(__file__).resolve().parents[1] / "policy/intake-sources.json").read_text("utf-8"))["intake_channels"])
    before = g.INTAKE_CHANNELS
    job = {"source": "muaban", "source_url": "https://muaban.net/x-id9.html", "title": "t", "company": "C", "location": "L", "phone": TEST_PHONE, "source_text": "x"}
    try:
        g.INTAKE_CHANNELS = frozenset({"crawler_muaban"})
        client = Client()
        try:
            g.ingest_job(client, dict(job))
            raise AssertionError("전환한 수집원의 새 공고를 옛 입구가 처리함")
        except g.SwitchedToIntake as exc:
            assert rule_code(exc) is None, "규칙 거부로 세면 수집기가 그 글을 처리 완료로 표시한다"
        assert client.calls == [], f"전환한 수집원: DB 호출 0번이어야 함 {client.calls}"
        assert g.uses_intake("muaban") and not g.uses_intake("facebook") and not g.uses_intake("topcv")
        g.INTAKE_CHANNELS = frozenset()
        assert not g.uses_intake("muaban")
        sources = g.INTAKE_SOURCES
        try:  # 자기 경로 이름이 없는 수집원은 이름 앞머리로 따로 전환(일반 사이트만 켜도 vieclam24h는 옛 입구 그대로)
            assert not g.uses_intake("site3") and not g.uses_intake("vieclam24h")
            g.INTAKE_SOURCES = ("site",)
            assert g.uses_intake("site3") and g.uses_intake("Site12") and not g.uses_intake("vieclam24h") and not g.uses_intake("muaban") and not g.uses_intake(None)
            g.INTAKE_CHANNELS = frozenset({"crawler_facebook"})  # 한국 일자리는 이름에 facebook이 있어도 베트남 받는 곳 전환 대상이 아니다(한국 모듈 분리)
            g.INTAKE_SOURCES = ("korea", "site")
            assert g.uses_intake("facebook") and not g.uses_intake("korea_facebook") and not g.uses_intake("Korea-FB") and not g.uses_intake("korea_site")
            g.INTAKE_CHANNELS = frozenset()
        finally:
            g.INTAKE_SOURCES = sources
        # 보류함 다시 확인도 한쪽만(#1503 7-3): 전환한 수집원의 보류 줄은 받는 곳이 다시 확인한다 — 옛 입구는 위치를 묻지도 등록하지도 않는다.
        # 수집기의 판정 코드가 필요한 판단 보류만 옛 입구가 다시 판정하고, 허용이 되면 받는 곳 몫(held, 지금 다시 볼 것)으로 넘긴다.
        g.INTAKE_CHANNELS = frozenset({"crawler_muaban", "crawler_facebook"})
        hc, asked = HoldClient(), []
        pre, recheck = g.PRECHECK, dict(g.REVIEW_RECHECK)
        g.PRECHECK = lambda j: (asked.append(j.get("source_url")), {"findable": True, "location": "KCN Quế Võ, Bắc Ninh"})[1]
        try:
            rows = {"m": ({**job, "source_url": "https://muaban.net/m-id1.html"}, "held", "google_quota"),
                    "f": ({"description": "[source:facebook] Tuyển công nhân", "source_url": "https://www.facebook.com/x/posts/1", "title": "t", "company": "C", "employer_phone": TEST_PHONE}, "review", "uncertain_role"),
                    "n": ({"description": "[source:facebook] Tuyển", "source_url": "https://www.facebook.com/x/posts/2", "title": "t", "company": "C"}, "review", g.NO_CONTACT_REASON),
                    "t": ({**job, "employer_phone": TEST_PHONE, "source": "topcv", "source_url": "https://example.invalid/t-9"}, "held", "google_quota")}
            for name, (payload, status, reason) in rows.items():
                hc.rows[name] = {"kind": g.HOLD_KIND, "name": name, "payload": payload, "meta": {"status": status, "reason": reason, "held_at": g._now(), "attempts": 0, "next_at": "2000-01-01T00:00:00+00:00"}}
            assert [g.held_source(p) for p, _, _ in rows.values()] == ["muaban", "facebook", "facebook", "topcv"]
            g.REVIEW_RECHECK.clear()
            g.REVIEW_RECHECK["facebook"] = lambda payload: ({**payload, "title": "Công nhân"}, None, False)
            out = g.retry_held(hc, limit=10)
            meta = {k: hc.rows[k]["meta"] for k in rows}
            assert asked == ["https://example.invalid/t-9"] and out["registered"] == 1 and len(hc.calls) == 1, (asked, out, hc.calls)
            assert meta["m"]["attempts"] == 0 and meta["m"]["status"] == "held" and meta["n"]["attempts"] == 0, meta
            assert (meta["f"]["status"], meta["f"]["reason"], "job_id" in meta["f"]) == ("held", "review_cleared", False) and hc.rows["f"]["payload"]["title"] == "Công nhân", meta["f"]
            assert meta["t"]["status"] == "registered", meta["t"]
        finally:
            g.PRECHECK = pre
            g.REVIEW_RECHECK.clear()
            g.REVIEW_RECHECK.update(recheck)
    finally:
        g.INTAKE_CHANNELS = before
    print("OK intake switch")


if __name__ == "__main__":
    run_unfound_stores_recorded()
    run_workplace_name()
    run_ai_work_days()
    run_ai_addresses()
    run_ai_occupation()
    run_branch_failure_isolated()
    run_muaban_workplaces()
    run()
    run_hold()
    run_poster_hold()
    run_hold_without_new_jobs()
    run_unfound_recheck_fresh()
    run_company_agreement()
    run_review_hold()
    run_retry_error_does_not_block_queue()
    run_review_status_stored()
    run_db_rule_rejection_kept()
    run_site_rows_kept_in_hold()
    run_past_deadline_kept_not_registered()
    run_trace_line()
    run_retry_only_one()
    run_retry_only_ignores_due_time()
    run_retry_only_matches_real_company_name()
    run_company_unconfirmed_not_terminal()
    run_decisions_1130()
    run_label_tail_cleaned_for_held_rows()
    run_ingest_outcomes_keep_source()
    run_core_precheck_gate()
    run_existing_before_contact()
    run_refresh_known()
    run_location_stage2()
    run_intake_switch()
