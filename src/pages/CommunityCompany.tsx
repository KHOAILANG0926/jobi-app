// 회사 화면(대표 2026-12-26 승인 시안): 추천 비율 · 별점 · 항목별 점수 · 한 줄 평 · 그 회사 이야기 · 지금 뽑는 공고.
import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { Avatar, PostItem, ReviewModal, Stars, useLoginGate } from '../components/community/boardParts'
import { ReportButton } from '../components/ReportButton'
import { useJobs } from '../context/JobsContext'
import { REVIEW_ITEMS, boardPosts, companyPath, reviewScore, sameCompany, score1, summarizeReviews } from '../lib/communityBoard'
import { loadCompanyReviews, loadPosts, type CommunityPost, type CompanyReview } from '../lib/communityStorage'

export function CommunityCompany() {
  const { name = '' } = useParams<{ name: string }>()
  const navigate = useNavigate()
  const { need } = useLoginGate()
  const { jobs } = useJobs()
  const [all, setAll] = useState<CompanyReview[]>([])
  const [posts, setPosts] = useState<CommunityPost[]>([])
  const [loading, setLoading] = useState(true)
  const [failed, setFailed] = useState(false)
  const [open, setOpen] = useState(false)
  const [menu, setMenu] = useState('')
  const reload = useCallback(async () => {
    try { const [r, p] = await Promise.all([loadCompanyReviews(), loadPosts()]); setAll(r); setPosts(p); setFailed(false) } catch { setFailed(true) } finally { setLoading(false) }
  }, [])
  useEffect(() => { reload() }, [reload])
  const reviews = useMemo(() => all.filter((r) => sameCompany(r.company, name)), [all, name])
  const sum = useMemo(() => summarizeReviews(reviews), [reviews])
  const talk = useMemo(() => boardPosts(posts, { company: name, sort: 'new' }).slice(0, 5), [posts, name])
  const hiring = useMemo(() => jobs.filter((j) => sameCompany(j.company, name)), [jobs, name])
  const write = () => { if (!need()) setOpen(true) }

  return (
    <div className="cb cb--read">
      <div className="cb-bar"><button type="button" aria-label="Quay lại cộng đồng" onClick={() => navigate('/cong-dong')}>‹</button><span>Đánh giá công ty</span></div>
      <section className="cb-card cb-company">
        <div className="cb-row"><Avatar icon="🏢" color="#e4eef6" /><div><h1 translate="no">{name}</h1><small>{sum ? <><i>★</i> {score1(sum.score)} · <span>{`${sum.count} đánh giá`}</span></> : loading ? 'Đang tải…' : 'Chưa có đánh giá'}</small></div><button type="button" className="cb-follow" onClick={write}>Viết đánh giá</button></div>
        {failed && <p className="cb-error" role="alert">Không thể tải đánh giá.</p>}
        {sum && <>
          <div className="cb-ask">Bạn có giới thiệu công ty này cho bạn bè không?</div>
          <div className="cb-votes"><span className="is-yes is-on">👍 {sum.recommendPct}%</span><span className="is-no is-on">👎 {100 - sum.recommendPct}%</span></div>
          <div className="cb-total"><b>{score1(sum.score)}</b> <Stars n={sum.score} /></div>
          <dl className="cb-items">{REVIEW_ITEMS.map(([k, label]) => <div key={k}><dd>{score1(sum.items[k])}</dd><i aria-hidden>★</i><dt>{label}</dt></div>)}</dl>
        </>}
      </section>
      {hiring.length > 0 && (
        <section className="cb-card cb-hiring"><h2>Việc công ty đang tuyển</h2>
          {hiring.slice(0, 5).map((j) => <Link key={j.id} to={`/viec-lam/${j.id}`}><b translate="no">{j.title}</b><span>Xem ›</span></Link>)}
        </section>
      )}
      {reviews.length > 0 && (
        <section className="cb-card"><h2 className="cb-h2">Người đi làm nói gì</h2>
          {reviews.map((r) => (
            <div key={r.id} className="cb-review">
              <div><b>{score1(reviewScore(r))}</b> <Stars n={reviewScore(r)} /></div>
              <p translate="no">“{r.headline}”</p>
              <small><span>{r.stillWorking ? 'Đang làm' : 'Đã nghỉ'}</span>{r.jobRole && <> · <span translate="no">{r.jobRole}</span></>}</small>
              {menu === r.id ? <ReportButton targetType="community_post" targetId={`review:${r.id}`} snapshot={{ title: r.headline, company: r.company, url: companyPath(r.company) }} />
                : <button type="button" className="cb-more" aria-label="Thêm" onClick={() => setMenu(r.id)}>⋯</button>}
            </div>
          ))}
        </section>
      )}
      {talk.length > 0 && <section className="cb-card"><h2 className="cb-h2">Chuyện ở công ty này</h2>{talk.map((p) => <PostItem key={p.id} post={p} />)}</section>}
      {!loading && !failed && !sum && <div className="cb-card cb-empty"><p>Chưa ai đánh giá công ty này. Bạn mở hàng nhé?</p><button type="button" className="cb-write" onClick={write}>Viết đánh giá</button></div>}
      {open && <ReviewModal company={name} onClose={() => setOpen(false)} onDone={reload} />}
    </div>
  )
}
