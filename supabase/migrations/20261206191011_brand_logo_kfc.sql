-- 브랜드 로고 그림 기록(brand-logo.yml, Lee 2026-11-07): kfc ← 공식 그림 주소, 원본 지문.
do $m$
declare n integer;
begin
  update public.job_brands set logo_url = '/brand-logos/kfc.png', logo_source_url = 'https://static.kfcvietnam.com.vn/images/web/kfc-logo.svg', logo_sha256 = '0d1df897a9f3e57813e870883f3042a4de6e6d188a32f22706840f57777d1803'
   where slug = 'kfc' and domain is not null
     and lower(split_part(split_part('https://static.kfcvietnam.com.vn/images/web/kfc-logo.svg', '://', 2), '/', 1)) in (lower(domain), 'www.' || lower(domain));
  get diagnostics n = row_count;
  if n <> 1 then raise exception '브랜드 로고 그림: % 브랜드가 없거나 그림 주소가 공식 도메인이 아님', 'kfc'; end if;
end $m$;
