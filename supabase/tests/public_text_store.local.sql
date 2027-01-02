-- 시험 DB 전용 확인(폐기용): 저장본을 써도 예전과 글자까지 같은 답이고, 원문·이름·규칙이 바뀌면 옛 저장본을 쓰지 않는다.
\set ON_ERROR_STOP 1
create function pg_temp.live_diff() returns integer language sql as $f$
  select count(*)::int from public.local_jobs j cross join lateral public.public_job_texts(array[j.id]) t
   where t.description is distinct from public.public_contact_free_text(j.description, j.contact_name)
      or t.description_html is distinct from public.public_contact_free_text(j.description_html, j.contact_name) $f$;
create function pg_temp.fresh(p bigint) returns boolean language sql as $f$
  select exists (select 1 from public_text_private.job_texts s join public.local_jobs j on j.id = s.job_id where j.id = p and s.rule_md5 = public_text_private.rule_md5()
    and s.source_md5 = public_text_private.source_md5(j.description, j.description_html, j.contact_name)) $f$;
do $$
declare r text; f text; d text;
begin
  -- ① 적용하면서 공개 공고만 저장된다
  if (select array_agg(job_id) from public_text_private.job_texts where job_id between 990001 and 990003) is distinct from array[990001]::bigint[] then raise exception '공개 공고만 저장되어야 함'; end if;
  if pg_temp.live_diff() <> 0 then raise exception '저장본이 그 자리에서 지운 글과 다름'; end if;
  -- ② 저장본을 실제로 읽는다(아래 표시는 저장본에만 있음)
  update public_text_private.job_texts set description = 'TU KHO LUU' where job_id = 990001;
  if (select description from public.public_job_texts(array[990001]::bigint[])) is distinct from 'TU KHO LUU' then raise exception '저장본을 읽지 않음'; end if;
  -- ③ 트리거가 꺼진 채 원문·이름이 바뀌어도 옛 저장본을 쓰지 않는다
  alter table public.local_jobs disable trigger trg_public_text_store_update;
  update public.local_jobs set description = E'Ca đêm\nGọi 0933 444 555' where id = 990001;
  if (select description from public.public_job_texts(array[990001]::bigint[])) is distinct from 'Ca đêm' then raise exception '원문이 바뀌었는데 옛 저장본이 나옴'; end if;
  alter table public.local_jobs enable trigger trg_public_text_store_update;
  -- ④ 저장하면 트리거가 다시 저장한다: 글·담당자 이름·공개 전환
  update public.local_jobs set description = E'Phục vụ bàn\nLiên hệ Nguyễn Lan qua Zalo\nHotline 0944 555 666', description_html = '<p>Gọi 0944 555 666</p>' where id = 990001;
  if not pg_temp.fresh(990001) then raise exception '글이 바뀌었는데 다시 저장하지 않음'; end if;
  update public.local_jobs set contact_name = 'Nguyễn Lan' where id = 990001;
  select description into d from public.public_job_texts(array[990001]::bigint[]);
  if not pg_temp.fresh(990001) or d ~ 'Lan|0944' then raise exception '담당자 이름이 바뀌었는데 옛 글이 남음: %', d; end if;
  update public.local_jobs set active = true where id = 990003;
  if not pg_temp.fresh(990003) or pg_temp.live_diff() <> 0 then raise exception '공개될 때 저장하지 않음'; end if;
  insert into public.local_jobs (id, title, active, admin_hidden, employer_phone, description) values (990004, 'Moi', true, false, '0955666777', E'Bán hàng\n0955 666 777');
  if not pg_temp.fresh(990004) then raise exception '새 공개 공고를 저장하지 않음'; end if;
  -- ⑤ 다시 숨기면 저장본이 있어도 주지 않고, 지우면 저장본도 사라진다
  update public.local_jobs set admin_hidden = true where id = 990004;
  if exists (select 1 from public.public_job_texts(array[990004]::bigint[])) then raise exception '숨긴 공고의 글을 줌'; end if;
  delete from public.local_jobs where id = 990004;
  if exists (select 1 from public_text_private.job_texts where job_id = 990004) then raise exception '지운 공고의 저장본이 남음'; end if;
  -- ⑥ 비로그인·로그인은 저장 표·내부 함수에 닿지 못한다
  foreach r in array array['anon', 'authenticated'] loop
    if has_schema_privilege(r, 'public_text_private', 'usage') or has_table_privilege(r, 'public_text_private.job_texts', 'select') then raise exception '%가 저장 표에 닿음', r; end if;
    foreach f in array array['refresh(bigint[])', 'rule_md5()', 'source_md5(text,text,text)', 'on_job_saved()'] loop
      if has_function_privilege(r, 'public_text_private.' || f, 'execute') then raise exception '%가 내부 함수 %를 실행', r, f; end if;
    end loop;
  end loop;
end $$;
-- ⑦ 지우는 규칙이 바뀌면 옛 저장본을 쓰지 않는다. 저장이 실패해도 공고 저장은 된다. (되돌린다)
begin;
create or replace function public.public_contact_free_text(p text, p_name text default null) returns text language plpgsql immutable set search_path = pg_catalog as $f$ begin return 'QUY TAC MOI'; end $f$;
do $$ begin
  if (select description from public.public_job_texts(array[990001]::bigint[])) is distinct from 'QUY TAC MOI' then raise exception '규칙이 바뀌었는데 옛 저장본이 나옴'; end if;
  if public_text_private.refresh() < 1 or not pg_temp.fresh(990001) then raise exception 'refresh가 새 규칙으로 다시 저장하지 않음'; end if;
end $$;
rollback;
begin;
alter table public_text_private.job_texts add constraint broken check (description <> 'Khong luu duoc') not valid;
update public.local_jobs set description = 'Khong luu duoc' where id = 990001;
do $$ begin
  if (select description from public.public_job_texts(array[990001]::bigint[])) is distinct from 'Khong luu duoc' then raise exception '저장 실패가 공고 저장·조회를 막음'; end if;
end $$;
rollback;
-- ⑧ 비로그인 역할로 실제 조회
set role anon;
do $$ begin if (select count(*) from public.public_job_texts(array[990001, 990002, 990003]::bigint[])) <> 2 then raise exception '비로그인 조회 건수가 다름'; end if; end $$;
reset role;
delete from public.local_jobs where id between 990001 and 990004;
select 'PASS: public_text_store local check' as result;
