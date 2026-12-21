-- 읽기 전용 점검(데이터 변경 없음): 비로그인(anon)이 local_jobs의 전화·Zalo·담당자·설명 칸을 직접 읽지 못하고,
-- 공개 글·연락처 함수만 실행할 수 있으며, 로그인 역할(authenticated)의 기존 권한은 그대로인지.
\set ON_ERROR_STOP 1
do $$
declare c text;
begin
  foreach c in array array['employer_phone', 'contact_zalo', 'contact_name', 'description', 'description_html'] loop
    if has_column_privilege('anon', 'public.local_jobs', c, 'select') then raise exception 'public contact hide: anon이 % 칸을 읽음', c; end if;
  end loop;
  if not has_column_privilege('anon', 'public.local_jobs', 'title', 'select') then raise exception 'public contact hide: anon 공개 칸(title)까지 막힘'; end if;
  if not has_function_privilege('anon', 'public.public_job_texts(bigint[])', 'execute') then raise exception 'public contact hide: anon이 public_job_texts를 못 씀'; end if;
  if not has_function_privilege('anon', 'public.public_job_contact(bigint)', 'execute') then raise exception 'public contact hide: anon이 public_job_contact를 못 씀'; end if;
  if has_function_privilege('anon', 'public.public_phone_free_text(text)', 'execute') then raise exception 'public contact hide: anon이 내부 함수를 실행'; end if;
  if not has_column_privilege('authenticated', 'public.local_jobs', 'employer_phone', 'select') then raise exception 'public contact hide: authenticated 권한이 바뀜'; end if;
end $$;
select 'PASS: public_contact_hide production check' as result;
