-- 운영 점검(읽기 전용): 한국 수집 시계는 베트남 03:00(UTC 20:00) 하나뿐이고, 베트남 시계 두 개는 켜져 있다.
do $check$
begin
  if (select count(*) from cron.job where jobname = 'crawl-korea-facebook') <> 1 then raise exception '한국 수집 시계가 하나가 아님'; end if;
  if not exists (select 1 from cron.job where jobname = 'crawl-korea-facebook' and active and schedule = '0 20 * * *' and command like '%korea-fb-research.yml%') then raise exception '한국 수집 시각이 새벽이 아님'; end if;
  if (select count(*) from cron.job where jobname in ('crawl-zalo', 'crawl-facebook') and active) <> 2 then raise exception '베트남 수집 시계가 꺼짐'; end if;
  raise notice 'crawl_korea_night production check passed';
end $check$;
