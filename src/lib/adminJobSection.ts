// 관리자 공고 목록의 구역 판정(대표 2026-12-19). 결정이 끝난 중복은 더 처리할 것이 없어 종료·숨김이다(대표 2026-12-26) — 아직 고르지 않은 중복 의심은 처리 필요에 남는다.
export type AdminJobState = { id: number; active: boolean; admin_hidden: boolean; application_deadline: string | null }
export const NO_DUPLICATES: ReadonlySet<number> = new Set()

/** decidedDuplicates = 중복으로 결정된 공고 번호(관리자 서버가 준 목록 — 브라우저는 중복 칸을 직접 읽지 못한다). */
export function jobSection(job: AdminJobState, day: string, decidedDuplicates: ReadonlySet<number> = NO_DUPLICATES): 'todo' | 'live' | 'closed' {
  if (job.admin_hidden) return 'closed'
  if (job.active) return 'live'
  if (decidedDuplicates.has(job.id)) return 'closed'
  return job.application_deadline && job.application_deadline.slice(0, 10) < day ? 'closed' : 'todo'
}
