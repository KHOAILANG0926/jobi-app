-- 한국 Facebook 수집을 새벽으로(대표 결정 2026-12-28 "주/야 분리", 이슈 #1925): 베트남 10:41 → 베트남 03:00(한국 05:00, UTC 20:00).
-- 이유: 한국 수집은 2시간 넘게 걸리고 베트남 Facebook과 같은 줄·같은 서버를 써서, 낮에 돌면 베트남 Zalo·Facebook 수집이 기다린다.
-- 03:00에 시작하면 작업 한도(3시간)를 다 써도 06:00에 끝나 베트남 첫 수집(07:23)과 겹치지 않는다.
-- 바꾸는 것은 시계 한 줄뿐: 부르는 작업·입력·양과 베트남 시계 두 개는 그대로. 되돌리기: 아래 시각을 '41 3 * * *'로.
select cron.unschedule(jobid) from cron.job where jobname = 'crawl-korea-facebook';
select cron.schedule('crawl-korea-facebook', '0 20 * * *', $c$select public.job_signal_request('korea-fb-research.yml', 'timer');$c$);
