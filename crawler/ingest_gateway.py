"""공고 등록 입구(public.ingest_job) 호출 — 크롤러 전용 얇은 포장.

Lee 2026-10-29: 모든 등록 경로(관리자·고용주·크롤러·SQL)는 DB 입구 하나만 거친다.
local_jobs에 직접 insert하면 DB 트리거(trg_000_ingest_gateway_only)가 거부한다.
처리 순서·기준(원문 보존 → 중복 → 직업분류 → 위치 → 공개)은 DB 입구가 정하며 경로별 분기는 없다.
"""
from __future__ import annotations

import hashlib
import json
import os
import re
import unicodedata
import urllib.parse
import urllib.error
import urllib.request
from pathlib import Path
from datetime import date, datetime, timedelta, timezone

from job_criteria import core_hold_reason, deadline_passed, has_contact
from job_quality import canonical_job_key, compute_job_updates
from pin_guard import location_identity, same_location
from source_fields import rule_code

_CHANNELS = (("topcv", "crawler_topcv"), ("facebook", "crawler_facebook"), ("muaban", "crawler_muaban"), ("chotot", "crawler_chotot"),
             ("chợ tốt", "crawler_chotot"))


def channel_for(source: object) -> str:
    """기록용 경로 이름. 처리 순서는 경로와 무관하다."""
    text = str(source or "").lower()
    for key, channel in _CHANNELS:
        if key in text:
            return channel
    return "crawler_other"


# 수집원 전환 스위치(#1503 7-1): 받는 곳(api/intake.js)과 이 입구가 같은 파일 하나를 읽는다 — 한 수집원의 새 공고는 둘 중 한쪽만 처리한다.
_SWITCH = json.loads((Path(__file__).resolve().parents[1] / "policy/intake-sources.json").read_text("utf-8"))
INTAKE_CHANNELS = frozenset(_SWITCH["intake_channels"])
# 자기 경로 이름이 없는 수집원(crawler_other로 묶이는 일반 사이트 site1…·vieclam24h)은 수집원 이름 앞머리로 따로 전환한다.
INTAKE_SOURCES = tuple(_SWITCH.get("intake_sources", []))


def uses_intake(source: object) -> bool:
    """이 수집원의 새 공고를 받는 곳이 처리하는가(그렇다면 이 입구는 처리하지 않는다)."""
    text = str(source or "").lower()
    if text.startswith("korea"):  # 한국 일자리는 베트남 공고 흐름(local_jobs·받는 곳)에 섞지 않는다(「한국 일자리 모듈 분리 규칙」) — 이름에 facebook이 들어 있어도 전환 대상이 아니다
        return False
    return channel_for(source) in INTAKE_CHANNELS or text.startswith(INTAKE_SOURCES or ("\0",))


class SwitchedToIntake(RuntimeError):
    """받는 곳으로 전환한 수집원의 새 공고가 옛 입구로 왔다 — 등록·보류·위치 확인을 하지 않는다(규칙 코드 없음: 수집기가 처리 완료로 세지 않는다)."""


def _json_safe(value):
    if isinstance(value, (datetime, date)):
        return value.isoformat()
    if isinstance(value, dict):
        return {k: _json_safe(v) for k, v in value.items()}
    if isinstance(value, (list, tuple)):
        return [_json_safe(v) for v in value]
    return value


def build_payload(job: dict, *, job_id: int | None = None, update_fields: list[str] | None = None) -> dict:
    """입구에 보낼 원문 묶음. 밑줄(_)로 시작하는 내부 칸은 보내지 않는다.
    job_id를 주면 '다시 수집'(그 공고의 바뀐 칸만 고침), update_fields를 주면 그 칸만 고친다."""
    payload = {k: _json_safe(v) for k, v in job.items() if not k.startswith("_")}
    payload["channel"] = channel_for(payload.get("source"))
    if job_id is not None:
        payload["job_id"] = int(job_id)
        payload["refresh"] = True
    if update_fields is not None:
        payload["update_fields"] = list(update_fields)
    return payload


PRECHECK_URL = os.getenv("LOCATION_PRECHECK_URL", "https://www.viecganban.vn/api/location-hook")


class LocationNotFound(RuntimeError):
    """수집 첫 단계 위치 확인 실패. 메시지에 규칙 코드(location_precheck_*)가 들어가 rule_code()로 잡힌다."""


class HoldStoreError(RuntimeError):
    """보류함 저장 실패. 규칙 코드가 없어 수집기가 '거부'로 넘기지 않고 실행을 실패시킨다 → 본 글 기록이 저장되지 않아 다음 실행에 다시 만난다."""


class DeadlinePassed(RuntimeError):
    """마감일이 분명히 지난 새 공고(#973). 메시지의 규칙 코드(deadline_expired)가 rule_code()로 잡힌다 — 보류함(rejected)에 원문과 함께 남기고 등록하지 않는다."""


class NoContact(RuntimeError):
    """연락처(전화·Zalo 8자리 이상·원문 이메일)가 없는 새 공고(Lee 2026-12-05 「크롤링 공통 규정」, CLAUDE.md 공고 수집 소스 규칙 1).
    부적합이 아니라 공개 불가 사유 — 보류함(review)에 원문·사유와 비공개로 남기고 위치 확인(Google·AI)·등록을 하지 않는다. 규칙 코드 no_contact."""


NO_CONTACT_REASON = "no_contact"  # marketplace_parse.HOLD_NO_CONTACT와 같은 사유 글자(보류함에서 같은 사유로 보이게)


class AlreadyRegistered(RuntimeError):
    """이미 DB에 있는 같은 공고(같은 원본 글 + 같은 지점, 「지점별 독립 공고」)를 새 공고로 다시 보낸 것(Lee 2026-12-05 "기존 DB 중복 검사를 연락처 검사보다 앞서").
    새로 등록·보류하지 않는다 — 규칙 코드 existing_job(수집기 거부 집계에 셈, 유효 수집 실적 아님). 기존 공고 다시 수집(갱신)은 job_id를 주는 기존 경로 그대로."""


EXISTING_REASON = "existing_job"


# ---------- 기존 공고 대조(같은 공고 판정 한 곳) ----------
# Vieclam24h 수집기에 있던 기존 공고 조회·대조(load_existing_lookup_maps·match_existing_row, #1274 지점 반영)를 등록 입구로 옮겨 모든 수집 경로가 쓴다
# (Lee 2026-12-05). crawl_topcv는 같은 함수를 그대로 불러 쓴다(동작 같음). 조회는 실행 안에서 수집원마다 한 번만(_LOOKUP 캐시) — 공고마다 DB를 다시 묻지 않는다.

SITE_ORIGINS = {"vieclam24h": "https://vieclam24h.vn/", "vietnamworks": "https://www.vietnamworks.com/"}
_LOOKUP_COLUMNS = "id,title,company,salary,application_deadline,description,location,source_url,active,origin,admin_hidden,occupation_code"
_LOOKUP: dict[tuple, tuple[dict, dict]] = {}  # 속성을 붙일 수 없는 연결용 예비 저장(보통은 연결 객체에 붙인다)


def _lookup_store(client) -> dict:
    """연결(client)마다의 기존 공고 맵 저장소 — 연결 객체에 붙여 연결과 함께 사라진다(id 재사용으로 다른 연결 맵을 잘못 쓰지 않게)."""
    store = getattr(client, "_jobi_existing_lookup", None)
    if store is None:
        try:
            store = {}
            client._jobi_existing_lookup = store
        except (AttributeError, TypeError):
            return _LOOKUP.setdefault(("client", id(client)), {})
    return store


def canonical_source_url(url: str | None) -> str | None:
    """원문 글 식별자(Lee 2026-11-23 지점별 독립 공고의 '원본 식별자') — 목록 화면이 주소 뒤에 붙이는
    검색 꼬리표(?open_from=…&search_id=…)는 볼 때마다 바뀌므로 뺀다. 글 번호가 주소 경로(….html)에
    있을 때만 빼고, 그 밖의 주소는 그대로 둔다. 저장·기존 공고 대조가 모두 이 함수 하나를 거친다."""
    if not url:
        return url
    parts = urllib.parse.urlsplit(url)
    if not parts.path.endswith(".html"):
        return url
    return urllib.parse.urlunsplit((parts.scheme, parts.netloc, parts.path, "", ""))


def existing_branch_key(row: dict) -> tuple:
    """제목+회사+위치 식별자 — 같은 제목·회사의 다른 지점은 다른 공고(「지점별 독립 공고」)."""
    return (*canonical_job_key(row.get("title", ""), row.get("company", "")), location_identity(row.get("location")))


def source_origin(source: str, url: str | None = None) -> str | None:
    """수집원의 사이트 주소 앞부분 — 정해 둔 사이트(SITE_ORIGINS)는 그 값, 아니면 원문 주소의 앞부분(통신 방식·사이트 이름, sites_extract·Muaban·Chợ Tốt 등)."""
    if source in SITE_ORIGINS:
        return SITE_ORIGINS[source]
    parts = urllib.parse.urlsplit(url or "")
    return f"{parts.scheme}://{parts.netloc}/" if parts.scheme and parts.netloc else None


def load_existing_lookup_maps(client, source: str = "vieclam24h", origin: str | None = None) -> tuple[dict, dict]:
    """수집원 하나의 기존 공고 조회 — 건별 개별 쿼리 없이 미리 읽은 맵으로 대조한다. Returns (by_source_url, by_key).
    수집원 구분: 상세요강의 "[source:<site>]" 표시 + 그 사이트 주소(source_url, SITE_ORIGINS 또는 원문 주소의 사이트)로 시작하는 행.
    (사이트별로 나누는 이유: 섞으면 제목+회사가 우연히 같은 다른 사이트 공고가 '이미 있음'으로 잘못 맞춰진다. 상세 정리가 설명을 새로 쓰면
    [source:…] 표시가 빠지므로(#6454) 사이트 주소로도 찾는다.)"""
    rows = client.table("local_jobs").select(_LOOKUP_COLUMNS).like("description", f"%[source:{source}]%").execute().data or []
    origin = origin or SITE_ORIGINS.get(source)
    if origin:
        seen = {r["id"] for r in rows}
        rows += [r for r in (client.table("local_jobs").select(_LOOKUP_COLUMNS).like("source_url", f"{origin}%").execute().data or [])
                 if r["id"] not in seen]
    by_source_url = {canonical_source_url(r["source_url"]): r for r in rows if r.get("source_url")}
    by_key = {existing_branch_key(r): r for r in rows}
    return by_source_url, by_key


def match_existing_row(job: dict, by_source_url: dict, by_key: dict) -> dict | None:
    """이 공고가 이미 local_jobs에 있는지 판단하는 단 하나의 규칙 — source_url이
    있으면 정확히 그 값으로(제목이 원문 사이트에서 수정돼도 안전), 없으면
    canonical_job_key(title, company)로 대조한다(source_url이 아직 없던
    구버전 행 대비 하위호환)."""
    src = canonical_source_url(job.get("source_url"))
    if src:
        # 같은 글에서 나온 지점 공고가 여럿이면(「지점별 독립 공고」) 원문 주소 맵은 마지막 한 줄만 갖는다 — 제목·회사·위치 식별자가 같은 그 지점 줄을 먼저 본다.
        same = by_key.get(existing_branch_key(job))
        if same is not None and canonical_source_url(same.get("source_url")) == src:
            return same
        if src in by_source_url:
            return by_source_url[src]
    exact = by_key.get(existing_branch_key(job))
    if exact is not None:
        return exact
    # 위치를 모르는 쪽(지역만·빈 값)과 예전 2칸 키는 위치가 같은 지점일 수 있을 때만 같은 공고로 본다.
    base = canonical_job_key(job.get("title", ""), job.get("company", ""))
    for key, row in by_key.items():
        if tuple(key[:2]) == base and same_location(job.get("location"), (row or {}).get("location")):
            return row
    return None


def known_job(client, job: dict) -> dict | None:
    """새 공고로 들어온 job이 이미 DB에 있는 같은 공고(같은 원본 글 + 같은 지점)인지 — 등록 입구가 마감·연락처 검사보다 먼저 본다.
    같은 원본 글이라도 지점(위치)이 다르면 다른 공고다(「지점별 독립 공고」 — 원본 글로 찾은 행은 위치가 같을 때만 같은 공고).
    조회는 실행 안에서 수집원마다 한 번만 하고, 이번 실행에 등록한 공고는 remember_registered로 맵에 더한다.
    조회가 실패하면 막지 않는다(None) — DB 입구(ingest_job)의 같은 공고 판정(원본 글 + 정규화 위치)이 그대로 마지막에 있다."""
    source = str(job.get("source") or "")
    if not source:
        return None
    origin = source_origin(source, job.get("source_url"))
    store, key = _lookup_store(client), (source, origin)
    if key not in store:
        try:
            store[key] = load_existing_lookup_maps(client, source, origin)
        except Exception as exc:  # noqa: BLE001 — 조회 실패가 수집을 막지 않음(DB 입구 판정이 뒤에 있음)
            print(f"  ⚠️  기존 공고 조회 실패({source}): {type(exc).__name__} — 등록 입구의 DB 판정에 맡김")
            store[key] = ({}, {})
    row = match_existing_row(job, *store[key])
    if row is None:
        return None
    if canonical_source_url(job.get("source_url")) and canonical_source_url(row.get("source_url")) == canonical_source_url(job.get("source_url")) \
            and not same_location(job.get("location"), row.get("location")):
        return None  # 같은 글의 다른 지점 = 새 공고
    return row


_ISO_DAY = re.compile(r"\d{4}-\d{2}-\d{2}")


