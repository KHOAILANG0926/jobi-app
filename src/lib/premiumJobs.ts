import { brandLogoFor } from './brandLogo'
import { NEUTRAL_PHOTO } from './cardPhoto'
import { cardCompanyParts } from './cardText'
import { jobSubPhotoUrl } from './companyLogo'
import { cardSalary } from './mainJobCards'
import type { BrandDefinition } from '../data/brandDirectory'
import type { Job } from '../types/job'

const ROW = 4

/** PC 메인 상단 칸(대표 2026-12-22, 사람인 유료 공고 참고): 관리자가 유료로 지정한 공고를 최근 지정 순으로 먼저 놓고,
 *  4칸 한 줄이 차지 않으면 로고·사진이 있는 다른 회사 공고로 채운다. paidIds = 최근 지정 순 공고 번호(job_premium).
 *  repeat = 회사마다 한 건씩 놓고도 자리가 남으면 같은 회사의 다른 공고를 한 건씩 돌아가며 더 놓고, 공고가 모자라면 꽉 찬 줄까지만 놓는다. */
export function pickPremiumJobs(jobs: Job[], paidIds: readonly string[], brands: BrandDefinition[], { min = ROW, used = [], reserved = [], repeat = false }: { min?: number; used?: Job[]; reserved?: readonly string[]; repeat?: boolean } = {}): Job[] {
  const byId = new Map(jobs.map(job => [job.id, job]))
  const paid = [...new Set(paidIds)].flatMap(id => byId.get(id) ?? [])
  const size = Math.max(min, Math.ceil(paid.length / ROW) * ROW)
  const companyKey = (job: Job) => cardCompanyParts(job.company, '').name.toLowerCase()
  const seen = new Map<string, number>()
  for (const job of [...paid, ...used]) seen.set(companyKey(job), 1)
  const usedIds = new Set([...paid, ...used].map(job => job.id))
  const score = (job: Job) => {
    const logo = brandLogoFor(job, brands)
    return (logo ? logo.startsWith('/') ? 4 : 2 : 0) + (jobSubPhotoUrl(job, brands, logo) !== NEUTRAL_PHOTO ? 5 : 0)
  }
  const fill = paid.length === size ? [] : jobs.filter(job => cardSalary(job) && !reserved.includes(job.id) && !usedIds.has(job.id))
    .map(job => ({ job, score: score(job) }))
    .sort((a, b) => b.score - a.score || b.job.postedAt.localeCompare(a.job.postedAt))
    .map(({ job }) => { const key = companyKey(job), turn = seen.get(key) ?? 0; seen.set(key, turn + 1); return { job, turn } })   // turn = 그 회사의 몇 번째 공고인가
    .filter(({ turn }) => repeat || turn === 0)
    .sort((a, b) => a.turn - b.turn)
    .slice(0, size - paid.length).map(({ job }) => job)
  const all = [...paid, ...fill]
  return repeat && all.length > ROW ? all.slice(0, Math.max(paid.length, Math.floor(all.length / ROW) * ROW)) : all
}

const AD_ROW_MIN = 8
/** PC 「꼭 봐야 할 공고」 = 4칸 10줄(대표 2026-12-24 "4줄만 있으니까 너무 허전하잖아, 한 10줄까진") */
export const PC_LIST_MIN = ROW * 10
/** B·C등급 칸(대표 2026-12-24 "구성은 남겨야지"): 유료 지정이 없어도 칸을 숨기지 않고 A등급 칸과 같은 방식으로 일반 공고를 채운다.
 *  위 칸(shown)·서로의 칸에 나온 회사는 채우는 자리에 되풀이하지 않고, 유료 공고는 자기 등급 칸에만 나온다.
 *  minC = C 칸의 공고 수. 기본(8)보다 많이 놓을 때는 같은 회사의 다른 공고도 쓴다.
 *  listed = PC 지도 옆 목록이 처음 보여 주는 공고 번호 — 같은 카드 목록인 C 칸을 채울 때는 뺀다(한 화면에 같은 공고 카드 두 번 금지, test-jobcard-integrity). */
export function pickAdRows(jobs: Job[], ids: { B: readonly string[]; C: readonly string[] }, brands: BrandDefinition[], shown: Job[], listed: readonly string[] = [], minC = AD_ROW_MIN): { B: Job[]; C: Job[] } {
  const reserved = [...ids.B, ...ids.C]
  const B = pickPremiumJobs(jobs, ids.B, brands, { min: AD_ROW_MIN, used: shown, reserved })
  return { B, C: pickPremiumJobs(jobs, ids.C, brands, { min: minC, used: [...shown, ...B], reserved: [...reserved, ...listed], repeat: minC > AD_ROW_MIN }) }
}
