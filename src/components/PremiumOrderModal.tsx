import { useMemo, useState, type FormEvent } from 'react'
import qrcode from 'qrcode-generator'
import { T, useT } from '../lib/i18n'
import { cardSalary } from '../lib/mainJobCards'
import { PREMIUM_PLANS, formatVnd, orderNotice, readBankAccount, transferCode, vietQrPayload, type PremiumPlan } from '../lib/premiumOrder'
import { submitInquiry } from '../lib/supportInquiries'
import type { Job } from '../types/job'
import './PremiumOrderModal.css'

const BANK = readBankAccount({
  VITE_PAY_BANK_BIN: import.meta.env.VITE_PAY_BANK_BIN, VITE_PAY_BANK_NAME: import.meta.env.VITE_PAY_BANK_NAME,
  VITE_PAY_ACCOUNT: import.meta.env.VITE_PAY_ACCOUNT, VITE_PAY_HOLDER: import.meta.env.VITE_PAY_HOLDER,
})

/** 메인 맨 위 유료 자리 신청(대표 2026-12-28). 신청은 기존 1:1 문의로 들어가고, 입금 확인·올리기는 관리자가 한다. */
export function PremiumOrderModal({ job, onClose }: { job: Job; onClose: () => void }) {
  const tr = useT()
  const [plan, setPlan] = useState<PremiumPlan>(PREMIUM_PLANS[0])
  const [contact, setContact] = useState(job.employerPhone ?? '')
  const [state, setState] = useState<'idle' | 'sending' | 'done'>('idle')
  const [error, setError] = useState('')
  const code = transferCode(job.id, plan.weeks)
  const qr = useMemo(() => {
    if (!BANK) return ''
    const q = qrcode(0, 'M')
    q.addData(vietQrPayload(BANK, plan.amount, code))
    q.make()
    return q.createDataURL(6, 24)
  }, [plan, code])
  const notice = orderNotice({ hasSalary: !!cardSalary(job), deadline: job.applicationDeadline ?? '' }, plan.weeks)

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    if (contact.trim().length < 8) return setError('Vui lòng nhập số điện thoại hoặc Zalo.')
    setError(''); setState('sending')
    const { error: failed } = await submitInquiry({
      audience: 'employer', category: 'Việc làm nổi bật', name: job.company.trim() || 'Nhà tuyển dụng', contact,
      message: `Tin #${job.id.replace(/^sb-/, '')} — ${job.title}\nGói: ${plan.label} – ${formatVnd(plan.amount)}\nNội dung chuyển khoản: ${code}`,
    })
    if (failed) { setState('idle'); setError('Gửi chưa được. Vui lòng thử lại sau.'); return }
    setState('done')
  }

  return (
    <div className="modal-backdrop" role="presentation" onClick={onClose}>
      <div className="modal-panel" role="dialog" aria-modal="true" aria-labelledby="premium-order-title" onClick={e => e.stopPropagation()}>
        <div className="modal-panel__head">
          <h2 id="premium-order-title" className="modal-panel__title"><T>Đăng ký Việc làm nổi bật</T></h2>
          <p className="modal-panel__subtitle" translate="no">{job.title}</p>
          <button type="button" className="modal-panel__close" onClick={onClose} aria-label="Đóng">×</button>
        </div>
        {notice === 'noSalary' ? <p className="premium-order__note" role="alert"><T>Tin cần ghi mức lương cụ thể (có số tiền) mới hiển thị được ở mục này.</T></p> : state === 'done' ? (
          <div role="status">
            <p className="premium-order__note"><strong><T>Đã nhận đăng ký.</T></strong> {BANK
              ? <T>Quét mã bằng ứng dụng ngân hàng để chuyển khoản. Tin sẽ lên sau khi chúng tôi xác nhận đã nhận tiền.</T>
              : <T>Chúng tôi sẽ liên hệ để hướng dẫn chuyển khoản.</T>}</p>
            {BANK && <>
              <img className="premium-order__qr" src={qr} alt="Mã QR chuyển khoản" />
              <dl className="premium-order__bank">
                <dt><T>Ngân hàng</T></dt><dd translate="no">{BANK.bankName}</dd>
                <dt><T>Số tài khoản</T></dt><dd translate="no">{BANK.account}</dd>
                <dt><T>Chủ tài khoản</T></dt><dd translate="no">{BANK.holder}</dd>
                <dt><T>Số tiền</T></dt><dd translate="no">{formatVnd(plan.amount)}</dd>
                <dt><T>Nội dung</T></dt><dd translate="no">{code}</dd>
              </dl>
            </>}
            <button type="button" className="btn btn--primary btn--block" onClick={onClose}><T>Đóng</T></button>
          </div>
        ) : (
          <form className="modal-panel__form" onSubmit={submit} noValidate>
            <p className="premium-order__note"><T>Tin hiển thị ở mục “Việc làm nổi bật” đầu trang chủ trên máy tính.</T></p>
            <fieldset className="premium-order__plans">
              <legend className="field__label"><T>Thời gian hiển thị</T></legend>
              {PREMIUM_PLANS.map(p => (
                <label key={p.weeks} className={`premium-order__plan${p === plan ? ' is-on' : ''}`}>
                  <input type="radio" name="premium-plan" checked={p === plan} onChange={() => setPlan(p)} />
                  <span><T>{p.label}</T></span><strong>{formatVnd(p.amount)}</strong>
                </label>
              ))}
            </fieldset>
            {notice === 'endsEarly' && <p className="premium-order__note" role="note">{tr('Tin ngừng hiển thị khi hết hạn nộp hồ sơ ({date}), trước khi hết gói.', { date: job.applicationDeadline.slice(0, 10).split('-').reverse().join('/') })}</p>}
            <label className="field">
              <span className="field__label"><T>Số điện thoại / Zalo</T></span>
              <input className="field__input" type="tel" value={contact} onChange={e => { setContact(e.target.value); setError('') }} />
            </label>
            {error && <p className="form-error" role="alert"><T>{error}</T></p>}
            <button type="submit" className="btn btn--primary btn--block" disabled={state === 'sending'}><T>{state === 'sending' ? 'Đang gửi...' : 'Gửi đăng ký'}</T></button>
          </form>
        )}
      </div>
    </div>
  )
}
