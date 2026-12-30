import { useState, type FormEvent, type ReactNode } from 'react'
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router-dom'
import { AtSign, ChevronLeft, Eye, EyeOff } from 'lucide-react'
import { sanitizeInternalRedirect, useAuth } from '../../context/AuthContext'
import { useSignup } from '../../context/useSignup'
import { checkIsEmployer } from '../../lib/accountRoles'
import { GoogleIcon } from '../../lib/GoogleIcon'
import { useLang } from '../../lib/i18n'
import { supabase } from '../../lib/supabase'
import { ZaloIcon } from '../../lib/ZaloIcon'
import { appWebHref } from '../webLink'
import '../login.css'

// 로그인·가입 — 웹(pages/Login·Signup)과 같은 화면·같은 문구·같은 처리(대표 2026-12-30 "동일하게"). 가입 흐름은 context/useSignup 한 곳을 같이 쓴다.
const ZALO = Boolean(import.meta.env.VITE_ZALO_APP_ID)

function PasswordInput({ label, value, onChange, autoComplete, placeholder }: { label: string; value: string; onChange: (v: string) => void; autoComplete: string; placeholder?: string }) {
  const [shown, setShown] = useState(false)
  return (
    <span className="app-login__pw">
      <input className="app-login__input" aria-label={label} type={shown ? 'text' : 'password'} value={value} onChange={(e) => onChange(e.target.value)} autoComplete={autoComplete} placeholder={placeholder} />
      <button type="button" className="app-icon-btn" aria-label={shown ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'} onClick={() => setShown((v) => !v)}>{shown ? <EyeOff size={20} aria-hidden /> : <Eye size={20} aria-hidden />}</button>
    </span>
  )
}

function AuthBar({ title, onBack }: { title: string; onBack?: () => void }) {
  const navigate = useNavigate()
  return <header className="app-pagebar"><button type="button" className="app-icon-btn" aria-label="Quay lại" onClick={onBack ?? (() => navigate(-1))}><ChevronLeft size={24} aria-hidden /></button><h1 className="app-pagebar__title">{title}</h1></header>
}

const Logo = () => <img className="app-login__logo" src="/images/logo-wordmark.webp" alt="" width={707} height={260} />

/** 큰 단추 세 개(Zalo·Google·이메일). 이메일은 눌러야 칸이 열린다. */
function Ways({ onZalo, onGoogle, emailLabel, onEmail }: { onZalo: () => void; onGoogle: () => void; emailLabel: string; onEmail?: () => void }) {
  return (
    <>
      {ZALO && <button type="button" className="app-login__way app-login__way--zalo" onClick={onZalo}><ZaloIcon size={22} />Bắt đầu ngay với Zalo</button>}
      <button type="button" className="app-login__way" onClick={onGoogle}><GoogleIcon size={22} />Tiếp tục với Google</button>
      {onEmail && <button type="button" className="app-login__way app-login__way--email" onClick={onEmail}><AtSign size={22} aria-hidden />{emailLabel}</button>}
      {!onEmail && <div className="app-login__or"><span>hoặc</span></div>}
    </>
  )
}

export function LoginScreen() {
  const navigate = useNavigate()
  const { login, loginWithZalo, loginWithGoogle } = useAuth()
  const [params] = useSearchParams()
  const redirect = sanitizeInternalRedirect(params.get('redirect'))
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [emailOpen, setEmailOpen] = useState(false)

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    setError(null)
    if (!email.trim() || !password.trim()) { setError('Vui lòng điền email và mật khẩu.'); return }
    setBusy(true)
    const res = await login(email.trim(), password)
    if (!res.ok) { setBusy(false); setError('Email hoặc mật khẩu không đúng.'); return }
    let target = redirect
    if (!target) {
      // 역할은 클라이언트 값(user_metadata)이 아니라 서버 account_roles로 판정한다(웹 Login과 같음).
      const { data } = await supabase.auth.getUser()
      const uid = data.user?.id
      const isEmployer = uid ? await checkIsEmployer(uid).catch(() => false) : false
      target = isEmployer ? '/biz' : '/'
    }
    setBusy(false)
    navigate(target, { replace: true })
  }

  return (
    <div className="app-page" data-testid="app-login">
      <AuthBar title="Đăng nhập" />
      <div className="app-login">
        <Logo />
        <p className="app-login__lead"><span>Đăng nhập ngay</span><span>và tìm việc làm quanh bạn!</span></p>
        <form className="app-login__form" onSubmit={submit} noValidate>
          <Ways onZalo={() => loginWithZalo(redirect)} onGoogle={() => loginWithGoogle(redirect)} emailLabel="Đăng nhập bằng email" onEmail={emailOpen ? undefined : () => setEmailOpen(true)} />
          {emailOpen && (
            <>
              <input className="app-login__input" aria-label="Email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="Email" autoComplete="email" autoFocus />
              <PasswordInput label="Mật khẩu" value={password} onChange={setPassword} autoComplete="current-password" placeholder="Mật khẩu" />
              <p className="app-login__forgot"><a href={appWebHref('/quen-mat-khau')}>Quên mật khẩu?</a></p>
              {error && <p className="app-form__error" role="alert">{error}</p>}
              <button type="submit" className="app-login__submit" disabled={busy}>{busy ? 'Đang đăng nhập...' : 'Đăng nhập'}</button>
            </>
          )}
          <p className="app-login__foot">Chưa có tài khoản?{' '}<Link to={'/dang-ky' + (redirect ? `?redirect=${encodeURIComponent(redirect)}` : '')}>Đăng ký</Link></p>
        </form>
      </div>
    </div>
  )
}

