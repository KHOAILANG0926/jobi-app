-- 새 수집원 단건 등록 후보 중복 확인(Lee 2026-12-03 "LF Logistics 단건 후보는 기존 승인된 DB 조회 경로로 공개·비공개 전체 중복 여부를 확인", #872 체크리스트 19).
-- 읽기 전용(데이터 변경 없음). 실행: ops-run-sql.yml(master, Lee 계정 수동, name=read-new-source-candidate-dup). run-sql-plan이 읽기 전용 트랜잭션을 건다.
-- 대상: 공개·비공개·숨김·중복 판정된 공고 전체(local_jobs) + 보류함 전체(research_artifacts). 공고 번호를 고정하지 않고 후보의 식별 값으로 찾는다.
-- 후보 식별 값(저장소가 공개라 번호·원본 주소는 md5로만 적음): 회사 이름 낱말, 업체 전화 숫자 md5, 원본 글 주소 md5, 원문 근무지(입구와 같은 admin_location_key로 비교).
--   c1 = CareerLink LF Logistics(후보, 실행 47063482221) / c2 = CareerLink Seojin Việt Nam(예비 후보, 실행 47043045695)
-- 같은 공고 판정 기준은 기존 그대로(원본 식별자 + 정규화 위치 식별자, 같은 회사·같은 일·같은 위치 중복 판정) — 이 조회는 대조 값만 보여 준다.
-- 출력: 공고 번호·공개/숨김·중복 상태·출처·등록일·제목·회사 + 일치 항목(회사/전화/원본 글/근무지) 참거짓. 전화·원문·주소 글자는 찍지 않는다.
set transaction read only;
\pset tuples_only on
\pset format unaligned
with c(tag, name_like, phone_md5, url_md5, addr) as (values
  ('c1', '%lf logistics%', '920e91916c04ebc127977290f66b281f', 'fbbf34985ad01d66cfe9ca180426bc45', 'Kho Mappletree, Đường Số 6, KCN VSIP, Phù Chẩn, Từ Sơn, Bắc Ninh'),
  ('c2', '%seojin%', null, null, 'Đồng Nguyên, Bắc Ninh')),
m as (
  select c.tag, j.id, j.active, j.admin_hidden, j.duplicate_status, j.source, j.origin, j.created_at, j.title, j.company, j.occupation_code,
         lower(coalesce(j.company, '')) like c.name_like as same_company,
         c.phone_md5 is not null and md5(coalesce(public.job_phone_digits(j.employer_phone), '')) = c.phone_md5 as same_phone,
         c.url_md5 is not null and md5(coalesce(j.source_url, '')) = c.url_md5 as same_source,
         exists (select 1 from public.job_work_locations w where w.job_id = j.id and w.normalized_address = public.admin_location_key(c.addr)) as same_place
    from c cross join public.local_jobs j
   where lower(coalesce(j.company, '')) like c.name_like
      or (c.phone_md5 is not null and md5(coalesce(public.job_phone_digits(j.employer_phone), '')) = c.phone_md5)
      or (c.url_md5 is not null and md5(coalesce(j.source_url, '')) = c.url_md5))
select '::notice::[공고 ' || tag || '] #' || id || ' active=' || active || ' hidden=' || admin_hidden || ' dup=' || coalesce(duplicate_status, '-')
       || ' 출처 ' || coalesce(source, '?') || '/' || coalesce(origin, '?') || ' 등록 ' || left(created_at::text, 10) || ' 직업 ' || coalesce(occupation_code, '-')
       || ' | ' || left(coalesce(title, ''), 60) || ' | ' || left(coalesce(company, ''), 40)
       || ' | 같은 회사 ' || same_company || ' 같은 전화 ' || same_phone || ' 같은 원본 글 ' || same_source || ' 같은 근무지 ' || same_place
  from m order by tag, id;
with c(tag, name_like, phone_md5) as (values ('c1', '%lf logistics%', '920e91916c04ebc127977290f66b281f'), ('c2', '%seojin%', null))
select '::notice::[보류함 ' || c.tag || '] ' || r.kind || ' 상태 ' || coalesce(r.meta->>'status', '?') || ' 사유 ' || coalesce(nullif(r.meta->>'reason', ''), '-')
       || ' 보관 ' || coalesce(left(r.meta->>'held_at', 10), '?') || ' 출처 ' || coalesce(r.payload->>'source', '?')
       || ' | ' || left(coalesce(r.payload->>'title', ''), 60) || ' | ' || left(coalesce(r.payload->>'company', ''), 40)
  from c join public.research_artifacts r
    on lower(coalesce(r.payload->>'company', '')) like c.name_like
    or (c.phone_md5 is not null and md5(coalesce(public.job_phone_digits(r.payload->>'employer_phone'), '')) = c.phone_md5)
 order by c.tag, r.kind, r.name;
select '::notice::[요약] 후보 c1 공고 일치 ' || count(*) filter (where tag = 'c1') || '건 · c2 공고 일치 ' || count(*) filter (where tag = 'c2') || '건 · 출처 site17(CareerLink) 기존 공고 '
       || (select count(*) from public.local_jobs where source = 'site17') || '건'
  from (select 'c1' as tag from public.local_jobs j where lower(coalesce(j.company, '')) like '%lf logistics%'
           or md5(coalesce(public.job_phone_digits(j.employer_phone), '')) = '920e91916c04ebc127977290f66b281f'
           or md5(coalesce(j.source_url, '')) = 'fbbf34985ad01d66cfe9ca180426bc45'
        union all select 'c2' from public.local_jobs j where lower(coalesce(j.company, '')) like '%seojin%') t;