def supplement_updates(row: dict, job: dict) -> dict:
    """같은 공고의 새 원문에서 기존 줄에 보완할 칸만 — 바뀐 추적 칸 판정은 TopCV 다시 수집과 같은 compute_job_updates 한 곳(빈값 무시·짧아진 설명 무시·마감 모양 검사).
    이 입구에서만 더하는 것: 위치 글자(상세 주소 보완은 refresh_known이 위치 확인을 거쳐서만)와 원문 주소 식별자(정규화만 다른 주소로 바꾸지 않음)는 제외."""
    updates = compute_job_updates(row, job)
    updates.pop("location", None)
    updates.pop("source_url", None)
    return updates


def refresh_job(client, job: dict, job_id: int, updates: dict, work_locations: list[dict] | None = None) -> int:
    """기존 공고 갱신을 입구에 쓰는 단 하나의 함수 — TopCV 다시 수집과 공통 입구(refresh_known)가 같이 쓴다.
    바뀐 칸(updates)만 job_id·update_fields로 보내고, 원문은 입구의 원문 기록에 보존된다. 입구가 거절하면 예외가 그대로 올라간다(원문 보관은 ingest_job)."""
    payload = {**updates, "source": job.get("source"), "source_url": job.get("source_url"),
               "source_text": job.get("source_text") or job.get("description") or "",
               **({"work_locations": work_locations} if work_locations is not None else {})}
    return ingest_job(client, payload, job_id=int(job_id), update_fields=sorted(updates))


def refresh_known(client, job: dict, row: dict) -> int:
    """기존 공고 보완·갱신(Lee 2026-12-09 「기존 공고 보완 및 중복 처리」): 신규 중복 등록 방지와 기존 공고 정보 갱신을 구분한다.
    ① 새 원문 마감이 이미 지났으면 갱신 안 함 ② 그 지점 줄에 supplement_updates ③ 마감으로 닫힌 줄은 마감일이 연장(새 마감이 미래 날짜이고 기존보다 늦음)될 때만 다시 연다
    — 연장 없이 마감만 지난 줄은 되살리지 않는다. 그 밖에 정보 부족으로 비공개인 줄은 보완 뒤 다시 공개를 시도한다(active=True는 시도일 뿐 — DB 공개 게이트·R8·중복·정책 트리거가 다시 판정하고
    관리자 숨김은 입구가 active를 받지 않는다) ④ 직업코드가 없는 줄은 새 원문을 AI가 읽어 채운다(있는 코드는 바꾸지 않음 — 기존 공고 일괄 재분류 없음) ⑤ 한 줄도 바뀌지 않으면 AlreadyRegistered.
    입구가 거절하면 예외가 그대로 올라간다(원문은 입구가 기록)."""
    new_dl = str(job.get("application_deadline") or "")[:10]
    if _ISO_DAY.fullmatch(new_dl) and deadline_passed(new_dl):
        raise AlreadyRegistered(f"{EXISTING_REASON}: 이미 등록된 같은 공고 #{row.get('id')} — 새 원문 마감({new_dl})이 지나 갱신 안 함")
    first_id = None
    for r in (row,):  # 찾은 그 지점 줄만 — 같은 글의 다른 지점은 자기 지점 공고가 들어올 때 따로(「지점별 독립 공고」)
        updates = supplement_updates(r, job)
        old_dl = str(r.get("application_deadline") or "")[:10]
        extended = bool(_ISO_DAY.fullmatch(new_dl)) and (not _ISO_DAY.fullmatch(old_dl) or new_dl > old_dl)
        if r.get("active") is False and r.get("admin_hidden") is not True and r.get("origin") == "crawler":
            if extended or not deadline_passed(old_dl):  # 마감으로 닫힌 줄은 연장 없이 되살리지 않는다
                updates["active"] = True
        if not str(r.get("occupation_code") or "").strip():
            try:
                filled = {**job}
                ai_occupation(filled)
                if filled.get("occupation_code") and filled.get("occupation_evidence"):
                    # 근거가 저장된 원문(source_text)에 있어야 DB 공개 게이트(R8)를 지난다 — 코드가 없던 줄만 원문도 새 글로 맞춘다
                    updates.update(occupation_code=filled["occupation_code"], occupation_evidence=filled["occupation_evidence"],
                                   source_text=str(job.get("source_text") or job.get("description") or ""))
            except LocationDeferred:
                print("  ⚠️  기존 공고 직업코드 읽기를 지금 못 함(AI) — 다른 보완은 계속, 코드는 다음 수집 때")
        # ① 큰 지역 → 상세 주소: 새 글의 주소가 같은 곳(same_location)을 더 자세히 적었을 때만, 위치 확인(Google→VietMap→Goong)을 거쳐 찾은 주소로 보완한다.
        # 못 찾거나 지금 확인 못 하면 위치만 건너뛴다(다른 보완은 계속, 대략 위치·미확정 값으로 덮지 않음).
        place = None
        new_loc, old_loc = str(job.get("location") or "").strip(), str(r.get("location") or "").strip()
        if new_loc and len(new_loc) > len(old_loc) and new_loc != old_loc and same_location(new_loc, old_loc):
            try:
                copy = {**job}
                checked = str(require_location(copy).get("location") or "").strip()
                if checked and len(checked) > len(old_loc) and same_location(checked, old_loc):
                    updates["location"], place = checked, [{"raw_address": checked}]
            except LocationNotFound as exc:
                print(f"  ⚠️  상세 주소 보완 건너뜀(위치 확인 못 함): {_reason_of(exc)}")
        if not updates:
            continue
        rid = refresh_job(client, job, r["id"], updates, place)
        first_id = first_id or rid
        print(f"  🔄 기존 공고 보완 #{rid}: {', '.join(sorted(updates))}")
    added = discover_new_branches(client, job, row)
    first_id = first_id or added
    if first_id is None:
        raise AlreadyRegistered(f"{EXISTING_REASON}: 이미 등록된 같은 공고 #{row.get('id')}(같은 원본 글·같은 지점) — 보완할 정보 없음, 새로 등록·보류 안 함")
    return first_id


def _branch_scan_done(client, job: dict) -> bool:
    """이 원문 글자(해시)로 이미 새 지점 점검을 했는가 — 원본 이력(crawl-source)의 branches_scanned 줄. 글이 바뀌지 않았으면 같은 점검을 되풀이하지 않는다(지도 조회 비용 보호)."""
    rows = (client.table("research_artifacts").select("payload,meta").eq("kind", SOURCE_KIND).eq("name", _hold_name(job)).limit(1).execute().data or [])
    digest = _text_hash(job)
    return any(e.get("outcome") == "branches_scanned" and e.get("text_sha256") == digest for r in rows for e in ((r.get("meta") or {}).get("history") or []))


def discover_new_branches(client, job: dict, row: dict) -> int | None:
    """이미 등록된 다지점 글에 새 지점이 생긴 경우(Lee 2026-12-09): 같은 원문 글의 기존 지점 줄은 그대로 두고, 원문이 적은 지점 가운데 기존 줄과 다른 곳만
    등록 입구의 새 공고 경로(위치 확인 → 지점별 독립 공고)로 보낸다. 주소 읽기는 지도 조회 없는 read_address, 새 지점이 있을 때만 위치 확인을 부른다.
    원문 글자가 지난 점검과 같으면 하지 않는다(branches_scanned 기록). 지금 확인 못 함(한도·장애·AI)은 점검 기록을 남기지 않아 다음 수집 때 다시 한다.
    못 찾은 새 지점은 기존 stores_not_found 기록에 사유와 함께 남는다. 첫 새 공고 번호를 돌려준다(없으면 None)."""
    try:
        if _branch_scan_done(client, job):
            return None
        read = READ_ADDRESS(precheck_input(job)) or {}
        if read.get("reason") in HOOK_UNAVAILABLE:
            return None
        locs = [str(x).strip() for x in (read.get("locations") or []) if str(x).strip()][:5]
        source = str(job.get("source") or "")
        maps = _lookup_store(client).get((source, source_origin(source, job.get("source_url"))))
        src = canonical_source_url(job.get("source_url"))
        known = [r for r in (maps[1].values() if maps else []) if src and canonical_source_url(r.get("source_url")) == src] or [row]
        new = [l for l in locs if not any(same_location(l, r.get("location")) for r in known)] if len(locs) > 1 else []
        first_id = None
        if new:
            probe = {**job, "work_locations": [{"raw_address": l} for l in new]}
            verdict = require_location(probe)
            stores = [str(x).strip() for x in (verdict.get("stores") or [str(verdict.get("location") or probe.get("location") or "")]) if str(x).strip()]
            stores = [x for x in stores if not any(same_location(x, r.get("location")) for r in known)]
            _record_overflow(client, probe, verdict)
            if stores:
                ai_occupation(probe)
                first_id = ingest_branches(client, probe, stores)
                print(f"  ➕ 기존 글의 새 지점 {len(stores)}곳 등록(#{first_id}~)")
        archive_source(client, job, {"stage": "branches", "outcome": "branches_scanned", "reason": f"원문 지점 {len(locs)}곳 · 새 지점 {len(new)}곳"})
        return first_id
    except LocationDeferred as exc:
        print(f"  ⏸️  새 지점 점검은 지금 못 함({_reason_of(exc)}) — 다음 수집 때 다시")
    except LocationNotFound as exc:
        try:
            archive_source(client, job, {"stage": "branches", "outcome": "branches_scanned", "reason": f"새 지점 위치 못 찾음: {_reason_of(exc)}"[:300]})
        except SourceStoreError:
            pass
    return None


def remember_registered(client, job: dict, job_id: int) -> None:
    """이번 실행에 등록한 공고를 대조 맵에 더한다(같은 실행 안의 같은 공고를 다시 묻지 않고 거르게)."""
    source = str(job.get("source") or "")
    store, key = _lookup_store(client), (source, source_origin(source, job.get("source_url")))
    if key in store:
        row = {"id": job_id, "source_url": job.get("source_url"),
               **{k: job.get(k) for k in ("title", "company", "location", "description", "salary", "application_deadline", "occupation_code")}, "active": True, "origin": "crawler"}
        by_source_url, by_key = store[key]
        if row["source_url"]:
            by_source_url.setdefault(canonical_source_url(row["source_url"]), row)
        by_key[existing_branch_key(row)] = row


class LocationDeferred(LocationNotFound):
    """위치를 '못 찾음'이 아니라 '지금 확인 못 함'(Google 한도 초과·확인 서버 오류). 공고는 버리지 않고 보류해 다음 수집 때 다시 묻는다(Lee 2026-11-09)."""


# 지금 확인 못 함 = 보류 후 다음 수집 때 바로 재시도(status held).
DEFERRED_REASONS = {"google_quota", "provider_quota", "precheck_unavailable", "precheck_not_configured", "provider_failed", "poster_read_failed",
                    "company_ai_unavailable", "occupation_ai_unavailable", "address_ai_unavailable"}
# 그 공고만의 문제(포스터 그림을 못 읽음) — 보류 대기열을 다시 확인할 때 다른 공고까지 멈추지 않는다(Codex #619).
# 나머지 보류 사유(한도 초과·확인 서버 문제)는 모든 공고에 같으므로 그 자리에서 멈춘다(한도를 헛되이 쓰지 않게).
# 회사 이름 AI 확인 실패(열쇠 없는 실행·답 형식 깨짐)도 그 공고만 보류한다 — 열쇠 없는 수집 실행(TopCV 등)이 대기열을 다시 볼 때 다른 보류 공고까지 멈추지 않게.
JOB_ONLY_DEFERRED_REASONS = {"poster_read_failed", "company_ai_unavailable", "occupation_ai_unavailable", "address_ai_unavailable"}
# 위치를 못 찾음(Lee 2026-12-06 2단계 B6 — 11-09·11-30 '보류함 7일 뒤 다시 확인' 폐기): 수집 때 원문(+포스터 글자)을 한 번 다시 읽어 새 주소가 나오면
# 한 번만 다시 묻고(reread_once), 그래도 못 찾으면 보류하지 않고 제외(rejected — 원문·사유·실패 단계·지도 후보를 같은 보류함 줄에 남김, 지우지 않음).
# 위치와 상관없는 수집 금지 사유(수수료 소개소·회사 이름 없음)는 보관하지 않는다.
LOCATION_UNFOUND_REASONS = {"approximate_only", "not_found", "outside_original_province", "no_location_text"}
# company_unconfirmed(Lee 2026-11-17 #872 R): 예전 '규칙 + AI 3회 동의'가 이름을 확정하지 못한 보류. 2026-12-07부터 새로 만들지 않는다(AI가 이름을 읽는다, ai_company) — 이전에 쌓인 줄만 기존 보류함 경로 그대로(7일마다, 기간까지).
UNFOUND_REASONS = LOCATION_UNFOUND_REASONS | {"company_unconfirmed"}
UNFOUND_RECHECK_DAYS = 7
UNFOUND_MAX_CHECKS = 2
# 위치가 아니라 회사 이름을 확정하지 못한 보류(company_unconfirmed): 같은 글·같은 판독을 다시 해도 증거가 달라지지 않으므로 '2번 확인 뒤 종결'로 끝내지 않는다 —
# 명백한 부적합만 종결한다(CLAUDE.md 연락처·수집 소스 규칙 1, Lee 2026-11-22)는 규정에 맞춰 UNFOUND_MAX_DAYS까지 7일마다 보류로 두고, 기간이 지나면 expired(줄은 남김).
OPEN_ENDED_UNFOUND_REASONS = {"company_unconfirmed"}
HOLD_KIND = "location-hold"  # 비공개 저장소(research_artifacts, RLS 공개 차단)
HOLD_RETRY_PER_RUN = 5
HOLD_MAX_DAYS = 14  # held(한도 초과)·review(판단 보류)
UNFOUND_MAX_DAYS = 30
# 판단 보류(review, Lee 2026-11-22 크롤링 정상화): 명백한 부적합이 아니라 '지금 근거로 판정 못 한' 공고(공고 정책 review·직무 불분명·제목 읽기 실패).
# 버리지 않고 같은 보류함에 보관하고, 다시 볼 때마다 '지금의 판정 코드'로 다시 판정한다 — 허용이 되면 기존 보류 경로(위치 확인 → 같은 입구)로 이어지고,
# 명백한 부적합으로 판정되면 종결(줄은 남김), 아직 못 정하면 하루 뒤 다시(HOLD_MAX_DAYS까지). 판정 함수는 소스가 REVIEW_RECHECK에 등록한다.
REVIEW_STATUS = "review"
# DB 입구가 규칙으로 거부한 공고(job_rule_R*·정책 제외, Lee 2026-11-22 1-C): 판단이 불확실한 것이 아니라 규칙이 거부한 것이므로 원문·출처·규칙 코드·사유만
# 같은 보류함에 rejected(종결)로 남기고 자동으로 다시 하지 않는다(retry_held는 held·unfound·review만 고른다). 위치·수집 금지 사유는 위 결정 그대로.
REJECTED_STATUS = "rejected"
_DB_RULE_CODE = re.compile(r"job_rule_R\d+|job_posting_policy_excluded")
REVIEW_RECHECK_DAYS = 1
# 기술 장애 재시도 상한(Lee 2026-12-06 2단계 B7 — 유형별): ① 한도 초과(google_quota·provider_quota)는 우리 쪽 한도라 시도가 비용을 쓰지 않으므로 기존대로
# 기간 상한(HOLD_MAX_DAYS 14일) ② 그 밖의 위치 확인 장애(지도 공급자 오류·위치 서버에 닿지 못함)는 TECH_FAILURE_LIMIT번(예전엔 기간 상한만)
# ③ 위치·규칙 거부가 아닌 등록 오류(DB·네트워크 등)는 RETRY_ERROR_LIMIT번(예전 5번 → 3번). 넘으면 종결(줄은 남김).
RETRY_ERROR_LIMIT = 3
TECH_FAILURE_REASONS = {"provider_failed", "precheck_unavailable", "precheck_not_configured"}
TECH_FAILURE_LIMIT = 3
REVIEW_RECHECK: dict = {}  # 출처 이름("facebook" 등, 공고 글머리 [source:이름]) → 함수(payload) → (payload, 아직 보류 사유 | None, 명백한 부적합 여부)


