"""수집원 공통 단건 등록(Lee 2026-12-03 A안, #872 체크리스트 19·20).

VPS(수집기, DB 열쇠 없음)가 만든 등록 입구 값 1건(sites_extract payload — marketplace_parse.to_ingest_job 모양)을
GitHub 서버(ops-keys, 사이트 접속 없음)에서 기존 공통 단계만 거쳐 기존 등록 입구 하나로 보낸다(새 판정·별도 경로 없음):
  ① 연락처 공개 기준(job_criteria.has_contact — 핵심 정보 먼저, Lee 2026-12-05: 없으면 분류·등록 없이 보류함 review에 원문 보관)
  ② 업종 분류(classifier — Facebook 수집기와 같은 함수) ③ 공식 직업분류(occupation_fields, R8) ④ 공고 정책(crawler_policy_errors — 사무·전문 영업 등 제외)
  ⓪ 저장 실행이면 기존 DB 중복(ingest_gateway.known_job — 같은 원본 글·같은 지점, 실행당 수집원별 조회 1번)을 연락처보다 먼저 본다(Lee 2026-12-05)
  ⑤ ingest_gateway.ingest_job — 마감 보류(#973)·연락처 보류·위치 확인(Google→VietMap→Goong, 못 찾으면 보류함)·회사 판정·DB 중복·공개 게이트.
④에 걸리면 저장하지 않고 이유만 출력한다. 공개 여부는 DB 공개 게이트가 정한다.

원본 보관(Lee 2026-12-05): 저장(--confirm-write)·보관(--archive-only) 모두 읽은 원본을 등록·보류·저장 안 함과 관계없이
ingest_gateway.archive_source(비공개 research_artifacts, 종류 crawl-source)에 먼저 남기고 처리 결과를 이력으로 더한다. 보관 실패는 실행 실패.

사용: python payload_save.py <payload.json> [--confirm-write] [--hidden] | --archive-only
  --archive-only: 판정·등록 없이 원본만 보관(수집 직후 — 임시 보관 결과 만료와 분리). 실행 번호는 SOURCE_RUN_ID.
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
from job_criteria import has_contact
from job_posting_policy import crawler_policy_errors
from occupation_classifier import occupation_fields

REQUIRED = ("title", "source", "source_id", "source_text", "source_url")


def prepare(payload: dict, *, hidden: bool = False) -> tuple[dict, list[str]]:
    """(입구에 보낼 공고, 저장하지 않을 이유 목록). 원문 칸은 바꾸지 않고 판정 칸만 더한다."""
    job = {k: v for k, v in payload.items() if not k.startswith("_")}
    problems = [f"{k} 없음" for k in REQUIRED if not str(job.get(k) or "").strip()]
    job.setdefault("origin", "crawler")
    job["active"] = True
    job["admin_hidden"] = bool(hidden)
    if not has_contact(job):
        # 핵심 정보 사전 검사(Lee 2026-12-05): 연락처가 없으면 분류·정책 판정·등록으로 넘기지 않는다 — 부적합이 아니라 공개 불가라 보류함(review)에 원문 보관.
        return job, problems + [NO_CONTACT]
    text = job.get("source_text") or job.get("description") or ""
    category = classify(job.get("title") or "", job.get("company") or "", text)
    sub = classify_subcategory(category, job.get("title") or "", job.get("company") or "", text)
    job["category"], job["subcategory"] = map_to_new_taxonomy(category, sub)
    job.update(occupation_fields(job))
    problems += crawler_policy_errors(job)
    return job, problems


def summary(job: dict) -> str:
    return (f"제목 {job.get('title', '')[:60]} | 회사 {job.get('company', '')[:40]} | 업종 {job.get('category')}/{job.get('subcategory')}"
            f" | 직업코드 {job.get('occupation_code') or '미분류'} | 마감 {job.get('application_deadline') or '없음'}"
            f" | 형태 {job.get('employment_type') or '없음'} | 숨김 {job.get('admin_hidden')}")


NO_CONTACT = "no_contact"  # ingest_gateway.NO_CONTACT_REASON·marketplace_parse.HOLD_NO_CONTACT와 같은 사유 글자
def existing(client, job: dict) -> str | None:
    """이미 DB에 있는 같은 공고면 그 이유(existing_job: #id) — 등록 입구의 같은 공고 판정 한 곳(ingest_gateway.known_job)을 그대로 쓴다."""
    import ingest_gateway
    row = ingest_gateway.known_job(client, {k: v for k, v in job.items() if not k.startswith("_")})
    return f"{ingest_gateway.EXISTING_REASON}: 이미 등록된 같은 공고 #{row.get('id')}" if row else None


MAX_BATCH = 20  # 하루 상한(상세 20건)과 같음 — 한 실행이 그보다 많이 저장하지 않는다


def _items_of(payload) -> list | None:
    """{items:[…]}이면 그 목록, 공고 1건(객체)이면 ingest 1건 목록, 그 밖은 None."""
    if isinstance(payload, dict) and isinstance(payload.get("items"), list):
        return payload["items"]
    return [{"route": "ingest", "reason": "", "job": payload}] if isinstance(payload, dict) else None


def _archive_items_of(payload) -> list | None:
    """원본 보관(--archive-only)이 받는 수집 결과 세 가지를 같은 목록 모양으로 — 수집기마다 따로 보관하는 코드를 두지 않는다.
      ① sites_extract 결과({items}·공고 1건) ② vieclam24h 상세 결과([{url, detail}], crawl.yml) — 정기 저장과 같은 build_job_record로 원문 칸을 만든다
      (처리 실패면 받은 상세 그대로) ③ Facebook 미리 보기({jobs}, crawl-facebook-one) — 저장 경로와 같은 to_db_payload(원문 주소 포함)."""
    if isinstance(payload, list) and payload and all(isinstance(i, dict) and "url" in i and "detail" in i for i in payload):
        import crawl_topcv
        out = []
        for i in payload:
            try:
                job = crawl_topcv.build_job_record(i["url"], i["detail"], None)
                job = {k: v for k, v in job.items() if not k.startswith("_")}
            except Exception as exc:  # noqa: BLE001 — 처리 실패도 받은 상세는 원본으로
                job = {"source": "vieclam24h", "source_url": i["url"], "source_text": json.dumps(i["detail"], ensure_ascii=False, default=str)}
                print(f"  ::warning::상세 처리 실패 — 받은 상세 그대로 보관: {type(exc).__name__}")
            out.append({"route": "vieclam24h_detail", "reason": "", "job": job})
        return out
    if isinstance(payload, dict) and isinstance(payload.get("jobs"), list) and "items" not in payload:
        import crawl_facebook
        return [{"route": "facebook_dryrun", "reason": "", "job": crawl_facebook.to_db_payload(j)} for j in payload["jobs"] if isinstance(j, dict)]
    return _items_of(payload)


def _archive(client, job: dict, failures: list, **event) -> None:
    """원본 보관 + 처리 이력 1줄. 실패는 failures에 세고 계속(실행은 실패로 끝남)."""
    import ingest_gateway
    try:
        ingest_gateway.archive_source(client, job, {"run_id": os.getenv("SOURCE_RUN_ID", ""), **event})
    except Exception as exc:  # noqa: BLE001
        print(f"  ::error::원본 보관 실패: {str(exc)[:200]}")
        failures.append(job.get("source_id"))


def archive_only(items: list, *, client) -> int:
    """판정·등록 없이 읽은 원본 전부를 보관한다(수집 직후·지난 실행 보관). 로그에는 원문·원본 주소를 찍지 않는다(공개 저장소)."""
    failures: list = []
    for it in items:
        job = (it or {}).get("job") or {}
        if not str(job.get("source_text") or "").strip():
            print(f"  ::warning::원문 없음 — 보관 안 함: {str(job.get('source_id') or '')[:40]}")
            failures.append(job.get("source_id"))
            continue
        before = len(failures)
        _archive(client, job, failures, stage="collected", route=(it or {}).get("route"), reason=(it or {}).get("reason"))
        if len(failures) == before:
            import hashlib
            import ingest_gateway
            ok = ingest_gateway.source_stored(client, job)
            # 대조용 줄(공개 로그): 수집원·원본 번호·글자 수·원문 해시 앞 12자만 — 원문·원본 주소는 찍지 않는다.
            print(f"  보관 {'확인' if ok else '확인 실패'}: {job.get('source')}:{str(job.get('source_id') or '')[:40]}"
                  f" · {len(str(job.get('source_text')))}자 · sha256 {hashlib.sha256(str(job.get('source_text')).encode('utf-8')).hexdigest()[:12]}")
            if not ok:
                failures.append(job.get("source_id"))
    print(f"원본 보관: {len(items) - len(failures)}/{len(items)}건" + (f" · 실패 {len(failures)}" if failures else ""))
    return 0 if not failures else 3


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
    archive_failures: list = []
    for it in items:
        job, route, reason = (it or {}).get("job") or {}, (it or {}).get("route"), (it or {}).get("reason") or ""
        note = (lambda **ev: _archive(client, job, archive_failures, stage="save", route=route, **ev)) if confirm else (lambda **ev: None)
        dup = existing(client, job) if confirm else None
        if dup:  # 기존 DB 중복이 연락처·분류보다 먼저 — 이미 있는 공고는 보류함으로도 보내지 않는다
            print(f"저장 안 함 — {dup}: {str(job.get('title', ''))[:60]}")
            counts["skipped"] += 1
            note(outcome="existing", reason=dup)
            continue
        if route == "ingest":
            ready, problems = prepare(job, hidden=hidden)
            print("준비:", summary(ready))
            if problems == [NO_CONTACT]:
                route, reason = "hold_review", NO_CONTACT  # 아래 보류함 보관(review)으로 — 영구 제외 아님
            elif problems:
                print("  저장 안 함 — " + "; ".join(problems))
                counts["skipped"] += 1
                note(outcome="skipped", reason="; ".join(problems)[:500])
                continue
        if route == "ingest":
            if not confirm:
                continue
            try:
                job_id = ingest_gateway.ingest_job(client, ready)
                print(f"  ::notice::저장: 공고 {job_id} (숨김 {ready['admin_hidden']})")
                counts["saved"] += 1
                note(outcome="ingested", job_id=job_id, hidden=ready["admin_hidden"])
            except Exception as exc:  # noqa: BLE001 — 위치 확인 실패·마감·규칙 거부는 입구가 보류함에 남김; 이유만 출력하고 다음 건
                print(f"  등록 입구 거부·보류: {str(exc)[:200]}")
                counts["failed"] += 1
                note(outcome="ingest_rejected", reason=str(exc)[:500])
        else:
            print(f"보류(1차 판정 {route}: {reason}): {str(job.get('title', ''))[:60]}")
            if not confirm:
                continue
            try:
                ingest_gateway.hold_job(client, job, reason or "review", ingest_gateway.REVIEW_STATUS)
                counts["held"] += 1
                note(outcome="held", reason=reason or "review")
            except Exception as exc:  # noqa: BLE001
                print(f"  보류함 저장 실패: {str(exc)[:200]}")
                counts["failed"] += 1
                note(outcome="hold_failed", reason=str(exc)[:500])
    print(f"요약: 저장 {counts['saved']} · 보류함 {counts['held']} · 저장 안 함 {counts['skipped']} · 실패 {counts['failed']}"
          + (f" · 원본 보관 실패 {len(archive_failures)}" if archive_failures else "")
          + ("" if confirm else " (확인만, 저장 없음)"))
    return 0 if counts["failed"] == 0 and not archive_failures else 3


def _client():
    """운영 저장 연결(열쇠가 있을 때만 — 확인 모드·시험은 불필요). 없으면 오류를 찍고 None."""
    url, key = os.getenv("SUPABASE_URL", ""), os.getenv("SUPABASE_SERVICE_ROLE_KEY", "")
    if not (url and key):
        print("::error::저장 열쇠 없음(SUPABASE_URL·SUPABASE_SERVICE_ROLE_KEY)")
        return None
    from supabase import create_client
    return create_client(url, key)


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("payload")
    ap.add_argument("--confirm-write", action="store_true")
    ap.add_argument("--hidden", action="store_true")
    ap.add_argument("--archive-only", action="store_true")
    a = ap.parse_args(argv)
    with open(a.payload, encoding="utf-8") as f:
        payload = json.load(f)
    if a.archive_only:
        archive_items = _archive_items_of(payload)
        if archive_items is None:
            print("::error::보관할 수집 결과 형식이 아님({items}·공고 1건·[{url, detail}]·{jobs})")
            return 1
        client = _client()
        return archive_only(archive_items, client=client) if client else 1
    all_items = _items_of(payload)
    if all_items is None:
        print("::error::payload는 공고 1건(JSON 객체) 또는 {items: [...]}여야 함")
        return 1
    if isinstance(payload.get("items"), list):  # 여러 건
        if not a.confirm_write:
            return save_batch(all_items, confirm=False, hidden=a.hidden)
        client = _client()
        return save_batch(all_items, confirm=True, hidden=a.hidden, client=client) if client else 1
    job, problems = prepare(payload, hidden=a.hidden)
    print("준비:", summary(job))
    if not a.confirm_write:
        if problems == [NO_CONTACT]:
            print("확인만(저장 없음): 연락처 없음 → 저장 실행 때 등록 없이 보류함(review)에 원문 보관")
            return 0
        if problems:
            print("::error::저장하지 않음 — " + "; ".join(problems))
            return 2
        print("확인만(저장 없음): 등록 입구 앞 단계 통과")
        return 0
    client = _client()
    if not client:
        return 1
    import ingest_gateway
    failures: list = []
    dup = existing(client, payload)
    if dup:
        print(f"::notice::저장 안 함 — {dup}(같은 원본 글·같은 지점)")
        _archive(client, payload, failures, stage="save", route="ingest", outcome="existing", reason=dup)
        return 0 if not failures else 3
    if problems == [NO_CONTACT]:
        try:
            ingest_gateway.hold_job(client, job, NO_CONTACT, ingest_gateway.REVIEW_STATUS)
        except Exception as exc:  # noqa: BLE001 — 보관 성공을 확인하지 못했으므로 실패(다음 실행에서 다시)
            print(f"::error::보류함 저장 실패: {str(exc)[:200]}")
            _archive(client, payload, failures, stage="save", route="hold_review", outcome="hold_failed", reason=str(exc)[:500])
            return 3
        print("::notice::연락처 없음 → 등록 없이 보류함(review)에 원문 보관 — 위치 확인·분류 안 함")
        _archive(client, payload, failures, stage="save", route="hold_review", outcome="held", reason=NO_CONTACT)
        return 0 if not failures else 3
    if problems:
        print("::error::저장하지 않음 — " + "; ".join(problems))
        _archive(client, payload, failures, stage="save", route="ingest", outcome="skipped", reason="; ".join(problems)[:500])
        return 2
    try:
        job_id = ingest_gateway.ingest_job(client, job)
    except Exception as exc:  # noqa: BLE001 — 거부 이유(위치 확인 실패·마감·규칙 코드)를 그대로 보여 주고 실패로 끝낸다
        print(f"::error::등록 입구 거부·보류: {str(exc)[:300]}")
        _archive(client, payload, failures, stage="save", route="ingest", outcome="ingest_rejected", reason=str(exc)[:500])
        return 3
    print(f"::notice::등록 입구 저장 완료: 공고 {job_id} (숨김 {job['admin_hidden']}) — 공개 여부는 DB 공개 게이트 판정")
    _archive(client, payload, failures, stage="save", route="ingest", outcome="ingested", job_id=job_id, hidden=job["admin_hidden"])
    return 0 if not failures else 3

if __name__ == "__main__":
    sys.exit(main())
