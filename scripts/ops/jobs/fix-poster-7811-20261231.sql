-- 공고 7811: 급여를 포스터의 17-20 triệu/tháng로(글에는 "Lên đến 20 triệu"만) (포스터 대조 2026-12-31, 대표 "고치기 준비").
-- 허용 변화: active, publish_gate_reason
-- 내용이 바뀌면 DB가 재검사 전까지 잠시 비공개로 두고, 검사표를 통과하면 자동으로 다시 공개한다.
select public.ingest_job($ingest${"job_id": 7811, "update_fields": ["salary", "salary_min", "salary_max"], "salary": "17 - 20 triệu/tháng", "salary_min": 17000000, "salary_max": 20000000, "channel": "sql_file", "source_text": "[정정 기록, 원문 아님] 공고 7811: 급여를 포스터의 17-20 triệu/tháng로(글에는 \"Lên đến 20 triệu\"만). 공고 원문은 고치지 않음."}$ingest$::jsonb) as job_id \gset
select id, salary, salary_min, salary_max, active, admin_hidden, occupation_code, category, publish_gate_reason from public.local_jobs where id = :job_id;
