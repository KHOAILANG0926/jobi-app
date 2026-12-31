-- 처음 사진 판독이 중간에 잘린 공고 두 건(포스터 재대조 2026-12-31)의 저장 상태 조회 — 읽기 전용. 다시 읽을 방법을 정하는 데만 쓴다.
-- 개인정보: 글자 수·있음/없음만 찍는다. 원문 글자·연락처·이름은 찍지 않는다.
set transaction read only;
select id, origin, active, length(source_text) as src_len, length(ocr_text) as ocr_len, jsonb_array_length(images) as imgs,
       ocr_check->>'reader' as reader, ocr_check->>'read_full' as read_full, ocr_check->>'status' as ocr_status,
       position('Kế toán trưởng' in ocr_text) > 0 or position('THU MUA' in ocr_text) > 0 as ocr_has_missing_role,
       position('Kế toán trưởng' in source_text) > 0 or position('THU MUA' in source_text) > 0 as src_has_missing_role,
       contact_name is not null as has_contact_name, position(coalesce(occupation_evidence, '') in source_text) > 0 as evidence_in_src, length(occupation_evidence) as evidence_len
  from public.local_jobs where id in (9503, 9592) order by id;
select count(*) as cut_readings, string_agg(id::text, ', ' order by id) as ids
  from public.local_jobs where active and ocr_check->>'reader' = 'ai-v1' and ocr_check->>'read_full' is null and length(ocr_text) >= 1800;
