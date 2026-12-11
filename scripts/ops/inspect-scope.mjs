// 공고 검사표(job-inspect.mjs)의 '정리된 공고' 조건(SQL, 별칭 j). 새 공고 실행은 정리 안 된 공고만 다시 검사한다(2026-12-09 구조 정상화).
// 정리된 공고 = 검사 기록의 규칙 버전·내용 지문이 지금과 같고, 다시 기록해도 공개 판정이 바뀌지 않는 공고(job-inspect.mjs의 건너뛰기 조건과 같은 기준):
//  ① 공개 중: 검사 통과(ok) 여부와 무관하다 — publishDecision은 공개 중 공고를 내리지 않는다(문제는 검사표 기록·알림으로만). 단 검사·OCR 보류 표지가 남아 있으면 지워야 하므로 정리 안 됨.
//  ② 관리자 숨김: 계속 비공개.
//  그 밖의 비공개 공고(검사 보류 포함)는 정리 안 됨 — 내용 지문이 같아도 위치·화면 대조·로고 같은 내용 밖 조건이 바뀌면 통과·공개로 바뀔 수 있어 매 실행 판정만 다시 계산한다.
//  결과·공개 상태가 지난번과 같으면 canSkipRecord가 다시 기록하지 않는다(2026-12-10: 보류 공고 7건을 매 실행 다시 기록하던 `!job.hold` 조건 제거).
// version은 job-inspect.mjs의 VERSION(16진수 접두 + 해시) 고정 글자.
export const settledSql = (version) => `((j.ocr_check->'inspect'->>'version') = '${String(version).replace(/[^a-z0-9:-]/g, '')}'
  and (j.ocr_check->'inspect'->>'content_hash') = public.job_inspect_content_hash(j)
  and not (coalesce(j.ocr_check->'inspect'->>'screen_after', '') = 'true' and coalesce(j.ocr_check->'screen_audit'->>'checked_at', '') > coalesce(j.ocr_check->'inspect'->>'checked_at', ''))
  and (case when coalesce(j.active, false)
         then coalesce(j.ocr_check->>'inspect_hold', '') <> 'true' and coalesce(j.ocr_check->>'ocr_hold', '') <> 'true'
         else coalesce(j.admin_hidden, false)
              and coalesce(j.ocr_check->>'inspect_hold', '') <> 'true' and coalesce(j.ocr_check->>'ocr_hold', '') <> 'true' end))`

// 건너뛰기(같은 결과·같은 내용·공개 상태 그대로) 판정 — 위 SQL과 같은 기준. 보류 표지는 공개 중이거나 관리자가 숨긴 공고에서 지워야 하므로 그 경우만 다시 기록하고, 그 밖의 보류 공고(비공개)는 건너뛴다.
export const canSkipRecord = ({ prevHash, hash, prevContent, content, decidedActive, active, hold, adminHidden }) =>
  prevHash === hash && prevContent === content && decidedActive === !!active && !((active || adminHidden) && hold)
