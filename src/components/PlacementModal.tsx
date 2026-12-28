import { useState } from 'react'
import { T, useT } from '../lib/i18n'
import { PREMIUM_PLANS, formatVnd, orderNotice, type PremiumPlan } from '../lib/premiumOrder'
import './PremiumOrderModal.css'

/** 공고를 저장하기 전에 어디에 보일지 고르는 창(대표 2026-12-28 "그냥등록되네 어디에 쓸건지 물어보지도 않고"). 기본은 무료 일반 공고. */
export function PlacementModal({ hasSalary, deadline, busy, onBack, onConfirm }: {
  hasSalary: boolean; deadline: string; busy: boolean; onBack: () => void; onConfirm: (plan: PremiumPlan | null) => void
}) {
  const tr = useT()
  const [plan, setPlan] = useState<PremiumPlan | null>(null)
  const back = () => { if (!busy) onBack() }
  const endsEarly = !!plan && orderNotice({ hasSalary, deadline }, plan.weeks) === 'endsEarly'
  const option = (value: PremiumPlan | null, name: string, price: string, off = false) => (
    <label key={name} className={`premium-order__plan${value === plan ? ' is-on' : ''}${off ? ' is-off' : ''}`}>
      <input type="radio" name="placement" checked={value === plan} disabled={off || busy} autoFocus={!value} onChange={() => setPlan(value)} />
      <span><T>{name}</T></span><strong><T>{price}</T></strong>
    </label>
  )
  return (
    <div className="modal-backdrop" role="presentation" onClick={back} onKeyDown={e => { if (e.key === 'Escape') back() }}>
      <div className="modal-panel" role="dialog" aria-modal="true" aria-labelledby="placement-title" onClick={e => e.stopPropagation()}>
        <div className="modal-panel__head">
          <h2 id="placement-title" className="modal-panel__title"><T>Bạn muốn hiển thị tin ở đâu?</T></h2>
        </div>
        <fieldset className="premium-order__plans" aria-labelledby="placement-title">
          {option(null, 'Tin thường', 'Miễn phí')}
          <p className="premium-order__note"><T>Hiển thị trong danh sách việc làm, bản đồ và kết quả tìm kiếm.</T></p>
          {PREMIUM_PLANS.map(p => option(p, `Việc làm nổi bật ${p.label}`, formatVnd(p.amount), !hasSalary))}
        </fieldset>
        {hasSalary
          ? <p className="premium-order__note"><T>Mục “Việc làm nổi bật” ở đầu trang chủ trên máy tính. Tin lên mục này sau khi chúng tôi xác nhận đã nhận tiền; trước đó hiển thị như tin thường.</T></p>
          : <p className="premium-order__note"><T>Tin cần ghi mức lương cụ thể (có số tiền) mới hiển thị được ở mục này.</T></p>}
        {endsEarly && <p className="premium-order__note" role="alert">{tr('Tin ngừng hiển thị khi hết hạn nộp hồ sơ ({date}), trước khi hết gói.', { date: deadline.slice(0, 10).split('-').reverse().join('/') })}</p>}
        <div className="modal-panel__actions">
          <button type="button" className="btn btn--ghost" disabled={busy} onClick={back}><T>Quay lại</T></button>
          <button type="button" className="btn btn--primary" disabled={busy} onClick={() => onConfirm(plan)}><T>{busy ? 'Đang đăng...' : 'Đăng tin này'}</T></button>
        </div>
      </div>
    </div>
  )
}
