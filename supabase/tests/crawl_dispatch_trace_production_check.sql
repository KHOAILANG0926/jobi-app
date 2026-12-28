-- 읽기 전용. 실제 실행 결과는 crawl-guard의 예약별 요약에서 확인한다.
do $$
begin
  if not exists (select 1 from pg_trigger where tgrelid='public.job_signal_queue'::regclass
                 and tgname='trace_crawl_request' and tgenabled in ('O','A')) then
    raise exception '예약 추적 트리거 비활성';
  end if;
  if not (select relrowsecurity from pg_class where oid='public.crawl_dispatch_trace'::regclass)
    or has_table_privilege('anon','public.crawl_dispatch_trace','select,insert,update,delete')
    or has_table_privilege('authenticated','public.crawl_dispatch_trace','select,insert,update,delete') then
    raise exception '예약 기록 접근 설정 확인 필요';
  end if;
end $$;
