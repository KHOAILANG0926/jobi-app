import { useEffect, useMemo, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import './PostJob.css'
import './QuickPost.css'
import { shrinkImage } from '../lib/imageResize'
import { phonesIn } from '../lib/jobDescriptionBuild'
import { useT } from '../lib/i18n'
import { findRegionCenter } from '../lib/jobCoords'
import VietMapPinPicker from '../components/job-form/VietMapPinPicker'

// 간편공고 등록(대표 2026-12-28 "구인하는 사람들이 간편하게 올리면 우리가 가공만 하면 되잖아"): Zalo 채용방에 글을 던지듯 한 칸에 적거나 말하고 보내면 끝.
// 데모: 화면만 있고 저장·전송은 하지 않는다. 적용할 때 받는 곳(api/intake)의 기존 판정으로 잇는다.
type Speech = { lang: string; continuous: boolean; interimResults: boolean; start(): void; stop(): void
  onresult: ((e: { resultIndex: number; results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal: boolean }> }) => void) | null
  onend: (() => void) | null; onerror: (() => void) | null }
const speechClass = () => {
  const w = window as unknown as { SpeechRecognition?: new () => Speech; webkitSpeechRecognition?: new () => Speech }
  return w.SpeechRecognition ?? w.webkitSpeechRecognition
}

