-- 공고 핀을 실제로 어느 지도가 찾았는지 확인 — 읽기 전용. 주소·연락처·원문은 찍지 않는다. 데이터 변경 없음.
set transaction read only;
\pset tuples_only on
\pset format unaligned
select '핀 #' || w.job_id || ' 종류 ' || coalesce(w.point_kind::text, '-') || ' 권한 ' || coalesce(w.point_authority::text, '-') || ' 출처 ' || coalesce(left(w.point_evidence->>'source', 80), '-') || ' 확인 ' || coalesce(w.point_evidence->>'checkedAt', '-') || ' 단계 ' || coalesce((select string_agg(distinct m[1], ' ') from regexp_matches(w.point_evidence::text, '((?:google|vietmap|goong|park|memory|place_ai|site_memory):[a-z0-9_]+)', 'g') m), '-') from public.job_work_locations w where w.job_id in (9097, 9098, 9099, 9101, 9110, 9117, 9118, 9120, 9122) order by w.job_id;
