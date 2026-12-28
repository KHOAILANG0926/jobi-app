-- 시험 DB 전용(되돌림): 1주·2주 지정, 이어 붙이기, 기간이 지나면 공개 조회에서 빠짐, 예전 기간 없는 지정 유지, 관리자만.
\set ON_ERROR_STOP 1
begin;
insert into public.local_jobs(id, company, location, active) values (970001, 'Paid 1w', 'Bắc Ninh', true), (970002, 'Paid 2w', 'Bắc Ninh', true);
select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-0000000000a1', true);
do $$
declare r text; n int; until timestamptz;
begin
  if (select count(*) from public.job_premium where job_id = 980001 and ends_at is null and ended_at is null and started_at = '2026-12-22') <> 1 then raise exception '예전 지정이 바뀜'; end if;
  foreach r in array array['anon', 'authenticated'] loop
    execute format('set local role %I', r);
    begin perform public.admin_set_job_premium_period(970001, 1); raise exception '% 이 기간 지정함', r; exception when insufficient_privilege then null; end;
    begin update public.job_premium set ends_at = null; raise exception '% 이 기간을 직접 고침', r; exception when insufficient_privilege then null; end;
    if (select count(*) from public.job_premium where job_id = 980001) <> 1 then raise exception '% 에게 기간 없는 지정이 안 보임', r; end if;
    reset role;
  end loop;
  perform set_config('request.jwt.claims', '{"app_metadata":{"role":"admin"}}', true);
  set local role authenticated;
  foreach n in array array[0, 3, null] loop
    begin perform public.admin_set_job_premium_period(970001, n); raise exception '없는 기간이 지정됨' using errcode = 'ZZ001'; exception when raise_exception then null; end;
  end loop;
  begin perform public.admin_set_job_premium_period(999999999, 1); raise exception '없는 공고가 지정됨' using errcode = 'ZZ001'; exception when raise_exception then null; end;
  if public.admin_set_job_premium_period(970001, 1) <> now() + interval '7 days' then raise exception '1주가 7일이 아님'; end if;
  if public.admin_set_job_premium_period(970002, 2) <> now() + interval '14 days' then raise exception '2주가 14일이 아님'; end if;
  -- 기간이 남았을 때 다시 올리면 뒤에 이어 붙음
  if public.admin_set_job_premium_period(970001, 2) <> now() + interval '21 days' then raise exception '남은 기간이 사라짐'; end if;
  -- 등급만 바꾸면 기간 그대로
  perform public.admin_set_job_premium_tier(970002, 'B');
  reset role;
  if (select tier || (ends_at - now()) from public.job_premium where job_id = 970002) <> 'B14 days' then raise exception '등급만 바꿨는데 기간이 바뀜'; end if;
  if (select count(*) from public.admin_audit_logs where target_id = '970001' and action = 'job.premium_on' and metadata ->> 'tier' = 'A' and (metadata ->> 'weeks')::int in (1, 2) and metadata ? 'ends_at') <> 2 then raise exception '기간 지정 기록이 없음'; end if;

  -- 기간이 지나면 비로그인·로그인 모두에게 안 보이고 줄은 남음
  update public.job_premium set started_at = '2026-12-01', ends_at = now() where job_id in (970001, 970002);
  foreach r in array array['anon', 'authenticated'] loop
    execute format('set local role %I', r);
    if exists (select 1 from public.job_premium where job_id in (970001, 970002)) then raise exception '% 에게 끝난 유료가 보임', r; end if;
    reset role;
  end loop;
  if (select count(*) from public.job_premium where job_id in (970001, 970002)) <> 2 then raise exception '끝난 줄이 지워짐'; end if;

  -- 끝난 뒤 다시 지정: 기간 지정은 지금부터, 등급 지정(같은 등급이어도)은 기간 없이 새로 시작
  set local role authenticated;
  until := public.admin_set_job_premium_period(970001, 1);
  perform public.admin_set_job_premium_tier(970002, 'B');
  reset role;
  if until <> now() + interval '7 days' or (select started_at from public.job_premium where job_id = 970001) <> now() then raise exception '끝난 뒤 다시 올린 기간이 지금부터가 아님'; end if;
  if (select count(*) from public.job_premium where job_id = 970002 and ends_at is null and started_at = now()) <> 1 then raise exception '끝난 뒤 등급 지정이 살아나지 않음'; end if;

  -- 중간에 내리면 남은 기간은 이어지지 않음, 기간 없는 지정에 기간을 주면 지금부터
  perform public.admin_set_job_premium_tier(970001, null);
  if (select ended_at from public.job_premium where job_id = 970001) is null then raise exception '내리기가 안 됨'; end if;
  if public.admin_set_job_premium_period(970001, 1) <> now() + interval '7 days' then raise exception '내린 뒤 예전 기간이 이어짐'; end if;
  if public.admin_set_job_premium_period(980001, 1) <> now() + interval '7 days' then raise exception '기간 없는 지정에 1주가 안 붙음'; end if;
end $$;
rollback;
select 'PASS: job_premium_period local' as result;