export function QuickPost() {
  const t = useT()
  const [text, setText] = useState('')
  const [phone, setPhone] = useState('')
  const [photos, setPhotos] = useState<string[]>([])
  const [listening, setListening] = useState(false)
  const [canSpeak, setCanSpeak] = useState(false)
  const [notice, setNotice] = useState('')
  const [mapOpen, setMapOpen] = useState(false)
  const [pin, setPin] = useState<{ lat: number; lng: number } | null>(null)
  const [askPhone, setAskPhone] = useState(false)
  const [sent, setSent] = useState(false)
  const speech = useRef<Speech | null>(null)
  const fileRef = useRef<HTMLInputElement>(null)
  useEffect(() => { setCanSpeak(!!speechClass()); return () => speech.current?.stop() }, [])

  // 지도는 적은 글의 지역에서 연다(없으면 박닌). 핀은 올리는 사람이 직접 찍은 것만 — 지역 가운데를 근무지로 쓰지 않는다.
  const center = useMemo(() => findRegionCenter(text) ?? { lat: 21.1861, lng: 106.0763 }, [mapOpen]) // eslint-disable-line react-hooks/exhaustive-deps
  const useHere = () => navigator.geolocation?.getCurrentPosition(
    (p) => { setNotice(''); setPin({ lat: p.coords.latitude, lng: p.coords.longitude }) },
    () => setNotice('Không lấy được vị trí hiện tại. Hãy bấm trực tiếp trên bản đồ.'), { enableHighAccuracy: true, timeout: 10000 })

  const speak = () => {
    if (listening) { speech.current?.stop(); return }
    const Recognition = speechClass()
    if (!Recognition) return
    const s = new Recognition()
    s.lang = 'vi-VN'; s.continuous = true; s.interimResults = false
    s.onresult = (e) => {
      let said = ''
      for (let i = e.resultIndex; i < e.results.length; i++) if (e.results[i].isFinal) said += e.results[i][0].transcript.trim() + ' '
      if (said) setText((v) => (v && !/\s$/.test(v) ? v + ' ' : v) + said)
    }
    s.onend = () => setListening(false)
    s.onerror = () => { setListening(false); setNotice('Không nghe được. Hãy dùng micro trên bàn phím hoặc gõ chữ.') }
    speech.current = s
    setNotice('')
    try { s.start(); setListening(true) } catch { setListening(false) }
  }

  const addPhotos = async (list: ArrayLike<File> | null) => {
    try {
      setNotice('')
      const added = await Promise.all(Array.from(list ?? []).slice(0, 4 - photos.length).map(async (f) => URL.createObjectURL(await shrinkImage(f))))
      setPhotos((ps) => [...ps, ...added].slice(0, 4))
    } catch { setNotice('Không đọc được ảnh.') }
  }

  const images = (list: FileList | undefined | null) => Array.from(list ?? []).filter((f) => f.type.startsWith('image/'))
  // Ctrl+V는 화면 어디서나: 사진이면 사진 칸에, 글이면 평소처럼 글 칸에.
  const latest = useRef(addPhotos)
  latest.current = addPhotos
  useEffect(() => {
    const onPaste = (e: ClipboardEvent) => {
      const files = images(e.clipboardData?.files)
      if (files.length) { e.preventDefault(); void latest.current(files) }
    }
    window.addEventListener('paste', onPaste)
    return () => window.removeEventListener('paste', onPaste)
  }, [])
  // 붙여넣기 버튼: Zalo에서 복사한 글이나 사진을 한 번 눌러 넣는다(휴대폰은 길게 누르지 않아도 되게).
  const canPaste = typeof navigator !== 'undefined' && !!navigator.clipboard?.read
  const pasteNow = async () => {
    try {
      const files: File[] = []
      let said = ''
      for (const item of await navigator.clipboard.read()) {
        const kind = item.types.find((k) => k.startsWith('image/'))
        if (kind) files.push(new File([await item.getType(kind)], 'dan.png', { type: kind }))
        else if (item.types.includes('text/plain')) said += await (await item.getType('text/plain')).text()
      }
      setNotice(files.length || said.trim() ? '' : 'Chưa có gì để dán. Hãy sao chép tin hoặc ảnh trước.')
      if (said.trim()) setText((v) => (v.trim() ? `${v.trimEnd()}\n${said.trim()}` : said.trim()))
      if (files.length) await addPhotos(files)
    } catch { setNotice('Không dán được. Hãy nhấn giữ ô nội dung rồi chọn Dán.') }
  }

  const send = () => {
    speech.current?.stop()
    if (!text.trim() && !photos.length) { setNotice('Hãy viết, nói hoặc thêm ảnh tin tuyển dụng.'); return }
    // 사진이 있으면 그대로 받는다(번호·회사·급여는 우리가 사진에서 읽는다). 글만 있는데 번호가 없을 때만 묻는다.
    if (!photos.length && !phonesIn(`${text}\n${phone}`).length) { setAskPhone(true); setNotice('Còn thiếu số điện thoại hoặc Zalo.'); return }
    setNotice(''); setSent(true); window.scrollTo(0, 0)
  }
  const again = () => { setSent(false); setText(''); setPhotos([]); setPin(null); setMapOpen(false) }

  if (sent) return (
    <div className="pj qp">
      <div className="qp-done">
        <h1 className="pj__title">{t('Đã nhận tin của bạn')}</h1>
        <p>{t('Chúng tôi sẽ sắp xếp lại và đăng tin. Bạn không cần làm gì thêm.')}</p>
        <p className="pj-note">{t('Đây là bản thử: tin chưa được lưu và chưa được đăng.')}</p>
        <button type="button" className="qp-send" onClick={again}>{t('Đăng thêm tin khác')}</button>
        <Link className="pj-link" to="/">{t('Về trang chủ')}</Link>
      </div>
    </div>
  )

  return (
    <div className="pj qp" onDragOver={(e) => e.preventDefault()} onDrop={(e) => { const files = images(e.dataTransfer.files); if (files.length) { e.preventDefault(); void addPhotos(files) } }}>
      <h1 className="pj__title">{t('Đăng tin nhanh')}</h1>
      <p className="pj__lead">{t('Viết như khi gửi vào nhóm Zalo, hoặc chỉ cần gửi ảnh. Phần còn lại để chúng tôi lo.')}</p>
      <label className="qp-label" htmlFor="qp-text">{t('Nội dung tuyển dụng')}</label>
      <textarea id="qp-text" className="pj-textarea qp-text" value={text} onChange={(e) => setText(e.target.value)}
        placeholder={t('Ví dụ: Cần 50 công nhân nhà máy điện tử ở VSIP Bắc Ninh. Ca ngày 8h–20h, lương 12 triệu/tháng, có ký túc xá. Liên hệ 09xx xxx xxx')} />
      <div className="qp-tools">
        {canPaste && <button type="button" className="qp-tool" onClick={() => void pasteNow()}>{t('Dán')}</button>}
        {canSpeak && <button type="button" className="qp-tool" aria-pressed={listening} onClick={speak}>{t(listening ? 'Đang nghe… Bấm để dừng' : 'Nói')}</button>}
        <button type="button" className="qp-tool" disabled={photos.length >= 4} onClick={() => fileRef.current?.click()}>{t('Thêm ảnh')}</button>
        <input ref={fileRef} type="file" accept="image/*" multiple hidden onChange={(e) => { void addPhotos(e.target.files); e.target.value = '' }} />
      </div>
      {!canSpeak && <p className="pj-hint">{t('Muốn nói? Hãy bấm micro trên bàn phím điện thoại.')}</p>}
      {photos.length > 0 && (
        <div className="qp-photos">
          {photos.map((p, i) => (
            <div key={p}><img src={p} alt="" /><button type="button" aria-label={t('Xoá ảnh')} onClick={() => setPhotos((ps) => ps.filter((_, j) => j !== i))}>×</button></div>
          ))}
        </div>
      )}
      <div className="qp-place">
        <span className="qp-label">{t('Vị trí nơi làm việc')}</span>
        {!mapOpen ? (
          <button type="button" className="qp-tool qp-map-open" onClick={() => setMapOpen(true)}>{t('Chọn vị trí trên bản đồ')}</button>
        ) : (
          <div className="pj-map">
            <div className="pj-map__bar">
              <span role="status">{t(pin ? 'Đã chọn vị trí' : 'Bấm vào bản đồ để chọn đúng nơi làm việc')}</span>
              <span className="pj-line">
                <button type="button" onClick={useHere}>{t('◎ Vị trí hiện tại')}</button>
                {pin && <button type="button" onClick={() => setPin(null)}>{t('↻ Đặt lại')}</button>}
              </span>
            </div>
            <VietMapPinPicker value={pin} center={center} onChange={setPin} />
          </div>
        )}
      </div>
      {askPhone && (
        <>
          <label className="qp-label" htmlFor="qp-phone">{t('Số điện thoại hoặc Zalo')}</label>
          <input id="qp-phone" className="pj-input qp-phone" type="tel" inputMode="tel" autoComplete="tel" autoFocus value={phone} onChange={(e) => setPhone(e.target.value)} />
        </>
      )}
      {notice && <p className="pj-form-error qp-notice" role="alert">{t(notice)}</p>}
      <button type="button" className="qp-send" onClick={send}>{t('Gửi tin')}</button>
      <p className="pj-hint">{t('Không cần đăng ký. Không nhận tin thu phí hoặc tiền cọc của người lao động.')}</p>
    </div>
  )
}
