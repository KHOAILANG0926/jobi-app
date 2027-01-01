import { useMemo, useState, type FormEvent } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { ChevronRight, Trophy, X } from 'lucide-react'
import { JOB_REGIONS, currentRegionId, type JobRegionId } from '../data/jobRegions'
import { shownCompany } from './industrialPark'
import { useT } from './i18n'
import type { Job } from '../types/job'
import { rankSalary, readPay, regionTotal, salaryRows, type RankedJob, type WorkKind } from './salaryRank'

// 화면 위에 떠 있는 '내 월급 몇 등?' 버튼과 창(대표 2026-12-31). 웹(PC·모바일)과 앱이 이 부품 하나를 쓴다 — 앱은 웹 css를 못 쓰므로 모양도 여기 둔다.
// 입력한 월급은 이 화면에만 있고 저장하거나 보내지 않는다.
const CSS = `
.srank-fab{position:fixed;right:24px;bottom:24px;z-index:390;display:flex;align-items:center;gap:8px;height:52px;padding:0 20px 0 16px;border:0;border-radius:26px;background:#ed1c18;color:#fff;font-family:inherit;font-weight:700;font-size:15px;cursor:pointer;box-shadow:0 8px 24px rgba(15,23,42,.28);transition:transform .15s ease}
.srank-fab:hover{transform:translateY(-2px)}
.srank-fab--small{width:52px;padding:0;justify-content:center}
.srank-fab--small span{display:none}
.srank-win{position:fixed;right:24px;bottom:24px;z-index:950;width:380px;max-height:min(640px,calc(100dvh - 48px));overflow:auto;border-radius:20px;background:#fff;box-shadow:0 16px 48px rgba(15,23,42,.3);animation:srank-in .18s ease-out}
.srank-page{max-width:560px;margin:24px auto;border:1px solid #e2e8f0;border-radius:20px;background:#fff}
@keyframes srank-in{from{opacity:0;transform:translateY(16px)}}
.srank{padding:20px;color:#0f172a;font-size:14px;line-height:1.45;text-align:left}
.srank *{box-sizing:border-box}
.srank__head{display:flex;align-items:flex-start;justify-content:space-between;gap:8px;margin-bottom:14px}
.srank__title{margin:0;font-size:18px;font-weight:800;line-height:1.3}
.srank__close{flex:none;display:grid;place-items:center;width:36px;height:36px;margin:-6px -8px 0 0;border:0;border-radius:50%;background:none;color:#475569;cursor:pointer}
.srank__form{display:flex;gap:8px}
.srank__money{flex:1;min-width:0;display:flex;align-items:center;border:1.5px solid #cbd5e1;border-radius:12px;padding:0 12px;color:#64748b}
.srank__money:focus-within{border-color:#ed1c18}
.srank__money input{flex:1;min-width:0;width:100%;height:46px;padding:0;border:0;outline:0;background:none;color:#0f172a;font-family:inherit;font-weight:700;font-size:18px}
.srank__go{flex:none;height:49px;padding:0 18px;border:0;border-radius:12px;background:#ed1c18;color:#fff;font-family:inherit;font-weight:700;font-size:15px;cursor:pointer}
.srank__row{display:flex;align-items:center;gap:8px;margin:0 0 10px;color:#475569}
.srank__row select{height:36px;padding:0 8px;border:1px solid #cbd5e1;border-radius:10px;background:#fff;color:#0f172a;font-family:inherit;font-weight:600;font-size:14px}
.srank__note{margin:10px 0 0;color:#64748b;font-size:12px}
.srank__error{margin:8px 0 0;color:#b91c1c;font-size:13px}
.srank__result{margin:16px 0 12px;padding:16px;border-radius:14px;background:#fff1f0;text-align:center}
.srank__result p{text-wrap:balance;margin:0}
.srank__big{margin:2px 0!important;font-size:26px;font-weight:800;line-height:1.25;color:#d01512}
.srank__kinds{display:flex;flex-wrap:wrap;gap:6px;margin:0 0 6px}
.srank__kinds button{height:34px;padding:0 12px;border:1px solid #cbd5e1;border-radius:17px;background:#fff;color:#334155;font-family:inherit;font-weight:600;font-size:13px;cursor:pointer}
.srank__kinds button[aria-pressed=true]{border-color:#ed1c18;background:#ed1c18;color:#fff}
.srank__list{margin:0;padding:0;list-style:none}
.srank__job{display:flex;align-items:center;gap:8px;padding:11px 0;border-bottom:1px solid #eef1f5;color:inherit;text-decoration:none}
.srank__job:hover{text-decoration:none;background:#f8fafc}
.srank__job>span{flex:1;min-width:0}
.srank__job b,.srank__job small{display:block;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.srank__job b{font-size:14px;font-weight:600}
.srank__job small{color:#64748b;font-size:12px}
.srank__job strong{flex:none;color:#d01512;font-size:14px}
.srank__more{width:100%;height:46px;margin-top:12px;border:1.5px solid #ed1c18;border-radius:12px;background:#fff;color:#d01512;font-family:inherit;font-weight:700;font-size:15px;cursor:pointer}
@media(max-width:760px){
.srank-fab{right:12px;bottom:calc(68px + env(safe-area-inset-bottom,0px));height:44px;padding:0 14px 0 12px;font-size:13px;gap:6px}
.srank-fab--small{bottom:calc(140px + env(safe-area-inset-bottom,0px));width:44px;padding:0}
.srank-win{left:12px;right:12px;bottom:calc(12px + env(safe-area-inset-bottom,0px));width:auto;max-height:78dvh}
.srank-page{margin:12px}
.srank{padding:16px}
}
@media(prefers-reduced-motion:reduce){.srank-win{animation:none}.srank-fab{transition:none}}
`
const KINDS: [WorkKind | 'all', string][] = [['all', 'Tất cả'], ['factory', 'Nhà máy · Kỹ thuật'], ['service', 'Bán hàng · Dịch vụ'], ['office', 'Văn phòng · Quản lý']]
const trieu = (n: number) => String(Math.round(n / 10_000) / 100).replace('.', ',')
const FIRST = 5

