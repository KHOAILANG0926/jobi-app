-- 공고 9384: 생산직에게만 적힌 "Thương lên đến 24.6"이 제목 직무의 급여처럼 보임 → 직무별 안내로(그 줄은 상세요강에 있음) (포스터 대조 2026-12-31, 대표 "고치기 준비").
-- 허용 변화: active, publish_gate_reason, policy_decision
-- policy_decision = 제목·급여가 바뀌면 DB가 다시 적는 수집 정책 판정 기록(직접 쓰지 않음).
-- 내용이 바뀌면 DB가 재검사 전까지 잠시 비공개로 두고, 검사표를 통과하면 자동으로 다시 공개한다.
select public.ingest_job($ingest${"job_id": 9384, "update_fields": ["salary"], "salary": "Theo vị trí — xem chi tiết", "channel": "sql_file", "source_text": "[정정 기록, 원문 아님] 공고 9384: 생산직에게만 적힌 \"Thương lên đến 24.6\"이 제목 직무의 급여처럼 보임 → 직무별 안내로(그 줄은 상세요강에 있음). 공고 원문은 고치지 않음."}$ingest$::jsonb) as job_id \gset
select id, salary, active, admin_hidden, occupation_code, category, publish_gate_reason from public.local_jobs where id = :job_id;
