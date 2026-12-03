"""수집원 공통 단건 등록(Lee 2026-12-03 A안, #872 체크리스트 19·20).

VPS(수집기, DB 열쇠 없음)가 만든 등록 입구 값 1건(sites_extract payload — marketplace_parse.to_ingest_job 모양)을
GitHub 서버(ops-keys, 사이트 접속 없음)에서 기존 공통 단계만 거쳐 기존 등록 입구 하나로 보낸다(새 판정·별도 경로 없음):
  ① 업종 분류(classifier — Facebook 수집기와 같은 함수) ② 공식 직업분류(occupation_fields, R8)
  ③ 공고 정책(crawler_policy_errors — 사무·전문 영업 등 제외) ④ 연락처 공개 기준(has_enough_contact·has_email_contact)
  ⑤ ingest_gateway.ingest_job — 마감 보류(#973)·위치 확인(Google→VietMap→Goong, 못 찾으면 보류함)·회사 판정·DB 중복·공개 게이트.
③④에 걸리면 저장하지 않고 이유만 출력한다. 공개 여부는 DB 공개 게이트가 정한다.

사용: python payload_save.py <payload.json> [--confirm-write] [--hidden]
  payload.json = 공고 1건(객체) 또는 {"items": [{route, reason, job}, …]}(sites_extract 추출 결과, 최대 20건 — ingest는 입구, 그 밖은 보류함 review)
  --confirm-write 없으면 ①~④ 결과만 출력(열쇠 불필요, 저장 없음).
  --hidden: 관리자 숨김으로 저장(체크리스트 19 저장 검증 — 공개 안 됨, 보류함 재확인 대기열도 건드리지 않음). 없으면 일반 등록(20).
"""
from __future__ import annotations

import argparse
import json
import os
import sys

from classifier import classify, classify_subcategory, map_to_new_taxonomy
from job_criteria import has_email_contact, has_enough_contact
from job_posting_policy import crawler_policy_errors
from occupation_classifier import occupation_fields

REQUIRED = ("title", "source", "source_id", "source_text", "source_url")


def prepare(payload: dict, *, hidden: bool = False) -> tuple[dict, list[str]]:
    """(입구에 보낼 공고, 저장하지 않을 이유 목록). 원문 칸은 바꾸지 않고 판정 칸만 더한다."""
    job = {k: v for k, v in payload.items() if not k.startswith("_")}
    problems = [f"{k} 없음" for k in REQUIRED if not str(job.get(k) or "").strip()]
    text = job.get("source_text") or job.get("description") or ""
    category = classify(job.get("title") or "", job.get("company") or "", text)
    sub = classify_subcategory(category, job.get("title") or "", job.get("company") or "", text)
    job["category"], job["subcategory"] = map_to_new_taxonomy(category, sub)
    job.update(occupation_fields(job))
    job.setdefault("origin", "crawler")
    job["active"] = True
    job["admin_hidden"] = bool(hidden)
    problems += crawler_policy_errors(job)
    if not (has_enough_contact(job.get("employer_phone"), job.get("contact_zalo")) or has_email_contact(job.get("description"), text)):
        problems.append("연락처 없음(공개 기준 8자리·이메일)")
    return job, problems


def summary(job: dict) -> str:
    return (f"제목 {job.get('title', '')[:60]} | 회사 {job.get('company', '')[:40]} | 업종 {job.get('category')}/{job.get('subcategory')}"
            f" | 직업코드 {job.get('occupation_code') or '미분류'} | 마감 {job.get('application_deadline') or '없음'}"
            f" | 형태 {job.get('employment_type') or '없음'} | 숨김 {job.get('admin_hidden')}")


MAX_BATCH = 20  # 하루 상한(상세 20건)과 같음 — 한 실행이 그보다 많이 저장하지 않는다


