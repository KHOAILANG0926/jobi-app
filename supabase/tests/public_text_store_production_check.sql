-- 읽기 전용 점검(데이터 변경 없음): 저장 표가 밖에 열려 있지 않고, 공개 공고의 저장본이 그 자리에서 지운 글과 글자까지 같은지.
\set ON_ERROR_STOP 1
do $$
declare r text; total int; fresh int; n int; rule text := public_text_private.rule_md5();
begin
  foreach r in array array['anon', 'authenticated'] loop
    if has_schema_privilege(r, 'public_text_private', 'usage') or has_table_privilege(r, 'public_text_private.job_texts', 'select') then raise exception 'public text store: %가 저장 표에 닿음', r; end if;
  end loop;
  select count(*), count(s.job_id), count(*) filter (where s.job_id is not null and (s.description is distinct from public.public_contact_free_text(j.description, j.contact_name)
      or s.description_html is distinct from public.public_contact_free_text(j.description_html, j.contact_name)))
    into total, fresh, n
    from public.local_jobs j left join public_text_private.job_texts s on s.job_id = j.id and s.rule_md5 = rule
     and s.source_md5 = public_text_private.source_md5(j.description, j.description_html, j.contact_name)
   where j.active and not j.admin_hidden;
  if n <> 0 then raise exception 'public text store: 저장본이 지운 글과 다른 공고 %건', n; end if;
  -- 저장본이 없어도 글은 맞게 나가지만 느려진다. 규칙만 바꾸고 refresh를 빠뜨린 경우를 잡는다.
  if fresh < total * 0.9 then raise exception 'public text store: 공개 공고 %건 중 저장본이 맞는 것이 %건뿐 — public_text_private.refresh() 필요', total, fresh; end if;
end $$;
select 'PASS: public_text_store production check' as result;
