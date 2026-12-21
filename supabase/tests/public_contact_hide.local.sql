-- 시험 DB 전용 확인(폐기용): 비로그인은 번호 칸을 직접 못 읽고, 공개 행의 번호 지운 글·연락처 하나만 함수로 받는다.
\set ON_ERROR_STOP 1
do $$
declare d text; n int;
begin
  if has_column_privilege('anon', 'public.local_jobs', 'employer_phone', 'select') then raise exception 'anon이 employer_phone을 읽음'; end if;
  if has_column_privilege('anon', 'public.local_jobs', 'description', 'select') then raise exception 'anon이 description을 읽음'; end if;
  if not has_column_privilege('anon', 'public.local_jobs', 'title', 'select') then raise exception 'anon 공개 칸(title)까지 막힘'; end if;
  if not has_column_privilege('authenticated', 'public.local_jobs', 'employer_phone', 'select') then raise exception 'authenticated 권한이 바뀜'; end if;
  select count(*) into n from public.public_job_texts(array[990001, 990002, 990003]::bigint[]);
  if n <> 1 then raise exception 'public_job_texts가 비공개 행을 줌: %', n; end if;
  select description into d from public.public_job_texts(array[990001]::bigint[]);
  if d ~ '[0-9]{3}[ .]?[0-9]{3}[ .]?[0-9]{3}' then raise exception '번호가 남음: %', d; end if;
  if d !~ 'Làm ca ngày' or d !~ 'KCN Quế Võ' then raise exception '번호 아닌 글이 빠짐: %', d; end if;
  if d ~ 'Liên hệ' then raise exception '번호뿐인 이름표 줄이 남음: %', d; end if;
  if not (select has_contact from public.public_job_texts(array[990001]::bigint[])) then raise exception 'has_contact 틀림'; end if;
  select count(*) into n from public.public_job_contact(990002);
  if n <> 0 then raise exception '숨긴 공고 연락처를 줌'; end if;
  if (select employer_phone from public.public_job_contact(990001)) is distinct from '0912 345 678' then raise exception '공개 공고 연락처 누락'; end if;
end $$;
delete from public.local_jobs where id in (990001, 990002, 990003);
select 'PASS: public_contact_hide local check' as result;