/** 공고 목록은 부르는 화면의 useJobs를 받는다(창을 열 때만 전체 목록을 불러온다). */
type UseJobs = (needAll?: boolean) => { jobs: Job[]; loading: boolean }

function Panel({ useJobs, onClose }: { useJobs: UseJobs; onClose?: () => void }) {
  const t = useT()
  const { jobs, loading } = useJobs()
  const [region, setRegion] = useState<JobRegionId>('bacninh')
  const [text, setText] = useState('')
  const [pay, setPay] = useState<number | null>(null)
  const [error, setError] = useState(false)
  const [kind, setKind] = useState<WorkKind | 'all'>('all')
  const [all, setAll] = useState(false)
  const rows = useMemo(() => salaryRows(jobs, region), [jobs, region])
  // 비교할 공고가 너무 적은 지역은 고를 수 없게 한다(3~4건에서 '몇 등'은 뜻이 없음).
  const regions = useMemo(() => JOB_REGIONS.filter((r) => currentRegionId(r.id) === r.id && (r.id === 'bacninh' || salaryRows(jobs, r.id).length >= 10)), [jobs])
  const regionLabel = JOB_REGIONS.find((r) => r.id === region)!.label
  const result = pay === null ? null : rankSalary(rows, pay, kind)
  const submit = (e: FormEvent) => { e.preventDefault(); const p = readPay(text); setError(p === null); setPay(p); setAll(false); setKind('all') }
  const amount = (r: RankedJob) => r.to > r.from ? `${trieu(r.from)}–${trieu(r.to)}` : trieu(r.from)
  return (
    <div className="srank" data-testid="salary-rank">
      <div className="srank__head">
        <h2 className="srank__title">{t('Lương của tôi đứng thứ mấy?')}</h2>
        {onClose && <button type="button" className="srank__close" aria-label={t('Đóng')} onClick={onClose}><X size={22} aria-hidden /></button>}
      </div>
      <label className="srank__row">{t('Khu vực')}
        <select value={region} onChange={(e) => { setRegion(e.target.value as JobRegionId); setAll(false) }}>{regions.map((r) => <option key={r.id} value={r.id}>{r.label}</option>)}</select>
      </label>
      <form className="srank__form" onSubmit={submit}>
        <label className="srank__money"><input inputMode="decimal" autoComplete="off" placeholder="8" aria-label={t('Lương mỗi tháng của tôi (triệu đồng)')} value={text} onChange={(e) => setText(e.target.value)} />{t('triệu/tháng')}</label>
        <button type="submit" className="srank__go">{t('Xem')}</button>
      </form>
      {error && <p className="srank__error" role="alert">{t('Nhập số tiền, ví dụ 8 hoặc 8,5.')}</p>}
      {loading && !jobs.length && <p className="srank__note" role="status">{t('Đang tải…')}</p>}
      {result && !!rows.length && <>
        <div className="srank__result" aria-live="polite">
          <p>{t('{region}: {all} tin, so với {n} tin ghi rõ lương tháng', { region: regionLabel, all: regionTotal(jobs, region, kind), n: result.total })}</p>
          <p className="srank__big">{result.higher.length ? t('{n} tin trả cao hơn', { n: result.higher.length }) : t('Lương bạn cao nhất!')}</p>
          <p>{t('Lương của bạn đứng thứ {n}', { n: result.position })}</p>
        </div>
        <div className="srank__kinds" role="group" aria-label={t('Loại công việc')}>
          {KINDS.map(([k, label]) => <button key={k} type="button" aria-pressed={kind === k} onClick={() => { setKind(k); setAll(false) }}>{t(label)}</button>)}
        </div>
        <ul className="srank__list">
          {(all ? result.higher : result.higher.slice(0, FIRST)).map((r) => (
            <li key={r.job.id}><Link className="srank__job" to={`/viec-lam/${r.job.id}`} onClick={onClose}>
              <span><b>{r.job.title}</b><small>{shownCompany(r.job.company, r.job.location)} · {r.job.location}</small></span>
              <strong>{amount(r)} {t('triệu')}</strong><ChevronRight size={16} aria-hidden />
            </Link></li>
          ))}
        </ul>
        {!all && result.higher.length > FIRST && <button type="button" className="srank__more" onClick={() => setAll(true)}>{t('Xem cả {n} tin trả cao hơn', { n: result.higher.length })}</button>}
      </>}
      <p className="srank__note">{t('So với lương tháng ghi trong tin đang tuyển (mức thấp nhất nếu là khoảng). Mỗi tin có thể đã gồm hoặc chưa gồm tăng ca, phụ cấp.')}</p>
    </div>
  )
}

