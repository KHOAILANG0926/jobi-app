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
export function pickPremiumJobs(jobs: Job[], paidIds: readonly string[], brands: BrandDefinition[], { min = ROW, used = [], reserved = [] }: { min?: number; used?: Job[]; reserved?: readonly string[] } = {}): Job[] {
  const byId = new Map(jobs.map(job => [job.id, job]))
  const paid = [...new Set(paidIds)].flatMap(id => byId.get(id) ?? [])
  const size = Math.max(min, Math.ceil(paid.length / ROW) * ROW)
  const companyKey = (job: Job) => cardCompanyParts(job.company, '').name.toLowerCase()
  const seen = new Set([...paid, ...used].map(companyKey))
  const score = (job: Job) => {
    const logo = brandLogoFor(job, brands)
    return (logo ? logo.startsWith('/') ? 4 : 2 : 0) + (jobSubPhotoUrl(job, brands, logo) !== NEUTRAL_PHOTO ? 5 : 0)
  }
  const fill = paid.length === size ? [] : jobs.filter(job => cardSalary(job) && !reserved.includes(job.id))
    .map(job => ({ job, score: score(job) }))
    .sort((a, b) => b.score - a.score || b.job.postedAt.localeCompare(a.job.postedAt))
    .filter(({ job }) => { const key = companyKey(job); return !seen.has(key) && !!seen.add(key) })
    .slice(0, size - paid.length).map(({ job }) => job)
  return [...paid, ...fill]
}

const AD_ROW_MIN = 8
/** B·C등급 칸(대표 2026-12-24 "구성은 남겨야지"): 유료 지정이 없어도 칸을 숨기지 않고 A등급 칸과 같은 방식으로 일반 공고를 채운다.
 *  위 칸(shown)·서로의 칸에 나온 회사는 채우는 자리에 되풀이하지 않고, 유료 공고는 자기 등급 칸에만 나온다.
 *  listed = PC 지도 옆 목록이 처음 보여 주는 공고 번호 — 같은 카드 목록인 C 칸을 채울 때는 뺀다(한 화면에 같은 공고 카드 두 번 금지, test-jobcard-integrity). */
export function pickAdRows(jobs: Job[], ids: { B: readonly string[]; C: readonly string[] }, brands: BrandDefinition[], shown: Job[], listed: readonly string[] = []): { B: Job[]; C: Job[] } {
  const reserved = [...ids.B, ...ids.C]
  const B = pickPremiumJobs(jobs, ids.B, brands, { min: AD_ROW_MIN, used: shown, reserved })
  return { B, C: pickPremiumJobs(jobs, ids.C, brands, { min: AD_ROW_MIN, used: [...shown, ...B], reserved: [...reserved, ...listed] }) }
}
