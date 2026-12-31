-- 2026-12-31 포스터 줄 넣기 결과 확인(#9682·#9503 빠진 줄의 원인, 포스터 판독이 중간에 끊긴 공고 수) — 읽기 전용, 데이터 변경 없음.
-- 개인정보: 전화·이메일은 가린다. 포스터 글자는 두 공고만 찍는다.
set transaction read only;
\pset tuples_only on
\pset format unaligned
select '포스터 글자 ' || j.id || ' · ' || regexp_replace(regexp_replace(coalesce(j.ocr_text, '-'), '[^[:space:]]+@[^[:space:]]+', '(메일)', 'g'), '[0-9][0-9 .-]{7,}', '(숫자)', 'g')
  from public.local_jobs j where j.id in (9682, 9503) order by j.id;
select '고른 줄 ' || j.id || ' · ' || regexp_replace(regexp_replace(coalesce(j.ocr_check->'detail_fill'->>'poster', '-'), '[^[:space:]"]+@[^[:space:]"]+', '(메일)', 'g'), '[0-9][0-9 .-]{7,}', '(숫자)', 'g')
  from public.local_jobs j where j.id in (9682, 9503) order by j.id;
select '뺀 줄 ' || j.id || ' · ' || (d->>'reason') || ' · ' || regexp_replace(regexp_replace(coalesce(d->>'line', ''), '[^[:space:]]+@[^[:space:]]+', '(메일)', 'g'), '[0-9][0-9 .-]{7,}', '(숫자)', 'g')
  from public.local_jobs j, jsonb_array_elements(case when jsonb_typeof(j.ocr_check->'detail_fill'->'dropped') = 'array' then j.ocr_check->'detail_fill'->'dropped' else '[]'::jsonb end) d
 where j.id in (9682) order by j.id;
select '긴 판독 ' || j.id || ' · 공개 ' || j.active || ' · 글자 ' || length(j.ocr_text) || ' · 끝 ' || regexp_replace(right(regexp_replace(j.ocr_text, '[[:space:]]+', ' ', 'g'), 40), '[0-9]{4,}', '(숫자)', 'g')
  from public.local_jobs j where j.ocr_check->>'reader' = 'ai-v1' and length(j.ocr_text) > 1200 order by length(j.ocr_text) desc limit 60;
select '상태 · 포스터 있는 공고 ' || count(*) || ' · 줄 기록 있음 ' || count(*) filter (where j.ocr_check->'detail_fill'->'poster'->>'hash' is not null) || ' · 고른 줄 0 ' || count(*) filter (where j.ocr_check->'detail_fill'->'poster'->'lines' = '[]'::jsonb) || ' · 공개 ' || count(*) filter (where j.active)
  from public.local_jobs j where j.ocr_check->>'reader' = 'ai-v1' and coalesce(j.ocr_text, '') ~ '[^[:space:]]' and coalesce(j.source_text, '') ~ '[^[:space:]]';
