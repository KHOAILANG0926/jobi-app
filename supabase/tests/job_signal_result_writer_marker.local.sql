-- 20261210120000_job_signal_result_writer_marker.sql 실제 PostgreSQL 시험(폐기용 DB): 트랜잭션 표지가 있으면 후처리 자기 쓰기로 보고 신호 없음,
-- 표지가 없으면(관리자·수집기 등) 신호, 표지는 트랜잭션이 끝나면 사라짐, 입력 칸 변경은 표지가 있어도 신호.
drop trigger if exists job_signal_from_job_test on public.local_jobs;
create trigger job_signal_from_job_test after insert or update on public.local_jobs for each row execute function public.job_signal_from_job();
insert into public.local_jobs(id, title, active) values (9001, 't', true);
do $test$
begin
  if (select last_source from public.job_signal_queue where workflow = 'job-ocr-check.yml') <> 'job:insert' then raise exception '① 새 공고 신호 없음'; end if;
  delete from public.job_signal_queue;
end $test$;
begin;
select set_config('jobi.result_writer', 'job-ocr-check', true);
update public.local_jobs set occupation_code = '94010', category = 'am_thuc_do_uong' where id = 9001;
commit;
do $test$
begin
  if exists (select 1 from public.job_signal_queue) then raise exception '② 표지 건 후처리 쓰기가 신호를 냄(자기 호출)'; end if;
end $test$;
update public.local_jobs set occupation_code = '51200' where id = 9001;
do $test$
begin
  if (select last_source from public.job_signal_queue where workflow = 'job-ocr-check.yml') is distinct from 'job:result_by_other' then raise exception '③ 표지 없는 연결의 직업코드 변경이 신호 없음(표지가 트랜잭션 밖으로 번짐)'; end if;
  delete from public.job_signal_queue;
end $test$;
begin;
select set_config('jobi.result_writer', 'job-ocr-check', true);
update public.local_jobs set source_text = '원문 바뀜' where id = 9001;
commit;
do $test$
begin
  if (select last_source from public.job_signal_queue where workflow = 'job-ocr-check.yml') is distinct from 'job:input' then raise exception '④ 표지가 있어도 원문 변경은 신호'; end if;
  if (select prosrc not like '%jobi.result_writer%job-ocr-check%' from pg_proc where oid = 'public.job_signal_from_job()'::regprocedure) then raise exception '⑤ 표지 조건 없음'; end if;
  delete from public.job_signal_queue;
  delete from public.local_jobs where id = 9001;
  raise notice 'job_signal_result_writer_marker local test: 5개 경우 통과';
end $test$;
drop trigger job_signal_from_job_test on public.local_jobs;