_UNIT_TONED = {"huyện": "huyen", "xã": "xa", "phường": "phuong", "quận": "quan", "tỉnh": "tinh"}
_UNIT_ASCII = {"huyen": "huyen", "xa": "xa", "phuong": "phuong", "quan": "quan", "tinh": "tinh"}
_UNIT_ABBR = {"tp": "thanh pho", "tx": "thi xa"}
_UNIT_DOTTED = {"p": "phuong", "q": "quan", "h": "huyen", "x": "xa", "t": "tinh"}
_NOT_ABBR_AFTER = {"lo", "so", "block", "nha", "toa", "tang", "to"}
_UNIT_PAIRS = {"thị xã": "thi xa", "thị trấn": "thi tran", "thành phố": "thanh pho", "thi xa": "thi xa", "thi tran": "thi tran", "thanh pho": "thanh pho"}


def _fold(text: str) -> str:
    folded = unicodedata.normalize("NFD", str(text or "")).replace("đ", "d").replace("Đ", "D")
    folded = "".join(ch for ch in folded if unicodedata.category(ch) != "Mn").lower()
    return re.sub(r"[^a-z0-9]+", " ", folded).strip()


def _place_words(text: str) -> list[str]:
    """주소 낱말 — src/lib/addressReader.placeWords와 같은 규칙(같은 사례표 addressSamePlace.cases.json으로 대조): 표기 변형(성조·대소문자·기호·이모지, 행정단위 낱말·약칭)은
    같게 보고, 지역·번지·lô·공단 이름·번호는 남긴다. 행정단위 낱말은 뒤에 이름이 올 때만 빼고 번호가 오면("Quận 1") 남긴다. 저장하는 원문 주소는 바꾸지 않는다."""
    low = unicodedata.normalize("NFC", str(text or "")).lower()
    plain = all(ord(ch) < 128 for ch in low)
    toks = [(m.group(1), m.group(2) == ".", _fold(m.group(1))) for m in re.finditer(r"([^\W_]+)(\.?)", low)]
    toks = [t for t in toks if t[2]]
    out: list[str] = []
    i = 0
    while i < len(toks):
        w, dot, f = toks[i]
        nx = toks[i + 1] if i + 1 < len(toks) else None
        nn = toks[i + 2] if i + 2 < len(toks) else None
        pair = _UNIT_PAIRS.get(f"{w} {nx[0]}") if nx else None
        if pair and (plain or not all(ord(ch) < 128 for ch in w + nx[0])) and nn and not nn[2][:1].isdigit():
            i += 2
            continue
        unit = _UNIT_TONED.get(w) or (_UNIT_ASCII.get(w) if plain else None) or _UNIT_ABBR.get(w)
        if not unit and dot and len(w) == 1 and (i == 0 or toks[i - 1][2] not in _NOT_ABBR_AFTER):
            unit = _UNIT_DOTTED.get(w)
        if unit and nx:
            if nx[2][:1].isdigit():
                out.extend(unit.split())
            i += 1
            continue
        out.append(f)
        i += 1
    return out


def _covers_place(long: str, short: str) -> bool:
    """long이 short와 같은 곳을 빠짐없이 적었는가(addressReader.coversPlace와 같은 규칙: short 낱말이 long에 같은 차례로 모두 있고,
    short에 숫자 낱말이 있으면 long에만 있는 낱말에 숫자가 없다). 본문 근무지 줄이 사이트 칸을 대신할 때만 쓴다(Lee 2026-12-06 2단계 B1)."""
    lw, sw = _place_words(long), _place_words(short)
    if not sw or len(sw) > len(lw):
        return False
    i, extra = 0, []
    for w in lw:
        if i < len(sw) and w == sw[i]:
            i += 1
        else:
            extra.append(w)
    return i == len(sw) and (not any(re.search(r"\d", w) for w in sw) or not any(re.search(r"\d", w) for w in extra))


def same_place(a: str, b: str) -> bool:
    """두 주소 글자가 같은 곳인가(addressReader.samePlace와 같은 사례표로 대조)."""
    return _covers_place(a, b) or _covers_place(b, a)


def with_read_addresses(rows: object, read: object) -> object:
    """위치 확인 서버가 읽은 근무지 칸 주소(precheck 응답 addresses — src/lib/addressReader.readSiteAddresses, 주소 읽기 한 곳)를 근무지 줄에 맞춰 쓴다.
    _work_addresses와 같은 순서(주소 있는 줄의 앞 5곳)로 하나씩 맞추고, 읽은 값이 그 줄 원문의 앞부분(뒤 ", …" 꼬리만 뗀 것)이거나
    그 줄과 같은 곳을 빠짐없이 적은 본문 근무지 줄(_covers_place, 2026-12-06 LF 사이트 칸이 창고 이름을 빠뜨림)일 때만 바꾼다.
    새 목록·새 줄을 만든다(보류함에 보관하는 원문 줄은 그대로). 원문 줄 글자는 원문(source_text)에도 그대로 남는다(#1389 C)."""
    if not isinstance(rows, list) or not isinstance(read, list):
        return rows
    out, i = [], 0
    for w in rows:
        raw = str(w.get("raw_address") or "").strip() if isinstance(w, dict) else ""
        if raw and i < 5:
            got = str(read[i] if i < len(read) else "").strip()
            i += 1
            if got and got != raw and ((raw.startswith(got) and raw[len(got):].lstrip().startswith(",")) or _covers_place(got, raw)):
                w = {**w, "raw_address": got, **({"normalized_address": got.lower()} if w.get("normalized_address") else {})}
        out.append(w)
    return out


def apply_single_workplace(job: dict, verdict: dict, checked: str) -> None:
    """위치 확인이 사이트 칸 한 줄 + 본문의 다른 근무지들 가운데 '한 곳만' 찾았고(stores 1곳) 그곳이 사이트 칸 줄과 다른 곳이면, 그 곳이 이 공고의 근무지다 —
    못 찾은 사이트 칸 줄(예: 시·성 지역 칸)이 근무지로 남지 않게 줄 주소를 찾은 곳으로 바꾼다(위치를 모르는 곳은 넣지 않음, 지도 위치 절대 원칙).
    여러 곳을 찾았으면 지점별 공고로 나뉘므로(ingest_branches) 여기서 하지 않는다. 사이트 칸이 이미 여러 줄인 기존 다중 근무지 공고는 그대로."""
    found = [str(x).strip() for x in (verdict.get("stores") or []) if str(x).strip()]
    rows = _work_rows(job)
    if len(found) != 1 or found[0] != checked or len(rows) != 1 or same_place(str(rows[0].get("raw_address") or ""), checked):
        return
    job["work_locations"] = [{**rows[0], "raw_address": checked, **({"normalized_address": checked.lower()} if rows[0].get("normalized_address") else {})}]
    job["location"] = checked


def _label_merged_row(job: dict, row: dict) -> bool:
    """이 근무지 줄이 '같은 주소가 모집지역 라벨마다 나열된 것을 한 곳으로 합친' 줄인가 — 수집기가 저장한 표시만 본다(주소 글자는 읽지 않음):
    합친 줄에 남는 모집지역 목록(matched_recruitment_regions)이 둘 이상이거나, 근무지 줄이 하나뿐인데 공고 모집지역이 둘 이상이면 그렇다.
    꼬리를 떼는 일은 위치 확인 서버의 주소 읽기 한 곳(addressReader.readSiteAddresses)이 이 표시(label_merged)를 받아 한다(#1389 C)."""
    regions = row.get("matched_recruitment_regions")
    if isinstance(regions, list) and len(regions) > 1:
        return True
    rows = [w for w in (job.get("work_locations") or []) if isinstance(w, dict)]
    job_regions = job.get("recruitment_regions")
    return len(rows) == 1 and isinstance(job_regions, list) and len(job_regions) > 1


def _work_rows(job: dict) -> list[dict]:
    return [w for w in (job.get("work_locations") or []) if isinstance(w, dict) and str(w.get("raw_address") or "").strip()]


def _work_addresses(job: dict) -> list[str]:
    return [str(w.get("raw_address")).strip() for w in _work_rows(job)]


def precheck_input(job: dict) -> dict:
    """지도와 같은 위치 찾기에 보낼 원문: 회사·지역·근무지 주소(사이트 주소 칸)·원문 전체.
    주소 칸이 없으면 서버가 원문(source_text)에서 주소를 읽는다 — 주소 읽기는 src/lib/addressReader.ts 한 곳(Lee 2026-11-07)."""
    company = str(job.get("company") or "")
    if job.get("_company_from_text"):
        company = ""  # 원문에서 읽은 회사 이름은 서버가 다시 읽는다(회사 이름 읽기 한 곳). 사이트 회사 칸만 그대로 보낸다.
    return {"company": company, "location": str(job.get("location") or ""),
            "addresses": _work_addresses(job)[:5], "label_merged": [_label_merged_row(job, w) for w in _work_rows(job)][:5],
            "source_text": str(job.get("source_text") or ""),
            "poster_text": str(job.get("_poster_text") or ""),
            "workplace": str(job.get("_workplace_name") or ""),  # 소개소·위탁 모집 글의 실제 근무지 이름(reread_once가 AI로 읽은 값) — 지도 검색어에만 쓴다
            # 근무지 주소는 AI가 읽은 값(ai_addresses, Lee 2026-12-10) — 보냈으면 서버의 규칙 판독기가 고치지 않는다. 아직 안 읽었으면 보내지 않는다(서버가 규칙으로).
            **({"ai_addresses": list(job["_ai_addresses"])} if isinstance(job.get("_ai_addresses"), list) else {}),
            # 보류함 '못 찾음' 7일 뒤 다시 확인: 서버가 저장된 Google 결과를 다시 쓰지 않고 새로 묻는다(Codex #619)
            "recheck": job.get("_recheck") is True}


def _post_hook(body: dict, failed: dict) -> dict:
    """서버(Vercel) 위치 hook 호출. 키·주소·응답 본문은 출력하지 않는다."""
    key = os.getenv("SUPABASE_SERVICE_ROLE_KEY", "")
    if not key:
        return {**failed, "reason": "precheck_not_configured"}
    req = urllib.request.Request(PRECHECK_URL, data=json.dumps(body).encode("utf-8"), method="POST",
                                 headers={"content-type": "application/json", "authorization": f"Bearer {key}"})
    try:
        with urllib.request.urlopen(req, timeout=60) as res:  # noqa: S310 — 고정된 우리 서버 주소
            return json.loads(res.read().decode("utf-8"))
    except (urllib.error.URLError, TimeoutError, ValueError):
        return {**failed, "reason": "precheck_unavailable"}


def trace_line(verdict: dict) -> str:
    """서버가 돌려준 위치 근거(trace)를 실행 로그 한 줄로. 주소·회사·키는 담지 않는다 — 근거 종류와 외부 호출 '시도' 횟수만
    (Lee 2026-11-27, #1086 운영 실증: 우리 사업장 기억을 썼는지·외부(VietMap·Goong·Google)를 불렀는지를 수집 로그로 확인). trace가 없으면 빈 글자."""
    trace = verdict.get("trace") if isinstance(verdict, dict) else None
    if not isinstance(trace, dict) or not trace.get("source"):
        return ""
    a = trace.get("external_attempts") if isinstance(trace.get("external_attempts"), dict) else {}
    n = {k: int(a.get(k) or 0) for k in ("vietmap", "goong", "google")}
    why = [str(r)[:48] for r in (trace.get("reasons") or []) if isinstance(r, str) and re.fullmatch(r"[a-z0-9_]{2,24}:[a-z0-9_]{2,40}", r)][:8]
    tail = f" — 사유 {','.join(why)}" if why else ""
    return f"📍 위치 확인 근거: {str(trace['source'])[:24]} — 외부 호출 시도 VietMap {n['vietmap']}·Goong {n['goong']}·Google {n['google']}{tail}"


