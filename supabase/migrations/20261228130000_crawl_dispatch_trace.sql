-- 매 예약에 식별자 하나. 다음 sent_at으로 덮이기 전 이력 보존. 원문·인증정보는 저장하지 않는다.
create table public.crawl_dispatch_trace (
  trace_id uuid primary key,
  workflow text not null,
  requested_at timestamptz not null,
  sent_at timestamptz,
  request_id bigint
);
alter table public.crawl_dispatch_trace enable row level security;
revoke all on public.crawl_dispatch_trace from public, anon, authenticated;
create function public.trace_crawl_request() returns trigger
language plpgsql security definer set search_path = pg_catalog as $$
declare trace uuid;
begin
  if new.requested_at is distinct from old.requested_at and new.requested_at is not null then
    trace := gen_random_uuid();
    new.inputs := jsonb_set(new.inputs, '{trace_id}', to_jsonb(trace));
    insert into public.crawl_dispatch_trace(trace_id,workflow,requested_at)
      values(trace,new.workflow,new.requested_at);
    delete from public.crawl_dispatch_trace where requested_at < now() - interval '7 days';
  elsif new.last_request_id is distinct from old.last_request_id then
    update public.crawl_dispatch_trace set sent_at=new.sent_at,request_id=new.last_request_id
      where trace_id=(new.inputs->>'trace_id')::uuid and workflow=new.workflow;
  end if;
  return new;
end $$;
revoke all on function public.trace_crawl_request() from public, anon, authenticated;
create trigger trace_crawl_request before update of requested_at, last_request_id on public.job_signal_queue
for each row when (new.workflow in ('crawl-zalo.yml','crawl-facebook-one.yml','korea-fb-research.yml'))
execute function public.trace_crawl_request();
