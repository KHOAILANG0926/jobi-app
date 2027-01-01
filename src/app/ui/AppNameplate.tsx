import type { companyNameplate } from '../../lib/companyLogo'

/** 로고가 없는 공장의 회사 이름판 — 웹(components/CompanyNameplate)과 같은 판정·글자·색(lib/companyLogo.companyNameplate). size = 칸의 짧은 변(px), 글자는 웹 기준 82px 칸의 비율로 맞춘다. */
export default function AppNameplate({ plate, company, size }: { plate: NonNullable<ReturnType<typeof companyNameplate>>; company: string; size: number }) {
  return <span className="app-nameplate" role="img" aria-label={company} translate="no" style={{ backgroundColor: plate.color, fontSize: Math.round(plate.fontSize * size / 8.2) / 10 }}>{plate.text}</span>
}
