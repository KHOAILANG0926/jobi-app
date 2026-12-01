"""보류함 위치 확인 프로브 시험 — 네트워크·DB 없이. 쓰기 없음·정확히 1개일 때만·번호/원문 비출력."""
from __future__ import annotations

import io
import sys
from contextlib import redirect_stdout
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))

import hold_precheck_probe as p  # noqa: E402


class Q:
    def __init__(self, rows, writes):
        self.rows, self.writes = rows, writes

    def select(self, *_a):
        return self

    def eq(self, *_a):
        return self

    def in_(self, *_a):
        return self

    def execute(self):
        return type("R", (), {"data": self.rows})()

    def update(self, *_a, **_k):
        self.writes.append("update")
        return self

    def upsert(self, *_a, **_k):
        self.writes.append("upsert")
        return self


class Client:
    def __init__(self, rows):
        self.rows, self.writes = rows, []

    def table(self, _n):
        return Q(self.rows, self.writes)


ROW = {"name": "n1", "payload": {"company": "CTY A", "employer_phone": "0912345678", "source_text": "bí mật 0912345678"},
       "meta": {"status": "unfound", "reason": "not_found", "attempts": 1}}


def run_probe(rows, company, verdict):
    seen = {}
    buf = io.StringIO()
    client = Client(rows)
    with redirect_stdout(buf):
        code = p.probe(client, company, precheck=lambda payload: seen.setdefault("payload", payload) and verdict)
    return code, buf.getvalue(), client.writes, seen


def test_found_prints_no_secret_and_writes_nothing():
    code, out, writes, seen = run_probe([ROW], " cty a ", {"findable": True, "kind": "exact", "reason": "exact_address"})
    assert code == 0 and "확정 좌표 확보 가능" in out and "exact_address" in out
    assert "0912345678" not in out and "bí mật" not in out
    assert "공고·보류 줄은 바꾸지 않음" in out and "위치 결과 보관과 API 사용량 기록" in out  # 부수 효과를 숨기지 않음
    assert writes == [] and seen["payload"]["_recheck"] is True
    assert "_recheck" not in ROW["payload"]  # 보류 줄 원본은 바뀌지 않음


def test_not_found_is_a_normal_result():
    code, out, writes, _ = run_probe([ROW], "CTY A", {"findable": False, "kind": "none", "reason": "not_found"})
    assert code == 0 and "찾지 못함" in out and writes == []


def test_requires_exactly_one_match():
    two = [ROW, {**ROW, "name": "n2"}]
    assert run_probe(two, "CTY A", {"findable": True})[0] == 2
    assert run_probe([ROW], "다른 회사", {"findable": True})[0] == 2


def test_unfound_row_prints_public_google_place_only():
    """Google이 장소를 찾았지만 원래 성 밖이라 따르지 않은 줄 — 공개 장소 이름·주소만 찍고 원문·연락처는 찍지 않는다."""
    verdict = {"findable": False, "kind": "unresolved", "reason": "not_found",
               "trace": {"source": "none", "reasons": ["administrative_boundary:mismatch"], "google_place": {"name": "Foster Electric", "address": "KCN Quế Võ, Bắc Ninh"}}}
    code, out, writes, _ = run_probe([ROW], "CTY A", verdict)
    assert code == 0 and writes == []
    assert "따르지 않은 Google 장소: Foster Electric / KCN Quế Võ, Bắc Ninh" in out
    assert "0912345678" not in out


def test_unfound_row_prints_original_address_used_for_province_check():
    """성 밖 판정이 원문 주소의 성 때문인지 가릴 수 있게, 위치 확인에 쓴 원문 주소(공고 본문·전화 제외)를 함께 찍는다."""
    verdict = {"findable": False, "kind": "unresolved", "reason": "not_found", "location": "KCN X, Bắc Giang",
               "trace": {"source": "none", "reasons": ["administrative_boundary:mismatch"], "google_place": {"name": "Foster Electric", "address": "VSIP, Bắc Ninh"}}}
    code, out, writes, _ = run_probe([ROW], "CTY A", verdict)
    assert code == 0 and writes == []
    assert "위치 확인에 쓴 원문 주소: KCN X, Bắc Giang" in out
    assert "0912345678" not in out and "bí mật" not in out


