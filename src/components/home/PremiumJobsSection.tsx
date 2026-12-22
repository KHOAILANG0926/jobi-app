import './PremiumJobsSection.css'
import { useState, type CSSProperties } from 'react'
import { NavLink } from 'react-router-dom'
import { CATEGORY_COLORS } from '../../data/categories'
import { useBrandsOptional } from '../../context/BrandsContext'
import { AiPhotoBadge } from '../../lib/AiPhotoBadge'
import { brandLogoFor } from '../../lib/brandLogo'
import { cardCompanyParts, cardTitle } from '../../lib/cardText'
import { NEUTRAL_PHOTO } from '../../lib/cardPhoto'
import { jobSubPhotoUrl } from '../../lib/companyLogo'
import { T } from '../../lib/i18n'
import { conditionBadges } from '../../lib/jobConditions'
import { cardSalary, PAY_LABELS } from '../../lib/mainJobCards'
import { shortArea } from '../../lib/shortArea'
import { useJobTitleTranslations } from '../../lib/useJobTranslation'
import type { BrandDefinition } from '../../data/brandDirectory'
import type { Job } from '../../types/job'

/** 데모(대표 2026-12-22, 사람인 유료 공고 참고): 유료 공고 4칸 — 일반 카드보다 4분의 1만큼 높고,
 *  마우스를 올리면 아래 줄까지 펼쳐진다. 유료 지정 기능이 아직 없어 데모는 로고·사진이 있는 공고를 앞에 세운다. */
export function demoPremiumJobs(jobs: Job[], brands: BrandDefinition[]): Job[] {
  const score = (job: Job) => {
    const logo = brandLogoFor(job, brands)
    return (logo ? logo.startsWith('/') ? 4 : 2 : 0) + (jobSubPhotoUrl(job, brands, logo) !== NEUTRAL_PHOTO ? 5 : 0)
  }
  const seen = new Set<string>()
  return [...jobs].sort((a, b) => score(b) - score(a) || b.postedAt.localeCompare(a.postedAt))
    .filter(job => { const key = cardCompanyParts(job.company, '').name.toLowerCase(); return !seen.has(key) && !!seen.add(key) })
    .slice(0, 4)
}

function Salary({ job }: { job: Job }) {
  const salary = cardSalary(job)
  if (!salary || salary.lines) return <>₫ <T>Xem lương theo vị trí</T></>
  return <>{salary.kind && salary.kind !== 'other' && <b><T>{PAY_LABELS[salary.kind]}</T></b>} {salary.text}</>
}

/** 로고 그림이 없거나 깨지면 회사 이름 글자 */
function Mark({ logo, name }: { logo?: string; name: string }) {
  const [failed, setFailed] = useState(false)
  return logo && !failed ? <img src={logo} alt={name} onError={() => setFailed(true)} /> : <span translate="no">{name}</span>
}

export default function PremiumJobsSection({ jobs }: { jobs: Job[] }) {
  const brands = useBrandsOptional()
  const titleTr = useJobTitleTranslations()
  if (!jobs.length) return null
  return (
    <section className="pjs">
      <h2 className="home-featured__title"><T>Việc làm nổi bật</T></h2>
      <div className="pjs__row">
        {jobs.map(job => {
          const logo = brandLogoFor(job, brands)
          const photo = jobSubPhotoUrl(job, brands, logo)
          const shown = cardCompanyParts(job.company, shortArea(job.location))
          const title = titleTr(job.id) ?? cardTitle(job.title, job.company).replace(/^[\])\s–-]+/, '')
          const tags = [...new Set([job.hours, job.workDays, ...conditionBadges(job).map(b => b.label)].filter((v): v is string => !!v && v.length <= 28))].slice(0, 3)
          const mark = <Mark logo={logo} name={shown.name} />
          return (
            <NavLink key={job.id} to={`/viec-lam/${job.id}`} className="pjs__card" style={{ '--card-gradient': CATEGORY_COLORS[job.category] } as CSSProperties}>
              <div className="pjs__base">
                <div className="pjs__logo">{mark}</div>
                <h3 translate="no" className="pjs__title">{title}</h3>
                <p className="pjs__pay"><Salary job={job} /></p>
                <div className="pjs__photo"><img src={photo} alt="" loading="lazy" /><span className="pjs__place">{shown.place}</span><AiPhotoBadge url={photo} variant="corner" /></div>
              </div>
              <div className="pjs__open" aria-hidden="true">
                <img className="pjs__bg" src={photo} alt="" loading="lazy" />
                <div className="pjs__circle">{mark}</div>
                <p translate="no" className="pjs__name">{shown.name}</p>
                <p translate="no" className="pjs__open-title">{title}</p>
                <p className="pjs__open-pay"><Salary job={job} /></p>
                <p className="pjs__open-place">{shown.place}</p>
                {tags.length > 0 && <p className="pjs__tags">{tags.map(tag => <span key={tag}>{tag}</span>)}</p>}
              </div>
            </NavLink>
          )
        })}
      </div>
    </section>
  )
}
