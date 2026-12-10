-- 시험 DB 준비(폐기용): 신호 대기표·요청 함수(20261210110000 모양)와 공고 표의 신호에 쓰이는 칸만 흉내 낸다(pg_cron·pg_net·vault 없이).
create table if not exists public.job_signal_queue (workflow text primary key, requested_at timestamptz, sent_at timestamptz, last_status integer, last_request_id bigint, last_source text);
create or replace function public.job_signal_request(p_workflow text, p_source text default null) returns void language sql security definer set search_path = pg_catalog, public as $$
  insert into public.job_signal_queue(workflow, requested_at, last_source) values (p_workflow, now(), p_source)
  on conflict (workflow) do update set requested_at = now(), last_source = excluded.last_source $$;
create table if not exists public.local_jobs (id bigint primary key, title text, company text, source_text text, images jsonb, location text,
  active boolean, admin_hidden boolean default false, occupation_code text, category text);
