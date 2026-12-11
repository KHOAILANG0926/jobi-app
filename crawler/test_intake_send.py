"""수집기 → 받는 곳 넘기기(#1503 7-2) 시험. 네트워크·열쇠 없음 — 받는 곳 답은 가짜로 넣는다."""
from __future__ import annotations

import json
import os
import stat
import sys
import tempfile
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))

import ingest_gateway as g  # noqa: E402
import intake_send as s  # noqa: E402
import sites_extract as x  # noqa: E402

JOB = {"source": "muaban", "source_id": "71", "source_url": "https://muaban.net/x-id71", "title": "NV kho", "description": "Tuyển NV kho. LH 0912345678",
       "employer_phone": "0912345678", "_company_from_text": True, "_site_contacts": ["x"]}


def run():
    spool = tempfile.mkdtemp()
    os.environ["INTAKE_SPOOL_DIR"] = spool
    before, key = g.INTAKE_CHANNELS, os.environ.pop("INTAKE_RECEIVE_KEY", None)
    try:
        # 켜짐 조건: 전환한 수집원 + 받기 전용 열쇠 둘 다
        g.INTAKE_CHANNELS = frozenset({"crawler_muaban"})
        assert not s.enabled("muaban"), "열쇠 없으면 보내지 않는다(추출 시험은 아무 데도 저장 안 함)"
        os.environ["INTAKE_RECEIVE_KEY"] = "k" * 40
        assert s.enabled("muaban") and not s.enabled("facebook"), "전환한 수집원만"
        g.INTAKE_CHANNELS = frozenset()
        assert not s.enabled("muaban"), "전환 전에는 열쇠가 있어도 보내지 않는다"
        g.INTAKE_CHANNELS = frozenset({"crawler_muaban"})

        # 보낸 묶음: 안쪽 표시 칸은 빼고(_company_from_text만), 읽은 시각을 함께
        sent = []
        ok = lambda body: (sent.append(body), (200, {"status": "registered", "job_ids": [7]}))[1]  # noqa: E731
        out = s.send(JOB, post=ok)
        assert out == {"kind": "done", "status": "registered", "job_ids": [7]}, out
        assert "_site_contacts" not in sent[0]["job"] and sent[0]["job"]["_company_from_text"] is True and sent[0]["read_at"], sent
        assert os.listdir(spool) == [], "보낸 글은 쌓지 않는다"

        # 받는 곳이 받지 않겠다고 한 글(400·409)은 쌓지 않는다 — 다시 보내도 같다
        assert s.send(JOB, post=lambda b: (409, {"error": "source_not_switched"})) == {"kind": "refused", "status": "source_not_switched"}
        assert s.send(JOB, post=lambda b: (400, {"error": "invalid_request"}))["kind"] == "refused" and os.listdir(spool) == []

        # 못 보낸 글(연결 실패·5xx)은 이 PC만 읽는 파일로 쌓는다. 같은 글은 한 번만.
        assert s.send(JOB, read_at="2026-12-11T01:00:00+00:00", post=lambda b: (0, {})) == {"kind": "retry", "status": "unreachable"}
        assert s.send(JOB, read_at="2026-12-11T01:00:00+00:00", post=lambda b: (503, {"error": "hold_store_failed"}))["status"] == "hold_store_failed"
        files = os.listdir(spool)
        assert len(files) == 1, files
        assert stat.S_IMODE(os.stat(os.path.join(spool, files[0])).st_mode) == 0o600 and stat.S_IMODE(os.stat(spool).st_mode) == 0o700
        other = {**JOB, "source_id": "72", "source_url": "https://muaban.net/x-id72"}
        s.send(other, read_at="2026-12-11T01:01:00+00:00", post=lambda b: (0, {}))
        assert len(os.listdir(spool)) == 2

        # 다시 보내기: 받는 곳이 답하지 않으면 멈추고 그대로 둔다 → 다음에 보내지면 지운다(읽은 시각은 처음 읽은 때 그대로)
        assert s.resend(post=lambda b: (0, {})) == {"sent": 0, "refused": 0, "left": 2}
        again = []
        assert s.resend(post=lambda b: (again.append(b), (200, {"status": "held"}))[1]) == {"sent": 2, "refused": 0, "left": 0}
        assert {b["read_at"] for b in again} == {"2026-12-11T01:00:00+00:00", "2026-12-11T01:01:00+00:00"} and os.listdir(spool) == []
        s.send(JOB, post=lambda b: (0, {}))
        assert s.resend(post=lambda b: (409, {"error": "source_not_switched"})) == {"sent": 0, "refused": 1, "left": 0}
        s.send(JOB, post=lambda b: (0, {})); s.send(other, post=lambda b: (0, {}))
        assert s.resend(limit=1, post=lambda b: (200, {}))["left"] == 1, "실행당 상한"
        for f in os.listdir(spool):
            os.remove(os.path.join(spool, f))

        # 수집기 연결(sites_extract.report): 정기 운영 모드 + 전환한 수집원 → 받는 곳으로만, 옛 저장 준비 목록에는 넣지 않는다(한쪽만)
        rec = x.market_record({"source": "muaban", "source_id": "71", "source_url": "https://muaban.net/x-id71", "title": "NV kho", "company": "A",
                               "body": "Tuyển NV kho. LH 0912345678", "address": "Bắc Ninh", "salary_text": ""})
        handed = []
        orig = s.send
        s.send = lambda job, **kw: (handed.append(job), {"kind": "done"})[1]
        try:
            x.COLLECTED.clear(); x.HANDED.clear()
            x.HAND_OFF = False
            x.report(3, dict(rec), set())
            assert len(x.COLLECTED) == 1 and handed == [], "추출 시험·단건 실행은 받는 곳으로 보내지 않는다"
            x.COLLECTED.clear(); x.HAND_OFF = True
            x.report(3, dict(rec), set())
            assert x.COLLECTED == [] and len(handed) == 1 and x.HANDED == ["done"], "전환한 수집원: 받는 곳으로만"
            assert handed[0]["source"] == "muaban" and handed[0]["title"] == "NV kho"
            assert handed[0].get("category") and handed[0]["origin"] == "crawler" and handed[0]["admin_hidden"] is False, "업종 분류는 옛 저장 단계와 같은 함수로 붙여 보낸다"
            g.INTAKE_CHANNELS = frozenset()
            x.report(3, dict(rec), set())
            assert len(x.COLLECTED) == 1 and len(handed) == 1, "전환 안 한 수집원: 옛 저장 준비 목록으로만"
        finally:
            s.send = orig
            x.HAND_OFF = False
            x.COLLECTED.clear(); x.HANDED.clear()
    finally:
        g.INTAKE_CHANNELS = before
        os.environ.pop("INTAKE_SPOOL_DIR", None)
        os.environ.pop("INTAKE_RECEIVE_KEY", None)
        if key is not None:
            os.environ["INTAKE_RECEIVE_KEY"] = key
    print("OK intake send")


if __name__ == "__main__":
    run()
