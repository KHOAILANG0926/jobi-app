"""대표 제공 글 1건 → 받는 곳(api/intake.js) — 대표 2026-12-12 "입구는 api/intake 하나 … 수집기가 보내는 것과 같은 형식으로".

대표가 직접 준 글(본문·원문 글 주소·사진 주소)을 Facebook 수집기가 새 공고를 넘길 때와 같은 변환(parse_post → to_db_payload)·같은 보내기(intake_send)로
받는 곳에 보낸다. 새 입구가 아니다 — 판정(회사 이름·주소·위치·직업분류·연락처·중복·공개)은 전부 받는 곳이 하고, 받는 곳이 거절·보류하면 그 답을 그대로 찍는다.
- 열쇠는 받기 전용 열쇠 하나뿐이다(intake_send가 읽는다 — DB 열쇠 없음). 그래서 수집기의 '회사 이름 미리 읽기'(DB 열쇠로만 되는 서버 읽기)는
  열쇠 없는 미리 보기와 같게 건너뛴다. 회사 이름은 받는 곳이 원문에서 AI로 읽는다(_company_from_text).
- 입력은 실행 이벤트 파일(GITHUB_EVENT_PATH의 inputs)에서 읽는다 — 실행 설정의 환경 값·명령 줄로 받지 않는다(실행 기록에 찍히지 않게).
- 공개 저장소다: 본문·회사 이름·전화번호·글 주소·사진 주소는 어디에도 출력하지 않는다. 내는 것은 처리 결과·공고 번호·사유 종류·시각뿐이고,
  답 글자 안의 8자리 이상 숫자·주소는 한 번 더 가린다. 오류는 종류 이름만 낸다.
수동 실행(.github/workflows/intake-manual.yml)만 부른다.
"""
from __future__ import annotations

import json
import os
import re
import sys
from datetime import datetime, timezone
from pathlib import Path
from urllib.parse import parse_qsl, urlencode, urlsplit, urlunsplit

sys.path.insert(0, str(Path(__file__).resolve().parent))

import crawl_facebook  # noqa: E402 — 글 → 공고 묶음 변환은 Facebook 수집기 것 그대로(parse_post·to_db_payload)
import ingest_gateway  # noqa: E402
import intake_send  # noqa: E402

DEFAULT_SOURCE = "대표 제공(원문 Facebook 등)"
FACEBOOK_HOSTS = ("facebook.com", "fb.com", "fb.watch")
KEPT_QUERY = ("story_fbid", "id", "fbid", "v", "multi_permalinks")  # 글을 가리키는 칸만 남긴다(나머지는 추적 값)
ANSWER_KEYS = ("status", "kind", "reason", "error", "job_ids", "job_id", "held_branches", "published", "unpublished",
               "branches", "unfound", "deferred", "occupation", "work_days", "ms", "received_at", "done_at")
REPLAY_LIMIT = 20  # 보관 원문 다시 판정 한 번에 받는 공고 번호 수 상한


class BadInput(ValueError):
    """입력 모양 오류 — 받는 곳에 보내지 않는다. 글자는 사유 종류만 담는다(입력 값 없음)."""


def source_url(link: str) -> str | None:
    """대표가 준 글 주소 → 원문 주소(DB 전용, 화면에 나가지 않음). Facebook 글 번호가 읽히면 수집기와 같은 모양
    (facebook_source_url — 수집기가 모은 같은 글과 같은 공고로 판정되게), 아니면 추적 값만 떼고 그대로."""
    link = (link or "").strip()
    if not link:
        return None
    parts = urlsplit(link)
    if parts.scheme not in ("http", "https") or not parts.netloc:
        raise BadInput("link_not_url")
    host = parts.netloc.lower().removeprefix("www.").removeprefix("m.").removeprefix("web.")
    if not any(host == h or host.endswith("." + h) for h in FACEBOOK_HOSTS):
        return urlunsplit((parts.scheme, parts.netloc, parts.path, parts.query, ""))
    same = crawl_facebook.facebook_source_url(f"id:{crawl_facebook.extract_post_id(link)}")
    if same:
        return same
    query = urlencode([(k, v) for k, v in parse_qsl(parts.query) if k in KEPT_QUERY])
    return urlunsplit(("https", "www.facebook.com", parts.path, query, ""))


