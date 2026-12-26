-- 로컬 폐기용 PostgreSQL 전용(운영 접근 없음): 다시 올라온 글의 게시일은 저장한 날보다 늦어도 오늘까지 적을 수 있고, 미래 날짜는 막힌다(대표 2026-12-26).
\set ON_ERROR_STOP 1
do $t$
declare vn date := (now() at time zone 'Asia/Ho_Chi_Minh')::date; blocked boolean := false;
begin
  insert into public.local_jobs(id, title, company, source_posted_on, created_at, active)
    values (9300001, 't', 'c', vn - 10, now() - interval '10 days', false);
  update public.local_jobs set source_posted_on = vn where id = 9300001;
  if (select source_posted_on from public.local_jobs where id = 9300001) is distinct from vn then raise exception '다시 올라온 날짜가 적히지 않음'; end if;
  begin
    update public.local_jobs set source_posted_on = vn + 1 where id = 9300001;
  exception when check_violation then blocked := true;
  end;
  if not blocked then raise exception '미래 게시일이 막히지 않음'; end if;
end $t$;
select 'PASS: posted_on_repost local' as result;
