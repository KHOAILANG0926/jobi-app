-- 공고 8876: 생산직·QC는 주간, 남자 1명만 2교대인데 전체가 2교대로 표시됨 → 교대 칸 비움(자세한 줄은 상세요강에 있음) (포스터 대조 2026-12-31, 대표 "고치기 준비").
select public.ingest_job($ingest${"job_id": 8876, "update_fields": ["shift_type", "rotating_shifts"], "shift_type": null, "rotating_shifts": null, "channel": "sql_file", "source_text": "[정정 기록, 원문 아님] 공고 8876: 생산직·QC는 주간, 남자 1명만 2교대인데 전체가 2교대로 표시됨 → 교대 칸 비움(자세한 줄은 상세요강에 있음). 공고 원문은 고치지 않음."}$ingest$::jsonb) as job_id \gset
select id, shift_type, rotating_shifts, active, admin_hidden, occupation_code, category, publish_gate_reason from public.local_jobs where id = :job_id;
