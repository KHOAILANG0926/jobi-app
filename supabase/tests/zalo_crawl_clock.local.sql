-- 폐기용 DB: 시계에 적힌 문장을 실제로 실행하면 Zalo 수집 요청 한 줄이 남는다(다른 작업은 부르지 않음).
do $test$
declare c text;
begin
  select command into strict c from cron.job where jobname = 'zalo-crawl-request';
  if (select requested_at is not null from public.job_signal_queue where workflow = 'crawl-zalo.yml') then raise exception '① 적용만으로 수집이 시작됨'; end if;
  execute c;
  if (select requested_at is null or last_source <> 'clock' from public.job_signal_queue where workflow = 'crawl-zalo.yml') then raise exception '② 요청이 남지 않음'; end if;
  if (select count(*) from public.job_signal_queue where requested_at is not null) <> 1 then raise exception '③ 다른 작업도 요청됨'; end if;
end $test$;
