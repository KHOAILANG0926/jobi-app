-- 읽기 전용 운영 점검(데이터 변경 없음): 원문 게시일은 오늘까지 적을 수 있고 미래는 막는다(대표 2026-12-26). 비공개 칸은 그대로 비공개.
\set ON_ERROR_STOP 1
do $check$
declare d text;
begin
  select pg_get_constraintdef(oid) into d from pg_constraint where conrelid = 'public.local_jobs'::regclass and conname = 'local_jobs_source_posted_on_range' and convalidated;
  if d is null or position('now()' in d) = 0 or position('created_at' in d) > 0 then raise exception '게시일 범위 조건이 다름: %', coalesce(d, '없음'); end if;
  if has_column_privilege('anon', 'public.local_jobs', 'source_posted_on', 'select') or has_column_privilege('authenticated', 'public.local_jobs', 'source_posted_on', 'select') then
    raise exception '게시일 칸이 공개됨';
  end if;
end $check$;
select 'PASS: posted_on_repost production check' as result;
