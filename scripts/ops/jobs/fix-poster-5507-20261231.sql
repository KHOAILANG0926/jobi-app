-- 공고 5507: 파트타임·정규직 시간표가 아침~밤 전부인데 "Ca đêm"(야간조)으로 표시됨 → 교대 칸 비움(시간 칸은 그대로) (포스터 대조 2026-12-31, 대표 "고치기 준비").
select public.ingest_job($ingest${"job_id": 5507, "update_fields": ["shift_type"], "shift_type": null, "channel": "sql_file", "source_text": "[정정 기록, 원문 아님] 공고 5507: 파트타임·정규직 시간표가 아침~밤 전부인데 \"Ca đêm\"(야간조)으로 표시됨 → 교대 칸 비움(시간 칸은 그대로). 공고 원문은 고치지 않음."}$ingest$::jsonb) as job_id \gset
select id, shift_type, active, admin_hidden, occupation_code, category, publish_gate_reason from public.local_jobs where id = :job_id;
