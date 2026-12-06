"""보류함 공고 1건의 위치 확정 가능 여부만 읽기로 확인한다(Lee 2026-11-28 단건 게시 후보 사전 검증).
기존 위치 확인 경로(ingest_gateway.PRECHECK = 서버 위치 hook, 수집·보류 재확인과 같은 함수)를 그대로 쓴다 — 새 판정 규칙·새 위치 경로 없음.
이 프로브는 공고(local_jobs)·보류 줄(location-hold의 상태·횟수·다음 확인일)을 바꾸지 않는다 — 등록(_ingest_new)·보류 갱신을 부르지 않는다.
단, 서버 위치 확인(api/location-hook.js precheck → api/_lib/auto-location-runtime.mjs precheckLocation → src/lib/autoLocationResolver.ts)이 기존대로 하는 일은 그대로 발생한다(수집·보류 재확인과 같은 경로, 이 프로브가 새로 만든 것이 아님):
  DB 쓰기(전부): ① research_artifacts(kind='map-r1-query') upsert — 외부 조회 결과 보관(cache(), 204–207줄) ② external_api_reserve RPC — Google Text Search 호출 전 월 사용량 증가(apiReserve(), 274–279줄, 한도에 닿으면 호출 안 함)
  DB 읽기: location_memory_point·location_site_memory RPC, job_company_phones 조회, research_artifacts 보관 결과 조회.
  외부 호출(비용): VietMap(매장당 최대 2번, 서버 메모리 카운터만 — DB 사용량 기록 없음, 기존 precheck와 동일)·Goong(키가 있을 때 최대 3번)·Google Text Search(검색어당 1번·매장당 최대 3번, DB 월 한도 안에서만).
  쓰지 않는 것: local_jobs·job_work_locations·location_hold(보류 줄)·location_site_memory·map_r1_* 표·중복/신원 RPC·로고 기록.
  `_recheck=True`는 Google 저장 결과를 읽지 않고 새로 묻는다(refreshGoogle) — 나중의 실제 재확인도 같은 이유로 새로 물으므로 보류 줄 상태(재확인 일정·제외 기록)는 이 검사로 바뀌지 않는다.
사용: HOLD_COMPANY="회사 이름(정확히 그 한 곳)" SUPABASE_URL=… SUPABASE_SERVICE_ROLE_KEY=… python crawler/hold_precheck_probe.py"""
from __future__ import annotations

import os
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))

import ingest_gateway as g  # noqa: E402

HOLD_STATES = ("unfound", "held")


def pick_one(rows: list[dict], company: str) -> dict | None:
    """보류 줄 중 회사 이름이 정확히 같은(대소문자·앞뒤 공백만 무시) 줄이 딱 하나일 때만 돌려준다."""
    key = company.strip().lower()
    hit = [r for r in rows if str((r.get("payload") or {}).get("company") or "").strip().lower() == key]
    return hit[0] if len(hit) == 1 else None


