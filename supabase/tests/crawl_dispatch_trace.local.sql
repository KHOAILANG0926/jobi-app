do $$
declare first_id uuid;
begin
  update public.job_signal_queue set requested_at=now() where workflow in ('crawl-zalo.yml','other.yml');
  select (inputs->>'trace_id')::uuid into strict first_id from public.job_signal_queue where workflow='crawl-zalo.yml' and inputs->>'mode'='save';
  update public.job_signal_queue set sent_at=now(),last_request_id=123 where workflow='crawl-zalo.yml';
  update public.job_signal_queue set requested_at=now()+interval '2 hours' where workflow='crawl-zalo.yml';
  if not exists(select 1 from public.crawl_dispatch_trace where trace_id=first_id and request_id=123 and sent_at is not null)
    or not exists(select 1 from public.crawl_dispatch_trace where trace_id<>first_id and request_id is null and workflow='crawl-zalo.yml')
    or exists(select 1 from public.crawl_dispatch_trace where workflow='other.yml') then
    raise exception '예약 이력 분리 실패';
  end if;
end $$;
