-- 2026-12-10 대표 지시: 신규 공고 #7579의 등록 경로 확인(05:14:49 job:input 신호로 job-ocr-check 48478223085가 #7579를 처리).
-- 같은 시간대 GitHub 작업(크롤링·ops-insert-job)과 저장소 기록에는 #7579 등록이 없어 DB 원문 기록으로만 확인할 수 있다.
-- 읽기 전용(데이터 변경 없음). 실행: ops-run-sql.yml(master, Lee 계정 수동, name=read-job-7579-origin). 원문·연락처·원본 주소는 찍지 않는다.
set transaction read only;
\pset tuples_only on
\pset format unaligned
select '7579 공고: origin ' || coalesce(origin, '없음') || ' · source ' || coalesce(source, '없음') || ' · active ' || coalesce(active::text, '없음') || ' · admin_hidden ' || coalesce(admin_hidden::text, '없음') || ' · publish_gate_reason ' || coalesce(publish_gate_reason, '없음') || ' · created_at ' || created_at || ' · updated_at ' || updated_at from public.local_jobs where id = 7579;
select '7579 원문 기록: raw ' || r.id || ' · channel ' || r.channel || ' · source ' || coalesce(r.source, '없음') || ' · received_at ' || r.received_at || ' · 원본 주소 있음 ' || (r.source_url is not null) from public.job_ingest_raw r where r.job_id = 7579 order by r.id;
select '7579 입구 단계: raw ' || l.raw_id || ' · ' || l.step || ' · ' || l.outcome from public.job_ingest_log l where l.raw_id in (select id from public.job_ingest_raw where job_id = 7579) order by l.raw_id;
