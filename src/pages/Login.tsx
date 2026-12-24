import { useState } from 'react'
import { useNavigate, Link, useSearchParams, useLocation } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import { AtSign, Bookmark, FileText, MapPin, Smartphone } from 'lucide-react'
import { ZaloIcon } from '../components/ZaloIcon'
import { PasswordField } from '../components/PasswordField'
import { checkIsEmployer } from '../lib/accountRoles'
import { supabase } from '../lib/supabase'
import { useMobileLayout } from '../lib/useMobileLayout'
import './loginDesktop.css'

/**
 * 2026-09-20 사용자 지시("Đăng nhập이랑 Đăng ký가 똑같아 보인다") — 로그인
 * 화면에 있던 역할 선택 칩("🔍 Tìm việc/🏢 Tuyển dụng")과 "Xác nhận mật
 * khẩu"(비밀번호 재입력) 둘 다 원래 로그인의 목적과 안 맞아서 제거한다:
 * - 재입력 확인은 "새 비밀번호를 만들 때"(가입/재설정) 오타 방지용이지,
 *   이미 있는 비밀번호를 입력하는 로그인에는 의미가 없다.
 * - 역할은 이미 계정에 정해져 있으므로 로그인 시 다시 고를 필요가 없다
 *   — 로그인 성공 후 실제 서버 판정(checkIsEmployer, account_roles 기반
 *   — RequireEmployer.tsx와 동일한 신뢰 기준, user_metadata.role은 클라
 *   이언트가 스스로 바꿀 수 있어 신뢰하지 않음)으로 이동 위치를 정한다.
 */
export function Login() {
  const isMobile = useMobileLayout()
  const navigate = useNavigate()
  const location = useLocation()
  const { login, loginWithZalo } = useAuth()
  const [searchParams] = useSearchParams()

  // 두 경로 다 지원: JobDetail의 "지원하기"는 navigate state(state.from)로 넘기고,
  // ReportButton/RequireAdmin/RequireEmployer는 URL의 ?redirect=로 넘긴다 — state가
  // 있으면 그걸 우선하고, 없으면 기존 쿼리파라미터 방식으로 그대로 fallback한다.
  const stateFrom = (location.state as { from?: string } | null)?.from
  const explicitRedirect = stateFrom || searchParams.get('redirect')

  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)
  const [emailOpen, setEmailOpen] = useState(false)

  const onSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError(null)
    if (!email.trim() || !password.trim()) {
      setError('Vui lòng điền email và mật khẩu.')
      return
    }
    setLoading(true)
    const result = await login(email.trim(), password)
    if (!result.ok) {
      setLoading(false)
      setError('Email hoặc mật khẩu không đúng.')
      return
    }

    let target = explicitRedirect
    if (!target) {
      const { data } = await supabase.auth.getUser()
      const uid = data.user?.id
      const isEmployer = uid ? await checkIsEmployer(uid).catch(() => false) : false
      target = isEmployer ? '/bang-dieu-khien' : '/'
    }
    setLoading(false)
    navigate(target, { replace: true })
  }

  const v = isMobile ? 'f' : searchParams.get('v') ?? 'f', wide = v === 'a'
  return (
    <div className={`page page--narrow auth-page${` login-pc login-pc--${v}${v === 'b' ? ' login-pc--slim' : ''}`}`}>
      {v === 'c' && <video className="login-pc__video" src="/images/app-hero-workers-sound.mp4" poster="/images/app-hero-workers.webp" muted loop playsInline autoPlay aria-hidden />}
      {v === 'c' && <div className="login-pc__copy"><h2>Chào mừng bạn trở lại</h2><p>Xem việc làm mới quanh bạn</p></div>}
      {v === 'd' && <aside className="login-pc__brand"><img src="/images/logo-wordmark.webp" alt="" /><p>Chào mừng bạn trở lại</p></aside>}
      {v === 'e' && <img className="login-pc__logo" src="/images/logo-wordmark.webp" alt="" />}
      {wide && <aside className="login-pc__side">
        <h2>Chào mừng bạn trở lại</h2>
        <ul>
          <li><Bookmark size={18} aria-hidden /><span>Lưu việc làm bạn thích</span></li>
          <li><FileText size={18} aria-hidden /><span>Theo dõi đơn ứng tuyển</span></li>
          <li><MapPin size={18} aria-hidden /><span>Xem việc làm mới quanh bạn</span></li>
        </ul>
        <img src="/images/mascot.webp" alt="" />
      </aside>}
      {v === 'f' && <div className="login-pc__intro">
        <img src="/images/logo-wordmark.webp" alt="" />
        <p><span>Đăng nhập ngay</span><span>và tìm việc làm quanh bạn!</span></p>
      </div>}
      {v === 'b' && <img className="login-pc__peek" src="/images/mascot.webp" alt="" />}
      <header className="page-header">
        <h1 className="page-header__title">Đăng nhập</h1>
        <p className="page-header__lead">Chào mừng bạn trở lại</p>
      </header>
      <form className={`form-card${v === 'f' ? emailOpen ? ' is-email' : ' is-choice' : ''}`} onSubmit={onSubmit} noValidate>
        {(v === 'f' || !isMobile) && import.meta.env.VITE_ZALO_APP_ID && (
          <>
            <button type="button" className="btn-zalo-login" onClick={() => loginWithZalo(explicitRedirect ?? undefined)}>
              <ZaloIcon size={22} />
              {v === 'f' ? 'Bắt đầu ngay với Zalo' : 'Tiếp tục với Zalo'}
            </button>
            <div className="auth-divider"><span>hoặc</span></div>
          </>
        )}
        {v === 'f' && !emailOpen && <button type="button" className="login-pc__email" onClick={() => setEmailOpen(true)}>
          <AtSign size={22} aria-hidden />Đăng nhập bằng email
        </button>}
        {v === 'f' && !emailOpen && <button type="button" className="login-pc__email">
          <Smartphone size={22} aria-hidden />Đăng nhập bằng số điện thoại
        </button>}
        {error && <p className="form-error" role="alert">{error}</p>}

        <label className="field">
          <span className="field__label">Email *</span>
          <input
            className="field__input"
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder={v === 'f' ? 'Email' : 'example@email.com'}
            autoComplete="email"
          />
        </label>

        <PasswordField
          label="Mật khẩu *"
          value={password}
          onChange={setPassword}
          placeholder={v === 'f' ? 'Mật khẩu' : '••••••••'}
          autoComplete="current-password"
        />
        <p className="auth-page__forgot">
          <Link to="/quen-mat-khau" className="text-link">Quên mật khẩu?</Link>
        </p>

        <button type="submit" className="btn btn--primary btn--block" disabled={loading}>
          {loading ? 'Đang đăng nhập...' : 'Đăng nhập'}
        </button>

        {v !== 'f' && isMobile && import.meta.env.VITE_ZALO_APP_ID && (
          <>
            <div className="auth-divider"><span>hoặc</span></div>
            <button type="button" className="btn-zalo-login" onClick={() => loginWithZalo(explicitRedirect ?? undefined)}>
              <ZaloIcon size={22} />
              Đăng nhập bằng Zalo
            </button>
          </>
        )}

        <p className="auth-page__footer">
          Chưa có tài khoản?{' '}
          <Link to="/dang-ky" className="text-link">
            Đăng ký
          </Link>
        </p>
      </form>
    </div>
  )
}
