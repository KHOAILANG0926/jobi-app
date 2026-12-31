-- 공고 9503: 제목이 "Tuyển dụng"뿐 → 직무 이름 3개, 급여는 직무마다 달라 직무별 안내로 (포스터 대조 2026-12-31, 대표 "고치기 준비").
-- 허용 변화: active, publish_gate_reason, policy_decision
-- policy_decision = 제목·급여가 바뀌면 DB가 다시 적는 수집 정책 판정 기록(직접 쓰지 않음).
-- 내용이 바뀌면 DB가 재검사 전까지 잠시 비공개로 두고, 검사표를 통과하면 자동으로 다시 공개한다.
select public.ingest_job($ingest${"job_id": 9503, "update_fields": ["title", "salary"], "title": "Trưởng nhóm hành chính nhân sự, Trợ lý kế toán, Trợ lý kỹ thuật", "salary": "Theo vị trí — xem chi tiết", "channel": "sql_file", "source_text": "[정정 기록, 원문 아님] 공고 9503: 제목이 \"Tuyển dụng\"뿐 → 직무 이름 3개, 급여는 직무마다 달라 직무별 안내로. 공고 원문은 고치지 않음."}$ingest$::jsonb) as job_id \gset
select id, title, salary, active, admin_hidden, occupation_code, category, publish_gate_reason from public.local_jobs where id = :job_id;