def http_precheck(job: dict) -> dict:
    """서버의 위치 확인(Google·지도 조회 포함)."""
    verdict = _post_hook({"precheck": precheck_input(job)}, {"findable": False})
    line = trace_line(verdict)
    if line:
        print("    " + line)
    return verdict


def http_read_location(source_text: str, region: str = "") -> dict:
    """서버의 원문 주소 읽기만(지도·Google 조회 없음). 이미 올라간 공고 다시 수집용."""
    return _post_hook({"read_address": {"source_text": source_text, "location": region}}, {})


def http_read_site_addresses(addresses: list[str]) -> list[str] | None:
    """서버의 근무지 칸 주소 읽기만(지도·Google 조회 없음, addressReader.readSiteAddresses) — 합쳐진 근무구역 줄의 라벨 꼬리 정리.
    받은 순서·개수 그대로 돌려준다(최대 5곳). 서버에 닿지 못하면 None, 열쇠가 없는 실행(미리 보기·시험)은 빈 목록."""
    sent = list(addresses)[:5]
    got = _post_hook({"read_address": {"addresses": sent, "label_merged": [True] * len(sent), "source_text": "", "location": ""}}, {})
    if got.get("reason") == "precheck_not_configured":
        return []
    read = got.get("addresses")
    return [str(x) for x in read] if isinstance(read, list) and len(read) == len(list(addresses)[:5]) else None


# 위치 hook에 닿지 못했을 때 _post_hook이 돌려주는 이유(정상 '결과 없음'과 구분 — 다시 처리는 이때 위치를 판정하지 않는다).
HOOK_UNAVAILABLE = ("precheck_unavailable", "precheck_not_configured")

def http_read_address(payload: dict) -> dict:
    """서버의 주소 읽기만(지도·Google 조회 없음) — precheck와 같은 입력(원문·포스터 글자·근무지 칸)을 같은 주소 읽기로 읽은 결과."""
    return _post_hook({"read_address": payload}, {})


# 테스트는 이 값을 바꿔 네트워크 없이 판정을 넣는다.
PRECHECK = http_precheck
READ_ADDRESS = http_read_address
READ_LOCATION = http_read_location
READ_SITE_ADDRESSES = http_read_site_addresses


def http_read_poster(url: str) -> str | None:
    """포스터 글자 읽기(등록 뒤 판독과 같은 판독기 scripts/ocr/read-poster.mjs). 실패하면 None."""
    import subprocess
    import tempfile
    got = DOWNLOAD_IMAGE(url)
    if not got:
        return None
    with tempfile.NamedTemporaryFile(suffix="." + _IMAGE_TYPES[got[1]]) as f:
        f.write(got[0])
        f.flush()
        root = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..")
        try:
            res = subprocess.run(["node", "scripts/ocr/read-poster.mjs", f.name], cwd=root, capture_output=True, text=True, timeout=90)
        except (OSError, subprocess.TimeoutExpired):
            return None
    return res.stdout if res.returncode == 0 else None


READ_POSTER = http_read_poster


def http_read_company(text: str) -> dict | None:
    """회사 이름 AI 읽기(scripts/ocr/read-company-ai.mjs — AI가 원문 전체를 읽고 이름을 정한다, 원문 글자 그대로 있는 이름만 인정).
    {"name","reason"}(name이 ''이면 이름 없음) 또는 읽지 못함(열쇠 없음·AI 오류·실행 실패)이면 None. 원문은 표준 입력으로만 넘긴다(명령줄·로그에 안 남게)."""
    import subprocess
    root = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..")
    try:
        res = subprocess.run(["node", "--experimental-strip-types", "--import", "./scripts/ts-extensionless-register.mjs",
                              "scripts/ocr/read-company-ai.mjs"], cwd=root, input=json.dumps({"text": text}),
                             capture_output=True, text=True, timeout=180)
    except (OSError, subprocess.TimeoutExpired):
        return None
    if res.returncode != 0:
        return None
    try:
        got = json.loads(res.stdout)
    except ValueError:
        return None
    return got if isinstance(got, dict) else None


READ_COMPANY = http_read_company


def http_read_workplace(text: str, company: str = "") -> dict | None:
    """실제 근무지 이름 AI 읽기(같은 모듈 scripts/ocr/read-company-ai.mjs, mode=workplace — 소개소·위탁 모집 글의 일하는 곳 브랜드·매장·공장 이름, 원문 글자 그대로 있어야 인정).
    {"name","reason"}(name이 ''이면 없음) 또는 읽지 못함(열쇠 없음·AI 오류·실행 실패)이면 None."""
    import subprocess
    root = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..")
    try:
        res = subprocess.run(["node", "--experimental-strip-types", "--import", "./scripts/ts-extensionless-register.mjs",
                              "scripts/ocr/read-company-ai.mjs"], cwd=root, input=json.dumps({"text": text, "company": company, "mode": "workplace"}),
                             capture_output=True, text=True, timeout=180)
    except (OSError, subprocess.TimeoutExpired):
        return None
    if res.returncode != 0:
        return None
    try:
        got = json.loads(res.stdout)
    except ValueError:
        return None
    return got if isinstance(got, dict) else None


READ_WORKPLACE = http_read_workplace


def _company_read_from_text(job: dict) -> bool:
    """회사 이름을 사이트 회사 칸이 아니라 원문에서 읽는 공고(지금은 Facebook). 보류함은 이 표시를 남긴다(hold_job).
    이 변경 전에 보류된 줄은 표시가 없으므로 Facebook 표시로 본다."""
    return job.get("_company_from_text") is True or str(job.get("description") or "").startswith("[source:facebook] ")


def ai_company(job: dict) -> None:
    """원문에서 읽는 회사 이름은 AI가 정한다(Lee 2026-12-07 "회사 이름은 AI가 읽는다"). 위치 확인보다 먼저 — 규칙이 틀린 이름을 읽으면 위치 검색이
    그 이름으로 거절되기 때문이다(2026-12-07 Haidilao·Cơm Thố·JANGWON 3건). 원문에 글자 그대로 있는 이름만 인정한다(지어낸 이름 차단, companyReader.checkAiCompany).
    글에 이름이 없으면 포스터 글자를 읽어 한 번 더 묻고, 그래도 없으면 '회사 이름 없음'(수집하지 않음, 기존 규정). AI를 못 부르면 '지금 확인 못 함'(보류, 다음 수집 때).
    읽은 이름은 회사 칸으로 보낸다(서버가 원문에서 다시 읽지 않게). 소개소 판정은 서버가 원문으로 그대로 한다(소개소는 소개소 이름, 2026-11-07)."""
    if not _company_read_from_text(job):
        return

    def ask(text: str) -> str:
        got = READ_COMPANY(text)
        if got is None:
            raise LocationDeferred("location_precheck_held: company_ai_unavailable")
        return str(got.get("name") or "").strip()

    body = str(job.get("source_text") or "")
    name = ask(body) if body.strip() else ""
    if not name and not job.get("_poster_text"):
        posters = [x for x in (job.get("images") or []) if isinstance(x, str) and x.startswith("https://")][:1]
        if posters:
            poster = READ_POSTER(posters[0])
            if poster is None:
                raise LocationDeferred("location_precheck_held: poster_read_failed")
            job["_poster_text"] = poster
            name = ask("\n".join(x for x in (body, poster) if x.strip()))
    if not name:
        raise LocationNotFound("location_precheck_failed: no_company_text")
    job["company"] = name
    job["_company_from_text"] = False


_WORKPLACE_READ: dict[str, str] = {}  # 같은 원문·회사는 한 실행 안에서 AI를 다시 부르지 않는다


def ai_workplace(job: dict) -> bool:
    """실제 근무지 이름(소개소·위탁 모집 글의 브랜드·매장·공장)을 첫 위치 확인 전에 한 번 읽는다(Lee 2026-12-09, 회사 이름 AI 읽기와 같은 모듈·같은 원문 대조).
    예전에는 위치를 못 찾은 뒤 재판독 단계에서만 읽어, 처음부터 읽을 수 있는 원문 정보를 놓치고 한 번 더 검색했다. 고용주 이름·소개소 표시는 바꾸지 않고 지도 검색어(`_workplace_name`)에만 쓴다.
    포스터 글자가 새로 생기면(재판독) 같은 함수가 합친 원문으로 다시 읽는다 — 원문이 같으면 결과를 재사용한다. 새로 읽은 이름이 있으면 True. AI를 못 부르면 '지금 확인 못 함'(보류, 못 찾음으로 확정하지 않음)."""
    body = "\n".join(x for x in (str(job.get("source_text") or ""), str(job.get("_poster_text") or "")) if x.strip())
    if not body.strip() or job.get("_workplace_name"):
        return False
    company = str(job.get("company") or "")
    key = hashlib.sha256(f"{company}\n{body}".encode()).hexdigest()
    if key not in _WORKPLACE_READ:
        got = READ_WORKPLACE(body, company)
        if got is None:
            raise LocationDeferred("location_precheck_held: company_ai_unavailable")
        _WORKPLACE_READ[key] = str(got.get("name") or "").strip()
    name = _WORKPLACE_READ[key]
    if name:
        job["_workplace_name"] = name
    return bool(name)


def http_read_addresses(text: str, site: list[str]) -> dict | None:
    """근무지 주소 AI 읽기(scripts/ocr/read-address-ai.mjs — AI가 원문 전체에서 구직자가 찾아갈 곳 주소를 고른다, 원문 글자 그대로 있는 주소만 인정).
    {"addresses","reason"}(빈 목록이면 원문에 주소 없음) 또는 읽지 못함(열쇠 없음·AI 오류·실행 실패)이면 None. 원문은 표준 입력으로만 넘긴다."""
    import subprocess
    root = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..")
    try:
        res = subprocess.run(["node", "--experimental-strip-types", "--import", "./scripts/ts-extensionless-register.mjs",
                              "scripts/ocr/read-address-ai.mjs"], cwd=root, input=json.dumps({"text": text, "site": site}),
                             capture_output=True, text=True, timeout=180)
    except (OSError, subprocess.TimeoutExpired):
        return None
    if res.returncode != 0:
        return None
    try:
        got = json.loads(res.stdout)
    except ValueError:
        return None
    return got if isinstance(got, dict) else None


READ_ADDRESSES = http_read_addresses
_ADDRESSES_READ: dict[str, list[str]] = {}  # 같은 원문은 한 실행 안에서 AI를 다시 부르지 않는다(보류함 다시 확인·지점 여러 개)


def ai_addresses(job: dict) -> bool:
    """근무지 주소는 AI가 원문(+사이트 근무지 칸·포스터 글자) 전체를 읽고 정한다(Lee 2026-12-10 "주소도 AI로", 회사 이름 AI 읽기·결정 0010과 같은 틀).
    위치 확인보다 먼저 — 규칙 판독기가 이름표 낱말을 몰라 근무지를 놓치면(Muaban 71431458 "Khu vực làm việc: NPP Minh Đức") 지역만으로 검색해 거절되기 때문이다.
    원문 글자 그대로 있는 주소만 인정(지어낸 주소 차단), 서버도 한 번 더 대조한다. 포스터 글자가 새로 생기면 합친 원문으로 다시 읽는다 — 원문이 같으면 결과 재사용.
    읽은 목록이 바뀌었으면 True. AI를 못 부르면 '지금 확인 못 함'(보류, 다음 수집 때) — 규칙 결과로 대신 확정하지 않는다."""
    body = "\n".join(x for x in (str(job.get("source_text") or ""), str(job.get("_poster_text") or "")) if x.strip())
    site = _work_addresses(job)[:5]
    if not body.strip() and not site:
        return False
    key = hashlib.sha256(json.dumps([body, site], ensure_ascii=False).encode()).hexdigest()
    if key not in _ADDRESSES_READ:
        got = READ_ADDRESSES(body, site)
        if got is None:
            raise LocationDeferred("location_precheck_held: address_ai_unavailable")
        _ADDRESSES_READ[key] = [str(a).strip() for a in (got.get("addresses") or []) if isinstance(a, str) and str(a).strip()]
    before = job.get("_ai_addresses")
    job["_ai_addresses"] = list(_ADDRESSES_READ[key])
    return before != job["_ai_addresses"]


def http_read_occupation(title: str, text: str) -> dict | None:
    """직업분류 AI 읽기(scripts/ocr/read-occupation-ai.mjs — AI가 직무명·실제 업무를 읽고 공식 직업코드(occupation_master) 하나를 고른다, 근거 구절이 원문에 있어야 인정).
    {"code","evidence","reason"}(code가 ''이면 분류 불가) 또는 읽지 못함(열쇠 없음·AI 오류·실행 실패)이면 None. 원문은 표준 입력으로만 넘긴다."""
    import subprocess
    root = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..")
    try:
        res = subprocess.run(["node", "--experimental-strip-types", "--import", "./scripts/ts-extensionless-register.mjs",
                              "scripts/ocr/read-occupation-ai.mjs"], cwd=root, input=json.dumps({"title": title, "text": text}),
                             capture_output=True, text=True, timeout=180)
    except (OSError, subprocess.TimeoutExpired):
        return None
    if res.returncode != 0:
        return None
    try:
        got = json.loads(res.stdout)
    except ValueError:
        return None
    return got if isinstance(got, dict) else None


READ_OCCUPATION = http_read_occupation
_OCCUPATION_READ: dict[str, dict] = {}  # 같은 원문은 한 실행 안에서 AI를 다시 부르지 않는다(지점 여러 개·보류함 다시 확인)


