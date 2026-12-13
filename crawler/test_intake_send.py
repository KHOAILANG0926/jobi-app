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

JOB = {"source": "muaban", "source_id": "71", "source_url": "https://muaban.net/x-id71", "title": "NV kho", "description": "Tuyển NV kho. LH 0912345678",
       "employer_phone": "0912345678", "_company_from_text": True, "_site_contacts": ["x"]}


def run():
    spool = tempfile.mkdtemp()
    os.environ["INTAKE_SPOOL_DIR"] = spool
    key = os.environ.pop("INTAKE_RECEIVE_KEY", None)
    try:
        # 받기 전용 열쇠가 없어도 넘기는 경로는 같다: 보내지 않고 쌓아 두며(retry), 다시 보내기도 열쇠가 생길 때까지 그대로 둔다
        assert s.enabled("muaban") and not s.enabled("korea_facebook")
        called = []
        assert s.send(JOB, read_at="2026-12-11T00:59:00+00:00", post=lambda b: (called.append(b), (200, {}))[1]) == {"kind": "retry", "status": "no_receive_key"}
        assert called == [] and len(os.listdir(spool)) == 1, "열쇠 없으면 보내지 않고 쌓는다"
        assert s.resend(post=lambda b: (called.append(b), (200, {}))[1]) == {"sent": 0, "refused": 0, "left": 1} and called == []
        os.environ["INTAKE_RECEIVE_KEY"] = "k" * 40
        assert s.resend(post=lambda b: (called.append(b), (200, {}))[1]) == {"sent": 1, "refused": 0, "left": 0}
        assert called[0]["read_at"] == "2026-12-11T00:59:00+00:00", "쌓아 둔 글은 처음 읽은 시각 그대로"
        assert s.enabled("muaban") and s.enabled("facebook") and not s.enabled("korea_facebook"), "한국 수집원은 보내지 않는다"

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

        # DB 연결이 있는 실행(GitHub 저장 단계 — 실행이 끝나면 파일이 사라짐): 닿지 못한 글은 서버 보류함(held)에 원문을 읽은 시각과 함께 —
        # 받는 곳의 보류함 다시 확인(retryHeld)이 이어받는다. 실행기 파일에 쌓지 않는다.
        rows = []

        class _T:
            def upsert(self, row, **_k): rows.append(row); return self
            def execute(self): return None

        class _DB:
            def table(self, name): assert name == "research_artifacts"; return _T()
        kept = s.send(JOB, read_at="2026-12-11T02:00:00+00:00", post=lambda b: (0, {}), client=_DB())
        assert kept == {"kind": s.KEPT, "status": "unreachable"} and os.listdir(spool) == [], kept
        row = rows[0]
        assert row["kind"] == "location-hold" and row["meta"]["status"] == "held" and row["meta"]["reason"] == s.UNDELIVERED, row["meta"]
        assert row["meta"]["read_at"] == "2026-12-11T02:00:00+00:00" and row["payload"]["source"] == "muaban" and "_site_contacts" not in row["payload"], row
        os.environ.pop("INTAKE_RECEIVE_KEY")
        assert s.send(JOB, post=lambda b: (200, {}), client=_DB())["kind"] == s.KEPT and len(rows) == 2, "열쇠 없는 GitHub 실행도 서버 보류함으로"
        os.environ["INTAKE_RECEIVE_KEY"] = "k" * 40

        class _Down:
            def table(self, name): raise RuntimeError("db down")
        assert s.send(JOB, post=lambda b: (0, {}), client=_Down())["kind"] == "retry" and len(os.listdir(spool)) == 1, "서버 보류함에 못 넣으면 쌓아 두고 retry(처리 완료 아님)"
        for f in os.listdir(spool):
            os.remove(os.path.join(spool, f))

    finally:
        os.environ.pop("INTAKE_SPOOL_DIR", None)
        os.environ.pop("INTAKE_RECEIVE_KEY", None)
        if key is not None:
            os.environ["INTAKE_RECEIVE_KEY"] = key
    print("OK intake send")


if __name__ == "__main__":
    run()
