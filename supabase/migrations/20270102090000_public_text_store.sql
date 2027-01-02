-- 공개 글 저장(대표 2027-01-02 "DB 변경 준비해줘"): 공고를 열 때마다 전체 공고 글에서 전화번호를 다시 지우다 DB 제한 시간(57014)에 걸려
-- 공고 페이지가 503, 첫 화면이 0건이 되던 것을 막는다. 지우는 규칙(public_contact_free_text)·돌려주는 칸·권한은 그대로이고, 지운 결과만 한 번 저장해 다시 쓴다.
--  ① 저장 표는 API에 열리지 않는 비공개 스키마에 둔다(anon·authenticated 접근 없음). 원문·전화번호는 저장하지 않는다.
--  ② 저장본은 지금 원문·담당자 이름의 지문과 규칙의 지문이 모두 같을 때만 쓴다. 하나라도 다르면 예전처럼 그 자리에서 지운다 — 옛 저장본으로 번호가 새지 않는다.
--  ③ 공개 공고의 글이 바뀌거나 공개되면 트리거가 다시 저장한다. 저장이 실패해도 공고 저장은 막지 않는다(②가 그 자리에서 지움).
-- 되돌리기: public_job_texts를 20261221160000의 본문으로 되돌리면 저장 표를 쓰지 않는다.
set local lock_timeout = '10s';

create schema public_text_private;
revoke all on schema public_text_private from public, anon, authenticated;

create table public_text_private.job_texts (
  job_id bigint primary key,
  source_md5 text not null,
  rule_md5 text not null,
  description text,
  description_html text,
  saved_at timestamptz not null default now()
);
alter table public_text_private.job_texts enable row level security;
revoke all on public_text_private.job_texts from public, anon, authenticated;
comment on table public_text_private.job_texts is '공개 글(번호·담당자 지운 결과) 저장본. 원문이 아니며 public_job_texts만 읽는다.';

create function public_text_private.source_md5(p_description text, p_html text, p_name text) returns text
language sql immutable set search_path = pg_catalog as $$ select md5(row(p_description, p_html, p_name)::text) $$;

create function public_text_private.rule_md5() returns text
language sql stable set search_path = pg_catalog as $$
  select md5(p.prosrc) from pg_proc p where p.oid = 'public.public_contact_free_text(text, text)'::regprocedure
$$;

-- 공개 중인데 저장본이 없거나 맞지 않는 공고만 다시 저장한다. 번호를 주면 그 공고만. 지우는 규칙을 바꾸는 migration은 끝에 이 함수를 한 번 부른다.
create function public_text_private.refresh(p_ids bigint[] default null) returns integer
language plpgsql security definer set search_path = pg_catalog, public as $$
declare rule text := public_text_private.rule_md5(); n integer;
begin
  insert into public_text_private.job_texts as t (job_id, source_md5, rule_md5, description, description_html)
    select j.id, public_text_private.source_md5(j.description, j.description_html, j.contact_name), rule,
           public.public_contact_free_text(j.description, j.contact_name), public.public_contact_free_text(j.description_html, j.contact_name)
      from public.local_jobs j
     where j.active = true and j.admin_hidden = false and (p_ids is null or j.id = any (p_ids))
       and not exists (select 1 from public_text_private.job_texts s where s.job_id = j.id and s.rule_md5 = rule
                        and s.source_md5 = public_text_private.source_md5(j.description, j.description_html, j.contact_name))
  on conflict (job_id) do update set source_md5 = excluded.source_md5, rule_md5 = excluded.rule_md5,
    description = excluded.description, description_html = excluded.description_html, saved_at = now();
  get diagnostics n = row_count;
  return n;
end $$;

create function public_text_private.on_job_saved() returns trigger
language plpgsql security definer set search_path = pg_catalog, public as $$
begin
  begin
    perform public_text_private.refresh(array[new.id::bigint]);
  exception when others then
    raise warning 'public_text_store: 공고 % 저장본을 만들지 못함(%) — 조회 때 그 자리에서 지운다', new.id, sqlstate;
  end;
  return null;
end $$;

revoke all on all functions in schema public_text_private from public, anon, authenticated;

create or replace function public.public_job_texts(p_ids bigint[])
returns table (id bigint, description text, description_html text, has_phone boolean, has_contact boolean)
language plpgsql stable security definer set search_path = pg_catalog, public as $$
declare rule text := public_text_private.rule_md5();
begin
  if p_ids is null or cardinality(p_ids) > 1000 then raise exception 'public_job_texts: 공고 번호는 1~1000개' using errcode = 'check_violation'; end if;
  return query
    select j.id::bigint,
           case when s.job_id is not null then s.description else public.public_contact_free_text(j.description, j.contact_name) end,
           case when s.job_id is not null then s.description_html else public.public_contact_free_text(j.description_html, j.contact_name) end,
           coalesce(btrim(j.employer_phone), '') <> '', coalesce(btrim(j.employer_phone), '') <> '' or coalesce(btrim(j.contact_zalo), '') <> ''
      from public.local_jobs j
      left join public_text_private.job_texts s on s.job_id = j.id and s.rule_md5 = rule
       and s.source_md5 = public_text_private.source_md5(j.description, j.description_html, j.contact_name)
     where j.id = any (p_ids) and j.active = true and j.admin_hidden = false;
end $$;

select public_text_private.refresh();

-- 공고 표를 잠그는 것은 마지막에 잠깐만(위에서 저장하는 동안 공고 저장이 기다리지 않게). 그 사이 바뀐 글은 지문이 달라 저장본을 쓰지 않는다.
alter table public_text_private.job_texts add constraint job_texts_job_id_fkey foreign key (job_id) references public.local_jobs (id) on delete cascade;
create trigger trg_public_text_store_insert after insert on public.local_jobs
  for each row when (new.active and not new.admin_hidden) execute function public_text_private.on_job_saved();
create trigger trg_public_text_store_update after update on public.local_jobs
  for each row when (new.active and not new.admin_hidden and (not old.active or old.admin_hidden
    or old.description is distinct from new.description or old.description_html is distinct from new.description_html or old.contact_name is distinct from new.contact_name))
  execute function public_text_private.on_job_saved();