def ai_occupation(job: dict) -> None:
    """신규 공고의 공식 직업코드는 AI가 정한다(Lee 2026-12-09 — 키워드 규칙이 AI 판단을 바꾸지 않는다). 위치 확인 뒤(위치가 첫 단계), 지점 분할 전에 한 번.
    이미 코드·근거가 있는 공고(AI가 읽은 뒤 보류됐다가 다시 확인하는 줄)는 다시 부르지 않는다. 분류 불가(AI가 업무를 특정 못 함·목록에 없음)는 코드 없음 그대로
    두고 DB 공개 게이트(R8)가 비공개로 막는다. AI를 못 부르면(열쇠 없음·한도·장애) '지금 확인 못 함'으로 보류하고 복구 뒤 같은 보류함 경로로 다시 판정한다 —
    키워드 결과로 대신 확정하지 않는다."""
    if str(job.get("occupation_code") or "").strip() and str(job.get("occupation_evidence") or "").strip():
        return
    text = str(job.get("source_text") or job.get("description") or "")
    title = str(job.get("title") or "")
    key = hashlib.sha256(f"{title}\n{text}".encode()).hexdigest()
    got = _OCCUPATION_READ.get(key)
    if got is None:
        got = READ_OCCUPATION(title, text)
        if got is None:
            raise LocationDeferred("location_precheck_held: occupation_ai_unavailable")
        _OCCUPATION_READ[key] = got
        print(f"  🧭 직업분류 AI: {got.get('reason')} {got.get('code') or '-'} (호출 {got.get('calls')}번·{got.get('ms')}ms·토큰 {got.get('tokens_in')}/{got.get('tokens_out')})")
    code, evidence = str(got.get("code") or "").strip(), str(got.get("evidence") or "").strip()
    job["occupation_code"], job["occupation_evidence"] = (code, evidence) if code and evidence else (None, None)


def http_read_work_days(text: str) -> dict | None:
    """근무일 AI 읽기(scripts/ocr/read-workdays-ai.mjs — AI가 원문 전체의 문맥을 읽고 근무일을 정한다, 원문 글자 그대로 있는 말만 인정, 표현 규칙 없음).
    {"work_days","reason"}(work_days가 ''이면 없음) 또는 읽지 못함(열쇠 없음·AI 오류·실행 실패)이면 None. 원문은 표준 입력으로만 넘긴다."""
    import subprocess
    root = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..")
    try:
        res = subprocess.run(["node", "--experimental-strip-types", "--import", "./scripts/ts-extensionless-register.mjs",
                              "scripts/ocr/read-workdays-ai.mjs"], cwd=root, input=json.dumps({"text": text}),
                             capture_output=True, text=True, timeout=180)
    except (OSError, subprocess.TimeoutExpired):
        return None
    if res.returncode != 0:
        return None
    try:
        got = json.loads(res.stdout)
    except ValueError:
        return None
    return got if isinstance(got, dict) else None


READ_WORK_DAYS = http_read_work_days
_WORK_DAYS_READ: dict[str, str] = {}  # 같은 원문은 한 실행 안에서 AI를 다시 부르지 않는다(지점 여러 개)


def ai_work_days(job: dict) -> None:
    """근무일이 빈 새 공고는 AI가 원문(+포스터 글자) 전체를 읽고 근무일을 정한다(Lee 2026-12-10 — 표현 규칙이 아니라 문맥을 읽음, 직업분류·회사 이름 AI 읽기와 같은 틀).
    원문 글자 그대로 있는 말만 인정, 원문에 없으면 빈칸 그대로(채우지 않음). 이미 값이 있으면(사이트 칸·TopCV 등) 다시 읽지 않는다. 선택 항목이라 AI를 못 부르면
    등록을 막지 않고 빈칸으로 두며, 저장 뒤 보완(detail-fill)이 같은 읽기로 채운다(없음으로 단정하지 않는다)."""
    if str(job.get("work_days") or "").strip():
        return
    text = "\n".join(x for x in (str(job.get("source_text") or job.get("description") or ""), str(job.get("_poster_text") or "")) if x.strip())
    if not text.strip():
        return
    key = hashlib.sha256(text.encode()).hexdigest()
    if key not in _WORK_DAYS_READ:
        got = READ_WORK_DAYS(text)
        if got is None:
            print("  ⚠️  근무일 AI 읽기를 지금 못 함 — 빈칸으로 두고 저장 뒤 보완이 채움")
            return
        _WORK_DAYS_READ[key] = str(got.get("work_days") or "").strip()
    if _WORK_DAYS_READ[key]:
        job["work_days"] = _WORK_DAYS_READ[key]


def _raise_unless_findable(verdict: dict) -> None:
    if verdict.get("findable") is not True:
        reason = str(verdict.get("reason") or "not_found")
        who = str(verdict.get("company") or "").strip()
        cls = LocationDeferred if reason in DEFERRED_REASONS else LocationNotFound
        exc = cls(f"location_precheck_{'held' if cls is LocationDeferred else 'failed'}: {reason}" + (f" (회사: {who[:60]})" if who else ""))
        exc.verdict = verdict  # 제외 기록(location_record)이 실패 단계·지도 후보를 읽는다
        raise exc


def location_record(exc: BaseException, job: dict) -> dict:
    """위치를 못 찾아 제외한 공고의 기록(Lee 2026-12-06 2단계 B6): 제외 사유(① no_location_evidence 위치 근거 없음 / ② address_not_found 자세한 주소가
    있는데 못 찾음 — 조사 대상)·실패 단계(extract 추출·query 검색어·map 지도·judge 판정)·사유 코드·따르지 않은 Google 후보(공개 장소 이름·주소·좌표).
    서버가 돌려준 근거(trace)만 옮긴다 — 키·응답 본문 없음."""
    verdict = getattr(exc, "verdict", None) or {}
    trace = verdict.get("trace") if isinstance(verdict.get("trace"), dict) else {}
    reason = _reason_of(exc)
    codes = [str(x)[:64] for x in (trace.get("reasons") or []) if isinstance(x, str)][:8]
    cands = [str(x)[:200] for x in (trace.get("google_candidates") or []) if isinstance(x, str)][:3]
    attempts = trace.get("external_attempts") if isinstance(trace.get("external_attempts"), dict) else {}
    asked = sum(int(attempts.get(k) or 0) for k in ("vietmap", "goong", "google"))
    address = " ".join(str(a) for a in (verdict.get("addresses") or [])) or str(verdict.get("location") or job.get("location") or "")
    detailed = bool(re.search(r"\d|\b(?:đường|phố|ngõ|lô|kcn|ccn|khu công nghiệp|kho|nhà máy|nhà xưởng|tòa|toà)\b", address, re.I))
    if reason == "no_location_text":
        stage = "extract"
    elif cands or any(re.search(r":(?:no_core_name|multiple_|park_mismatch|street_mismatch|no_exact_name)", c) for c in codes):
        stage = "judge"
    elif asked:
        stage = "map"
    else:
        stage = "query"
    return {"exclusion": "address_not_found" if detailed and reason != "no_location_text" else "no_location_evidence",
            "stage": stage, "codes": codes, "candidates": cands, "reread": bool(job.get("_location_reread"))}


def reread_once(job: dict, verdict: dict) -> dict:
    """위치를 못 찾으면 원문을 한 번 다시 판독한다(Lee 2026-12-06 2단계 B6, 2026-12-09 보강). 새 근거가 나올 때만 위치 확인을 한 번 더 한다(같은 방법으로 다시 묻지 않는다):
    ① 아직 안 읽은 포스터 글자를 읽어 같은 주소 읽기(서버 read_address, 지도 조회 없음)로 보냈을 때 읽은 주소가 처음과 다름.
    ② 실제 근무지 이름(소개소·위탁 모집 글의 브랜드·매장 — 고용주와 다른 일하는 곳, 회사 이름 AI 읽기와 같은 모듈·원문 대조)이 새로 읽힘 — 원문 회사 이름은 바꾸지 않고 지도 검색어에만 쓴다.
    한도·장애(보류 사유)·회사 이름 문제는 다시 판독하지 않는다. AI를 못 부르면(②) '지금 확인 못 함'으로 보류한다(못 찾음으로 확정하지 않는다)."""
    if verdict.get("findable") is True or str(verdict.get("reason") or "not_found") not in LOCATION_UNFOUND_REASONS or job.get("_location_reread"):
        return verdict
    fresh = False
    posters = [x for x in (job.get("images") or []) if isinstance(x, str) and x.startswith("https://")][:1]
    text = READ_POSTER(posters[0]) if posters and not job.get("_poster_text") else None
    if text:
        before = READ_ADDRESS(precheck_input(job)) or {}
        job["_poster_text"] = text
        after = READ_ADDRESS(precheck_input(job)) or {}

        def seen(r: dict) -> tuple:
            return (str(r.get("location") or ""), tuple(str(a) for a in (r.get("addresses") or [])), tuple(str(a) for a in (r.get("locations") or [])))
        fresh = bool(after) and after.get("reason") not in HOOK_UNAVAILABLE and seen(after) != seen(before)
    if ai_workplace(job):  # 포스터 글자가 새로 생겼을 때만 합친 원문으로 새 이름이 나온다(처음 읽기에서 이미 읽었으면 다시 부르지 않음)
        fresh = True
    if text and ai_addresses(job):  # 포스터 글자가 새로 생겨 AI가 읽은 근무지 주소가 달라짐
        fresh = True
    if not fresh:
        return verdict  # 새 근거 없음 — 같은 방법으로 다시 묻지 않는다
    job["_location_reread"] = True
    return PRECHECK(job) or {}


def require_location(job: dict) -> dict:
    """수집 첫 단계 = 위치 확인(Lee 2026-11-06 최우선). 못 찾으면 등록하지 않는다(LocationNotFound).
    찾으면 서버가 확인에 쓴 위치 글자(원문에서 읽은 주소 + 지역)를 공고 위치로 쓴다(주소 칸이 있는 소스는 그대로).
    회사 이름(Lee 2026-11-07): 서버가 원문에서 읽고, 못 찾으면 포스터 글자를 읽어 다시 묻는다. 그래도 없으면 등록하지 않는다.
    포스터 판독 실패는 "회사 이름 없음"과 구분한다(poster_read_failed — 등록하지 않았으니 다음 수집 때 다시 시도된다)."""
    ai_company(job)  # 회사 이름은 위치 확인보다 먼저(AI가 원문을 읽는다)
    ai_workplace(job)  # 실제 근무지 이름도 같은 첫 단계에서(재판독 때 처음 읽던 구조를 없앰)
    ai_addresses(job)  # 근무지 주소도 AI가 먼저 읽는다(Lee 2026-12-10)
    verdict = PRECHECK(job) or {}
    if verdict.get("reason") == "no_company_text":
        posters = [x for x in (job.get("images") or []) if isinstance(x, str) and x.startswith("https://")][:1]
        if posters:
            text = READ_POSTER(posters[0])
            if text is None:
                raise LocationDeferred("location_precheck_held: poster_read_failed")
            job["_poster_text"] = text
            ai_addresses(job)  # 포스터 글자까지 합친 원문으로 주소도 다시
            verdict = PRECHECK(job) or {}
    verdict = reread_once(job, verdict)
    _raise_unless_findable(verdict)
    checked = str(verdict.get("location") or "").strip()
    # 근무지 칸 주소는 서버가 읽은 값으로(합쳐진 줄의 다른 모집지역 꼬리 — 새 공고·보류함 재확인 같은 길, #1389 C)
    if isinstance(job.get("work_locations"), list):
        job["work_locations"] = with_read_addresses(job["work_locations"], verdict.get("addresses"))
    if checked and not _work_addresses(job):
        job["location"] = checked
    apply_single_workplace(job, verdict, checked)
    if str(verdict.get("company") or "").strip():
        job["company"] = str(verdict["company"]).strip()
    if verdict.get("agency") is True:
        job["recruitment_type"] = "agency"  # 공고 '채용 형태' 칸(원래 칸, 화면 "Qua công ty cung ứng") — Lee 2026-11-07 같은 내용은 한 칸에만
        if str(verdict.get("workplace_key") or "").strip():
            job["agency_workplace_key"] = str(verdict["workplace_key"]).strip()[:120]  # 실제 근무 공장·공단(중복 판정에만)
    return verdict


# 페이스북 사진을 우리 저장소로 복사(Lee 2026-11-07 "페북에 올라온 건 그냥 쓴다"). 화면은 우리 저장소 사진만 쓰고(10-06 결정,
# 출처 사이트 노출 금지) 페이스북 사진 주소는 며칠 뒤 만료된다. 페이스북 사진(fbcdn.net)만 복사한다 — 다른 출처 사이트 그림은
# 복사하지 않는다(출처 사이트 기본 로고 노출 방지). 복사 실패는 등록을 막지 않는다(그 공고는 로고 찾기·공용 사진으로).
IMAGE_BUCKET = "job-images"
_IMAGE_TYPES = {"image/jpeg": "jpg", "image/png": "png", "image/webp": "webp"}
_MAX_IMAGE_BYTES = 5 * 1024 * 1024


def _is_facebook_image(url: str) -> bool:
    try:
        host = (urllib.parse.urlsplit(url).hostname or "").lower()
    except ValueError:
        return False
    return url.startswith("https://") and (host == "fbcdn.net" or host.endswith(".fbcdn.net"))


def http_download_image(url: str) -> tuple[bytes, str] | None:
    req = urllib.request.Request(url, headers={"user-agent": "Mozilla/5.0"})
    try:
        with urllib.request.urlopen(req, timeout=30) as res:  # noqa: S310 — 페이스북 사진 주소만(_is_facebook_image)
            ctype = (res.headers.get("content-type") or "").split(";")[0].strip().lower()
            data = res.read(_MAX_IMAGE_BYTES + 1)
    except (urllib.error.URLError, TimeoutError, ValueError):
        return None
    if ctype not in _IMAGE_TYPES or not data or len(data) > _MAX_IMAGE_BYTES:
        return None
    return data, ctype


DOWNLOAD_IMAGE = http_download_image


