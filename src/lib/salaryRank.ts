// '내 월급, 우리 동네 공고에서 몇 등?'(대표 2026-12-31) — 순수 함수. 월급은 필터와 같은 읽기(monthlySalaryAmount)로만 정한다.
import { jobMatchesRegion, type JobRegionId } from '../data/jobRegions.ts'
import { monthlySalaryAmount } from './homeMapFilters.ts'
import { jobSalaryInfo } from './salaryParse.ts'
import type { Job } from '../types/job'

export type WorkKind = 'factory' | 'service' | 'office'
export interface RankedJob { job: Job; from: number; to: number; kinds: WorkKind[] }

/** 'đến 15 triệu'처럼 최대만 적힌 금액은 받을 수 있는 금액이 아니라 비교에서 뺀다. */
const ONLY_UP_TO = /(?:^|:\s*|lương\s+|thu nhập\s+)(?:lên\s*(?:đến|tới)|đến|tới|up\s*to|tối đa)\s*\d/iu

/** 공식 직업분류 대분류로 나눈 하는 일: 7·8·9 = 생산·기술·단순, 5 = 판매·서비스, 1~4 = 관리·전문·사무. */
export function workKinds(job: Pick<Job, 'occupationCode' | 'roleCodes'>): WorkKind[] {
  const codes = job.roleCodes?.length ? job.roleCodes : [job.occupationCode]
  return [...new Set(codes.flatMap((c): WorkKind[] => !c ? [] : /^[6-9]/.test(c) ? ['factory'] : /^5/.test(c) ? ['service'] : /^[1-4]/.test(c) ? ['office'] : []))]
}

/** 그 지역(과 고른 하는 일)의 전체 공고 수 — 월급이 적힌 비교 대상이 그중 몇 건인지 화면에 같이 보인다(대표 2027-01-01). */
export const regionTotal = (jobs: Job[], region: JobRegionId, kind: WorkKind | 'all' = 'all') =>
  jobs.filter((j) => jobMatchesRegion(j.rawLocation ?? j.location, region, j.workLocations) && (kind === 'all' || workKinds(j).includes(kind))).length

/** 월급이 분명히 적힌 공고만. from = 시작 금액(범위면 낮은 쪽), to = 높은 쪽(모르면 from). */
export function salaryRows(jobs: Job[], region: JobRegionId): RankedJob[] {
  return jobs.flatMap((job) => {
    if (!jobMatchesRegion(job.rawLocation ?? job.location, region, job.workLocations)) return []
    if (ONLY_UP_TO.test(job.rawSalary ?? job.salary) || String(job.salaryNote ?? '').split('\n').some((l) => ONLY_UP_TO.test(l))) return []
    const from = monthlySalaryAmount(job)
    if (from === null || from < 1_000_000) return []
    const info = jobSalaryInfo({ ...job, salary: job.rawSalary ?? job.salary })
    return [{ job, from, to: info.period === 'month' && info.currency === 'VND' && info.range ? Math.max(from, info.range.max) : from, kinds: workKinds(job) }]
  })
}

/** 내 월급보다 시작 금액이 높은 공고(많이 주는 순)와 내 자리(공고들과 함께 줄 세웠을 때). */
export function rankSalary(rows: RankedJob[], pay: number, kind: WorkKind | 'all' = 'all') {
  const pool = kind === 'all' ? rows : rows.filter((r) => r.kinds.includes(kind))
  const higher = pool.filter((r) => r.from > pay).sort((a, b) => b.from - a.from || b.to - a.to)
  return { total: pool.length, position: higher.length + 1, higher }
}

/** '8' · '8,5' · '8tr5' 대신 숫자 칸 하나: 1.000 미만은 triệu, 그 이상은 đồng으로 읽는다. */
export function readPay(text: string): number | null {
  const t = text.trim()
  if (!/^\d[\d.,\s]*$/.test(t)) return null
  const n = /^\d{1,3}([.,\s]\d{3})+$/.test(t) ? Number(t.replace(/\D/g, '')) : Number(t.replace(',', '.'))
  const pay = n < 1000 ? n * 1_000_000 : n
  return Number.isFinite(pay) && pay >= 1_000_000 && pay <= 500_000_000 ? Math.round(pay) : null
}
