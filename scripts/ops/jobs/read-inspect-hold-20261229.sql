-- 대표 제공 글로 등록됐으나 공개되지 못한 공고 #9061~#9063이 막힌 검사 항목 확인 — 읽기 전용.
-- 개인정보: 원문·연락처·주소는 찍지 않는다. 검사 설명의 긴 숫자와 메일은 가린다. 데이터 변경 없음.
set transaction read only;
\pset tuples_only on
\pset format unaligned
select '공고 ' || j.id || ' 공개 ' || j.active || ' 숨김 ' || j.admin_hidden || ' 게이트 ' || coalesce(j.publish_gate_reason::text, '-') || ' 중복 ' || coalesce(j.duplicate_status::text, '-') || ' 코드 ' || coalesce(j.occupation_code::text, '없음') || ' 포스터 대조 ' || coalesce(j.ocr_check->>'status', '-') || ' | 막은 항목: ' || coalesce((select string_agg((i->>'key') || '[' || coalesce(i->>'reviewOnly', 'false') || '] ' || coalesce(i->>'label', '') || ' = ' || left(regexp_replace(regexp_replace(coalesce(i->>'note', i->>'detail', i->>'reason', ''), '[^[:space:]]+@[^[:space:]]+', '(메일)', 'g'), '([0-9][ .-]?){8,}', '#', 'g'), 220), ' / ') from jsonb_array_elements(coalesce(j.ocr_check->'inspect'->'items', '[]'::jsonb)) i where coalesce((i->>'ok')::boolean, true) = false), '없음') from public.local_jobs j where j.id between 9061 and 9063 order by j.id;
