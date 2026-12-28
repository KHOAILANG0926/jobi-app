-- 시험 DB 준비(폐기용): 신호 대기표·요청 함수와 pg_cron·pg_net·vault 흉내(실제 요청은 보내지 않고 표에 적기만).
create table if not exists public.job_signal_queue (workflow text primary key, requested_at timestamptz, sent_at timestamptz, last_status integer, last_request_id bigint, last_source text);
alter table public.job_signal_queue add column if not exists last_source text;
insert into public.job_signal_queue(workflow) values ('job-ocr-check.yml'), ('crawl-guard.yml') on conflict do nothing;
drop function if exists public.job_signal_request(text);
create or replace function public.job_signal_request(p_workflow text, p_source text default null) returns void language sql security definer set search_path = pg_catalog, public as $$
  insert into public.job_signal_queue(workflow, requested_at, last_source) values (p_workflow, now(), p_source)
  on conflict (workflow) do update set requested_at = now(), last_source = excluded.last_source $$;
revoke all on function public.job_signal_request(text, text) from public;
create schema if not exists vault; create schema if not exists net; create schema if not exists cron; create schema if not exists extensions;
create table if not exists vault.decrypted_secrets(name text, decrypted_secret text);
insert into vault.decrypted_secrets values ('github_dispatch_token', 'test-token');
create table if not exists net.calls(id bigserial primary key, url text, body jsonb);
create or replace function net.http_post(url text, body jsonb, headers jsonb, timeout_milliseconds int) returns bigint language sql as $$ insert into net.calls(url, body) values (url, body) returning id $$;
create table if not exists cron.job(jobid serial primary key, jobname text, schedule text, command text, active boolean default true);
create or replace function cron.schedule(n text, s text, c text) returns int language sql as $$ insert into cron.job(jobname, schedule, command) values (n, s, c) returning jobid $$;
create or replace function cron.unschedule(id int) returns boolean language sql as $$ delete from cron.job where jobid = id returning true $$;
