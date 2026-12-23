import { brandLogoFor } from './brandLogo'
import { NEUTRAL_PHOTO } from './cardPhoto'
import { cardCompanyParts } from './cardText'
import { jobSubPhotoUrl } from './companyLogo'
import { cardSalary } from './mainJobCards'
import type { BrandDefinition } from '../data/brandDirectory'
import type { Job } from '../types/job'

const ROW = 4

/** PC 메인 상단 칸(대표 2026-12-22, 사람인 유료 공고 참고): 관리자가 유료로 지정한 공고를 최근 지정 순으로 먼저 놓고,
 *  4칸 한 줄이 차지 않으면 로고·사진이 있는 다른 회사 공고로 채운다. paidIds = 최근 지정 순 공고 번호(job_premium). */
export function pickPremiumJobs(jobs: Job[], paidIds: readonly string[], brands: BrandDefinition[]): Job[] {
  const byId = new Map(jobs.map(job => [job.id, job]))
  const paid = [...new Set(paidIds)].flatMap(id => byId.get(id) ?? [])
  const size = Math.max(1, Math.ceil(paid.length / ROW)) * ROW
  const companyKey = (job: Job) => cardCompanyParts(job.company, '').name.toLowerCase()
  const seen = new Set(paid.map(companyKey))
  const score = (job: Job) => {
    const logo = brandLogoFor(job, brands)
    return (logo ? logo.startsWith('/') ? 4 : 2 : 0) + (jobSubPhotoUrl(job, brands, logo) !== NEUTRAL_PHOTO ? 5 : 0)
  }
  const fill = paid.length === size ? [] : jobs.filter(job => cardSalary(job))
    .map(job => ({ job, score: score(job) }))
    .sort((a, b) => b.score - a.score || b.job.postedAt.localeCompare(a.job.postedAt))
    .filter(({ job }) => { const key = companyKey(job); return !seen.has(key) && !!seen.add(key) })
    .slice(0, size - paid.length).map(({ job }) => job)
  return [...paid, ...fill]
}
