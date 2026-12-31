-- 공고 5505: 포스터에 야간수당만 있고 근무 교대는 없는데 "Ca đêm"(야간조)으로 표시됨 → 교대 칸 비움 (포스터 대조 2026-12-31, 대표 "고치기 준비").
select public.ingest_job($ingest${"job_id": 5505, "update_fields": ["shift_type"], "shift_type": null, "channel": "sql_file", "source_text": "[정정 기록, 원문 아님] 공고 5505: 포스터에 야간수당만 있고 근무 교대는 없는데 \"Ca đêm\"(야간조)으로 표시됨 → 교대 칸 비움. 공고 원문은 고치지 않음."}$ingest$::jsonb) as job_id \gset
select id, shift_type, active, admin_hidden, occupation_code, category, publish_gate_reason from public.local_jobs where id = :job_id;
