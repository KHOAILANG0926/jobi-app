-- 공고 9049: 제목이 인사말 → 직무 이름, 급여의 "Theo poster:" 글자 → 포스터 글자대로 (포스터 대조 2026-12-31, 대표 "고치기 준비").
-- 허용 변화: active, publish_gate_reason, policy_decision
-- policy_decision = 제목·급여가 바뀌면 DB가 다시 적는 수집 정책 판정 기록(직접 쓰지 않음).
-- 내용이 바뀌면 DB가 재검사 전까지 잠시 비공개로 두고, 검사표를 통과하면 자동으로 다시 공개한다.
select public.ingest_job($ingest${"job_id": 9049, "update_fields": ["title", "salary"], "title": "Nhân viên thời vụ Tết", "salary": "Lên đến 8 triệu đồng", "channel": "sql_file", "source_text": "[정정 기록, 원문 아님] 공고 9049: 제목이 인사말 → 직무 이름, 급여의 \"Theo poster:\" 글자 → 포스터 글자대로. 공고 원문은 고치지 않음."}$ingest$::jsonb) as job_id \gset
select id, title, salary, active, admin_hidden, occupation_code, category, publish_gate_reason from public.local_jobs where id = :job_id;
