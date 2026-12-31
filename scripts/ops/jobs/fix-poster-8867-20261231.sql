-- 공고 8867: 급여 칸에 금액이 아닌 "100% lương thử việc"가 들어감 → 비움(그 줄은 상세요강에 있음) (포스터 대조 2026-12-31, 대표 "고치기 준비").
-- 허용 변화: active, publish_gate_reason
-- 내용이 바뀌면 DB가 재검사 전까지 잠시 비공개로 두고, 검사표를 통과하면 자동으로 다시 공개한다.
select public.ingest_job($ingest${"job_id": 8867, "update_fields": ["salary"], "salary": null, "channel": "sql_file", "source_text": "[정정 기록, 원문 아님] 공고 8867: 급여 칸에 금액이 아닌 \"100% lương thử việc\"가 들어감 → 비움(그 줄은 상세요강에 있음). 공고 원문은 고치지 않음."}$ingest$::jsonb) as job_id \gset
select id, salary, active, admin_hidden, occupation_code, category, publish_gate_reason from public.local_jobs where id = :job_id;
