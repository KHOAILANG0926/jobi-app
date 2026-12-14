"""수집기 → 받는 곳(api/intake.js) 넘기기 — 작업 그룹 #1503 7-2(대표 2026-12-11 "3분 이내 앱 공개" 큰 틀 ①).

수집기가 글 하나를 읽자마자 받는 곳으로 보낸다(수집 실행이 끝나기를 기다리지 않는다). 베트남 수집원은 모두 보낸다
(한국 수집원은 보내지 않음 — ingest_gateway.uses_intake, 받는 곳도 같은 판정).

- 열쇠는 받기 전용 열쇠(INTAKE_RECEIVE_KEY, 원문 1건 보내기만 됨 — DB 관리자 열쇠 아님)다. 열쇠·원문·번호는 출력하지 않는다.
- 보내지 못한 글(연결 실패·시간 초과·받는 곳 5xx·받기 전용 열쇠 없음)은 DB 연결이 있는 실행(GitHub 저장 단계 — 실행이 끝나면 파일이 사라짐)이면
  서버 보류함(held, 비공개)에 원문을 읽은 시각과 함께 넣어 받는 곳의 보류함 다시 확인(retryHeld)이 같은 처리로 이어받고,
  DB 연결이 없는 실행(VPS 수집기)은 수집기 상태 폴더에 쌓아 두고(이 PC만 읽는 파일) 다음 실행 첫머리에 다시 보낸다 — 공고를 잃지 않는다.
  받는 곳이 받지 않겠다고 답한 글(요청 모양 오류 400·받지 않는 수집원 409)은 다시 보내도 같으므로 쌓지 않고 사유만 돌려준다.
- 수집원 사이트로 가는 요청은 이 모듈이 만들지 않는다. 받는 곳 응답을 기다리는 동안 수집원 요청 간격은 늘어날 뿐 줄지 않는다(대기·상한·계정 잠금 장치는 그대로).
"""
from __future__ import annotations

import hashlib
import json
import os
import urllib.error
import urllib.request
from datetime import datetime, timezone
from pathlib import Path

import ingest_gateway
import seen_state

INTAKE_URL = os.getenv("INTAKE_URL", "https://viecganban.vn/api/intake")
TIMEOUT_SECONDS = 300  # 받는 곳 처리 상한(api/intake.js maxDuration)과 같게 — 그보다 먼저 끊으면 처리 중인 글을 또 보내게 된다
RESEND_PER_RUN = 20    # 실행 한 번에 다시 보내는 상한(수집 하루 상한 20건과 같은 선)
RETRYABLE = "retry"


class NotDelivered(RuntimeError):
    """받는 곳에 닿지 못했고 서버 보류함에도 넣지 못한 글 — 저장 단계 수집기(Vieclam24h·Facebook)가 이 글을 처리 완료로 세지 않게 오류로 올린다(다음 실행에서 다시 만남)."""


def _key() -> str:
    return os.getenv("INTAKE_RECEIVE_KEY", "")


def enabled(source: object) -> bool:
    """이 수집원의 글을 받는 곳으로 넘기는가(한국 제외). 받기 전용 열쇠가 없는 실행도 넘기는 경로를 탄다 — send가 보내지 않고 쌓아 두며(retry),
    열쇠가 있는 다음 실행 첫머리(resend)에 다시 보낸다. 추출 시험은 넘기기를 켜지 않는다(호출하는 쪽)."""
    return ingest_gateway.uses_intake(source)


def spool_dir() -> Path:
    return Path(os.path.expanduser(os.getenv("INTAKE_SPOOL_DIR", f"{seen_state.STATE_DIR}/intake-spool")))


def _post(body: dict) -> tuple[int, dict]:
    """(HTTP 상태, 응답 JSON). 연결 실패·시간 초과는 (0, {})."""
    req = urllib.request.Request(INTAKE_URL, data=json.dumps(body, ensure_ascii=False, default=str).encode("utf-8"), method="POST",
                                 headers={"content-type": "application/json", "authorization": f"Bearer {_key()}"})
    try:
        with urllib.request.urlopen(req, timeout=TIMEOUT_SECONDS) as res:  # noqa: S310 — 고정 주소(INTAKE_URL)
            return res.status, json.loads(res.read().decode("utf-8") or "{}")
    except urllib.error.HTTPError as exc:
        try:
            return exc.code, json.loads(exc.read().decode("utf-8") or "{}")
        except Exception:  # noqa: BLE001 — 응답 글이 JSON이 아니어도 상태 코드는 쓴다
            return exc.code, {}
    except Exception:  # noqa: BLE001 — 연결 실패·시간 초과: 다시 보낼 대상
        return 0, {}


def _outcome(status: int, got: dict) -> dict:
    """받는 곳 답을 수집기가 쓸 결과로. kind: done(받는 곳이 처리 끝 — 등록·보류·제외 모두) / refused(다시 보내도 같음) / retry(다시 보낼 것)."""
    if status == 200:
        return {"kind": "done", "status": str(got.get("status") or ""), "job_ids": list(got.get("job_ids") or [])}
    if status in (400, 409):
        return {"kind": "refused", "status": str(got.get("error") or f"http_{status}")}
    return {"kind": RETRYABLE, "status": str(got.get("error") or (f"http_{status}" if status else "unreachable"))}


def _spool(body: dict) -> None:
    folder = spool_dir()
    folder.mkdir(parents=True, exist_ok=True)
    os.chmod(folder, 0o700)
    text = json.dumps(body, ensure_ascii=False, sort_keys=True, default=str)
    path = folder / f"{hashlib.sha256(text.encode('utf-8')).hexdigest()[:32]}.json"  # 같은 글은 같은 파일(두 번 쌓지 않음)
    fd = os.open(path, os.O_WRONLY | os.O_CREAT | os.O_TRUNC, 0o600)
    with os.fdopen(fd, "w", encoding="utf-8") as f:
        f.write(text)