def test_unfound_row_prints_sent_work_addresses_without_secrets():
    """성 밖 판정이 어느 근무지 주소 때문인지 가릴 수 있게, 서버에 보낸 근무지 주소 목록(공개 주소 글자만)을 찍는다."""
    row = {"name": "n9", "payload": {"company": "CTY A", "location": "Bắc Ninh,Hà Nội", "work_locations": [{"raw_address": "KCN X, Hà Nội"}], "source_text": "bí mật 0912345678"},
           "meta": {"status": "unfound", "reason": "not_found", "attempts": 0}}
    verdict = {"findable": False, "kind": "unresolved", "reason": "not_found", "location": "Bắc Ninh,Hà Nội",
               "trace": {"source": "none", "reasons": ["administrative_boundary:mismatch"], "google_place": {"name": "Foster Electric", "address": "VSIP, Bắc Ninh"}}}
    code, out, writes, _ = run_probe([row], "CTY A", verdict)
    assert code == 0 and writes == []
    assert "서버에 보낸 근무지 주소" in out
    assert "0912345678" not in out and "bí mật" not in out


def test_hook_unavailable_is_distinct():
    code, out, writes, _ = run_probe([ROW], "CTY A", {"findable": False, "reason": "precheck_unavailable"})
    assert code == 3 and writes == []


def test_probe_all_reads_every_hold_without_writes_or_secrets():
    rows = [ROW, {"name": "n2", "payload": {"company": "CTY B", "source_text": "bí mật 0911111111"}, "meta": {"status": "held", "reason": "quota", "attempts": 0}}]
    verdicts = iter([
        {"findable": True, "kind": "exact", "reason": "single", "location": "KCN X, Bắc Ninh",
         "trace": {"source": "google", "reasons": [], "google_place": {"name": "Foster Electric", "address": "KCN Quế Võ"}}},
        {"findable": False, "kind": "unresolved", "reason": "not_found", "trace": {"source": "none", "reasons": ["google:no_core_name"]}},
    ])
    buf = io.StringIO()
    client = Client(rows)
    with redirect_stdout(buf):
        code = p.probe_all(client, precheck=lambda payload: next(verdicts))
    out = buf.getvalue()
    assert code == 0 and client.writes == [], (code, client.writes)
    assert "보류 2건 중 지금 찾음 1건" in out and "Foster Electric" in out and "google:no_core_name" in out
    assert "연락처 10자리" in out
    assert "0912345678" not in out and "0911111111" not in out and "bí mật" not in out


def test_list_closed_prints_only_reason_matches_without_secrets_or_writes():
    rows = [{"name": "a", "payload": {"company": "CTY A", "source_text": "bí mật 0912345678"}, "meta": {"status": "rejected", "reason": "company_unconfirmed", "attempts": 3, "checks": 2, "held_at": "2026-11-10T00:00:00+00:00"}},
            {"name": "b", "payload": {"company": "CTY B"}, "meta": {"status": "rejected", "reason": "not_found", "attempts": 1}}]
    buf = io.StringIO()
    client = Client(rows)
    with redirect_stdout(buf):
        code = p.list_closed(client)
    out = buf.getvalue()
    assert code == 0 and client.writes == [], (code, client.writes)
    assert "CTY A" in out and "CTY B" not in out and "2건 중 사유 company_unconfirmed 1건" in out, out
    assert "0912345678" not in out and "bí mật" not in out


if __name__ == "__main__":
    for name, fn in list(globals().items()):
        if name.startswith("test_"):
            fn()
    print("OK")
