import { jobSection, type AdminJobState } from './adminJobSection.ts'

const eq = (a: unknown, b: unknown, name: string) => { if (a !== b) throw new Error(`${name}: ${String(a)} ≠ ${String(b)}`) }
const job = (over: Partial<AdminJobState> = {}): AdminJobState => ({ id: 1, active: false, admin_hidden: false, application_deadline: null, ...over })
const DAY = '2026-12-26', dup = new Set([1])

eq(jobSection(job(), DAY), 'todo', '비공개 = 처리 필요')
eq(jobSection(job(), DAY, dup), 'closed', '결정이 끝난 중복 = 종료·숨김(대표 2026-12-26)')
eq(jobSection(job({ id: 2 }), DAY, dup), 'todo', '중복 의심(결정 전)은 처리 필요에 남는다')
eq(jobSection(job({ active: true }), DAY, dup), 'live', '공개 중인 공고는 운영 중')
eq(jobSection(job({ admin_hidden: true }), DAY), 'closed', '관리자 숨김')
eq(jobSection(job({ application_deadline: '2026-12-25' }), DAY), 'closed', '마감 지남')
eq(jobSection(job({ application_deadline: '2026-12-26' }), DAY), 'todo', '오늘 마감은 아직')
console.log('adminJobSection ok')
