-- 운영 점검(읽기 전용): Zalo 수집 시계 하나와 신호 대기표 줄이 있다.
do $check$
begin
  if (select count(*) from cron.job where jobname = 'zalo-crawl-request' and active and schedule = '10 1,4,7,10,13,16,19 * * *' and command like '%crawl-zalo.yml%') <> 1 then raise exception 'Zalo 수집 시계가 하나가 아님'; end if;
  if not exists (select 1 from public.job_signal_queue where workflow = 'crawl-zalo.yml') then raise exception '신호 대기표에 crawl-zalo.yml 없음'; end if;
end $check$;