/** 지도·글쓰기·로그인·관리 화면에서는 버튼을 숨긴다(지도와 입력 칸·보내기 버튼을 가리지 않게). */
const HIDDEN = /^\/(?:ban-do|so-luong|dang-|quan-ly-tin|bang-dieu-khien|admin|biz|quen-mat-khau|dat-lai-mat-khau|ho-so\/(?:cv|tin-nhan)|zalo-callback|xem-truoc-tin|lam-poster)/
const DETAIL = /^\/viec-lam\/(?!da-luu$|da-xem$|phu-hop$|goi-y$|tuyen-gap$|khu-vuc$|tim-kiem$)[^/]+$/

export default function SalaryRankWidget({ useJobs }: { useJobs: UseJobs }) {
  const t = useT()
  const { pathname } = useLocation()
  const [open, setOpen] = useState(false)
  if (HIDDEN.test(pathname)) return null
  return <>
    <style>{CSS}</style>
    {open
      ? <section className="srank-win" role="dialog" aria-label={t('Lương của tôi đứng thứ mấy?')} onKeyDown={(e) => { if (e.key === 'Escape') setOpen(false) }}><Panel useJobs={useJobs} onClose={() => setOpen(false)} /></section>
      : <button type="button" className={'srank-fab' + (DETAIL.test(pathname) ? ' srank-fab--small' : '')} aria-label={t('Lương tôi thứ mấy?')} onClick={() => setOpen(true)}><Trophy size={20} aria-hidden /><span>{t('Lương tôi thứ mấy?')}</span></button>}
  </>
}

/** 상단 메뉴·앱 전체 메뉴에서 여는 같은 내용의 화면. */
export function SalaryRankPage({ useJobs }: { useJobs: UseJobs }) {
  return <><style>{CSS}</style><section className="srank-page"><Panel useJobs={useJobs} /></section></>
}
