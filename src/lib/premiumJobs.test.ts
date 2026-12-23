import { pickPremiumJobs } from './premiumJobs.ts'
import type { Job } from '../types/job'

function eq(got: unknown, want: unknown) { if (JSON.stringify(got) !== JSON.stringify(want)) throw new Error(`premiumJobs: ${JSON.stringify(got)} ≠ ${JSON.stringify(want)}`) }
const job = (n: number, extra: Partial<Job> = {}) => ({
  id: `sb-${n}`, title: `Nhân viên ${n}`, company: `Quán số ${String.fromCharCode(64 + n)}`, category: 'khac', salary: '8 - 10 triệu/tháng',
  location: 'Bắc Ninh', description: '', postedAt: `2026-12-${String(n).padStart(2, '0')}`, ...extra,
}) as Job
const jobs = Array.from({ length: 12 }, (_, i) => job(i + 1))
const ids = (list: Job[]) => list.map(j => j.id)

// 유료 지정이 없으면 최신 공고로 4칸
eq(ids(pickPremiumJobs(jobs, [], [])), ['sb-12', 'sb-11', 'sb-10', 'sb-9'])
// 유료 공고는 최근 지정 순으로 맨 앞, 나머지 칸만 채움
eq(ids(pickPremiumJobs(jobs, ['sb-2', 'sb-5'], [])), ['sb-2', 'sb-5', 'sb-12', 'sb-11'])
// 목록에 없는(마감·숨김·검색 밖) 유료 공고는 나오지 않음
eq(ids(pickPremiumJobs(jobs, ['sb-99', 'sb-3'], [])).slice(0, 2), ['sb-3', 'sb-12'])
// 4개를 넘으면 유료 공고를 자르지 않고 두 줄
const five = ids(pickPremiumJobs(jobs, ['sb-1', 'sb-2', 'sb-3', 'sb-4', 'sb-5'], []))
eq(five.length, 8)
eq(five.slice(0, 5), ['sb-1', 'sb-2', 'sb-3', 'sb-4', 'sb-5'])
// 급여를 못 읽는 유료 공고도 빠지지 않고, 채우는 칸에는 같은 회사·급여 없는 공고를 쓰지 않음
const mixed = [job(1, { salary: '' }), job(2, { salary: '' }), job(3), job(4, { company: 'Quán số C' })]
eq(ids(pickPremiumJobs(mixed, ['sb-1'], [])), ['sb-1', 'sb-4'])
console.log('premiumJobs: ok')
