-- 시험 DB 준비(폐기용): 신호 대기표·요청 함수(20261210110000 모양)와 pg_cron의 쓰는 부분만 흉내 낸다.
create schema if not exists cron;
create table if not exists cron.job(jobid bigserial primary key, jobname text, schedule text, command text, active boolean default true);
create or replace function cron.schedule(n text, s text, c text) returns bigint language sql as $$ insert into cron.job(jobname, schedule, command) values (n, s, c) returning jobid $$;
create or replace function cron.unschedule(id bigint) returns boolean language sql as $$ delete from cron.job where jobid = id returning true $$;
create table if not exists public.job_signal_queue(workflow text primary key, requested_at timestamptz, sent_at timestamptz, last_status integer, last_request_id bigint, last_source text);
create or replace function public.job_signal_request(p_workflow text, p_source text default null) returns void
language sql security definer set search_path = pg_catalog, public as $$
  insert into public.job_signal_queue(workflow, requested_at, last_source) values (p_workflow, now(), p_source)
  on conflict (workflow) do update set requested_at = now(), last_source = excluded.last_source
$$;