def _body(job: dict, read_at: str | None) -> dict:
    """받는 곳에 보내는 묶음(수집기·1건 실행 공통). 밑줄 칸은 받는 곳이 정한 것(_company_from_text)만 보낸다."""
    return {"job": {k: v for k, v in job.items() if not k.startswith("_") or k == "_company_from_text"},
            "read_at": read_at or datetime.now(timezone.utc).isoformat()}


def ask(job: dict, *, read_at: str | None = None, dry_run: bool = False, post=None) -> tuple[int, dict]:
    """글 1건을 보내고 받는 곳 답(HTTP 상태, 답 JSON)을 그대로 돌려준다 — 사람이 결과를 바로 보는 1건 실행(intake_manual)용.
    쌓아 두지 않는다(다시 보내기는 사람이 실행을 다시 한다). dry_run=True는 받는 곳의 저장 없는 시험 실행(판정 종류·걸린 시간만 답함)."""
    body = _body(job, read_at)
    if dry_run:
        body["dry_run"] = True
    return (post or _post)(body)


UNDELIVERED = "intake_undelivered"  # 서버 보류함에 넣을 때의 사유 글자
KEPT = "kept"  # 닿지 못했지만 서버 보류함에 넣었다 — 받는 곳이 이어받으므로 수집기가 다시 보낼 필요 없음


def send(job: dict, *, read_at: str | None = None, new_only: bool = False, post=None, client=None) -> dict:
    """글 1건을 받는 곳으로 보낸다. 밑줄 칸은 받는 곳이 정한 것(_company_from_text)만 보낸다. new_only = 수동 1건 저장(기존 공고·보류함을 건드리지 않음).
    못 보냈으면: client(DB 연결)가 있으면 서버 보류함(held)에 넣고 kept로, 없거나 넣지 못하면 쌓아 두고 retry로 답한다."""
    body = _body(job, read_at)
    if new_only:
        body["new_only"] = True  # 수동 1건 저장: 받는 곳이 그 글만 새 공고로 처리(기존 공고 보완·보류함 다시 확인 없음)
    out = _outcome(*(post or _post)(body)) if _key() else {"kind": RETRYABLE, "status": "no_receive_key"}  # 열쇠 없음 = 닿지 못한 글과 같은 길
    if out["kind"] == RETRYABLE:
        if client is not None:
            try:
                ingest_gateway.hold_job(client, body["job"], UNDELIVERED, "held", read_at=body["read_at"], undelivered=True)  # 보관을 다시 읽어 확인한 뒤에만 kept
                return {"kind": KEPT, "status": out["status"]}
            except ingest_gateway.HoldStoreError:
                pass  # 서버에 못 넣었으면 아래처럼 쌓아 두고 retry(수집기가 처리 완료로 세지 않음)
        _spool(body)
    return out


def resend(limit: int = RESEND_PER_RUN, *, post=None) -> dict:
    """쌓아 둔 글을 오래된 것부터 다시 보낸다(수집 실행 첫머리). 받는 곳이 답하지 않으면 거기서 멈춘다 — 남은 글은 그대로 다음 실행에."""
    counts = {"sent": 0, "refused": 0, "left": 0}
    folder = spool_dir()
    files = sorted(folder.glob("*.json"), key=lambda p: p.stat().st_mtime) if folder.is_dir() and _key() else []  # 열쇠 없으면 보내지 않고 남겨 둔다
    for i, path in enumerate(files):
        if i >= limit:
            break
        try:
            body = json.loads(path.read_text("utf-8"))
        except Exception:  # noqa: BLE001 — 깨진 파일은 다시 보낼 수 없다. 지우지 않고 이름만 바꿔 남긴다
            path.rename(path.with_suffix(".bad"))
            continue
        out = _outcome(*(post or _post)(body))
        if out["kind"] == RETRYABLE:
            break
        path.unlink()
        counts["sent" if out["kind"] == "done" else "refused"] += 1
    counts["left"] = len(list(folder.glob("*.json"))) if folder.is_dir() else 0
    return counts


HELD_RETRY_PER_RUN = 5  # 받는 곳 보류함 다시 확인 요청 상한(실행 한 번) — Python 보류함 다시 확인(한 번에 5건)과 같은 선


def retry_held(limit: int = HELD_RETRY_PER_RUN, *, company: str | None = None, post=None) -> tuple[list[str], str] | None:
    """받는 곳의 보류함 다시 확인(서버 retryHeld)을 부른다 — 묶음 {"retry_held": true}(글 없음), 답 200 {"retried": 처리 결과 또는 null}.
    company(보류함 회사 이름, 정확히 일치 — 수동 실행의 HOLD_ONLY)가 있으면 묶음에 {"company": 그 글자}를 그대로 더해 받는 곳도 그 회사 줄만 본다.
    null(다시 확인할 때가 된 줄 없음)이 나오면 멈추고, 아니면 limit번까지. (처리 결과 목록, 멈춘 사유 — 정상 끝은 '')를 돌려준다.
    받기 전용 열쇠가 없으면 None(부르지 않음). 원문·번호는 오가지 않는다(답의 처리 결과 글자만)."""
    if not _key():
        return None
    body: dict = {"retry_held": True, **({"company": company} if company else {})}
    done: list[str] = []
    for _ in range(limit):
        status, got = (post or _post)(body)
        if status != 200:
            return done, (str(got.get("error") or f"http_{status}") if status else "unreachable")
        retried = got.get("retried")
        if retried is None:
            break
        done.append(str(retried)[:40])
    return done, ""
