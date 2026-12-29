-- 시험 DB 준비(폐기용): pg_cron 흉내와 옮기기 전 시계 세 줄.
create schema if not exists cron;
create table if not exists cron.job(jobid serial primary key, jobname text, schedule text, command text, active boolean default true);
create or replace function cron.schedule(n text, s text, c text) returns int language sql as $$ insert into cron.job(jobname, schedule, command) values (n, s, c) returning jobid $$;
create or replace function cron.unschedule(id int) returns boolean language sql as $$ delete from cron.job where jobid = id returning true $$;
delete from cron.job where jobname in ('crawl-zalo', 'crawl-facebook', 'crawl-korea-facebook');
select cron.schedule('crawl-zalo', '23 0-14/2 * * *', 'select 1');
select cron.schedule('crawl-facebook', '47 1,10,14 * * *', 'select 2');
select cron.schedule('crawl-korea-facebook', '41 3 * * *', $c$select public.job_signal_request('korea-fb-research.yml', 'timer');$c$);
