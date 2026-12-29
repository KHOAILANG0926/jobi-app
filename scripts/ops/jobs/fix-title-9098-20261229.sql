-- 공고 9098(대표 제공 글) 제목에 원문 첫 줄이 그대로 들어가 연락처 번호가 보이는 것을 고친다(전화번호 화면 비노출 규정). 제목 낱말은 모두 원문에 있는 것.
-- 입구 ingest_job의 기존 공고 고치기(job_id + update_fields ["title"])로만 — 다른 칸·공개 상태 그대로.
select public.ingest_job($ingest${"job_id": 9098, "update_fields": ["title"], "title": "Yuzhan tuyển thời vụ sản xuất vỏ hộp điện thoại", "channel": "sql_file", "source_text": "제목 고치기: 원문 첫 줄(연락처가 든 줄) 대신 원문에 적힌 회사·업무로(공고 9098)"}$ingest$::jsonb) as job_id \gset
select id, title, active from public.local_jobs where id = :job_id;
