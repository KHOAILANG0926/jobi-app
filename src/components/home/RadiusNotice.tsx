import { T } from '../../lib/i18n'
import { formatSearchRadius } from '../../lib/homeMapSearch'

/** 반경 제한 때문에 지금 보는 지도에서 핀이 숨은 공고가 있을 때의 안내(대표 2026-12-29) — PC·모바일 웹 지도 공용. */
export default function RadiusNotice({ radiusKm, hidden, onShowAll }: { radiusKm: number | null; hidden: number; onShowAll: () => void }) {
  if (radiusKm === null || hidden === 0) return null
  return (
    <div className="near-hidden" role="status" data-testid="radius-hidden-notice">
      <p><T>{`Đang chỉ xem trong ${formatSearchRadius(radiusKm)}`}</T></p>
      <p><strong><T>{`Khu vực này còn ${hidden} việc làm khác`}</T></strong></p>
      <button type="button" onClick={onShowAll}><T>Xem tất cả</T></button>
    </div>
  )
}
