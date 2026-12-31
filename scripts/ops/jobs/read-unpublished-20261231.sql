-- 2026-12-31 비공개로 남은 공고의 원인 확인(12-30 20:40 베트남 시각 이후 등록분) — 읽기 전용, 데이터 변경 없음.
-- 개인정보: 원문·전화·담당자는 찍지 않는다. 항목 설명의 6자리 이상 숫자는 가린다.
set transaction read only;
\pset tuples_only on
\pset format unaligned
select '공고 ' || j.id || ' · 공개 ' || j.active || ' · 게이트 ' || coalesce(public.job_publish_gate_reason(j), '-') || ' · 중복 ' || coalesce(to_jsonb(j)->>'duplicate_status', '-') || ' ' || coalesce(to_jsonb(j)->>'duplicate_reason', '-') || ' of ' || coalesce(to_jsonb(j)->>'duplicate_of', '-') || ' · 정책 ' || coalesce(to_jsonb(j)->>'policy_decision', '-') || ' · 검사보류 ' || coalesce(j.ocr_check->>'inspect_hold', '-') || ' · 글자보류 ' || coalesce(j.ocr_check->>'ocr_hold', '-') || ' · 검사통과 ' || coalesce(j.ocr_check->'inspect'->>'publishable', '-') || ' · 검사시각 ' || coalesce(j.ocr_check->'inspect'->>'at', '-')
  from public.local_jobs j where j.created_at > timestamptz '2026-12-30 13:40:00+00' and not j.active order by j.id;
select '검사 ' || j.id || ' · ' || left(regexp_replace(i::text, '[0-9][0-9 .-]{5,}', '(숫자)', 'g'), 420)
  from public.local_jobs j, jsonb_array_elements(case when jsonb_typeof(j.ocr_check->'inspect'->'items') = 'array' then j.ocr_check->'inspect'->'items' else '[]'::jsonb end) i
 where j.created_at > timestamptz '2026-12-30 13:40:00+00' and not j.active and coalesce(i->>'ok', i->>'status', '') not in ('true', 'pass', 'ok') order by j.id;
select '짝 ' || j.id || ' [' || left(regexp_replace(coalesce(j.title, '-'), '[0-9][0-9 .-]{5,}', '(숫자)', 'g'), 80) || '] ↔ ' || o.id || ' [' || left(regexp_replace(coalesce(o.title, '-'), '[0-9][0-9 .-]{5,}', '(숫자)', 'g'), 80) || '] · 기존 공개 ' || o.active || ' · 게시일 ' || coalesce(j.source_posted_on::text, '-') || '/' || coalesce(o.source_posted_on::text, '-')
  from public.local_jobs j join public.local_jobs o on o.id::text = to_jsonb(j)->>'duplicate_of'
 where j.created_at > timestamptz '2026-12-30 13:40:00+00' and not j.active order by j.id;