def store_facebook_images(client, job: dict, limit: int = 5) -> int:
    """job의 페이스북 사진(최대 limit장)을 우리 저장소(job-images/facebook/<내용 지문>.<확장자>)로 복사하고
    images·image_url을 우리 저장소 경로로 바꾼다. 복사한 장수를 돌려준다. 하나라도 실패하면 원래 값 그대로 둔다."""
    images = [x for x in (job.get("images") or []) if isinstance(x, str)]
    if not images or not all(_is_facebook_image(x) for x in images):
        return 0
    stored: list[str] = []
    for url in images[:limit]:
        got = DOWNLOAD_IMAGE(url)
        if not got:
            return 0
        data, ctype = got
        path = f"facebook/{hashlib.sha256(data).hexdigest()[:32]}.{_IMAGE_TYPES[ctype]}"
        try:
            client.storage.from_(IMAGE_BUCKET).upload(path, data, {"content-type": ctype, "upsert": "true", "cache-control": "31536000"})  # 경로가 내용 해시라 내용이 바뀌지 않음 — 오래 캐시(CDN·브라우저 재요청 줄임)
        except Exception:  # noqa: BLE001 — 저장 실패는 등록을 막지 않음
            return 0
        stored.append(path)
    base = os.getenv("SUPABASE_URL", "https://edhuesdnuxlbcfephutq.supabase.co").rstrip("/")
    job["images"] = stored
    job["image_url"] = f"{base}/storage/v1/object/public/{IMAGE_BUCKET}/{stored[0]}"
    return len(stored)


def _hold_name(job: dict) -> str:
    # 같은 원문의 지점별 공고(branch_location, 「지점별 독립 공고」)는 지점마다 한 줄 — 원문 주소만 쓰면 형제 지점이 첫 지점 줄에 묻힌다.
    branch = str(job.get("branch_location") or "")
    key = (str(job.get("source_url") or "") + (f"|{branch}" if branch else "")) if job.get("source_url") else json.dumps([job.get("source"), job.get("source_id"), job.get("title"),
                                                           job.get("company"), job.get("source_text")], ensure_ascii=False, default=str)
    return hashlib.sha256(key.encode("utf-8")).hexdigest()


def _now() -> str:
    return datetime.now(timezone.utc).isoformat()


def _after(days: int) -> str:
    return (datetime.now(timezone.utc) + timedelta(days=days)).isoformat()


def _reason_of(exc: BaseException) -> str:
    text = str(exc)
    for code in ("location_precheck_held:", "location_precheck_failed:"):
        if code in text:
            return text.split(code, 1)[-1].strip().split(" ", 1)[0][:80]
    return ""


def held_source(payload: dict) -> str:
    """보류 줄의 수집원 이름: source 칸, 없으면 본문 머리표("[source:이름]") — 받는 곳(api/_lib/intake-store.ts heldSource)과 같은 읽기."""
    tag = re.match(r"\s*\[source:([A-Za-z0-9_-]+)\]", str(payload.get("description") or ""))
    return str(payload.get("source") or "").strip() or (tag.group(1) if tag else "")


def recheck_review(payload: dict) -> tuple[dict, str | None, bool]:
    """판단 보류 공고를 지금의 판정 코드로 다시 판정한다 → (payload, 아직 보류 사유 | None, 명백한 부적합 여부).
    판정은 보류를 만든 소스의 함수(REVIEW_RECHECK[출처])만 한다 — 그 소스의 판정 기준(직무 낱말·제목 읽기 등)을 다른 기준으로 대신하지 않는다.
    이 실행에 그 소스의 함수가 등록돼 있지 않으면 건드리지 않고 보류를 유지한다(예: vieclam24h 실행이 Facebook 보류 공고를 풀어 주지 않게).
    DB 입구의 공개 규칙(R4·R8·위치 등)은 이 판정으로 완화되지 않는다 — 허용이 돼도 등록은 같은 입구를 거친다."""
    tag = re.match(r"\s*\[source:([A-Za-z0-9_-]+)\]", str(payload.get("description") or ""))
    fn = REVIEW_RECHECK.get(tag.group(1).lower() if tag else str(payload.get("source") or "").lower())
    if fn is None:
        return payload, "checker_unavailable", False
    return fn(payload)


def hold_job(client, job: dict, reason: str, status: str = "held", record: dict | None = None) -> None:
    """확인 못 한 새 공고를 보류함에 넣는다(비공개, 지우지 않음, 같은 공고는 한 줄). held=다음 수집 때 바로, unfound=7일 뒤 다시 확인,
    review=하루 뒤 지금의 판정 코드로 다시 판정(판단 보류).
    이미 보류함에 있는 공고는 상태·횟수를 덮어쓰지 않는다(재수집이 재확인 일정을 되돌리지 않게). 저장 실패는 수집을 멈추지 않는다."""
    if job.get("admin_hidden") is True:
        # 검증 저장(verify_write)은 보류하지 않는다 — 재시도가 숨김 처리를 건너뛰게 되므로. 원본만 보관(재처리 없음, 유실 방지).
        archive_source(client, job, {"stage": "hold", "outcome": "not_held_hidden", "status": status, "reason": reason})
        return
    # '_company_from_text'는 남긴다: 빠지면 다시 확인할 때 원문에서 읽은 이름이 사이트 회사 칸처럼 서버에 가서 서버의 회사 이름 읽기를 건너뛴다(#872, #892 대조).
    payload = {k: _json_safe(v) for k, v in job.items() if not k.startswith("_") or k == "_company_from_text"}
    meta = {"status": status, "reason": reason, "held_at": _now(), "attempts": 0,
            "next_at": _now() if status == "held" else _after(REVIEW_RECHECK_DAYS if status == REVIEW_STATUS else UNFOUND_RECHECK_DAYS)}
    if record:
        meta["location_check"] = record  # 위치 제외 기록(location_record)
    try:
        client.table("research_artifacts").upsert(
            {"kind": HOLD_KIND, "name": _hold_name(job), "payload": payload, "meta": meta},
            on_conflict="kind,name", ignore_duplicates=True).execute()
        print(f"  ⏸️  보류함 보관(비공개): {status} · {reason or '-'} — {str(job.get('title') or '')[:60]}")
    except Exception as exc:  # noqa: BLE001
        # 보관 못 하면 '거부'로 넘기지 않는다 — 수집기가 본 글로 표시해 공고를 잃지 않게 실행을 실패시킨다(Codex #619 P1).
        raise HoldStoreError("hold_store_failed: 보류함 저장 실패 — 이 글은 본 글로 표시하지 않음") from exc


# 수집 원본 보관(Lee 2026-12-05 「수집 원본 보존」): 수집기가 읽은 원문을 등록·보류·저장 안 함과 관계없이 같은 비공개 표(research_artifacts)에 한 줄로 둔다.
# 보류함(location-hold)과 다른 종류라 재확인 대기열(retry_held)이 읽지 않는다 — 보관만, 다시 판정·등록하지 않음. 지우지 않음.
# 줄 이름은 보류함과 같은 열쇠(_hold_name: 원문 주소+지점) — 같은 원문·같은 지점은 한 줄, 다른 지점은 다른 줄(「지점별 독립 공고」).
SOURCE_KIND = "crawl-source"
# 처리 이력은 같은 사건이 이어지면 한 줄(횟수·마지막 시각)로 접는다. 원문 글자는 이력이 아니라 versions에 있어 이력 한도와 무관하게 지워지지 않는다.
SOURCE_HISTORY_LIMIT = 50
_EVENT_KEYS = ("stage", "route", "outcome", "reason", "job_id", "hidden", "text_sha256")


class SourceStoreError(RuntimeError):
    """원본 보관 실패 — 실행을 실패로 끝내 원본이 서버에 없다는 것을 숨기지 않는다."""


def _text_hash(job: dict) -> str:
    return hashlib.sha256(str(job.get("source_text") or "").encode("utf-8")).hexdigest()


def _versions(meta: dict) -> list[dict]:
    """원문 판(최초 + 바뀐 원문). 최초 원문 글자는 payload에 있으므로 첫 판은 해시만, 바뀐 판은 글자까지 한 번씩.
    versions가 없던 예전 줄(#1416 첫 판)은 처음 해시와 이력 속 바뀐 글자에서 만든다."""
    if isinstance(meta.get("versions"), list):
        return list(meta["versions"])
    out = [{"sha256": meta.get("text_sha256"), "at": meta.get("first_at")}] if meta.get("text_sha256") else []
    for e in meta.get("history") or []:
        if e.get("source_text") and all(v["sha256"] != e.get("text_sha256") for v in out):
            out.append({"sha256": e.get("text_sha256"), "at": e.get("at"), "source_text": e["source_text"]})
    return out


def _fold_event(history: list, entry: dict) -> list:
    """같은 사건(_EVENT_KEYS가 모두 같음)이 바로 앞 줄과 이어지면 그 줄의 횟수·마지막 시각만 갱신. 첫 줄은 한도와 무관하게 남긴다."""
    history = [{k: v for k, v in e.items() if k != "source_text"} for e in history]  # 글자는 versions에만
    last = history[-1] if history else None
    if last and all(last.get(k) == entry.get(k) for k in _EVENT_KEYS):
        last["count"] = int(last.get("count") or 1) + 1
        last["last_at"] = entry["at"]
        return history
    history.append(entry)
    return history if len(history) <= SOURCE_HISTORY_LIMIT else history[:1] + history[-(SOURCE_HISTORY_LIMIT - 1):]


def archive_source(client, job: dict, event: dict) -> str:
    """원본 1건을 보관하고 처리 이력 한 줄(event: stage·route·outcome·reason·run_id·job_id 등)을 더한다. 줄 이름을 돌려준다.
    처음 본 원본은 payload에 그대로(원문 칸 그대로, 판정 칸은 넣지 않음, 덮어쓰지 않음). 다시 수집한 원문 글자가 지금까지의 어느 판과도
    다르면 그 글자를 versions에 한 번만 더한다(같은 글자는 다시 저장하지 않음). 같은 사건 반복은 이력 한 줄로 접는다."""
    name = _hold_name(job)
    digest = _text_hash(job)
    entry = {"at": _now(), "text_sha256": digest, **{k: _json_safe(v) for k, v in event.items() if v not in (None, "")}}
    try:
        table = client.table("research_artifacts")
        rows = table.select("payload,meta").eq("kind", SOURCE_KIND).eq("name", name).limit(1).execute().data or []
        if rows:
            meta = dict(rows[0].get("meta") or {})
            versions = _versions(meta)
            if all(v.get("sha256") != digest for v in versions):
                versions.append({"sha256": digest, "at": entry["at"], "source_text": job.get("source_text")})
            meta["versions"] = versions
            meta["history"] = _fold_event(list(meta.get("history") or []), entry)
            meta["last_at"] = entry["at"]
            table.update({"meta": meta}).eq("kind", SOURCE_KIND).eq("name", name).execute()
        else:
            payload = {k: _json_safe(v) for k, v in job.items() if not k.startswith("_") or k == "_company_from_text"}
            meta = {"first_at": entry["at"], "last_at": entry["at"], "text_sha256": digest,
                    "versions": [{"sha256": digest, "at": entry["at"]}], "history": [entry]}
            table.upsert({"kind": SOURCE_KIND, "name": name, "payload": payload, "meta": meta},
                         on_conflict="kind,name", ignore_duplicates=True).execute()
    except Exception as exc:  # noqa: BLE001
        raise SourceStoreError("source_store_failed: 원본 보관 실패") from exc
    return name


def source_stored(client, job: dict) -> bool:
    """보관 확인(다시 읽기): 그 줄이 있고, 지금 원문 글자(해시)가 원문 판(versions) 중 하나이며, 바뀐 판이면 글자도 들어 있는지."""
    rows = (client.table("research_artifacts").select("payload,meta").eq("kind", SOURCE_KIND).eq("name", _hold_name(job))
            .limit(1).execute().data or [])
    if not rows:
        return False
    digest, payload, meta = _text_hash(job), rows[0].get("payload") or {}, rows[0].get("meta") or {}
    for i, v in enumerate(_versions(meta)):
        if v.get("sha256") == digest:
            text = payload.get("source_text") if i == 0 else v.get("source_text")
            return hashlib.sha256(str(text or "").encode("utf-8")).hexdigest() == digest
    return False


HOLD_HISTORY_LIMIT = 10


def _note_history(meta: dict, before: tuple) -> None:
    """오류 기록 축적(Lee 2026-11-25): 같은 보류 줄(원문 payload) 안에 판정이 바뀐 때만 이전 상태·사유를 남긴다 —
    원문·처음 사유·다시 판정 결과(등록이면 job_id)·같은 사유 반복이 한 줄에 이어진다. 바뀌지 않은 재확인은 남기지 않고(중복 방지) 최근 HOLD_HISTORY_LIMIT개만."""
    if (meta.get("status"), meta.get("reason")) == before:
        return
    history = list(meta.get("history") or [])
    history.append({"at": meta.get("retried_at") or _now(), "status": before[0], "reason": before[1]})
    meta["history"] = history[-HOLD_HISTORY_LIMIT:]


def _fold_key(text) -> str:
    """보류 줄 찾기용 비교 글자 — 대소문자·성조(đ 포함)·띄어쓰기만 무시한다."""
    import unicodedata
    t = unicodedata.normalize("NFD", str(text or "").replace("đ", "d").replace("Đ", "D"))
    return " ".join("".join(ch for ch in t if not unicodedata.combining(ch)).lower().split())


def _select_hold_only(rows: list, only: str) -> list:
    """회사 이름 지정(only) 단건 실행의 대상 줄 고르기. 보류 줄의 회사 칸은 그때 읽은 이름(옛 규칙이 잘못 읽은 이름·사이트 칸)이라, 로그·원문에서 본 실제 회사 이름과
    글자가 다를 수 있다(2026-12-07 Haidilao·Cơm Thố·JANGWON — 회사 칸이 달라 0줄로 잡힘). 같은 비교 글자(_fold_key)로 ① 회사 칸이 같은 줄 ② 없으면 제목이 같은 줄
    ③ 없으면 원문에 그 이름이 글자 그대로 들어 있는 줄 순서로 찾고, 먼저 찾은 단계의 줄을 돌려준다. 호출쪽이 정확히 1줄일 때만 처리하는 규칙은 그대로다(여러 줄이면 아무것도 안 함)."""
    key = _fold_key(only)
    if not key:
        return []
    for pick in (lambda p: _fold_key(p.get("company")) == key, lambda p: _fold_key(p.get("title")) == key,
                 lambda p: key in _fold_key(p.get("source_text"))):
        found = [r for r in rows if pick(r.get("payload") or {})]
        if found:
            return found
    return []


