-- 공개 응답의 전화번호 노출 차단(대표 2026-12-21 「중대한 장애로 처리」, #1681).
-- 운영 확인: 비로그인(anon) 공개 조회와 SSR 페이지 소스(__INITIAL_STATE__)에 공개 공고 전부의 employer_phone·contact_zalo와
--   전화번호가 든 원문 description이 그대로 실렸다(화면 글자에는 안 보임). 연락은 상세의 전화·Zalo 버튼으로만 한다(CLAUDE.md 「전화번호 화면 비노출」).
-- ① 비로그인 역할(anon)의 local_jobs 열 조회 권한에서 employer_phone·contact_zalo·contact_name·description·description_html을 뺀다.
-- ② 공개 글: public_job_texts(공고 번호 묶음) — 공개 행만, 상세 화면과 같은 판정(src/lib/publicText.ts withoutPhonesText)으로 번호를 지운 description·description_html과
--    연락 가능 여부(has_contact)만 준다. 판정이 같은지는 supabase/tests/public_contact_hide.pglite.test.mjs가 실제 공고 사례로 대조한다.
-- ③ 연락 버튼: public_job_contact(공고 하나) — 공개 행 하나의 전화·Zalo만(목록 전체를 한 번에 주지 않음). 상세 화면이 버튼을 만들 때 부른다.
-- 로그인 역할(authenticated)·service_role 권한은 바꾸지 않는다(기업 본인·관리자 화면이 쓰는 경로 — 다음 단계).
do $pre$
begin
  if to_regclass('public.local_jobs') is null or to_regprocedure('public.local_job_is_visible(boolean, boolean, uuid)') is null then
    raise exception 'public contact hide: 필요한 표·함수 없음';
  end if;
  if to_regprocedure('public.public_job_texts(bigint[])') is not null then raise exception 'public contact hide: 이미 적용됨'; end if;
end $pre$;

-- 상세 화면 판정과 같은 번호 지우기(src/lib/jobDetailSections.ts PHONE_RE·stripPhones, src/lib/publicText.ts withoutPhonesText).
create function public.public_phone_free_text(p text) returns text
language plpgsql immutable set search_path = pg_catalog as $$
declare
  phone constant text := '(?<![0-9.,])(?:\+?84|0)[\s.\-–]?[1-9](?:[\s.\-–]?[0-9]){7,9}(?![0-9])';
  words constant text[] := array['hotline','zalo','sdt','so','dien','thoai','lien','he','lh','email','mail','goi','call','phone','tel','hoac','va'];
  line text;
  bullet text;
  rest text;
  folded text;
  out text[] := '{}';
begin
  if p is null then return null; end if;
  foreach line in array string_to_array(p, E'\n') loop
    if line !~ phone then out := out || line; continue; end if;
    bullet := coalesce(substring(line from '^\s*[-•*+]\s+'), '');
    rest := regexp_replace(substr(line, length(bullet) + 1), phone, ' ', 'g');
    rest := regexp_replace(rest, '\s*[—–\-:|/,]\s*(?=$|[—–\-:|/,])', '', 'g');
    rest := regexp_replace(rest, '[\s—–\-:|/,]+$', '');
    rest := regexp_replace(rest, '^[\s—–\-:|/,]+', '');
    rest := btrim(regexp_replace(rest, '\s{2,}', ' ', 'g'));
    folded := lower(regexp_replace(replace(replace(normalize(rest, NFD), 'đ', 'd'), 'Đ', 'd'), '[\u0300-\u036f]', '', 'g'));
    if exists (select 1 from regexp_split_to_table(folded, '[^a-z]+') w where w <> '' and w <> all (words)) then
      out := out || (ltrim(bullet) || rest);
    end if;
  end loop;
  return array_to_string(out, E'\n');
end $$;
comment on function public.public_phone_free_text(text) is '공개 응답용: 상세 화면과 같은 판정으로 전화번호를 지운 글(번호·연락처 이름표뿐인 줄은 통째로 뺌). 대표 2026-12-21.';

create function public.public_job_texts(p_ids bigint[])
returns table (id bigint, description text, description_html text, has_contact boolean)
language plpgsql stable security definer set search_path = pg_catalog, public as $$
begin
  if p_ids is null or cardinality(p_ids) > 1000 then raise exception 'public_job_texts: 공고 번호는 1~1000개' using errcode = 'check_violation'; end if;
  return query
    select j.id::bigint, public.public_phone_free_text(j.description), public.public_phone_free_text(j.description_html),
           (coalesce(btrim(j.employer_phone), '') <> '' or coalesce(btrim(j.contact_zalo), '') <> '')
      from public.local_jobs j
     where j.id = any (p_ids) and j.active = true and j.admin_hidden = false;
end $$;
comment on function public.public_job_texts(bigint[]) is '공개 공고의 번호 지운 설명·연락 가능 여부(대표 2026-12-21). 비공개 행은 주지 않는다.';

create function public.public_job_contact(p_id bigint)
returns table (employer_phone text, contact_zalo text)
language sql stable security definer set search_path = pg_catalog, public as $$
  select nullif(btrim(j.employer_phone), ''), nullif(btrim(j.contact_zalo), '')
    from public.local_jobs j
   where j.id = p_id and j.active = true and j.admin_hidden = false
$$;
comment on function public.public_job_contact(bigint) is '공개 공고 하나의 연락 버튼용 전화·Zalo(대표 2026-12-21). 목록 전체를 한 번에 주지 않는다.';

revoke all on function public.public_phone_free_text(text) from public;
revoke all on function public.public_job_texts(bigint[]) from public;
revoke all on function public.public_job_contact(bigint) from public;
grant execute on function public.public_job_texts(bigint[]) to anon, authenticated;
grant execute on function public.public_job_contact(bigint) to anon, authenticated;

revoke select (employer_phone, contact_zalo, contact_name, description, description_html) on public.local_jobs from anon;
