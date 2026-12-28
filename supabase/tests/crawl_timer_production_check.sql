-- 운영 점검(읽기 전용): 수집 시계 3개가 하나씩만 있고, 작업마다 입력이 적혀 있으며, 안전망이 수집을 부르지 않는다.
do $check$
begin
  if (select count(*) from cron.job where jobname in ('crawl-zalo', 'crawl-facebook', 'crawl-korea-facebook') and active) <> 3 then raise exception '수집 시계가 3개가 아님'; end if;
  if (select count(*) from public.job_signal_queue where workflow in ('crawl-zalo.yml', 'crawl-facebook-one.yml', 'korea-fb-research.yml') and inputs ? 'mode') <> 3 then raise exception '수집 작업 입력 없음'; end if;
  if (select prosrc not like '%p_force and inputs is null%' from pg_proc where oid = 'public.job_signal_send(boolean)'::regprocedure) then raise exception '안전망이 수집을 부를 수 있음'; end if;
  if has_function_privilege('anon', 'public.job_signal_send(boolean)', 'execute') or has_function_privilege('authenticated', 'public.job_signal_send(boolean)', 'execute') then raise exception '보내기 함수가 공개됨'; end if;
  raise notice 'crawl_timer production check passed';
end $check$;