_HOLDS_RETRIED = False


def retry_held(client, limit: int = HOLD_RETRY_PER_RUN, only: str = "") -> dict:
    """보류함의 공고를 다시 확인한다(수집 실행마다 한 번, 다시 볼 때가 된 것 최대 limit건). 줄은 지우지 않고 상태만 바꾼다:
    registered(등록됨 — 공개는 기존 공개 판정대로) / unfound(위치 못 찾음, 7일 뒤 다시) / rejected(2번 확인해도 못 찾음·수집 금지 사유·명백한 부적합 판정·오류 한도)
    / expired(기간 지남) / held(아직 한도 초과 — 이번 실행은 여기서 멈춤, 한도를 헛되이 쓰지 않게.
    포스터 판독 실패처럼 그 공고만의 문제는 보류로 두고 다음 공고를 계속 확인) / review(판단 보류 — 지금의 판정 코드로 다시 판정, 아직 못 정하면 하루 뒤 다시).
    only(Lee 2026-11-29 단건 승인, 11-30 다음 확인 날짜 무관): 회사 이름이 정확히 같은(대소문자·앞뒤 공백만 무시) 보류 줄이 딱 하나일 때만(다시 볼 때가 안 됐어도) 그 한 줄만 같은 경로로 처리한다 — 0개거나 2개 이상이면 아무것도 하지 않고, 다른 줄의 상태·확인 횟수는 바뀌지 않는다."""
    counts = {"registered": 0, "unfound": 0, "rejected": 0, "held": 0, "expired": 0, "review": 0}
    try:
        # 자동 재확인은 다시 볼 때가 된 줄만(next_at < 지금). 회사를 지정한 단건 실행은 대표가 그 줄을 직접 지정한 것이라 다음 확인 날짜와 무관하게 처리한다(Lee 2026-11-30 Foster 단건 승인) — 같은 조회에 상한만 먼 미래로.
        due_before = "9999-12-31T00:00:00+00:00" if only else _now()
        rows = (client.table("research_artifacts").select("name,payload,meta").eq("kind", HOLD_KIND)
                .in_("meta->>status", ["held", "unfound"] + (["rejected", "expired"] if only else []) + ([REVIEW_STATUS] if REVIEW_RECHECK else [])).lt("meta->>next_at", due_before)
                .order("meta->>next_at").limit(200 if only else max(limit * 10, 50)).execute().data) or []  # 다시 볼 때가 오래된 것부터 — 방금 미룬 공고는 뒤로
    except Exception:  # noqa: BLE001
        return counts
    # 종결(rejected)·만료(expired)된 company_unconfirmed 줄의 복구는 회사 이름을 지정한 한 줄 실행(only)에서만 한다(Lee 2026-11-30 #1271 — 다른 줄·일반 실행에는 영향 없음).
    # 옛 규칙이 영구 종결한 줄이며 아직 공고가 없고 복구는 최대 2번까지만 시도한다.
    rows = [r for r in rows if (r.get("meta") or {}).get("status") not in ("rejected", "expired")
            or (only and str((r.get("meta") or {}).get("reason") or "").startswith(tuple(OPEN_ENDED_UNFOUND_REASONS))
                and not (r.get("meta") or {}).get("job_id") and int((r.get("meta") or {}).get("recoveries") or 0) < 2)]
    # 받는 곳으로 전환한 수집원의 보류 줄은 받는 곳이 다시 확인한다(한쪽만, #1503 7-3 — api/_lib/intake-store.ts retryHeld). 옛 입구에는 수집기의 판정 코드가 있어야 하는
    # 판단 보류 다시 판정만 남고, 허용이 되면 등록하지 않고 받는 곳 몫(held)으로 넘긴다. 회사를 지정한 단건 실행(only)은 대표가 그 줄을 지정한 것이라 그대로다.
    switched = lambda r: not only and uses_intake(held_source(r.get("payload") or {}))  # noqa: E731
    rows = [r for r in rows if not switched(r)
            or ((r.get("meta") or {}).get("status") == REVIEW_STATUS and (r.get("meta") or {}).get("reason") != NO_CONTACT_REASON)]
    if not only:
        rows = rows[:limit]
    if only:
        rows = _select_hold_only(rows, only)
        if len(rows) != 1:
            print(f"  ℹ️  지정한 회사의 보류 줄이 정확히 1개가 아님({len(rows)}개) — 아무것도 처리하지 않음")
            return counts
    for row in rows:
        meta = dict(row.get("meta") or {})
        before = (meta.get("status"), meta.get("reason"))
        meta["attempts"] = int(meta.get("attempts") or 0) + 1
        meta["retried_at"] = _now()
        held_at = str(meta.get("held_at") or "")
        max_days = UNFOUND_MAX_DAYS if meta.get("status") in ("unfound", "rejected", "expired") else HOLD_MAX_DAYS  # 종결 줄 복구는 위치 못 찾음과 같은 30일 기준
        try:
            old = (datetime.now(timezone.utc) - datetime.fromisoformat(held_at)).days >= max_days if held_at else False
        except ValueError:
            old = False
        stop = False
        new_payload = None
        recovering = meta.get("status") in ("rejected", "expired")  # 옛 규칙의 영구 종결 줄 복구: 재평가하되 등록돼도 자동 공개하지 않는다(숨김 등록)
        if recovering:
            meta["recovered_at"] = _now()
            meta["recoveries"] = int(meta.get("recoveries") or 0) + 1
        review = meta.get("status") == REVIEW_STATUS
        if old:
            meta["status"] = "expired"
        else:
            try:
                payload = dict(row.get("payload") or {})
                register = True
                if review:
                    # 판단 보류: 지금의 판정 코드로 다시 판정. 허용이면 아래 기존 보류 경로(위치 확인 → 같은 입구)로 이어진다.
                    payload, why, excluded = recheck_review(payload)
                    if excluded:
                        meta["status"], meta["reason"], register = "rejected", str(why or "excluded")[:80], False  # 명백한 부적합 → 종결(줄은 남김)
                    elif why:
                        meta["reason"], meta["next_at"], register = str(why)[:80], _after(REVIEW_RECHECK_DAYS), False  # 아직 못 정함 → 보류 유지
                    else:
                        meta["status"], meta["reason"] = "held", "review_cleared"
                        if payload != (row.get("payload") or {}):
                            new_payload = dict(payload)  # 다시 판정이 고친 칸은 보류함 원본에도 반영(다음 확인이 낡은 읽기로 돌지 않게)
                if register and not has_contact(payload):
                    # 핵심 정보 사전 검사(Lee 2026-12-05): 다시 확인할 때도 연락처 없는 줄은 위치 확인·등록으로 넘기지 않는다(새 공고 입구와 같은 기준).
                    # 부적합이 아니므로 종결하지 않고 판단 보류로 둔다(원문·사유 그대로, HOLD_MAX_DAYS 뒤 만료 — 줄은 남김).
                    meta["status"], meta["reason"], meta["next_at"], register = REVIEW_STATUS, NO_CONTACT_REASON, _after(REVIEW_RECHECK_DAYS), False
                if register and switched(row):
                    meta["next_at"], register = _now(), False  # 판정이 풀린 줄: 위치 확인·등록은 받는 곳이 다음 글을 받을 때 한다
                if register:
                    # '못 찾음' 다시 확인은 Google에 새로 묻는다. 도중에 한도에 막혀 held가 돼도 새로 물어야 함은 남긴다(Codex #619 P2).
                    refresh = meta.get("status") == "unfound" or meta.get("refresh") is True
                    if refresh:
                        payload["_recheck"] = True
                    meta.pop("refresh", None)
                    if recovering:
                        payload["active"] = False  # 입구는 active를 받는다 — 숨김 처리 전에도 공개되지 않게 비활성으로 등록
                    meta["job_id"] = _ingest_new(client, payload)
                    if recovering:
                        # 입구는 admin_hidden을 받지 않으므로 등록 뒤 따로 숨긴다(검증 저장과 같은 방식). 실패하면 예외로 올려 처리 완료로 세지 않는다.
                        client.rpc("job_judgment_write", {"p_job": meta["job_id"], "p": {"admin_hidden": True, "active": False}}).execute()  # 판정 칸 쓰기 입구(#1171 B단계)
                        meta["hidden_registered"] = True
                    meta["status"] = "registered"
            except LocationDeferred as exc:
                meta["status"], meta["reason"], meta["next_at"] = "held", _reason_of(exc), _now()
                if refresh:
                    meta["refresh"] = True
                stop = meta["reason"] not in JOB_ONLY_DEFERRED_REASONS
                if meta["reason"] in TECH_FAILURE_REASONS:  # 기술 장애 상한(B7): 한도 초과는 기간 상한 그대로, 그 밖의 장애는 TECH_FAILURE_LIMIT번
                    meta["tech_failures"] = int(meta.get("tech_failures") or 0) + 1
                    if meta["tech_failures"] >= TECH_FAILURE_LIMIT:
                        meta["status"], meta["reason"] = "rejected", "technical_failure"
            except LocationNotFound as exc:
                meta["reason"] = _reason_of(exc)
                # 최초 미확정 판정(보류 상태 held·review에서 처음 내린 '못 찾음')은 재확인 횟수에 세지 않는다 — 그 뒤 최대 2번 다시 확인(Lee 2026-11-30, CLAUDE.md '7일 뒤 최대 2번').
                # 처음부터 unfound로 보관된 줄은 보관 때가 최초 판정이라 첫 재확인부터 센다.
                initial = before[0] in ("held", REVIEW_STATUS, "rejected")
                checks = int(meta.get("checks") or 0) + (0 if initial else 1)
                meta["checks"] = checks
                if meta["reason"] in LOCATION_UNFOUND_REASONS:
                    # 위치 못 찾음은 다시 보류하지 않는다(2단계 B6·B8): 바뀐 방법(본문 근무지 줄·찾아갈 곳 이름·약칭)으로 이번에 한 번 다시 확인했고 못 찾으면 제외.
                    meta["status"] = "rejected"
                    meta["location_check"] = location_record(exc, payload)
                elif meta["reason"] in UNFOUND_REASONS and (checks < UNFOUND_MAX_CHECKS or meta["reason"] in OPEN_ENDED_UNFOUND_REASONS):
                    meta["status"], meta["next_at"] = "unfound", _after(UNFOUND_RECHECK_DAYS)
                else:
                    meta["status"] = "rejected"
            except Exception as exc:  # noqa: BLE001 — 입구 규칙 거부는 기록, 그 밖의 오류(네트워크 등)는 보류 유지하고 이번엔 멈춤
                from source_fields import rule_code
                code = rule_code(exc)
                if code:
                    meta["status"] = "rejected"
                    meta["reason"] = code[:80]
                else:
                    # 규칙 거부가 아닌 오류(DB·네트워크 등): 이번엔 멈추되, 그 줄이 대기열 맨 앞에 그대로 남아 매번 멈추게 하지 않는다 —
                    # 하루 뒤로 미루고, 같은 줄이 RETRY_ERROR_LIMIT번 오류면 종결한다(줄은 남김 — 보관 내용은 지우지 않음).
                    meta["reason"] = "retry_error"
                    errors = int(meta.get("errors") or 0) + 1
                    meta["errors"] = errors
                    if errors >= RETRY_ERROR_LIMIT:
                        meta["status"], meta["reason"] = "rejected", "retry_error_limit"
                    else:
                        meta["next_at"] = _after(1)
                    stop = True
        counts[meta.get("status", "held")] += 1
        _note_history(meta, before)
        try:
            update = {"meta": meta}
            if new_payload is not None:
                update["payload"] = new_payload
            client.table("research_artifacts").update(update).eq("kind", HOLD_KIND).eq("name", row["name"]).execute()
        except Exception:  # noqa: BLE001
            pass
        if stop:
            break
    if any(counts.values()):
        print("  ⏸️  보류 공고 다시 확인: " + " · ".join(f"{k} {v}" for k, v in counts.items()))
    return counts


def retry_held_once(client) -> dict | None:
    """보류 공고 다시 확인을 수집 실행마다 한 번만(이미 했거나 선택 저장·검증 저장이 막았으면 건너뜀).
    수집 입구(Facebook·TopCV 저장)가 새 공고가 없어도 부르고, 새 공고 등록(ingest_job)도 같은 함수로 부른다(Codex #619)."""
    global _HOLDS_RETRIED
    if _HOLDS_RETRIED:
        return None
    _HOLDS_RETRIED = True
    return retry_held(client)


def branch_stores(verdict: dict, checked_location: str) -> list[str]:
    """원문 매장(물리적 지점)이 여러 곳이면 위치를 찾은 지점 주소 목록(최대 5). 한 곳이면 빈 목록 — 못 찾은 지점은 넣지 않는다
    (위치를 모르면 핀도 공고도 만들지 않음, Lee 2026-11-11 절대 원칙). 서버 응답의 첫 지점이 확인한 위치 글자와 다르면(응답 이상) 나누지 않는다."""
    stores = [str(x).strip() for x in (verdict.get("stores") or []) if str(x).strip()][:5]
    return stores if len(stores) > 1 and stores[0] == checked_location else []


