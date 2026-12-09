-- 20261209100000_brand_apply_logo_default_on.sql 시험 DB 준비: 예전(기본 false) 상태 — 12-03 칸 추가까지 적용 + 꺼진 브랜드 하나.
\i supabase/tests/brand_apply_logo_to_jobs.setup.sql
\i supabase/migrations/20261203130000_brand_apply_logo_to_jobs.sql
insert into public.job_brands(name, slug, category, domain, initial, color) values ('시험 꺼진 브랜드', 'ci-apply-off', 'cafe', 'example.org', 'T', '#000');
do $t$ begin
  if (select apply_logo_to_jobs from public.job_brands where slug = 'ci-apply-off') then raise exception '준비: 꺼진 브랜드가 이미 true'; end if;
end $t$;
