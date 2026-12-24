-- 2026-12-24 Zalo 수집을 DB 시계로 3시간마다 시작.
-- 왜: GitHub 예약 실행이 몇 시간씩 밀려 '3시간마다'가 지켜지지 않았다(12-23 예약 시작 2번). 10-25에 같은 문제를 푼 방법(20261025160000: DB 시계 → 신호 대기표 → GitHub 작업 시작)을 그대로 쓴다.
-- 하루 8번: 아래 7번(UTC 1·4·7·10·13·16·19시 10분) + 기존 하루 한 번 안전망 job-signal-daily(22:10, 대기표의 모든 작업을 시작).
-- 새 표·함수·권한·열쇠 없음. 공고·위치 데이터 변경 없음. 멈추려면 GitHub에서 crawl-zalo.yml을 끄면 된다(신호가 가도 시작되지 않음).
insert into public.job_signal_queue(workflow) values ('crawl-zalo.yml') on conflict do nothing;
select cron.unschedule(jobid) from cron.job where jobname = 'zalo-crawl-request';
select cron.schedule('zalo-crawl-request', '10 1,4,7,10,13,16,19 * * *', $cron$select public.job_signal_request('crawl-zalo.yml', 'clock')$cron$);