function RoleCard({ kind, title, desc, img, action, onClick }: { kind: 'seeker' | 'employer'; title: string; desc: string; img: string; action: string; onClick: () => void }) {
  return (
    <button type="button" className={`app-login__role app-login__role--${kind}`} onClick={onClick}>
      <strong>{title}</strong>
      <span className="app-login__role-desc">{desc}</span>
      <img src={img} alt="" />
      <span className="app-login__role-btn">{action}</span>
    </button>
  )
}

export function SignupScreen() {
  const { lang } = useLang()
  const [params] = useSearchParams()
  const redirect = sanitizeInternalRedirect(params.get('redirect'))
  const s = useSignup({ employerHome: '/biz', seekerHome: redirect ?? '/' })

  if (s.waiting) return <p className="app-state" role="status">Đang tải…</p>
  if (s.leave) return <Navigate to={s.leave} replace />

  const foot = <p className="app-login__foot">Đã có tài khoản?{' '}<Link to={'/dang-nhap' + (redirect ? `?redirect=${encodeURIComponent(redirect)}` : '')}>Đăng nhập</Link></p>
  const page = (body: ReactNode, onBack?: () => void) => (
    <div className="app-page" data-testid="app-signup"><AuthBar title="Đăng ký" onBack={onBack} /><div className="app-login"><Logo />{body}</div></div>
  )

  if (s.step === 'choose') {
    return page(
      <>
        <p className="app-login__sub">{s.from ? 'Bạn chưa có tài khoản. Hãy chọn loại tài khoản để đăng ký.' : 'Tạo tài khoản miễn phí và bắt đầu ngay hôm nay'}</p>
        <div className="app-login__roles">
          <RoleCard kind="seeker" title="Tìm việc làm" desc="Đăng CV và tìm việc làm phù hợp với bạn" img="/images/mascot.webp" action="Đăng ký tìm việc" onClick={() => s.chooseRole('seeker')} />
          <RoleCard kind="employer" title="Tuyển dụng" desc="Đăng tin tuyển dụng và tìm nhân tài" img="/images/mascot-blue.webp" action="Đăng ký tuyển dụng" onClick={() => s.chooseRole('employer')} />
        </div>
        {foot}
      </>,
    )
  }

  const title = s.role === 'seeker' ? 'Đăng ký tìm việc' : 'Đăng ký tuyển dụng'
  const terms = <a href={appWebHref('/dieu-khoan')} target="_blank" rel="noreferrer">Điều khoản sử dụng</a>
  const privacy = <a href={appWebHref('/chinh-sach-bao-mat')} target="_blank" rel="noreferrer">Chính sách bảo mật</a>
  const agree = (
    <label className="app-login__agree">
      <input type="checkbox" checked={s.consent} onChange={(e) => s.changeConsent(e.target.checked)} />
      <span>{lang === 'ko' ? <>{terms}과 {privacy}에 동의합니다. (필수)</> : lang === 'en' ? <>I agree to the {terms} and {privacy}. (Required)</> : <>Tôi đồng ý với {terms} và {privacy}. (Bắt buộc)</>}</span>
    </label>
  )
  const error = s.error && <p className="app-form__error" role="alert">{s.error}</p>

  // Google 단추로 처음 온 계정: 종류를 골랐으니 약관 동의만 받는다
  if (s.googleNew) {
    return page(
      <>
        <h2 className="app-login__title">{title}</h2>
        <div className="app-login__form">
          <p className="app-login__note"><span>Tài khoản Google</span>: <strong>{s.user?.email}</strong></p>
          {error}
          {agree}
          <button type="button" className="app-login__submit" disabled={s.loading} onClick={s.finishGoogle}>{s.loading ? 'Đang tạo tài khoản...' : 'Hoàn tất đăng ký'}</button>
          <p className="app-login__foot"><button type="button" onClick={s.useOtherAccount}>Dùng tài khoản khác</button></p>
        </div>
      </>, s.backToChoose,
    )
  }
  return page(
    <>
      <h2 className="app-login__title">{title}</h2>
      <form className="app-login__form" onSubmit={s.onSubmit} noValidate>
        {error}
        <Ways onZalo={s.withZalo} onGoogle={s.withGoogle} emailLabel="Đăng ký bằng email" onEmail={s.emailOpen ? undefined : s.openEmail} />
        {s.emailOpen && (
          <>
            <input className="app-login__input" aria-label="Họ và tên" value={s.name} onChange={(e) => s.setName(e.target.value)} placeholder="Họ và tên" autoComplete="name" />
            <input className="app-login__input" aria-label="Email" type="email" value={s.email} onChange={(e) => s.setEmail(e.target.value)} placeholder="Email" autoComplete="email" />
            <PasswordInput label="Mật khẩu" value={s.password} onChange={s.setPassword} autoComplete="new-password" placeholder="Mật khẩu (tối thiểu 6 ký tự)" />
            <PasswordInput label="Xác nhận mật khẩu" value={s.confirmPassword} onChange={s.setConfirmPassword} autoComplete="new-password" placeholder="Nhập lại mật khẩu" />
          </>
        )}
        {agree}
        {s.emailOpen && <button type="submit" className="app-login__submit" disabled={s.loading}>{s.loading ? 'Đang tạo tài khoản...' : title}</button>}
        {foot}
      </form>
    </>, s.backToChoose,
  )
}
