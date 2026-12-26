-- 똑같은 글이 다시 올라오면 공개 중인 공고의 원문 게시일만 더 늦은 날로 고친다(대표 2026-12-26).
-- 예전 조건은 게시일이 저장한 날보다 늦을 수 없다고 막아, 저장한 다음 날부터 다시 올라온 글의 날짜를 적지 못했다 → 오늘(베트남 날짜)까지로 바꾼다.
-- 미래 날짜는 그대로 막는다. 기존 줄의 값·공개 상태·권한은 바꾸지 않는다.
alter table public.local_jobs drop constraint local_jobs_source_posted_on_range;
alter table public.local_jobs add constraint local_jobs_source_posted_on_range
  check (source_posted_on is null or (source_posted_on >= date '2020-01-01' and source_posted_on <= (now() at time zone 'Asia/Ho_Chi_Minh')::date));