def _record_overflow(client, job: dict, verdict: dict) -> None:
    """근무지가 상한(5곳)을 넘어 이번에 판정하지 않은 곳이 있으면 조용히 사라지지 않게 로그와 원본 이력에 남긴다(상한은 위치 찾기 호출 수 보호값 — 규정이 아니며 바꾸지 않는다).
    기록 실패는 등록을 막지 않는다(이미 위치를 찾은 지점의 등록이 우선, 판정하지 않은 곳은 이력에서 확인)."""
    missed = [str(x).strip() for x in (verdict.get("unfound") or []) if str(x).strip()]
    if missed:
        # 일부 지점만 찾음(2026-12-09): 못 찾은 지점은 등록하지 않으므로 조용히 사라지지 않게 주소·실패 사유 코드(trace.reasons)를 원본 이력에 남긴다.
        trace = verdict.get("trace") if isinstance(verdict.get("trace"), dict) else {}
        codes = [str(x)[:64] for x in (trace.get("reasons") or []) if isinstance(x, str)][:8]
        kinds = [str(x)[:32] for x in (verdict.get("unfound_kinds") or [])][:10]  # 지점마다 원인 구분(성 충돌·번지 없음·검색했으나 못 맞춤)
        print(f"  ⚠️  근무지 {len(missed)}곳은 위치를 찾지 못해 등록하지 않음: " + " | ".join(a[:60] for a in missed[:3]) + (" …" if len(missed) > 3 else ""))
        try:
            archive_source(client, job, {"stage": "location", "outcome": "stores_not_found", "reason": f"{len(missed)}곳 위치 못 찾음", "skipped": missed[:10], "kinds": kinds, "codes": codes})
        except Exception as exc:  # noqa: BLE001
            print(f"  ⚠️  못 찾은 지점 기록 실패: {type(exc).__name__}")
    extra = [str(x).strip() for x in (verdict.get("overflow") or []) if str(x).strip()]
    if not extra:
        return
    print(f"  ⚠️  근무지 {len(extra)}곳이 상한(5곳)을 넘어 이번에 판정하지 않음: " + " | ".join(a[:60] for a in extra[:3]) + (" …" if len(extra) > 3 else ""))
    try:
        archive_source(client, job, {"stage": "location", "outcome": "stores_over_limit", "reason": f"{len(extra)}곳 판정 안 함(상한 5곳)", "skipped": extra[:10]})
    except Exception as exc:  # noqa: BLE001
        print(f"  ⚠️  상한 초과 기록 실패: {type(exc).__name__}")


def ingest_branches(client, job: dict, stores: list[str]) -> int:
    """지점별 독립 공고(Lee 2026-11-23 확정 「지점별 독립 공고」): 한 원문의 지점 A·B·C → 정식 입구(ingest_job)를 지점마다 한 번씩 불러 공고 3개.
    입구가 (원문 + 지점 위치 식별자 `branch_location`)의 쌍으로 같은 공고를 판정하므로 형제 지점은 서로 중복·갱신 대상이 아니다.
    각 공고의 근무지 줄은 그 지점 하나뿐이다. 첫 지점의 공고 번호를 돌려준다."""
    first_id = None
    failures: list[tuple[dict, Exception]] = []
    for address in stores:
        # 지점별 격리: 한 지점 실패(예외)가 나머지 지점 등록을 막지 않는다.
        sibling = {**job, "location": address, "work_locations": [{"raw_address": address}], "branch_location": address}
        try:
            store_facebook_images(client, sibling)
            job_id = _call_gateway(client, sibling)
        except Exception as exc:  # noqa: BLE001
            failures.append((sibling, exc))
            print(f"  ⚠️  지점 등록 실패(나머지 지점은 계속): {address} — {type(exc).__name__}: {exc}")
            continue
        first_id = job_id if first_id is None else first_id
    if failures and first_id is None:
        raise failures[0][1]  # 전부 실패하면 예전처럼 호출자가 공고 오류로 기록(본 글로 표시하지 않음) — 다음 수집에서 다시 읽는다
    # 일부만 실패: 글은 처리 완료로 세므로(수집기가 본 글로 기록) 실패한 지점은 지점별 보류 줄(_hold_name에 branch_location)로 남겨 다음 수집 실행의
    # 보류함 다시 확인(retry_held)이 같은 입구로 등록하게 한다. 보관 실패(HoldStoreError)는 올려 이 글을 본 글로 표시하지 않는다.
    for sibling, exc in failures:
        hold_job(client, sibling, f"branch_register_failed: {type(exc).__name__}"[:80], "held")
    if failures:
        print(f"  ⚠️  지점 {len(failures)}곳 실패 → 보류함에 보관({len(stores) - len(failures)}곳 등록) — 다음 수집 때 보류함 다시 확인이 등록")
    return int(first_id)


def _ingest_new(client, job: dict, work_location_rows: list[dict] | None = None) -> int:
    verdict = require_location(job)
    ai_occupation(job)  # 위치 확인 뒤·지점 분할 전: 형제 지점 공고가 같은 직업코드를 받는다
    ai_work_days(job)  # 같은 자리에서 근무일도 AI가 원문 전체를 읽어 채운다(지점끼리 같은 값)
    _record_overflow(client, job, verdict)
    # 지점 분할은 사이트 칸이 없거나 한 줄일 때(사이트 칸이 있어도 본문의 다른 근무지가 지점이 된다 — 2026-12-09 #1421 후속). 이미 여러 줄인 기존 다중 근무지 공고는 그대로.
    stores = branch_stores(verdict, str(verdict.get("location") or ""))
    if stores and len(_work_addresses(job)) <= 1:
        return ingest_branches(client, job, stores)
    # 근무지 줄을 등록 입구가 같은 트랜잭션에서 쓰게 한다(입구의 replace_job_work_locations — 위치 쓰기 함수 한 곳).
    # 등록 뒤에 따로 다시 쓰면 위치 확인 서버가 찾는 동안 근무지가 바뀌어 그 결과를 버린다(map_r1_complete의 snapshot 대조,
    # #916 #6255 El Gaucho). 위치 확인이 매장 여러 곳 줄을 정했으면(stores) 그쪽이 먼저다.
    if work_location_rows and not job.get("work_locations"):
        job["work_locations"] = work_location_rows
    store_facebook_images(client, job)
    return _call_gateway(client, job)


def _call_gateway(client, job: dict, *, job_id: int | None = None, update_fields: list[str] | None = None) -> int:
    result = client.rpc("ingest_job", {"p": build_payload(job, job_id=job_id, update_fields=update_fields)}).execute()
    if not isinstance(result.data, int) or result.data <= 0:
        raise RuntimeError(f"ingest_job이 공고 번호를 돌려주지 않음: {result.data!r}")
    return result.data


def _archive_lost(client, job: dict, exc: BaseException, *, existing: bool = False) -> None:
    """등록 입구가 예외로 끝났는데 보류함에도 남지 않는 원본(DB가 job_ingest_raw까지 되돌림)을 crawl-source에 보관한다.
    보관까지 실패하면 SourceStoreError(규칙 코드 없음)로 바꿔 올린다 — 수집기가 그 글을 '처리 완료'로 표시하지 않아 다음 수집에서 다시 만난다."""
    code = rule_code(exc) or _reason_of(exc)
    try:
        archive_source(client, job, {"stage": "ingest", "outcome": "refresh_failed" if existing else ("rejected" if code else "error"),
                                     "reason": (code or f"{type(exc).__name__}: {exc}")[:300]})
    except SourceStoreError as store_exc:
        raise store_exc from exc


def ingest_job(client, job: dict, *, job_id: int | None = None, update_fields: list[str] | None = None, hold: bool = True,
               work_location_rows: list[dict] | None = None) -> int:
    """입구를 불러 공고 번호를 돌려받는다(새 공고·같은 공고·다시 수집 모두 같은 함수).
    새 공고는 먼저 위치를 찾을 수 있는지 확인하고, 못 찾으면 등록하지 않는다(이미 있는 공고 다시 수집은 그대로).
    지금 확인 못 하면(Google 한도 초과 등) 버리지 않고 보류함에 넣고, 다음 수집 실행 때 먼저 다시 확인한다.
    work_location_rows(수집기가 정한 근무지 줄)는 보류할 때 함께 보관한다 — 다시 확인해 등록할 때 같은 줄을 입구가 같은 트랜잭션에서 쓴다(#916).
    hold=False는 보관하지 않고 거부만 한다(다음 수집 때 그 수집기가 다시 만남)."""
    existing = job_id is not None or update_fields is not None or job.get("job_id") is not None or job.get("refresh")
    if existing:
        try:
            return _call_gateway(client, job, job_id=job_id, update_fields=update_fields)
        except Exception as exc:  # noqa: BLE001 — 실패하면 DB가 이번 원문 기록(job_ingest_raw)까지 되돌린다 → 원본만 보관하고 그대로 다시 올린다
            _archive_lost(client, job, exc, existing=True)
            raise
    if uses_intake(job.get("source")):
        raise SwitchedToIntake(f"{channel_for(job.get('source'))}: 받는 곳으로 전환한 수집원 — 옛 입구는 새 공고를 처리하지 않음")
    held = {**job, "work_locations": work_location_rows} if work_location_rows and not job.get("work_locations") else job
    # 기존 DB 중복 검사가 핵심 정보 검사(마감·연락처)보다 먼저(Lee 2026-12-05) — 이미 있는 같은 공고는 연락처 없음 보류·위치 확인으로 보내지 않는다.
    known = known_job(client, job)
    if known is not None:
        # 같은 공고(같은 원본 글·같은 지점)가 이미 있다 — 새로 등록하지 않는다. 새 원문이 더 주는 정보(빈 칸 채움·더 충분한 설명·연장된 마감일·상세 주소)는 기존 공고에 보완한다(Lee 2026-12-09,
        # TopCV 다시 수집과 같은 compute_job_updates + 입구 job_id·update_fields). 보완할 것이 없으면 예전처럼 existing_job으로 끝난다.
        try:
            return refresh_known(client, job, known)
        except AlreadyRegistered as dup:
            _archive_lost(client, job, dup)
            raise
    core = core_hold_reason(job)
    if core and core.startswith("deadline_expired"):
        # 마감이 분명히 지난 새 공고는 공개 대상이 아니다(#973, 수집원 공통) — 위치 확인(Google 한도)을 쓰기 전에 거르고 원문은 보류함에 남긴다.
        # 마감일이 없거나 날짜 모양이 아니면 거르지 않는다 — 임의로 빼지 않는다. 마감 당일은 열림(job_criteria).
        if hold:
            hold_job(client, held, core, REJECTED_STATUS)
        raise DeadlinePassed(core)
    if core == NO_CONTACT_REASON:
        # 핵심 정보 사전 검사(Lee 2026-12-05 「크롤링 공통 규정」, job_criteria.core_hold_reason 한 곳): 연락처가 없으면 위치 확인(Google·회사 이름 AI·포스터 판독)과
        # 등록으로 넘기지 않는다 — 신규·정기·시험 모든 수집 경로가 이 입구 하나를 지나므로 경로마다 따로 두지 않는다. 검증 저장(숨김)도 예외 없음(hold_job이 원본만 보관).
        # 부적합이 아니라 공개 불가 사유라 보류함(review)에 원문과 함께 남긴다(CLAUDE.md 공고 수집 소스 규칙 1). 보관 실패는 HoldStoreError로 올라간다.
        if hold:
            # 숨김 표시는 빼고 보관한다 — 검증 저장도 같은 보류함(시험 예외 없음). 연락처가 생기지 않는 한 다시 확인(retry_held)도 등록하지 않는다.
            hold_job(client, {k: v for k, v in held.items() if k != "admin_hidden"}, NO_CONTACT_REASON, REVIEW_STATUS)
        else:
            _archive_lost(client, job, NoContact(NO_CONTACT_REASON))
        raise NoContact(f"{NO_CONTACT_REASON}: 연락처(전화·Zalo 8자리 이상·원문 이메일) 없음 — 위치 확인·등록 안 함")
    if job.get("admin_hidden") is not True:  # 검증 저장은 대기열을 건드리지 않는다
        retry_held_once(client)
    try:
        job_id = _ingest_new(client, job, work_location_rows)
        remember_registered(client, job, job_id)
        return job_id
    except LocationDeferred as exc:
        if hold:
            hold_job(client, held, _reason_of(exc), "held")
        else:
            _archive_lost(client, job, exc)
        raise
    except LocationNotFound as exc:
        if hold and _reason_of(exc) in LOCATION_UNFOUND_REASONS:
            # 원문 다시 판독(reread_once)까지 했는데 못 찾음 → 보류하지 않고 제외(Lee 2026-12-06 2단계 B6). 원문·사유·기록은 줄에 남는다(지우지 않음).
            hold_job(client, held, _reason_of(exc), REJECTED_STATUS, location_record(exc, job))
        elif hold and _reason_of(exc) in UNFOUND_REASONS:
            hold_job(client, held, _reason_of(exc), "unfound")  # 회사 이름 미확정(company_unconfirmed) — 기존 보류함 경로 그대로
        else:
            _archive_lost(client, job, exc)  # 회사 이름 없음·포스터 판독 실패 등 보류하지 않는 위치 단계 거부
        raise
    except HoldStoreError:
        raise
    except Exception as exc:  # noqa: BLE001 — 규칙 코드가 있는 거부만 보관하고, 모든 예외는 그대로 다시 올린다
        code = rule_code(exc)
        if hold and code and _DB_RULE_CODE.fullmatch(code):
            detail = str(exc).split(code, 1)[-1].strip(" :")[:150]
            # 보관에 실패하면 HoldStoreError(규칙 코드 없음)가 올라가 수집기가 그 글을 '처리 완료'로 표시하지 않는다 — 다음 수집에서 다시 처리.
            hold_job(client, job, (code + (": " + detail if detail else ""))[:200], REJECTED_STATUS)
        else:
            _archive_lost(client, job, exc)  # 입력 확인 실패(원문 없음 등)·규칙이 건너뜀·처리 오류 — DB가 원문 기록까지 되돌린 경우
        raise
