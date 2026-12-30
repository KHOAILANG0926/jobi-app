import { useEffect, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { needsGoogleSignup } from '../lib/accountSecurity'
import { supabase } from '../lib/supabase'
import { sanitizeInternalRedirect, useAuth, type UserRole } from './AuthContext'

/** 회원가입 흐름 한 곳 — 웹(pages/Signup)과 앱(app/account/LoginScreens)이 같이 쓴다. 화면 모양과 가입 뒤 갈 곳만 각자 정한다. */
export function useSignup({ employerHome, seekerHome }: { employerHome: string; seekerHome: string }) {
  const navigate = useNavigate()
  const { signup, user, loading: authLoading, logout, loginWithZalo, loginWithGoogle } = useAuth()
  const [searchParams] = useSearchParams()

  const roleParam = searchParams.get('role') as UserRole | null
  const redirectTo = searchParams.get('redirect') || (roleParam === 'employer' ? employerHome : '/')

  const [step, setStep] = useState<'choose' | 'form'>(roleParam ? 'form' : 'choose')
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [role, setRole] = useState<UserRole>(roleParam === 'employer' ? 'employer' : 'seeker')
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)
  const [emailOpen, setEmailOpen] = useState(false)
  const [consent, setConsent] = useState(false)

  // 기업 가입에서 Google로 갔다가 돌아온 경우: 새 계정이면 기업으로 정하고, 전에 구직자로 가입한 계정이면 알려 준다
  const [googleEmployer, setGoogleEmployer] = useState(() => sessionStorage.getItem('google_role') === 'employer')
  const needsRole = googleEmployer && user?.role === 'seeker'
  useEffect(() => {
    if (!user || sessionStorage.getItem('google_role') !== 'employer') return
    sessionStorage.removeItem('google_role')
    if (user.role === 'employer') return
    void (async () => {
      const { data } = await supabase.auth.getSession()
      const res = await fetch('/api/google-role', { method: 'POST', headers: { Authorization: `Bearer ${data.session?.access_token ?? ''}` } }).catch(() => null)
      if (res?.ok) {
        await supabase.auth.refreshSession()
        setGoogleEmployer(false)
      } else {
        setError(res?.status === 409
          ? 'Tài khoản Google này đã được dùng để tìm việc. Vui lòng đăng ký tuyển dụng bằng email.'
          : 'Đăng ký chưa hoàn tất. Vui lòng thử lại.')
      }
    })()
  }, [user])

  // 로그인 화면의 단추로 처음 온 사람(moi=google|zalo): Google은 계정이 이미 만들어져 있어 종류·동의만 받고, 전부터 있던 계정은 바로 보낸다
  const from = searchParams.get('moi')
  const [fresh, setFresh] = useState<boolean | null>(from === 'google' ? null : false)
  useEffect(() => {
    if (from !== 'google' || !user) return
    supabase.auth.getSession().then(({ data }) => setFresh(needsGoogleSignup(data.session?.user)))
  }, [from, user])

  const finishGoogle = async () => {
    if (!agreed()) return
    setLoading(true)
    const { data } = await supabase.auth.getSession()
    if (role === 'employer') {
      const res = await fetch('/api/google-role', { method: 'POST', headers: { Authorization: `Bearer ${data.session?.access_token ?? ''}` } }).catch(() => null)
      if (!res?.ok) { setLoading(false); setError('Đăng ký chưa hoàn tất. Vui lòng thử lại.'); return }
      await supabase.auth.refreshSession()
    }
    await supabase.auth.updateUser({ data: { terms_agreed_at: new Date().toISOString() } })
    navigate(role === 'employer' ? employerHome : sanitizeInternalRedirect(searchParams.get('redirect')) ?? seekerHome, { replace: true })
  }

  // leave = 이미 가입된 사람을 보낼 곳, waiting = 계정을 확인하는 중(아무것도 그리지 않음)
  const waiting = from === 'google' && (authLoading || (!!user && fresh === null))
  const googleNew = from === 'google' && !!user && fresh === true
  const leave = from === 'google' && user && fresh === false
    ? sanitizeInternalRedirect(searchParams.get('redirect')) ?? (user.role === 'employer' ? employerHome : seekerHome)
    : user && !waiting && !needsRole && !googleNew ? (user.role === 'employer' ? employerHome : seekerHome) : null

  const chooseRole = (r: UserRole) => {
    setRole(r)
    setStep('form')
  }

  function agreed() {
    setError(consent ? null : 'Vui lòng đồng ý với Điều khoản sử dụng và Chính sách bảo mật.')
    return consent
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
    if (!agreed()) return
    setLoading(true)
    const result = await signup(name.trim(), email.trim(), password, role)
    setLoading(false)
    if (!result.ok) {
      setError(result.error)
      return
    }
    navigate(role === 'employer' ? redirectTo : seekerHome, { replace: true })
  }

  const oauthBack = searchParams.get('redirect') ?? (role === 'seeker' && seekerHome !== '/' ? seekerHome : undefined)
  const withZalo = () => { if (agreed()) loginWithZalo(oauthBack, role) }
  const withGoogle = () => { if (agreed()) loginWithGoogle(oauthBack, role) }
  const useOtherAccount = () => { void logout().then(() => navigate('/dang-nhap', { replace: true })) }
  const backToChoose = () => { setStep('choose'); setEmailOpen(false); setError(null) }
  const changeConsent = (v: boolean) => { setConsent(v); setError(null) }

  return {
    user, role, from, step, leave, waiting, googleNew, error, loading,
    name, setName, email, setEmail, password, setPassword, confirmPassword, setConfirmPassword,
    emailOpen, openEmail: () => setEmailOpen(true), consent, changeConsent,
    chooseRole, backToChoose, withZalo, withGoogle, finishGoogle, useOtherAccount, onSubmit,
  }
}
