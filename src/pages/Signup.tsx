import { useState } from 'react'
import { useNavigate, Link, Navigate, useLocation, useSearchParams } from 'react-router-dom'
import { useAuth, type UserRole } from '../context/AuthContext'
import { AtSign } from 'lucide-react'
import { PasswordField } from '../components/PasswordField'
import { ZaloIcon } from '../components/ZaloIcon'
import './login.css'

const ZALO = Boolean(import.meta.env.VITE_ZALO_APP_ID)

export function Signup() {
  const navigate = useNavigate()
  const { signup, user, loginWithZalo } = useAuth()
  const location = useLocation()
  const [searchParams, setSearchParams] = useSearchParams()

  const roleParam = searchParams.get('role') as UserRole | null
  const redirectTo = searchParams.get('redirect') || (roleParam === 'employer' ? '/bang-dieu-khien' : '/')

  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  // 고른 역할은 주소(?role=)에 둔다 — 브라우저 뒤로 가기로 고르기 화면에 돌아올 수 있다.
  const role: UserRole = roleParam === 'employer' ? 'employer' : 'seeker'
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)
  const [emailOpen, setEmailOpen] = useState(false)

  if (user) {
    return <Navigate to={user.role === 'employer' ? '/bang-dieu-khien' : '/'} replace />
  }

  const chooseRole = (next: UserRole) => {
    setEmailOpen(false)
    setError(null)
    setSearchParams((prev) => { prev.set('role', next); return prev }, { state: { fromChoose: true } })
  }
  const backToChoose = () => {
    if (location.state?.fromChoose) navigate(-1)
    else setSearchParams((prev) => { prev.delete('role'); return prev }, { replace: true })
  }

  const onSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError(null)
    if (!name.trim() || !email.trim() || !password.trim() || !confirmPassword.trim()) {
      setError('Vui lòng điền đầy đủ thông tin.')
      return
    }
    if (password.length < 6) {
      setError('Mật khẩu tối thiểu 6 ký tự.')
      return
    }
    if (password !== confirmPassword) {
      setError('Mật khẩu xác nhận không khớp.')
      return
    }
    setLoading(true)
    const result = await signup(name.trim(), email.trim(), password, role)
    setLoading(false)
    if (!result.ok) {
      setError(result.error)
      return
    }
    navigate(role === 'employer' ? redirectTo : '/', { replace: true })
  }

  if (!roleParam) {
    return (
      <div className="signup-choose">
        <div className="signup-choose__head">
          <h1 className="signup-choose__title"><img src="/images/logo-wordmark.webp" alt="Việc gần tôi" width={707} height={260} /></h1>
          <p className="signup-choose__sub">Tạo tài khoản miễn phí và bắt đầu ngay hôm nay</p>
        </div>

        <div className="signup-choose__cards">
          <button className="signup-role-card signup-role-card--seeker" onClick={() => chooseRole('seeker')}>
            <h2 className="signup-role-card__title">Tìm việc làm</h2>
            <p className="signup-role-card__desc">Đăng CV và tìm việc làm phù hợp với bạn</p>
            <div className="signup-role-card__mascot">
              <img src="/images/mascot.webp" alt="" />
            </div>
            <span className="signup-role-card__btn signup-role-card__btn--seeker">
              Đăng ký tìm việc
            </span>
          </button>

          <button className="signup-role-card signup-role-card--employer" onClick={() => chooseRole('employer')}>
            <h2 className="signup-role-card__title">Tuyển dụng</h2>
            <p className="signup-role-card__desc">Đăng tin tuyển dụng và tìm nhân tài</p>
            <div className="signup-role-card__mascot">
              <img src="/images/mascot-blue.webp" alt="" />
            </div>
            <span className="signup-role-card__btn signup-role-card__btn--employer">
              Đăng ký tuyển dụng
            </span>
          </button>
        </div>

        <div className="signup-choose__footer">
          <span>Đã có tài khoản?</span>
          <Link to="/dang-nhap" className="text-link">Đăng nhập ngay →</Link>
        </div>
      </div>
    )
  }

  // Zalo로 처음 들어오면 구직자 계정이 만들어진다(api/zalo-token.js) — 기업 회원은 이메일로만 가입한다.
  const zalo = ZALO && role === 'seeker'
  return (
    <div className="page page--narrow auth-page login-page login-page--signup">
      <button type="button" className="login-page__back" onClick={backToChoose}>
        ← Quay lại
      </button>
      <div className="login-page__intro">
        <img src="/images/logo-wordmark.webp" alt="" width={707} height={260} />
        <h1>{role === 'seeker' ? 'Đăng ký tìm việc' : 'Đăng ký tuyển dụng'}</h1>
      </div>
      <form className="form-card" onSubmit={onSubmit} noValidate>
        {zalo && (
          <button type="button" className="btn-zalo-login" onClick={() => loginWithZalo(searchParams.get('redirect') ?? undefined)}>
            <ZaloIcon size={22} />
            Bắt đầu ngay với Zalo
          </button>
        )}
        {zalo && !emailOpen ? (
          <button type="button" className="login-page__email" onClick={() => setEmailOpen(true)}>
            <AtSign size={22} aria-hidden />
            Đăng ký bằng email
          </button>
        ) : (
          <>
            {zalo && <div className="auth-divider"><span>hoặc</span></div>}
            <label className="field">
              <span className="field__label">Họ và tên</span>
              <input className="field__input" value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Họ và tên" autoComplete="name" />
            </label>
            <label className="field">
              <span className="field__label">Email</span>
              <input className="field__input" type="email" value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="Email" autoComplete="email" />
            </label>
            <PasswordField
              label="Mật khẩu"
              value={password}
              onChange={setPassword}
              placeholder="Mật khẩu (tối thiểu 6 ký tự)"
              autoComplete="new-password"
            />
            <PasswordField
              label="Xác nhận mật khẩu"
              value={confirmPassword}
              onChange={setConfirmPassword}
              placeholder="Nhập lại mật khẩu"
              autoComplete="new-password"
            />
            {error && <p className="form-error" role="alert">{error}</p>}
            <button type="submit" className="btn btn--primary btn--block" disabled={loading}>
              {loading ? 'Đang tạo tài khoản...' : role === 'seeker' ? 'Đăng ký tìm việc' : 'Đăng ký tuyển dụng'}
            </button>
          </>
        )}
        <p className="auth-page__footer">
          Đã có tài khoản?{' '}
          <Link to="/dang-nhap" className="text-link">Đăng nhập</Link>
        </p>
      </form>
    </div>
  )
}
