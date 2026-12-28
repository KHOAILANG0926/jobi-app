-- 폐기용 시험 DB에 기존 예약 대기표만 준비한다.
create table if not exists public.job_signal_queue (
  workflow text primary key, requested_at timestamptz, sent_at timestamptz, last_request_id bigint
);
alter table public.job_signal_queue add column if not exists inputs jsonb;
insert into public.job_signal_queue(workflow,inputs) values ('crawl-zalo.yml','{"mode":"save"}'), ('other.yml',null)
on conflict (workflow) do update set inputs=excluded.inputs;
