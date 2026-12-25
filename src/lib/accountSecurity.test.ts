import { loginMethodOf, passwordProblem } from './accountSecurity.ts'
function equal(a: unknown, b: unknown, m: string) { if (a !== b) throw new Error(`${m}: ${String(a)} != ${String(b)}`) }

equal(loginMethodOf({ app_metadata: { provider: 'email', zalo_id: 'z1' }, identities: [{ provider: 'email' }] }), 'zalo', 'Zalo 계정은 email 방식으로 만들어져도 Zalo')
equal(loginMethodOf({ app_metadata: { provider: 'google' }, identities: [{ provider: 'google' }] }), 'google', 'Google 계정')
equal(loginMethodOf({ app_metadata: { provider: 'email' }, identities: [{ provider: 'email' }, { provider: 'google' }] }), 'password', '이메일과 Google을 함께 쓰면 비밀번호가 있다')
equal(loginMethodOf({ app_metadata: { providers: ['email'] } }), 'password', '이메일 계정')

equal(passwordProblem('', 'abcdef', 'abcdef'), 'Vui lòng điền đầy đủ thông tin.', '빈 칸')
equal(passwordProblem('old123', 'abc', 'abc'), 'Mật khẩu tối thiểu 6 ký tự.', '짧음')
equal(passwordProblem('old123', 'abcdef', 'abcdeg'), 'Mật khẩu xác nhận không khớp.', '두 칸 다름')
equal(passwordProblem('abcdef', 'abcdef', 'abcdef'), 'Mật khẩu mới phải khác mật khẩu hiện tại.', '같은 비밀번호')
equal(passwordProblem('old123', 'abcdef', 'abcdef'), null, '정상')
console.log('accountSecurity ok')
