-- 메인 맨 위 유료 자리의 기간(대표 2026-12-28: 1주 500.000đ, 2주 900.000đ, 입금은 관리자가 통장에서 확인하고 직접 올림).
-- 기존 job_premium에 끝나는 예정 시각 한 칸만 더한다. ends_at null = 기간 없음 — 지금까지의 지정은 모두 그대로 남는다.
-- ended_at = 관리자가 실제로 내린 시각(기존 그대로), ends_at = 기간이 끝나는 예정 시각.
alter table public.job_premium add column ends_at timestamptz;

-- 기간이 지난 줄은 공개 조회에서 빠진다(서버 시각 기준). 읽는 화면마다 따로 거르지 않으며, 예약 작업도 필요 없다. 줄은 지우지 않는다.
alter policy job_premium_public_select on public.job_premium using (ends_at is null or ends_at > now());

-- 등급 지정(기존 함수): 기간이 지난 줄을 '끝난 줄'로 보는 것만 더한다. 유료 중에 등급만 바꾸면 시작 시각·기간은 그대로다.
create or replace function public.admin_set_job_premium_tier(target_job_id bigint, new_tier text)
returns void
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare caller uuid := public.require_admin(); changed int;
begin
  if new_tier is not null and new_tier not in ('A', 'B', 'C') then raise exception 'unknown tier'; end if;
  if new_tier is not null then
    if not exists (select 1 from public.local_jobs where id = target_job_id) then raise exception 'job not found'; end if;
    insert into public.job_premium as p (job_id, tier) values (target_job_id, new_tier)
      on conflict (job_id) do update set tier = excluded.tier, ended_at = null,
        started_at = case when p.ended_at is null and (p.ends_at is null or p.ends_at > now()) then p.started_at else now() end,
        ends_at = case when p.ended_at is null and p.ends_at > now() then p.ends_at end
      where p.ended_at is not null or p.ends_at <= now() or p.tier <> excluded.tier;
  else
    update public.job_premium set ended_at = now() where job_id = target_job_id and ended_at is null and (ends_at is null or ends_at > now());
  end if;
  get diagnostics changed = row_count;
  if changed > 0 then
    insert into public.admin_audit_logs(admin_user_id, action, target_type, target_id, metadata)
    values (caller, case when new_tier is null then 'job.premium_off' else 'job.premium_on' end, 'job', target_job_id::text,
      case when new_tier is null then '{}'::jsonb else jsonb_build_object('tier', new_tier) end);
  end if;
end;
$$;

-- 입금 확인 뒤 A등급으로 1주·2주 올리기. 아직 기간이 남은 공고는 남은 기간 뒤에 이어 붙인다(미리 연장해도 손해가 없게).
create function public.admin_set_job_premium_period(target_job_id bigint, weeks int)
returns timestamptz
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare caller uuid := public.require_admin(); until timestamptz;
begin
  if weeks is null or weeks not in (1, 2) then raise exception 'weeks must be 1 or 2'; end if;
  if not exists (select 1 from public.local_jobs where id = target_job_id) then raise exception 'job not found'; end if;
  insert into public.job_premium as p (job_id, tier, ends_at) values (target_job_id, 'A', now() + weeks * interval '7 days')
    on conflict (job_id) do update set tier = 'A', ended_at = null,
      started_at = case when p.ended_at is null and (p.ends_at is null or p.ends_at > now()) then p.started_at else now() end,
      ends_at = case when p.ended_at is null and p.ends_at > now() then p.ends_at else now() end + weeks * interval '7 days'
    returning p.ends_at into until;
  insert into public.admin_audit_logs(admin_user_id, action, target_type, target_id, metadata)
  values (caller, 'job.premium_on', 'job', target_job_id::text, jsonb_build_object('tier', 'A', 'weeks', weeks, 'ends_at', until));
  return until;
end;
$$;
revoke all on function public.admin_set_job_premium_period(bigint, int) from public, anon;
grant execute on function public.admin_set_job_premium_period(bigint, int) to authenticated;