def probe(client, company: str, precheck=None) -> int:
    """종료 코드: 0 = 확인함(찾음·못 찾음 모두 정상 결과), 2 = 대상이 정확히 한 줄이 아님, 3 = 위치 서버에 닿지 못함."""
    precheck = precheck or g.PRECHECK
    # 단건 확인은 끝난 줄(registered·rejected)도 볼 수 있다 — 재확인이 종결한 이유(보류 줄의 reason)를 읽으려는 용도. 전체 모드는 그대로 보류 중인 줄만.
    rows = (client.table("research_artifacts").select("name,payload,meta").eq("kind", g.HOLD_KIND)
            .in_("meta->>status", list(HOLD_STATES) + ["rejected", "registered"]).execute().data) or []
    row = pick_one(rows, company)
    if row is None:
        key = company.strip().lower()
        same = [r for r in rows if str((r.get("payload") or {}).get("company") or "").strip().lower() == key]
        print(f"대상 보류 줄이 정확히 1개가 아님(후보 {len(rows)}개 중 일치 {len(same)}개) — 확인하지 않음")
        for r in same:  # 같은 회사 이름 줄이 여럿이면 상태·사유·보류일만(공고 내용 없음)
            m = r.get("meta") or {}
            print(f"   일치 줄: 상태 {m.get('status')} · 사유 {str(m.get('reason'))[:80]} · 확인 {m.get('attempts')}·{m.get('checks')}회 · 보류일 {str(m.get('held_at') or '-')[:10]} · 등록 공고 {m.get('job_id') or '-'}")
        return 2
    payload = dict(row.get("payload") or {})
    payload["_recheck"] = True  # 저장된 결과를 다시 쓰지 않고 새로 묻는다(보류함 재확인과 같은 방식)
    verdict = precheck(payload) or {}
    reason = str(verdict.get("reason") or "-")[:60]
    meta = row.get("meta") or {}
    print("(공고·보류 줄은 바꾸지 않음 — 위치 결과 보관과 API 사용량 기록은 기존 위치 확인과 같이 남음)")
    print(f"보류 상태 {meta.get('status')} · 사유 {meta.get('reason')} · 확인 횟수 {meta.get('attempts')} → 지금 위치 확인: "
          f"{'확정 좌표 확보 가능' if verdict.get('findable') else '찾지 못함'} · 종류 {str(verdict.get('kind') or '-')[:20]} · 사유 {reason}")
    # 이름은 맞는데 번지·공단이 어긋나 따르지 않은 Google 장소(공개 장소 이름·주소만) — 원인 확인용, 판정은 바꾸지 않음
    trace = verdict.get("trace") if isinstance(verdict.get("trace"), dict) else {}
    for c in [str(x)[:200] for x in (trace.get("google_candidates") or []) if isinstance(x, str)][:3]:
        print(f"   따르지 않은 Google 후보: {c}")
    place = trace.get("google_place") if isinstance(trace.get("google_place"), dict) else None
    if place and not verdict.get("findable"):  # Google은 장소를 찾았지만 원래 성 밖 등으로 따르지 않은 경우(공개 장소 이름·주소만)
        print(f"   따르지 않은 Google 장소: {str(place.get('name') or '')[:100]} / {str(place.get('address') or '')[:160]}")
        print(f"   위치 확인에 쓴 원문 주소: {str(verdict.get('location') or '')[:160]}")
        sent = [str(a)[:120] for a in (g.precheck_input(payload).get("addresses") or [])][:5]  # 서버가 매장(근무지)별로 성을 맞춰 본 주소 목록 — 성 밖 판정이 어느 주소 때문인지 가림(전화·원문 본문 제외)
        print(f"   서버에 보낸 근무지 주소 {len(sent)}개: {' | '.join(sent) if sent else '(없음 — 지역 글자 하나로 확인)'}")  # 성 밖 판정이 원문 주소의 성 때문인지 가리려는 용도(전화·원문 본문은 출력하지 않음)
    if reason in g.HOOK_UNAVAILABLE:
        return 3
    return 0


