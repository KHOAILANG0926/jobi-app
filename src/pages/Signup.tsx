import { Link, Navigate } from 'react-router-dom'
import { AtSign } from 'lucide-react'
import { useSignup } from '../context/useSignup'
import { PasswordField } from '../components/PasswordField'
import { GoogleIcon } from '../lib/GoogleIcon'
import { ZaloIcon } from '../lib/ZaloIcon'
import { useLang } from '../lib/i18n'
import { hasGuestCvEdited } from '../lib/accountMigrationStorage'
import './login.css'

const ZALO = Boolean(import.meta.env.VITE_ZALO_APP_ID)

export function Signup() {
  const { lang } = useLang()
  // 로그인하지 않고 쓰던 이력서가 있으면 구직자는 프로필로 돌아가 계정에 저장할지 고른다
  const {
    user, role, from, step, leave, waiting, googleNew, error, loading,
    name, setName, email, setEmail, password, setPassword, confirmPassword, setConfirmPassword,
    emailOpen, openEmail, consent, changeConsent,
    chooseRole, backToChoose, withZalo, withGoogle, finishGoogle, useOtherAccount, onSubmit,
  } = useSignup({ employerHome: '/bang-dieu-khien', seekerHome: hasGuestCvEdited() ? '/ho-so' : '/' })

  if (waiting) return null
  if (leave) return <Navigate to={leave} replace />

  if (step === 'choose') {
    return (
      <div className="signup-choose">
        <div className="signup-choose__head">
          <h1 className="signup-choose__title"><img src="/images/logo-wordmark.webp" alt="Việc gần tôi" width={707} height={260} /></h1>
          <p className="signup-choose__sub">{from ? 'Bạn chưa có tài khoản. Hãy chọn loại tài khoản để đăng ký.' : 'Tạo tài khoản miễn phí và bắt đầu ngay hôm nay'}</p>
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

  const terms = <a href="/dieu-khoan" target="_blank">Điều khoản sử dụng</a>
  const privacy = <a href="/chinh-sach-bao-mat" target="_blank">Chính sách bảo mật</a>
  // 단추 아래, 이메일 칸을 열면 가입 단추 바로 위
  const agree = (
    <label className="login-page__agree">
      <input type="checkbox" checked={consent} onChange={(e) => changeConsent(e.target.checked)} />
      <span>{lang === 'ko' ? <>{terms}과 {privacy}에 동의합니다. (필수)</> : lang === 'en' ? <>I agree to the {terms} and {privacy}. (Required)</> : <>Tôi đồng ý với {terms} và {privacy}. (Bắt buộc)</>}</span>
    </label>
  )
  if (googleNew) {
    return (
      <div className="page page--narrow auth-page login-page login-page--signup">
        <button type="button" className="login-page__back" onClick={backToChoose}>← Quay lại</button>
        <div className="login-page__intro">
          <img src="/images/logo-wordmark.webp" alt="" width={707} height={260} />
          <h1>{role === 'seeker' ? 'Đăng ký tìm việc' : 'Đăng ký tuyển dụng'}</h1>
        </div>
        <div className="form-card">
          <p className="login-page__note"><span>Tài khoản Google</span>: <strong>{user?.email}</strong></p>
          {error && <p className="form-error" role="alert">{error}</p>}
          {agree}
          <button type="button" className="btn btn--primary btn--block" disabled={loading} onClick={finishGoogle}>
            {loading ? 'Đang tạo tài khoản...' : 'Hoàn tất đăng ký'}
          </button>
          <p className="auth-page__footer"><button type="button" className="login-page__cancel" onClick={useOtherAccount}>Dùng tài khoản khác</button></p>
        </div>
      </div>
    )
  }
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
        {error && <p className="form-error" role="alert">{error}</p>}
        {ZALO && (
          <button type="button" className="btn-zalo-login" onClick={withZalo}>
            <ZaloIcon size={22} />
            Bắt đầu ngay với Zalo
          </button>
        )}
        <button type="button" className="login-page__google" onClick={withGoogle}>
          <GoogleIcon size={22} />
          Tiếp tục với Google
        </button>
        {!emailOpen ? (
          <>
            <button type="button" className="login-page__email" onClick={openEmail}>
              <AtSign size={22} aria-hidden />
              Đăng ký bằng email
            </button>
            {agree}
          </>
        ) : (
          <>
            <div className="auth-divider"><span>hoặc</span></div>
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
            {agree}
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