def save_batch(items: list, *, confirm: bool, hidden: bool, client=None) -> int:
    """여러 건(sites_extract 추출 결과). 1차 판정 ingest는 공통 단계 뒤 등록 입구, hold_review(연락처 없음 등)는
    기존 보류함(review)에 원문 그대로 비공개 보존(CLAUDE.md 「공고 수집 소스 규칙」 1 — 영구 제외 아님). 한 건 실패는 그 건만 실패로 세고 계속."""
    if len(items) > MAX_BATCH:
        print(f"::error::한 번에 {MAX_BATCH}건까지(받은 {len(items)}건)")
        return 1
    if confirm:
        if client is None:
            print("::error::저장할 DB 연결 없음")
            return 1
        import ingest_gateway
    counts = {"saved": 0, "held": 0, "skipped": 0, "failed": 0}
    for it in items:
        job, route, reason = (it or {}).get("job") or {}, (it or {}).get("route"), (it or {}).get("reason") or ""
        if route == "ingest":
            ready, problems = prepare(job, hidden=hidden)
            print("준비:", summary(ready))
            if problems:
                print("  저장 안 함 — " + "; ".join(problems))
                counts["skipped"] += 1
                continue
            if not confirm:
                continue
            try:
                print(f"  ::notice::저장: 공고 {ingest_gateway.ingest_job(client, ready)} (숨김 {ready['admin_hidden']})")
                counts["saved"] += 1
            except Exception as exc:  # noqa: BLE001 — 위치 확인 실패·마감·규칙 거부는 입구가 보류함에 남김; 이유만 출력하고 다음 건
                print(f"  등록 입구 거부·보류: {str(exc)[:200]}")
                counts["failed"] += 1
        else:
            print(f"보류(1차 판정 {route}: {reason}): {str(job.get('title', ''))[:60]}")
            if not confirm:
                continue
            try:
                ingest_gateway.hold_job(client, job, reason or "review", ingest_gateway.REVIEW_STATUS)
                counts["held"] += 1
            except Exception as exc:  # noqa: BLE001
                print(f"  보류함 저장 실패: {str(exc)[:200]}")
                counts["failed"] += 1
    print(f"요약: 저장 {counts['saved']} · 보류함 {counts['held']} · 저장 안 함 {counts['skipped']} · 실패 {counts['failed']}"
          + ("" if confirm else " (확인만, 저장 없음)"))
    return 0 if counts["failed"] == 0 else 3


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("payload")
    ap.add_argument("--confirm-write", action="store_true")
    ap.add_argument("--hidden", action="store_true")
    a = ap.parse_args(argv)
    with open(a.payload, encoding="utf-8") as f:
        payload = json.load(f)
    items = payload.get("items") if isinstance(payload, dict) and isinstance(payload.get("items"), list) else None
    if items is not None and not a.confirm_write:
        return save_batch(items, confirm=False, hidden=a.hidden)
    if items is None:
        if not isinstance(payload, dict):
            print("::error::payload는 공고 1건(JSON 객체) 또는 {items: [...]}여야 함")
            return 1
        job, problems = prepare(payload, hidden=a.hidden)
        print("준비:", summary(job))
        if problems:
            print("::error::저장하지 않음 — " + "; ".join(problems))
            return 2
        if not a.confirm_write:
            print("확인만(저장 없음): 등록 입구 앞 단계 통과")
            return 0
    url, key = os.getenv("SUPABASE_URL", ""), os.getenv("SUPABASE_SERVICE_ROLE_KEY", "")
    if not (url and key):
        print("::error::저장 열쇠 없음(SUPABASE_URL·SUPABASE_SERVICE_ROLE_KEY)")
        return 1
    from supabase import create_client  # 열쇠가 있을 때만(확인 모드·시험은 불필요)
    import ingest_gateway
    if items is not None:
        return save_batch(items, confirm=True, hidden=a.hidden, client=create_client(url, key))
    try:
        job_id = ingest_gateway.ingest_job(create_client(url, key), job)
    except Exception as exc:  # noqa: BLE001 — 거부 이유(위치 확인 실패·마감·규칙 코드)를 그대로 보여 주고 실패로 끝낸다
        print(f"::error::등록 입구 거부·보류: {str(exc)[:300]}")
        return 3
    print(f"::notice::등록 입구 저장 완료: 공고 {job_id} (숨김 {job['admin_hidden']}) — 공개 여부는 DB 공개 게이트 판정")
    return 0


if __name__ == "__main__":
    sys.exit(main())
