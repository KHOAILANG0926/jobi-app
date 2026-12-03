-- 읽기 전용(Lee 2026-12-04, 브랜드 채용관 확대 #1384): 공개 중인 공고의 회사 이름·제목 목록 — 브랜드 별칭이 실제 공고 글에 이중으로 맞는지(`brand-candidates.mjs --companies`) 확인하는 충돌 표의 입력.
-- 화면의 브랜드 매칭(jobMatchesBrand)은 회사 이름과 제목을 부분 일치로 보므로 둘 다 뽑는다. 데이터 변경 없음. 결과는 로그에 'BRANDTXT|글자' 줄로 찍힌다.
set transaction read only;
\pset tuples_only on
\pset format unaligned
select 'BRANDTXT|' || replace(t, chr(10), ' ')
  from (select distinct company as t from public.local_jobs where active and not admin_hidden and coalesce(company, '') <> ''
        union
        select distinct title as t from public.local_jobs where active and not admin_hidden and coalesce(title, '') <> '') x
 order by 1;
