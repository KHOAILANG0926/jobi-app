-- 20261228090000_crawl_timer.sql 실제 PostgreSQL 시험(폐기용 DB, 보내기는 흉내).
do $test$
declare n int; b jsonb; cmd text;
begin
  -- 하루 한 번 안전망은 예전 두 작업만 부른다(수집은 새벽에 돌지 않음), 몸통은 예전 그대로
  if public.job_signal_send(true) <> 2 then raise exception '① 안전망이 부른 작업 수 다름'; end if;
  if exists (select 1 from net.calls where url ~ 'crawl-zalo|facebook|korea' or body <> '{"ref": "master"}') then raise exception '② 안전망이 수집을 부르거나 몸통이 바뀜'; end if;
  delete from net.calls;
  -- 시계 명령을 그대로 실행 → 30초 뒤 한 번만, 정해진 입력으로
  for cmd in select command from cron.job where jobname in ('crawl-zalo', 'crawl-facebook', 'crawl-korea-facebook') loop execute cmd; end loop;
  if public.job_signal_send(false) <> 0 then raise exception '③ 30초 전에 보냄'; end if;
  update public.job_signal_queue set requested_at = now() - interval '1 minute', sent_at = null where inputs is not null;
  if public.job_signal_send(false) <> 3 then raise exception '④ 수집 3개를 부르지 않음'; end if;
  if public.job_signal_send(false) <> 0 then raise exception '⑤ 같은 요청을 두 번 보냄'; end if;
  select body into b from net.calls where url like '%/crawl-zalo.yml/dispatches';
  if b is distinct from '{"ref": "master", "inputs": {"mode": "save", "max": "10"}}' then raise exception '⑥ Zalo 입력 다름 %', b; end if;
  select body into b from net.calls where url like '%/crawl-facebook-one.yml/dispatches';
  if b is distinct from '{"ref": "master", "inputs": {"mode": "collect", "group": "next", "timer": "true"}}' then raise exception '⑦ Facebook 입력 다름 %', b; end if;
  raise notice 'crawl_timer local test: 7개 경우 통과';
end $test$;
