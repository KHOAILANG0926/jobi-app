import { T } from '../../lib/i18n'
import { formatSearchRadius } from '../../lib/homeMapSearch'

/** 반경 밖 공고는 회색 핀으로 남는다 — 그 뜻과 '전체 보기'를 지도 위에 알린다(대표 2026-12-29). PC·모바일 웹 지도 공용. */
export default function RadiusNotice({ radiusKm, outside, onShowAll }: { radiusKm: number | null; outside: number; onShowAll: () => void }) {
  if (radiusKm === null || outside === 0) return null
  return (
    <div className="near-outside" role="status" data-testid="radius-outside-notice">
      <i aria-hidden /> <span><T>{`Ngoài ${formatSearchRadius(radiusKm)}: ${outside} việc làm`}</T></span>
      <button type="button" onClick={onShowAll}><T>Xem tất cả</T></button>
    </div>
  )
}