def image_urls(raw: str) -> list[str]:
    """사진 주소 여러 개(줄바꿈·공백·쉼표로 나눔). 주소 모양이 아니면 입력 오류."""
    urls = [u for u in re.split(r"[\s,]+", raw or "") if u]
    for u in urls:
        p = urlsplit(u)
        if p.scheme not in ("http", "https") or not p.netloc:
            raise BadInput("image_not_url")
    return urls


def build_job(text: str, link: str = "", images: str = "", source: str = DEFAULT_SOURCE) -> dict:
    """수집기가 받는 곳에 넘기는 것과 같은 묶음(save_to_supabase의 넘기기 줄과 같은 조립). 회사 이름은 받는 곳이 원문에서 읽는다."""
    text, source = (text or "").strip(), (source or "").strip() or DEFAULT_SOURCE
    if not text:
        raise BadInput("text_empty")
    job = crawl_facebook.parse_post({"text": text, "images": image_urls(images), "location": ""})
    payload = crawl_facebook.to_db_payload(job)
    url = source_url(link)
    if url:
        payload["source_url"] = url
    return {**payload, "source": source, "_company_from_text": True}


def safe(value):
    """답에서 로그에 내도 되는 모양만: 숫자·참거짓은 그대로, 글자는 8자리 이상 숫자와 주소를 가린다."""
    if isinstance(value, bool) or isinstance(value, (int, float)) or value is None:
        return value
    if isinstance(value, list):
        return [safe(v) for v in value[:20]]
    if isinstance(value, dict):
        return {str(k)[:40]: safe(v) for k, v in list(value.items())[:20]}
    text = re.sub(r"https?://\S+", "(주소 가림)", str(value)[:200])
    return text if re.fullmatch(r"\d{4}-\d{2}-\d{2}T[\d:.]+(?:Z|[+-]\d{2}:\d{2})", text) else re.sub(r"\d[\d .\-]{6,}\d", "(숫자 가림)", text)


def report(status: int, got: dict, *, dry_run: bool, read_at: str) -> list[str]:
    """실행 기록·요약에 낼 줄(처리 결과와 시각뿐)."""
    answer = {k: safe(got[k]) for k in ANSWER_KEYS if k in (got or {})}
    lines = [f"- 받는 곳 답: HTTP {status or '연결 실패·시간 초과'}{' (저장 없는 시험 실행)' if dry_run else ''}",
             f"- 처리 결과: {json.dumps(answer, ensure_ascii=False)}",
             f"- 보낸 시각: {read_at} · 받은 시각: {answer.get('received_at', '-')} · 처리 끝: {answer.get('done_at', '-')}"]
    return lines


def inputs(path: str | None = None) -> dict:
    data = json.loads(Path(path or os.environ["GITHUB_EVENT_PATH"]).read_text("utf-8"))
    return {k: ("" if v is None else str(v)) for k, v in (data.get("inputs") or {}).items()}


def replay_ids(raw: str) -> list[int]:
    """보관 원문 다시 판정할 공고 번호(쉼표·공백 구분). 숫자가 아니거나 너무 많으면 입력 오류."""
    parts = [p for p in re.split(r"[\s,]+", raw or "") if p]
    if not all(p.isdigit() and 0 < int(p) < 10**9 for p in parts):
        raise BadInput("replay_not_number")
    if len(parts) > REPLAY_LIMIT:
        raise BadInput("replay_too_many")
    return list(dict.fromkeys(int(p) for p in parts))


