-- 읽기 전용: 여러 직무를 뽑는 글에서 보너스·수당 줄이 어느 직무 제목 아래에 있는지(대표 2026-12-28 "짧게 바꾸기" — 근무조건 수당 칸). 데이터 변경 없음.
-- 개인정보: 직무 제목 줄과 금액이 든 보너스·수당 줄만 찍는다. 회사 이름·주소·연락처 줄은 찍지 않고 긴 숫자는 가린다.
set transaction read only;
\pset tuples_only on
\pset format unaligned
with j as (select id, salary, salary_note, source_text, source_url from public.local_jobs where active and origin = 'crawler' and coalesce(source_text, '') <> ''),
l as (select j.id, x.n, btrim(x.t) as t from j, regexp_split_to_table(j.source_text, E'\r?\n') with ordinality as x(t, n)),
k as (select id, n, t,
  (t ~ '^[^[:alnum:]]*[0-9]{1,2}[.)]' or (t = upper(t) and t ~ '[[:alpha:]]{3}')) and length(t) between 6 and 80 as head,
  lower(t) ~ '(thưởng|phụ cấp|trợ cấp|khích lệ)' and t ~ '[0-9]{3}|[0-9] ?(tr|k)' as bonus
  from l where lower(t) !~ '(công ty|cty|tnhh|địa chỉ|liên hệ|zalo|sđt|hotline|http|@)'),
many as (select id from k where bonus group by id having count(*) >= 2)
select 'LINE ' || k.id || ' ' || k.n || case when k.bonus then ' B ' else ' H ' end || left(regexp_replace(k.t, '([0-9][ .-]?){9,}', '#', 'g'), 150)
from k where (k.bonus or k.head) and (k.id in (8917, 8492)
  or k.id in (select id from many where id in (select id from k where head group by id having count(*) >= 2) order by id desc limit 25))
order by k.id desc, k.n;
select 'COL ' || id || ' 급여 ' || coalesce(salary, '-') || ' | 메모 ' || coalesce(left(regexp_replace(salary_note, '([0-9][ .-]?){9,}', '#', 'g'), 200), '-') from public.local_jobs where id in (8917, 8492);
select 'SUM 공개 수집 공고 ' || count(*) || ' · 보너스·수당 금액 줄 2개 이상 ' || count(*) filter (where (select count(*) from regexp_split_to_table(source_text, E'\r?\n') t where lower(t) ~ '(thưởng|phụ cấp|trợ cấp|khích lệ)' and t ~ '[0-9]{3}|[0-9] ?(tr|k)') >= 2)
  || ' · 급여 메모 있음 ' || count(*) filter (where coalesce(btrim(salary_note), '') <> '') from public.local_jobs where active and origin = 'crawler';
