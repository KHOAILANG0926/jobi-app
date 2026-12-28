-- 2026-12-28 수집 시계를 GitHub 예약에서 DB 시계로(이슈 #1925 "예약 누락 문제를 없애자").
-- 문제(실행 기록): Zalo 예약은 하루 8번 중 2~4번만 돌고, 한국 Facebook 예약(베트남 10:41)은 12-27에 17:42에 돌았다. Facebook 예약은 며칠째 거의 안 돌아 Zalo 예약에 붙여 두었다.
-- 고침: 이미 분 단위로 도는 신호 보내기(20261025160000 job_signal_send, 같은 금고 열쇠·같은 대기표)에 수집 작업 3개를 더한다. 새 열쇠·새 표·서버 설치 없음.
--   ① job_signal_queue.inputs = 그 작업을 시작할 때 넘길 입력(없으면 예전 그대로)
--   ② 하루 한 번 안전망(p_force)은 입력이 있는 작업(수집)을 부르지 않는다 — 새벽 5시에 수집이 돌지 않게
--   ③ 시각(베트남): Zalo 07:23~21:23 두 시간마다 / Facebook 08:47·17:47, 예비 21:47(8시간 안에 읽었거나 밤이면 수집기가 쉼 — should_rest 그대로) / 한국 Facebook 10:41
-- 같은 PR에서 GitHub 예약(on.schedule)과 'Zalo 뒤 이어 돌기'를 지워 한쪽만 돈다. 멈추기: cron.unschedule 하나.
alter table public.job_signal_queue add column if not exists inputs jsonb;

insert into public.job_signal_queue(workflow, inputs) values
  ('crawl-zalo.yml', '{"mode": "save", "max": "10"}'),
  ('crawl-facebook-one.yml', '{"mode": "collect", "group": "next", "timer": "true"}'),
  ('korea-fb-research.yml', '{"mode": "collect"}')
on conflict (workflow) do update set inputs = excluded.inputs;

create or replace function public.job_signal_send(p_force boolean default false) returns integer
language plpgsql security definer set search_path = pg_catalog, public, extensions as $$
declare t text; q record; n integer := 0; rid bigint;
begin
  select decrypted_secret into t from vault.decrypted_secrets where name = 'github_dispatch_token' limit 1;
  if t is null then return 0; end if;
  for q in select * from public.job_signal_queue
           where (p_force and inputs is null) or (requested_at is not null and requested_at < now() - interval '30 seconds'
                             and (sent_at is null or requested_at > sent_at))
           for update skip locked loop
    select net.http_post(
      url := 'https://api.github.com/repos/KHOAILANG0926/jobi-app/actions/workflows/' || q.workflow || '/dispatches',
      body := jsonb_strip_nulls(jsonb_build_object('ref', 'master', 'inputs', q.inputs)),
      headers := jsonb_build_object('Authorization', 'Bearer ' || t, 'Accept', 'application/vnd.github+json',
                                    'X-GitHub-Api-Version', '2022-11-28', 'User-Agent', 'viecganban-db-signal',
                                    'Content-Type', 'application/json'),
      timeout_milliseconds := 20000) into rid;
    update public.job_signal_queue set sent_at = now(), last_request_id = rid where workflow = q.workflow;
    n := n + 1;
  end loop;
  return n;
exception when others then
  return n; -- 신호 실패가 DB 작업을 막지 않는다(다음 분에 다시)
end $$;
revoke all on function public.job_signal_send(boolean) from public, anon, authenticated;

select cron.unschedule(jobid) from cron.job where jobname in ('crawl-zalo', 'crawl-facebook', 'crawl-korea-facebook');
select cron.schedule('crawl-zalo', '23 0-14/2 * * *', $c$select public.job_signal_request('crawl-zalo.yml', 'timer');$c$);
select cron.schedule('crawl-facebook', '47 1,10,14 * * *', $c$select public.job_signal_request('crawl-facebook-one.yml', 'timer');$c$);
select cron.schedule('crawl-korea-facebook', '41 3 * * *', $c$select public.job_signal_request('korea-fb-research.yml', 'timer');$c$);
