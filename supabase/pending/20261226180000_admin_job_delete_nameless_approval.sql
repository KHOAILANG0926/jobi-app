-- 대표 2026-12-26 관리자 화면 지시 두 가지.
-- ⓐ 회사 이름이 빈 공고(#8579 사례)도 관리자가 위치를 확정할 수 있게 한다.
--    원인: job_location_candidates.company_snapshot의 '빈 글자 금지' 조건과, 확정 자격(eligible_memory)의 '회사 이름 있음' 조건. 회사 이름을 관리자가 적어 넣는 길은
--    원문에 없는 이름을 막는 규칙(R5)에 걸리므로 쓰지 않는다. 자동 위치 기록은 이미 이름 없는 공고를 받는다(20261226140000).
--    이름이 없으면 '같은 회사'를 말할 수 없다 → 그 확정은 그 공고 자신에게만 쓰고, 이름 없는 다른 공고에는 주소가 같아도 옮기지 않는다. 이름 있는 공고의 조건은 그대로.
-- ⓑ 공고 삭제(이력만 남기기): 공고 행은 지우고 원문 글 지문·주소 열쇠·사유·일시만 job_deletions에 남긴다. 수집이 같은 글(같은 원문 주소 또는 같은 글자, 같은 지점)을 다시 넣으면 거절한다.
--    · 공개 중인 공고, 지원·메시지·면접 기록이 있는 공고, 기업·게스트가 올린 공고, 다른 공고가 위치 확정을 빌려 쓰는 공고,
--      '다음 공고에도' 쓰는 관리자 분류 선택이 달린 공고는 지우지 않는다.
--    · 확정 좌표는 버리지 않는다(「데이터 축적·재사용 원칙」): kept_places로 옮겨 사업장 위치 기억(location_site_memory)이 계속 읽는다.
--    · 기존 공고는 이 파일이 하나도 지우거나 바꾸지 않는다.
-- 찾는 줄이 없으면 RAISE로 전체 취소.
begin;

-- ── ⓐ ───────────────────────────────────────────────────────────────────────
alter table public.job_location_candidates drop constraint job_location_candidates_company_snapshot_check;

do $patch$
declare definition text; old_line text := 'if company is null then raise exception ''job not found''; end if;';
begin
 definition := pg_get_functiondef('public.admin_add_location_candidate(bigint,text,double precision,double precision,text,text,text,text[],bigint)'::regprocedure);
 if (length(definition) - length(replace(definition, old_line, ''))) <> length(old_line) then raise exception 'job-not-found line not found exactly once in admin_add_location_candidate'; end if;
 execute replace(definition, old_line, 'if not found then raise exception ''job not found''; end if; company := coalesce(company, '''');');

 definition := pg_get_viewdef('location_private.eligible_memory'::regclass);
 if position('<> ''''::text' in definition) = 0 or position('admin_location_key(origin_job.company)' in definition) = 0 then raise exception 'eligible_memory is not the expected version'; end if;
end$patch$;

create or replace view location_private.eligible_memory with (security_invoker = true) as
 select location_private.company_identity(c.company_snapshot) company_identity,
  public.admin_location_key(c.address_snapshot) address_key,
  c.id source_candidate_id, c.lat, c.lng, c.place_precision, c.reviewed_at approved_at, c.reviewed_by approved_by,
  c.job_id source_job_id
 from public.job_location_candidates c
 join public.admin_confirmed_location_memory m on m.source_candidate_id = c.id and m.active
 join public.local_jobs origin_job on origin_job.id = c.job_id
 where c.status = 'approved' and c.reviewed_by is not null and c.reviewed_at is not null
 and c.evidence not like 'AUTO REUSE:%'
 and c.place_precision in ('entrance', 'building', 'site') and nullif(btrim(c.evidence), '') is not null
 and c.lat between 8 and 24 and c.lng between 102 and 110
 and m.approved_by = c.reviewed_by and m.approved_at = c.reviewed_at and m.lat = c.lat and m.lng = c.lng and m.place_precision = c.place_precision
 and m.address_key = public.admin_location_key(c.address_snapshot)
 and ((public.admin_location_key(origin_job.company) <> '' and public.admin_location_key(origin_job.company) = public.admin_location_key(c.company_snapshot))
  or (location_private.company_identity(origin_job.company) = '' and location_private.company_identity(c.company_snapshot) = ''))
 and (public.admin_location_key(origin_job.location) = public.admin_location_key(c.address_snapshot)
  or exists(select 1 from public.job_work_locations ow where ow.job_id = origin_job.id
   and public.admin_location_key(ow.raw_address) = public.admin_location_key(c.address_snapshot)));

create or replace view location_private.valid_memory_targets with (security_invoker = true) as
with targets as (
 select j.id job_id, j.company, w.raw_address address, w.id work_location_id from public.local_jobs j
 join public.job_work_locations w on w.job_id = j.id
 union all select j.id, j.company, j.location, null::bigint from public.local_jobs j
 where nullif(btrim(j.location), '') is not null and not exists(select 1 from public.job_work_locations w where w.job_id = j.id)
), eligible as (
 select t.*, e.source_candidate_id, e.lat, e.lng, e.place_precision, e.approved_at, e.approved_by,
 row_number() over(partition by t.job_id, public.admin_location_key(t.address) order by e.approved_at desc, e.source_candidate_id desc) preference
 from targets t join location_private.eligible_memory e
 on e.address_key = public.admin_location_key(t.address)
 and (e.company_identity <> '' or e.source_job_id = t.job_id)   -- 이름 없는 공고의 확정은 그 공고 자신에게만
 and (e.company_identity = location_private.company_identity(t.company)
  or (public.admin_location_key(e.company_identity) = public.admin_location_key(t.company)
   and exists(select 1 from public.job_work_locations held where held.id = t.work_location_id and held.point_candidate_id = e.source_candidate_id)))
)
select * from eligible where preference = 1;

-- ── ⓑ 이력 표 ────────────────────────────────────────────────────────────────
create table public.job_deletions (
 id bigint generated always as identity primary key,
 job_id bigint not null unique,                       -- 지운 공고의 번호(참조 아님)
 source_key text,                                     -- 원문 글 주소의 sha256(주소 자체는 남기지 않음)
 text_key text,                                       -- 원문 글자의 md5
 address_keys text[] not null default '{}',           -- 지점을 가르는 주소 열쇠(admin_location_key)
 reason text not null check (length(btrim(reason)) between 1 and 200),
 deleted_at timestamptz not null default now(),
 deleted_by uuid not null
);
create index job_deletions_source_key_idx on public.job_deletions(source_key) where source_key is not null;
create index job_deletions_text_key_idx on public.job_deletions(text_key) where text_key is not null;
alter table public.job_deletions enable row level security;
revoke all on public.job_deletions from public, anon, authenticated, service_role;
revoke all on sequence public.job_deletions_id_seq from public, anon, authenticated, service_role;

create table location_private.kept_places (
 id bigint generated always as identity primary key,
 job_id bigint not null, company text not null, raw_address text not null, regions text[] not null default '{}',
 lat double precision not null, lng double precision not null, source text, kept_at timestamptz not null default now()
);
alter table location_private.kept_places enable row level security;
revoke all on location_private.kept_places from public, anon, authenticated, service_role;

-- 원문 글 열쇠: 글 번호가 경로(….html)에 있으면 검색 꼬리표(?…)를 뺀다(intake-store.canonicalSourceUrl과 같은 규칙). 한 글 여러 업체의 순번(#e2…)은 다른 공고라 남긴다.
create function public.job_source_key(p_url text) returns text language sql immutable set search_path = pg_catalog as $$
 select encode(sha256(convert_to(regexp_replace(nullif(btrim(p_url), ''), '^([^?#]*\.html)\?[^#]*', '\1'), 'UTF8')), 'hex')
$$;
revoke all on function public.job_source_key(text) from public, anon, authenticated;

-- 지운 글인가: 같은 원문 주소 또는 같은 원문 글자이고, 지점이 같을 수 있음(한쪽 주소가 비었거나 같거나 한쪽이 다른 쪽을 낱말 단위로 포함 — intake-store.sameLocation과 같은 규칙).
create function public.job_deletion_match(p_source_url text, p_source_text text, p_address text) returns boolean
language sql stable security definer set search_path = pg_catalog, public as $$
 select exists (
  select 1 from public.job_deletions d
  where (d.source_key = public.job_source_key(p_source_url)
     or d.text_key = md5(nullif(btrim(p_source_text), '')))
   and (cardinality(d.address_keys) = 0 or public.admin_location_key(p_address) = ''
    or exists (select 1 from unnest(d.address_keys) k
     where position(' ' || k || ' ' in ' ' || public.admin_location_key(p_address) || ' ') > 0
        or position(' ' || public.admin_location_key(p_address) || ' ' in ' ' || k || ' ') > 0)))
$$;
revoke all on function public.job_deletion_match(text, text, text) from public, anon, authenticated;
grant execute on function public.job_deletion_match(text, text, text) to service_role;

-- 마지막 방어선: 어느 길로 들어와도 지운 글은 수집 공고로 다시 저장되지 않는다.
create function public.refuse_deleted_post() returns trigger language plpgsql security definer set search_path = pg_catalog, public as $$
begin
 if public.job_deletion_match(new.source_url, new.source_text, new.location) then
  raise exception 'job_deleted_by_admin: 관리자가 삭제한 글' using errcode = 'check_violation';
 end if;
 return new;
end$$;
revoke all on function public.refuse_deleted_post() from public, anon, authenticated, service_role;
create trigger trg_000_refuse_deleted_post before insert on public.local_jobs
 for each row when (new.origin = 'crawler') execute function public.refuse_deleted_post();

create function public.admin_delete_job(p_job_id bigint, p_reason text) returns void
language plpgsql security definer set search_path = pg_catalog, public as $$
declare caller uuid := public.require_admin(); j public.local_jobs; why text := btrim(coalesce(p_reason, ''));
begin
 perform pg_advisory_xact_lock(20261026, 27);
 if length(why) not between 1 and 200 then raise exception 'delete_reason_required'; end if;
 select * into j from public.local_jobs where id = p_job_id for update;
 if not found then raise exception 'job not found'; end if;
 if j.active and not j.admin_hidden then raise exception 'delete_public_job'; end if;
 if j.origin = 'employer' or j.employer_id is not null then raise exception 'delete_owner_job'; end if;
 if exists (select 1 from public.applications where job_id = j.id) or exists (select 1 from public.message_threads where job_id = j.id)
  or exists (select 1 from public.interviews where job_id = j.id) then raise exception 'delete_job_has_applicants'; end if;
 if exists (select 1 from public.job_work_locations w join public.job_location_candidates c on c.id = w.point_candidate_id
   where c.job_id = j.id and w.job_id <> j.id) then raise exception 'delete_location_in_use'; end if;
 if exists (select 1 from public.job_ai_suggestions where job_id = j.id and model = 'lee' and value->>'scope' = 'common') then raise exception 'delete_common_pick'; end if;

 insert into public.job_deletions(job_id, source_key, text_key, address_keys, reason, deleted_by)
 values (j.id, public.job_source_key(j.source_url), md5(nullif(btrim(j.source_text), '')),
  array(select distinct k from (select public.admin_location_key(j.location) k
    union all select public.admin_location_key(w.raw_address) from public.job_work_locations w where w.job_id = j.id) q where k <> ''),
  why, caller);
 insert into location_private.kept_places(job_id, company, raw_address, regions, lat, lng, source)
 select j.id, coalesce(j.company, ''), w.raw_address, array_remove(array[w.province, w.district, w.ward, w.resolved_province] || coalesce(w.resolved_wards, '{}'::text[]), null), w.lat, w.lng,
  case when w.point_authority = 'admin_confirmed' then 'admin_approved' else coalesce(nullif(btrim(w.point_evidence->>'source'), ''), w.point_authority) end
 from public.job_work_locations w
 where w.job_id = j.id and w.point_kind = 'exact' and w.location_verified
  and w.point_authority in ('source_verified', 'admin_confirmed', 'auto_reuse');
 delete from public.local_jobs where id = j.id;
 insert into public.admin_audit_logs(admin_user_id, action, target_type, target_id, metadata)
 values (caller, 'job.delete', 'job', j.id::text, jsonb_build_object('reason', why));
end$$;
revoke all on function public.admin_delete_job(bigint, text) from public, anon, service_role;
grant execute on function public.admin_delete_job(bigint, text) to authenticated;

-- 사업장 위치 기억: 기존 조회 그대로 + 지운 공고가 남긴 확정 좌표(기존 줄이 먼저).
create or replace function public.location_site_memory(p_company text, p_address text)
returns table(lat double precision, lng double precision, source text, work_location_id bigint, job_id bigint)
language sql stable security definer set search_path = pg_catalog, public as $$
 select q.lat, q.lng, q.source, q.work_location_id, q.job_id from (
  select w.lat, w.lng,
   case when w.point_authority = 'admin_confirmed' then 'admin_approved'
    else coalesce(nullif(btrim(w.point_evidence->>'source'), ''), w.point_authority) end source,
   w.id work_location_id, w.job_id, 0 kept, w.updated_at at
  from public.job_work_locations w
  join public.local_jobs j on j.id = w.job_id
  where nullif(public.admin_location_key(p_company), '') is not null
   and nullif(public.admin_location_key(p_address), '') is not null
   and (location_private.company_identity(j.company) = location_private.company_identity(p_company)
    or public.admin_location_key(j.company) = public.admin_location_key(p_company))
   and w.point_kind = 'exact' and w.location_verified
   and w.point_authority in ('source_verified', 'admin_confirmed', 'auto_reuse')
   and w.lat between 8 and 24 and w.lng between 102 and 110
   and location_private.same_site_address(w.raw_address, p_address,
    array[w.province, w.district, w.ward, w.resolved_province] || coalesce(w.resolved_wards, '{}'::text[]))
  union all
  select k.lat, k.lng, k.source, null::bigint, k.job_id, 1, k.kept_at
  from location_private.kept_places k
  where nullif(public.admin_location_key(p_company), '') is not null
   and nullif(public.admin_location_key(p_address), '') is not null
   and (location_private.company_identity(k.company) = location_private.company_identity(p_company)
    or public.admin_location_key(k.company) = public.admin_location_key(p_company))
   and location_private.same_site_address(k.raw_address, p_address, k.regions)
 ) q
 order by q.kept, q.at desc nulls last, q.work_location_id desc
 limit 20
$$;
revoke all on function public.location_site_memory(text, text) from public, anon, authenticated;
grant execute on function public.location_site_memory(text, text) to service_role;
commit;
