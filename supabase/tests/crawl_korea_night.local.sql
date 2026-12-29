-- 20261229010000_crawl_korea_night.sql 시험(폐기용 DB): 한국 시계만 옮겨지고 하나뿐이며 부르는 작업은 그대로, 베트남 시계는 안 바뀜.
do $test$
begin
  if (select count(*) from cron.job where jobname = 'crawl-korea-facebook') <> 1 then raise exception '① 한국 시계가 하나가 아님'; end if;
  if not exists (select 1 from cron.job where jobname = 'crawl-korea-facebook' and schedule = '0 20 * * *' and command like '%korea-fb-research.yml%timer%') then raise exception '② 시각·부르는 작업 다름'; end if;
  if (select string_agg(schedule || command, '|' order by jobname) from cron.job where jobname in ('crawl-zalo', 'crawl-facebook')) <> '47 1,10,14 * * *select 2|23 0-14/2 * * *select 1' then raise exception '③ 베트남 시계가 바뀜'; end if;
  raise notice 'crawl_korea_night local test: 3개 경우 통과';
end $test$;