def probe_all(client, precheck=None) -> int:
    """보류함 전체 재판정(Lee 2026-11-29): HOLD_COMPANY가 '*'이면 보류 줄 전부를 같은 읽기 전용 경로로 묻는다(공고·보류 줄·위치 확정 상태는 바꾸지 않음).
    한 줄에 번호·이전 보류 사유→지금 결과·출처 한 단어·사유 코드만. 찾은 줄만 등록 전 확인용(회사·연락처 자릿수·보류일·마감일)을 덧붙이고, Google이 채택된 줄은 채택 장소(공개 이름·주소)와 원문 주소도 붙인다.
    HOLD_FRESH=1이면 저장된 Google 결과를 쓰지 않고 새로 묻는다(기본은 저장 결과 재사용 — 같은 검색을 반복해 한도를 쓰지 않음)."""
    precheck = precheck or g.PRECHECK
    rows = (client.table("research_artifacts").select("name,payload,meta").eq("kind", g.HOLD_KIND)
            .in_("meta->>status", list(HOLD_STATES)).execute().data) or []
    found = 0
    unavailable = 0
    for i, row in enumerate(rows, 1):
        payload = dict(row.get("payload") or {})
        if os.getenv("HOLD_FRESH") == "1":
            payload["_recheck"] = True
        verdict = precheck(payload) or {}
        reason = str(verdict.get("reason") or "-")[:60]
        meta = row.get("meta") or {}
        trace = verdict.get("trace") if isinstance(verdict.get("trace"), dict) else {}
        codes = ",".join(str(x) for x in (trace.get("reasons") or []) if isinstance(x, str))[:160]
        print(f"[{i}/{len(rows)}] 이전 {meta.get('status')}/{meta.get('reason')} → {'찾음' if verdict.get('findable') else '못 찾음'} · {str(verdict.get('kind') or '-')[:20]} · 출처 {trace.get('source') or '-'} · 사유 {reason} {codes}".rstrip())
        if verdict.get("findable"):
            digits = len("".join(ch for ch in str(payload.get("employer_phone") or "") if ch.isdigit()))
            print(f"    등록 전 확인: 회사 {str(payload.get('company') or '')[:80]} | 연락처 {digits}자리 | 보류일 {str(meta.get('held_at') or '-')[:10]} | 다음 확인 {str(meta.get('next_at') or '-')[:10]} | 마감 {str(payload.get('deadline') or payload.get('expires_at') or '-')[:10]}")
        place = trace.get("google_place") if isinstance(trace.get("google_place"), dict) else None
        if verdict.get("findable") and place:
            print(f"    회사 {str(payload.get('company') or '')[:80]} | Google 장소 {str(place.get('name') or '')[:100]} / {str(place.get('address') or '')[:160]} | 원문 주소 {str(verdict.get('location') or '')[:160]}")
        if place and not verdict.get("findable"):
            print(f"    따르지 않은 Google 장소: {str(place.get('name') or '')[:100]} / {str(place.get('address') or '')[:160]} | 원문 주소 {str(verdict.get('location') or '')[:160]}")
        found += bool(verdict.get("findable"))
        unavailable += reason in g.HOOK_UNAVAILABLE
    print(f"== 보류 {len(rows)}건 중 지금 찾음 {found}건 · 위치 서버 불가 {unavailable}건")
    return 3 if unavailable else 0


def list_closed(client, reason: str = "company_unconfirmed") -> int:
    """종결(rejected)된 보류 줄 중 사유가 reason인 줄의 목록만 읽는다(Lee 2026-11-30 #1271 복구 대상 확인 — 기존 읽기 전용 프로브 경로, 위치 확인·외부 호출 없음).
    회사·보류일·확인 횟수·등록 공고 번호만 출력하고 전화·원문은 출력하지 않는다. 줄은 바꾸지 않는다."""
    rows = (client.table("research_artifacts").select("name,payload,meta").eq("kind", g.HOLD_KIND)
            .in_("meta->>status", ["rejected"]).execute().data) or []
    hit = [r for r in rows if str((r.get("meta") or {}).get("reason") or "").startswith(reason)]
    for i, r in enumerate(hit, 1):
        m = r.get("meta") or {}
        print(f"[{i}/{len(hit)}] 종결 {m.get('reason')} · 회사 {str((r.get('payload') or {}).get('company') or '')[:80]} · 보류일 {str(m.get('held_at') or '-')[:10]} · 확인 {m.get('attempts')}·{m.get('checks')}회 · 등록 공고 {m.get('job_id') or '-'}")
    print(f"== 종결(rejected) 보류 {len(rows)}건 중 사유 {reason} {len(hit)}건")
    return 0


def main() -> int:
    url, key, company = os.getenv("SUPABASE_URL", ""), os.getenv("SUPABASE_SERVICE_ROLE_KEY", ""), os.getenv("HOLD_COMPANY", "")
    if not (url and key and company.strip()):
        print("SUPABASE_URL·SUPABASE_SERVICE_ROLE_KEY·HOLD_COMPANY 필요")
        return 1
    from supabase import create_client
    client = create_client(url, key)
    if company.strip() == "*rejected":
        return list_closed(client)
    return probe_all(client) if company.strip() == "*" else probe(client, company)


if __name__ == "__main__":
    raise SystemExit(main())
