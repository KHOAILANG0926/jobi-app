import { useEffect, useState, type ChangeEvent, type FormEvent } from 'react'
import { X } from 'lucide-react'
import { CHANNELS, PHONE_MESSAGE, boardError, categoryOf, hasPhone } from '../../lib/communityBoard'
import { addPost, type ChannelKey } from '../../lib/communityStorage'
import { useT } from '../../lib/i18n'
import { useMask } from '../../lib/useCommunityMask'
import BottomSheet from '../ui/BottomSheet'

const MAX_PHOTOS = 4
const MAX_PHOTO_BYTES = 8 * 1024 * 1024
const ACCEPTED = ['image/jpeg', 'image/png', 'image/webp']

// 익명 글쓰기 — 웹 커뮤니티(components/community/boardParts.WriteModal)와 같은 채널·같은 검사·같은 저장 함수.
export default function PostComposer({ userId, channel, onClose, onCreated }: { userId: string; channel?: ChannelKey; onClose: () => void; onCreated: () => void }) {
  const t = useT()
  const mask = useMask()
  const [cat, setCat] = useState<ChannelKey>(channel ?? 'company')
  const [title, setTitle] = useState('')
  const [body, setBody] = useState('')
  const [nick, setNick] = useState<string>()
  const [company, setCompany] = useState<string>()
  const [photos, setPhotos] = useState<File[]>([])
  const [previews, setPreviews] = useState<string[]>([])
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    const urls = photos.map((f) => URL.createObjectURL(f))
    setPreviews(urls)
    return () => urls.forEach((u) => URL.revokeObjectURL(u))
  }, [photos])

  const onPhotos = (e: ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? [])
    e.target.value = ''
    if (!files.length) return
    if (photos.length + files.length > MAX_PHOTOS) { setError(`Chỉ được tối đa ${MAX_PHOTOS} ảnh.`); return }
    for (const f of files) {
      if (!ACCEPTED.includes(f.type)) { setError('Chỉ hỗ trợ ảnh JPG, PNG, WEBP.'); return }
      if (f.size > MAX_PHOTO_BYTES) { setError('Mỗi ảnh tối đa 8MB.'); return }
    }
    setError(''); setPhotos((prev) => [...prev, ...files])
  }

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    if (!title.trim()) { setError('Vui lòng nhập tiêu đề.'); return }
    if (!body.trim()) { setError('Vui lòng nhập nội dung.'); return }
    const name = (nick ?? mask.nick).trim(), co = (company ?? mask.company).trim()
    if (!name) { setError('Vui lòng nhập biệt danh.'); return }
    if ([title, body, name, co].some(hasPhone)) { setError(PHONE_MESSAGE); return }
    setBusy(true)
    try {
      await addPost({ category: categoryOf(cat), channel: cat, title: title.trim(), body: body.trim(), authorName: name, company: co || undefined }, userId, photos)
      mask.save(name, co)
      onCreated(); onClose()
    } catch (err) {
      setError(boardError(err, 'Không thể đăng bài, vui lòng thử lại.'))
    } finally { setBusy(false) }
  }

  return (
    <BottomSheet title="Viết bài ẩn danh" onClose={busy ? () => {} : onClose} full footer={<button type="submit" form="app-post-form" className="app-btn app-btn--primary" disabled={busy}>{busy ? 'Đang đăng…' : 'Đăng bài'}</button>}>
      <form id="app-post-form" className="app-form app-form--sheet" onSubmit={submit} noValidate>
        <div className="app-chip-row app-chip-row--wrap" role="group" aria-label="Kênh">
          {CHANNELS.map((c) => <button key={c.key} type="button" className={'app-chip' + (cat === c.key ? ' app-on' : '')} aria-pressed={cat === c.key} onClick={() => setCat(c.key)}>{c.icon} <span>{c.label}</span></button>)}
        </div>
        {error && <p className="app-form__error" role="alert">{error}</p>}
        <label className="app-field"><span>Tiêu đề *</span><input value={title} maxLength={100} onChange={(e) => setTitle(e.target.value)} /></label>
        <label className="app-field"><span>Nội dung *</span><textarea rows={6} value={body} placeholder={t('Kể chuyện chỗ làm của bạn. Đừng ghi tên thật hay số điện thoại của ai nhé.')} onChange={(e) => setBody(e.target.value)} /></label>
        <div className="app-field"><span>Ảnh (tối đa {MAX_PHOTOS} ảnh, mỗi ảnh ≤8MB)</span>
          <input type="file" accept="image/jpeg,image/png,image/webp" multiple onChange={onPhotos} disabled={photos.length >= MAX_PHOTOS} />
          {previews.length > 0 && <div className="app-com__previews">{previews.map((src, i) => <span key={src}><img src={src} alt="" /><button type="button" aria-label="Xoá ảnh" onClick={() => setPhotos((p) => p.filter((_, j) => j !== i))}><X size={14} aria-hidden /></button></span>)}</div>}
        </div>
        <label className="app-field"><span>Biệt danh</span><input value={nick ?? mask.nick} maxLength={40} onChange={(e) => setNick(e.target.value)} /></label>
        <label className="app-field"><span>Công ty (không bắt buộc)</span><input value={company ?? mask.company} maxLength={80} placeholder="VD: Highlands Coffee" onChange={(e) => setCompany(e.target.value)} /></label>
        <p className="app-cv__hint">Mọi người chỉ thấy công ty và biệt danh. Tài khoản của bạn không hiện ra.</p>
      </form>
    </BottomSheet>
  )
}
