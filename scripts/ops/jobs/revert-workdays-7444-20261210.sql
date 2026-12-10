-- 근무일 AI(read-workdays-ai, PR #1487)가 급여·우대 줄을 근무일로 잘못 넣은 값을 비운다(Lee 승인 뒤 ops-run-sql 수동 실행).
-- 입구 ingest_job의 기존 공고 고치기(job_id + update_fields ["work_days"])로만 — 다른 칸·공개 판정 그대로.
select public.ingest_job($ingest${"job_id": 7444, "update_fields": ["work_days"], "work_days": null, "channel": "sql_file", "source_text": "근무일 원복: 2026-12-10 근무일 AI 판독이 급여·우대 조건 줄을 근무일로 잘못 넣은 값을 비움(공고 7444)"}$ingest$::jsonb) as job_id \gset
select id, work_days, active, admin_hidden from public.local_jobs where id = :job_id;
