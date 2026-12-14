"""수집 결과의 원본 보관과 받는 곳 넘기기 전 준비(#1503 8단계 — 예전 '수집원 공통 단건 등록'의 저장·확인 모드는 없앴다).

새 공고의 판정·보류·등록·공개는 받는 곳(api/intake) 한 곳이 한다. 이 파일에 남은 것:
  · prepare — 받는 곳으로 넘기기 전 준비(연락처가 있을 때만 업종 분류). 사이트 수집기(sites_extract.report)가 쓴다.
    연락처·공고 정책·필수 칸 판정은 받는 곳과 DB가 한다(여기서 따로 판정하지 않는다).
  · --archive-only — 판정·등록 없이 읽은 원본만 보관(ingest_gateway.archive_source, 비공개 research_artifacts 종류 crawl-source). 보관 실패는 실행 실패.

사용: python payload_save.py <payload.json> --archive-only
  payload.json = 공고 1건(객체)·{"items": [{route, reason, job}, …]}(sites_extract 추출 결과)·[{url, detail}]·{jobs}. 실행 번호는 SOURCE_RUN_ID.
"""
from __future__ import annotations

import argparse
import json
import os
import sys

from classifier import classify, classify_subcategory, map_to_new_taxonomy
from job_criteria import has_contact


def prepare(payload: dict) -> dict:
    """받는 곳에 보낼 공고. 원문 칸은 바꾸지 않고 업종 칸만 더한다(연락처가 없으면 분류하지 않음 — 받는 곳이 보류함에 원문 보관)."""
    job = {k: v for k, v in payload.items() if not k.startswith("_")}
    job.setdefault("origin", "crawler")
    job["active"] = True
    job["admin_hidden"] = False
    if not has_contact(job):
        return job
    text = job.get("source_text") or job.get("description") or ""
    category = classify(job.get("title") or "", job.get("company") or "", text)
    sub = classify_subcategory(category, job.get("title") or "", job.get("company") or "", text)
    job["category"], job["subcategory"] = map_to_new_taxonomy(category, sub)
    return job


def _items_of(payload) -> list | None:
    """{items:[…]}이면 그 목록, 공고 1건(객체)이면 1건 목록, 그 밖은 None."""
    if isinstance(payload, dict) and isinstance(payload.get("items"), list):
        return payload["items"]
    return [{"route": "ingest", "reason": "", "job": payload}] if isinstance(payload, dict) else None


def _archive_items_of(payload) -> list | None:
    """원본 보관(--archive-only)이 받는 수집 결과 세 가지를 같은 목록 모양으로 — 수집기마다 따로 보관하는 코드를 두지 않는다.
      ① sites_extract 결과({items}·공고 1건) ② vieclam24h 상세 결과([{url, detail}], crawl.yml) — 정기 저장과 같은 build_job_record로 원문 칸을 만든다
      (처리 실패면 받은 상세 그대로) ③ Facebook 미리 보기({jobs}, crawl-facebook-one) — 받는 곳에 넘길 때와 같은 intake_payload(원문 주소·수집원 이름 포함)."""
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
        return [{"route": "facebook_dryrun", "reason": "", "job": crawl_facebook.intake_payload(j)} for j in payload["jobs"] if isinstance(j, dict)]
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


def _client():
    """원본 보관 연결(열쇠가 있을 때만 — 확인 모드·시험은 불필요). 없으면 오류를 찍고 None."""
    url, key = os.getenv("SUPABASE_URL", ""), os.getenv("SUPABASE_SERVICE_ROLE_KEY", "")
    if not (url and key):
        print("::error::저장 열쇠 없음(SUPABASE_URL·SUPABASE_SERVICE_ROLE_KEY)")
        return None
    from supabase import create_client
    return create_client(url, key)


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("payload")
    ap.add_argument("--archive-only", action="store_true", required=True)  # 보관만 한다(예전 확인 모드는 없앰) — 부르는 워크플로의 인자 그대로
    a = ap.parse_args(argv)
    with open(a.payload, encoding="utf-8") as f:
        payload = json.load(f)
    archive_items = _archive_items_of(payload)
    if archive_items is None:
        print("::error::보관할 수집 결과 형식이 아님({items}·공고 1건·[{url, detail}]·{jobs})")
        return 1
    client = _client()
    return archive_only(archive_items, client=client) if client else 1


if __name__ == "__main__":
    sys.exit(main())
