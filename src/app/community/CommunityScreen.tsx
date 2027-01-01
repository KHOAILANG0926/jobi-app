import { lazy, Suspense, useCallback, useEffect, useMemo, useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { ChevronRight, Eye, Heart, Image as ImageIcon, MessageCircle, MessageSquare, Search, X } from 'lucide-react'
import { useAuth } from '../../context/AuthContext'
import { CHANNELS, boardPosts, channelOf, companyPath, score1, trendingKeywords, type BoardSort, type ReviewSummary } from '../../lib/communityBoard'
import { loadPosts, loadReviewSummaries, type ChannelKey, type CommunityPost } from '../../lib/communityStorage'
import { useCommunityTranslation } from '../../lib/useCommunityTranslation'
import { useMask } from '../../lib/useCommunityMask'
import { appWebHref } from '../webLink'
import { timeAgo } from './communityView'

const PostComposer = lazy(() => import('./PostComposer')) // 글쓰기 시트는 열 때 처음 불러온다

// 커뮤니티 = 웹 /cong-dong과 같은 익명 직장 게시판(대표 2026-12-31 "PC에는 적용했는데 앱에 적용 안 한 거 찾아서 적용해"): 같은 채널 4개·정렬·키워드·우리 회사·회사 평가(판정은 lib/communityBoard).
// 회사 평가 쓰기·보기는 웹 회사 화면을 그대로 연다.
export default function CommunityScreen() {
  const { user } = useAuth()
  const navigate = useNavigate()
  const mask = useMask()
  const [posts, setPosts] = useState<CommunityPost[]>([])
  const [companies, setCompanies] = useState<ReviewSummary[]>([])
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState('')
  const [channel, setChannel] = useState<ChannelKey>()
  const [sort, setSort] = useState<BoardSort>('hot')
  const [mine, setMine] = useState(false)
  const [search, setSearch] = useState('')
  const [company, setCompany] = useState('')
  const [reviewOf, setReviewOf] = useState('')
  const [composing, setComposing] = useState(false)
  const [searchOpen, setSearchOpen] = useState(false)

  const reload = useCallback(async () => {
    setLoading(true)
    try { setPosts(await loadPosts()); setLoadError('') } catch { setLoadError('Không thể tải bài viết.') } finally { setLoading(false) }
    loadReviewSummaries().then((s) => setCompanies(s.slice(0, 5))).catch(() => undefined)
  }, [])
  useEffect(() => { void reload() }, [reload])

  const shown = useMemo(() => boardPosts(posts, mine ? { company: mask.company, sort } : { channel, search, sort }), [posts, channel, search, sort, mine, mask.company])
  const tr = useCommunityTranslation('post', useMemo(() => shown.map((p) => p.id), [shown]))
  const words = useMemo(() => trendingKeywords(posts), [posts])
  const write = () => { if (!user) { navigate('/dang-nhap?redirect=' + encodeURIComponent('/cong-dong')); return } setComposing(true) }
  const pickSort = (s: BoardSort) => { setSort(s); setMine(false) }
  const openReview = (e: FormEvent) => { e.preventDefault(); if (reviewOf.trim()) window.location.assign(appWebHref(companyPath(reviewOf))) }
  const chip = (on: boolean, icon: string, label: string, pick: () => void) => <button key={label} type="button" className={'app-chip' + (on ? ' app-on' : '')} aria-pressed={on} onClick={pick}>{icon && <span aria-hidden>{icon}</span>} <span>{label}</span></button>

  return (
    <div className="app-page" data-testid="app-community">
      <header className="app-pagebar app-com__bar">
        <button type="button" className="app-icon-btn" aria-label="Đóng" onClick={() => (window.history.length > 1 ? navigate(-1) : navigate('/'))}><X size={24} aria-hidden /></button>
        <h1 className="app-pagebar__title">Cộng đồng ẩn danh</h1>
        <button type="button" className="app-icon-btn" aria-label="Tìm bài viết" aria-expanded={searchOpen} onClick={() => { if (searchOpen) setSearch(''); setSearchOpen((v) => !v) }}><Search size={22} aria-hidden /></button>
      </header>
      {searchOpen && (
        <div className="app-com__top">
          <label className="app-com__search"><Search size={18} aria-hidden /><input type="search" autoFocus value={search} onChange={(e) => { setSearch(e.target.value); setMine(false) }} placeholder="Tìm bài viết..." aria-label="Tìm bài viết" /></label>
        </div>
      )}
      <div className="app-com__cats2" role="group" aria-label="Kênh">
        {[{ key: undefined, label: 'Tất cả', icon: '🏠' }, ...CHANNELS].map((c) => { const on = !mine && channel === c.key; return <button key={c.label} type="button" className={on ? 'app-on' : ''} aria-pressed={on} onClick={() => { setChannel(c.key); setMine(false) }}><b aria-hidden>{c.icon}</b><span>{c.label}</span></button> })}
      </div>
      <div className="app-chip-row" role="group" aria-label="Sắp xếp">
        {chip(!mine && sort === 'hot', '🔥', 'Phổ biến', () => pickSort('hot'))}
        {chip(!mine && sort === 'new', '🕒', 'Mới nhất', () => pickSort('new'))}
        {chip(mine, '🏢', 'Công ty tôi', () => setMine(true))}
      </div>
      {!mine && !channel && words.length > 0 && (
        <section className="app-com__words" aria-label="Từ khoá nổi bật"><h2>Từ khoá nổi bật</h2>
          <div className="app-chip-row">{words.map((w) => chip(search === w, '', w, () => setSearch(search === w ? '' : w)))}</div>
        </section>
      )}
      {mine && (
        <form className="app-com__mine" onSubmit={(e) => { e.preventDefault(); mask.save(mask.nick, company) }}>
          {mask.company
            ? <><b translate="no">{mask.company}</b><a className="app-link-btn" href={appWebHref(companyPath(mask.company))}>Xem đánh giá</a><button type="button" className="app-link-btn" onClick={() => { setCompany(''); mask.save(mask.nick, '') }}>Đổi</button></>
            : <><input value={company} required maxLength={80} placeholder="Bạn làm ở công ty nào?" aria-label="Tên công ty" onChange={(e) => setCompany(e.target.value)} /><button type="submit" className="app-btn app-btn--primary">Xem</button></>}
        </form>
      )}
      {loading ? <p className="app-state" role="status">Đang tải bài viết…</p>
        : loadError ? <p className="app-state" role="alert">{loadError}</p>
        : mine && !mask.company ? <p className="app-state">Chọn công ty để xem chuyện của đồng nghiệp. Tên công ty chỉ lưu trên máy này.</p>
        : shown.length === 0 ? <p className="app-state">Chưa có bài nào ở đây.</p>
        : (
          <ul className="app-com__list">
            {shown.map((p) => {
              const ch = channelOf(p)
              return (
                <li key={p.id}><Link className="app-com__post" to={`/cong-dong/${p.id}`} data-testid="app-com-post">
                  <span className="app-com__badge">{ch.icon} <span>{ch.label}</span></span>
                  <strong translate="no">{tr(p.id, p.title)}</strong>
                  <span className="app-com__snippet" translate="no">{tr(p.id, p.body)}</span>
                  <small className="app-com__meta"><span><span translate="no">{p.company || p.authorName}</span> · <span>{timeAgo(p.createdAt)}</span></span>
                    {p.photoUrls.length > 0 && <ImageIcon size={13} aria-label="Có ảnh" />}
                    <span><Eye size={13} aria-hidden /> {p.views}</span><span><Heart size={13} aria-hidden /> {p.likes}</span><span><MessageSquare size={13} aria-hidden /> {p.commentsCount}</span></small>
                </Link></li>
              )
            })}
          </ul>
        )}
      {!mine && (
        <section className="app-com__reviews" aria-label="Đánh giá công ty"><h2>Đánh giá công ty</h2>
          {companies.map((c) => <a key={c.company} href={appWebHref(companyPath(c.company))}><b translate="no">{c.company}</b><span>★ {score1(c.score)} ({c.count})</span><ChevronRight size={16} aria-hidden /></a>)}
          <form className="app-com__mine" onSubmit={openReview}><input value={reviewOf} required maxLength={80} placeholder="VD: Highlands Coffee" aria-label="Tên công ty" onChange={(e) => setReviewOf(e.target.value)} /><button type="submit" className="app-btn app-btn--primary">Xem đánh giá</button></form>
        </section>
      )}
      <button type="button" className="app-com__fab" onClick={write}><MessageCircle size={18} aria-hidden />Viết bài</button>
      {composing && user && <Suspense fallback={null}><PostComposer userId={user.id} channel={channel} onClose={() => setComposing(false)} onCreated={() => { void reload() }} /></Suspense>}
    </div>
  )
}
