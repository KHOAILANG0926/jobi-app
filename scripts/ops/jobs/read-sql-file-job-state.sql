-- 수동 등록(ops-insert-job, 입구 경로 sql_file)으로 들어온 공고가 저장 뒤 왜 공개되지 않는지 확인 — 읽기 전용(대표 2026-12-12 "일단 두개 등록", ANTA 두 지점이 등록 뒤 비공개·핀 없음).
-- 실행 기록(job-ocr-check)에는 '문제 N개'만 남고 항목이 없어, 공고 칸·검사 기록·위치 원본·위치 찾기 상태를 한 번에 본다.
-- 읽기 전용(데이터 변경 없음). 실행: ops-run-sql.yml(병합 즉시 자동 + master, Lee 계정 수동, name=read-sql-file-job-state). run-sql-plan이 읽기 전용 트랜잭션을 건다.
-- 대상: 최근 48시간에 sql_file 경로로 받은 원문이 가리키는 공고 — 공고 번호·날짜를 고정하지 않는다.
-- 개인정보: 원문 글·설명·전화·Zalo·원본 주소·사진 주소는 찍지 않는다. 남은 글자 안의 전화 모양·8자리 이상 숫자·메일·주소는 가린다.
set transaction read only;
\pset tuples_only on
\pset format unaligned
select '받은 원문 ' || r.id || ' · ' || r.received_at || ' · 공고 ' || coalesce(r.job_id::text, '없음') || ' · 출처 칸 ' || left(coalesce(r.source, '없음'), 60)
       || ' · 지점 ' || left(coalesce(r.submitted->>'branch_location', '-'), 70)
       || ' · 단계 ' || coalesce((select string_agg(l.step || '=' || l.outcome, ', ' order by l.at, l.step) from public.job_ingest_log l where l.raw_id = r.id), '없음')
  from public.job_ingest_raw r
 where r.channel = 'sql_file' and r.received_at >= now() - interval '48 hours'
 order by r.id;
select '공고 칸 #' || j.id || ' '
       || left(regexp_replace(regexp_replace(regexp_replace(regexp_replace((jsonb_strip_nulls(to_jsonb(j)) - 'source_text' - 'description' - 'source_url' - 'employer_phone' - 'contact_zalo' - 'zalo' - 'images' - 'image_url' - 'ocr_text' - 'ocr_check' - 'detail_fill')::text,
              '([+]?84|0)[0-9]([ .-]?[0-9]){7,9}', '(번호)', 'g'), '[0-9]{8,}', '(숫자)', 'g'), '[^ ]+@[^ ]+', '(메일)', 'g'), 'https?://[^ ]+', '(주소)', 'g'), 2600)
       || ' · 원문 ' || length(coalesce(to_jsonb(j)->>'source_text', '')) || '자 · 설명 ' || length(coalesce(to_jsonb(j)->>'description', '')) || '자'
  from public.local_jobs j
 where j.id in (select r.job_id from public.job_ingest_raw r where r.channel = 'sql_file' and r.received_at >= now() - interval '48 hours')
 order by j.id;
select '검사 기록 #' || j.id || ' '
       || left(regexp_replace(regexp_replace(coalesce(to_jsonb(j)->>'ocr_check', '없음'), '([+]?84|0)[0-9]([ .-]?[0-9]){7,9}', '(번호)', 'g'), 'https?://[^ ]+', '(주소)', 'g'), 3500)
  from public.local_jobs j
 where j.id in (select r.job_id from public.job_ingest_raw r where r.channel = 'sql_file' and r.received_at >= now() - interval '48 hours')
 order by j.id;
select '위치 원본 #' || w.job_id || ' '
       || left(regexp_replace(regexp_replace(jsonb_strip_nulls(to_jsonb(w))::text, '([+]?84|0)[0-9]([ .-]?[0-9]){7,9}', '(번호)', 'g'), 'https?://[^ ]+', '(주소)', 'g'), 1600)
  from public.job_work_locations w
 where w.job_id in (select r.job_id from public.job_ingest_raw r where r.channel = 'sql_file' and r.received_at >= now() - interval '48 hours')
 order by w.job_id;
select '위치 찾기 #' || m.job_id || ': state ' || coalesce(m.state, '없음') || ' · calls ' || coalesce(m.calls::text, '없음') || ' · failures ' || coalesce(m.failures::text, '없음')
       || ' · updated ' || coalesce(m.updated_at::text, '없음') || ' · result ' || coalesce(left(regexp_replace(m.result::text, '([+]?84|0)[0-9]([ .-]?[0-9]){7,9}', '(번호)', 'g'), 1400), '없음')
  from public.map_r1_location_jobs m
 where m.job_id in (select r.job_id from public.job_ingest_raw r where r.channel = 'sql_file' and r.received_at >= now() - interval '48 hours')
 order by m.job_id;
