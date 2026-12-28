-- 읽기 전용 점검(데이터 변경 없음): 기간이 지난 유료 줄은 공개 조회에서 빠지고, 쓰기는 관리자 함수로만.
\set ON_ERROR_STOP 1
do $$
declare r text; p text; f text;
begin
  if not (select relrowsecurity from pg_class where oid = 'public.job_premium'::regclass) then raise exception 'job_premium: RLS 꺼짐'; end if;
  if (select count(*) from pg_policy where polrelid = 'public.job_premium'::regclass) <> 1 then raise exception 'job_premium: 조회 정책이 하나가 아님'; end if;
  if (select pg_get_expr(polqual, polrelid) from pg_policy where polrelid = 'public.job_premium'::regclass) not like '%ends_at > now()%' then raise exception 'job_premium: 끝난 기간을 거르지 않음'; end if;
  foreach r in array array['anon', 'authenticated'] loop
    if not has_table_privilege(r, 'public.job_premium', 'select') then raise exception 'job_premium: % 읽기 불가', r; end if;
    foreach p in array array['insert', 'update', 'delete', 'truncate'] loop
      if has_table_privilege(r, 'public.job_premium', p) then raise exception 'job_premium: % 이 % 가능', r, p; end if;
    end loop;
  end loop;
  foreach f in array array['public.admin_set_job_premium_tier(bigint,text)', 'public.admin_set_job_premium_period(bigint,integer)'] loop
    if has_function_privilege('anon', f, 'execute') then raise exception '%: 비로그인이 실행 가능', f; end if;
    if not has_function_privilege('authenticated', f, 'execute') then raise exception '%: 관리자 화면이 함수를 못 부름', f; end if;
    if position('require_admin' in pg_get_functiondef(f::regprocedure)) = 0 then raise exception '%: 관리자 확인이 없음', f; end if;
  end loop;
  if exists (select 1 from public.job_premium where ends_at <= started_at) then raise exception 'job_premium: 시작보다 이른 종료 시각'; end if;
end $$;
select 'PASS: job_premium_period production check' as result;
