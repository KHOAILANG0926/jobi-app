-- 읽기 전용: 대표 제공 글로 오늘 등록한 공고의 공개 상태와 막힌 사유(대표 2026-12-28 "캡처해서 올린 거는 바로바로 올려"). 데이터 변경 없음.
-- 개인정보: 회사 이름·원문·주소·연락처·글 주소는 찍지 않는다. 제목과 검사 설명의 긴 숫자·메일은 가린다.
set transaction read only;
\pset tuples_only on
\pset format unaligned
select 'DUP ' || jsonb_build_object('id', j.id, 'active', j.active, 'hidden', j.admin_hidden, 'st', j.duplicate_status, 'why', j.duplicate_reason, 'of', j.duplicate_of, 'of_active', o.active, 'of_dup', o.duplicate_status, 'of_day', left(o.created_at::text, 10),
  'co_same', j.company_id = o.company_id, 'br_same', j.company_branch_id = o.company_branch_id, 'no_name', coalesce(btrim(j.company), '') = '',
  'posted', j.source_posted_on, 'of_posted', o.source_posted_on, 'text_same', md5(coalesce(j.source_text, '')) = md5(coalesce(o.source_text, '')),
  'roles', (select string_agg(r->>'code', ',') from jsonb_array_elements(coalesce(j.occupation_roles, '[]'::jsonb)) r), 'of_roles', (select string_agg(r->>'code', ',') from jsonb_array_elements(coalesce(o.occupation_roles, '[]'::jsonb)) r),
  'm', (select round(min(dedupe_private.meters(a.lat, a.lng, b.lat, b.lng))::numeric) from dedupe_private.precise_points(j.id) a, dedupe_private.precise_points(o.id) b),
  'title', left(regexp_replace(j.title, '([0-9][ .-]?){8,}', '#', 'g'), 70), 'of_title', left(regexp_replace(o.title, '([0-9][ .-]?){8,}', '#', 'g'), 70))::text
from public.local_jobs j left join public.local_jobs o on o.id = j.duplicate_of
where j.origin = 'crawler' and j.id between 8914 and 9040 and j.source like '대표 제공%' and j.duplicate_status is not null order by j.id;
select 'BLOCK ' || j.id || ' 숨김 ' || coalesce(j.admin_hidden, false) || ' 마감 ' || coalesce(j.application_deadline::text, '-') || ' 게이트 ' || coalesce(j.publish_gate_reason::text, '-') || ' 코드 ' || coalesce(j.occupation_code::text, '없음') || ' 포스터 ' || coalesce(j.ocr_check->>'status', '-') || ' | ' || coalesce((select string_agg((i->>'key') || ' = ' || left(regexp_replace(regexp_replace(coalesce(i->>'note', i->>'detail', i->>'reason', ''), '[^[:space:]]+@[^[:space:]]+', '(메일)', 'g'), '([0-9][ .-]?){8,}', '#', 'g'), 200), ' / ') from jsonb_array_elements(coalesce(j.ocr_check->'inspect'->'items', '[]'::jsonb)) i where coalesce((i->>'ok')::boolean, true) = false and i->>'key' not in ('required_fields', 'public', 'photo', 'card')), '검사 기록 없음')
from public.local_jobs j where j.origin = 'crawler' and j.id between 8914 and 9040 and j.source like '대표 제공%' and j.active = false and j.duplicate_status is distinct from 'suspect' and j.duplicate_status is distinct from 'duplicate' order by j.id;
select 'STATE ' || j.id || ' 공개 ' || j.active || ' 핀 ' || (select count(*) from dedupe_private.precise_points(j.id)) from public.local_jobs j where j.origin = 'crawler' and j.id between 8914 and 9040 and j.source like '대표 제공%' order by j.id;
select 'HOLD ' || coalesce(meta->>'status', '?') || ' ' || coalesce(nullif(meta->>'reason', ''), '-') || ' 확인 ' || coalesce(meta->>'attempts', '0') || ' 다음 ' || coalesce(left(meta->>'next_at', 16), '-') || ' | ' || left(regexp_replace(coalesce(nullif(payload->>'company', ''), payload->>'title', '-'), '([0-9][ .-]?){8,}', '#', 'g'), 40)
from public.research_artifacts where kind = 'location-hold' and payload->>'source' like '대표 제공%' and meta->>'held_at' >= '2026-12-28T10' order by meta->>'held_at';
select 'QUOTA ' || l.api || ' ' || coalesce(c.calls, 0) || '/' || l.monthly_limit from public.external_api_limits l left join public.external_api_calls c on c.api = l.api and c.month = date_trunc('month', now() at time zone 'Asia/Ho_Chi_Minh')::date where l.api like 'google%' order by l.api;