def replay_lines(job_id: int, status: int, got: dict) -> list[str]:
    """다시 판정 답 → 공고별 비교 줄(수정 전 = 지금 저장된 같은 글의 공고, 수정 뒤 = 보관 원본을 지금 코드로 판정한 지점 공고). 숫자·주소는 safe로 가린다."""
    got = got if isinstance(got, dict) else {}
    head = f"### 공고 {job_id} — HTTP {status or '연결 실패·시간 초과'} · 판정 {safe(got.get('kind', got.get('error', '-')))}" + (f" · 사유 {safe(got.get('reason'))}" if got.get("reason") else "") + f" · {safe(got.get('ms', '-'))}ms"
    lines = [head]
    for label, key in (("수정 전(저장된 공고)", "before"), ("수정 뒤(다시 판정)", "after")):
        rows = got.get(key) if isinstance(got.get(key), list) else []
        lines.append(f"- {label}: {len(rows)}건")
        for r in rows[:REPLAY_LIMIT]:
            r = r if isinstance(r, dict) else {}
            lines.append("  - " + " · ".join(f"{k} {json.dumps(safe(r.get(k)), ensure_ascii=False)}" for k in ("id", "title", "company", "location", "occupation_code", "pin", "public") if k in r))
    for key, label in (("unfound", "못 찾은 지점"), ("deferred", "지금 확인 못 한 지점")):
        if got.get(key):
            lines.append(f"- {label}: {json.dumps(safe(got.get(key)), ensure_ascii=False)}")
    return lines


def run_replay(ids: list[int], *, post=None, out=print) -> int:
    lines, ok = [], True
    for job_id in ids:
        try:
            status, got = intake_send.replay(job_id, post=post)
        except Exception as exc:  # noqa: BLE001
            status, got = 0, {"error": type(exc).__name__}
        ok = ok and status == 200
        lines += replay_lines(job_id, status, got)
    for line in lines:
        out(line)
    summary = os.getenv("GITHUB_STEP_SUMMARY")
    if summary:
        with open(summary, "a", encoding="utf-8") as f:
            f.write("## 보관 원문 다시 판정(저장 없음)\n\n" + "\n".join(lines) + "\n")
    return 0 if ok else 1


def main(event_path: str | None = None, *, post=None, out=print) -> int:
    try:
        got_in = inputs(event_path)
        ids = replay_ids(got_in.get("replay_job_ids", ""))
    except BadInput as exc:
        out(f"- 보내지 않음(입력 오류): {exc}")
        return 2
    if ids:
        if not intake_send.has_key() and post is None:
            out("- 보내지 않음: 받기 전용 열쇠 없음")
            return 2
        return run_replay(ids, post=post, out=out)
    try:
        dry_run = got_in.get("dry_run", "").lower() == "true"
        job = build_job(got_in.get("text", ""), got_in.get("link", ""), got_in.get("images", ""), got_in.get("source", ""))
    except BadInput as exc:
        out(f"- 보내지 않음(입력 오류): {exc}")
        return 2
    except Exception as exc:  # noqa: BLE001 — 입력 글이 오류 글자에 섞여 나가지 않게 종류만
        out(f"- 보내지 않음(준비 오류): {type(exc).__name__}")
        return 2
    if not intake_send.has_key() and post is None:
        out("- 보내지 않음: 받기 전용 열쇠 없음")
        return 2
    lines = [f"- 받는 곳이 받는 수집원인가: {'예' if ingest_gateway.uses_intake(job['source']) else '아니오 — 한국 수집원은 받는 곳이 거절'} ({ingest_gateway.channel_for(job['source'])})",
             f"- 보낸 칸: 본문 {len(job.get('source_text') or '')}자 · 글 주소 {'있음' if job.get('source_url') else '없음'} · 사진 {len(job.get('images') or [])}장 · 전화 {'있음' if job.get('employer_phone') else '없음'} · Zalo {'있음' if job.get('contact_zalo') else '없음'}"]
    read_at = datetime.now(timezone.utc).isoformat()
    try:
        status, got = intake_send.ask(job, read_at=read_at, dry_run=dry_run, post=post)
    except Exception as exc:  # noqa: BLE001
        out(f"- 보내기 오류: {type(exc).__name__}")
        return 1
    lines += report(status, got if isinstance(got, dict) else {}, dry_run=dry_run, read_at=read_at)
    for line in lines:
        out(line)
    summary = os.getenv("GITHUB_STEP_SUMMARY")
    if summary:
        with open(summary, "a", encoding="utf-8") as f:
            f.write("## 대표 제공 글 → 받는 곳\n\n" + "\n".join(lines) + "\n")
    return 0 if status == 200 else 1


if __name__ == "__main__":
    sys.exit(main())
