import './CompanyNameplate.css'
import type { companyNameplate } from '../lib/companyLogo'

/** 로고가 없는 회사의 이름판(대표 2026-12-29). 목록 카드와 상세 상단이 같이 쓴다. 글자·색·크기는 companyNameplate 한 곳이 정한다. */
export default function CompanyNameplate({ plate, company }: { plate: NonNullable<ReturnType<typeof companyNameplate>>; company: string }) {
  return <span className="company-nameplate" role="img" aria-label={company} translate="no" style={{ backgroundColor: plate.color, fontSize: plate.fontSize }}>{plate.text}</span>
}
