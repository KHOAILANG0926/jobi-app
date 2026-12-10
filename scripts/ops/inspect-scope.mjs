// 공고 검사표(job-inspect.mjs)의 '정리된 공고' 조건(SQL, 별칭 j). 정리된 공고 = 검사 기록의 규칙 버전·내용 지문이 지금과 같고, 통과(ok)·공개 중이며 검사·OCR 보류가 아님.
// 새 공고 실행은 정리 안 된 공고만 다시 검사한다(2026-12-09 구조 정상화). version은 job-inspect.mjs의 VERSION(16진수 접두 + 해시) 고정 글자.
export const settledSql = (version) => `((j.ocr_check->'inspect'->>'version') = '${String(version).replace(/[^a-z0-9:-]/g, '')}'
  and (j.ocr_check->'inspect'->>'content_hash') = public.job_inspect_content_hash(j)
  and coalesce((j.ocr_check->'inspect'->>'ok')::boolean, false) and coalesce(j.active, false)
  and coalesce(j.ocr_check->>'inspect_hold', '') <> 'true' and coalesce(j.ocr_check->>'ocr_hold', '') <> 'true')`
