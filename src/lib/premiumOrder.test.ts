import { PREMIUM_PLANS, formatVnd, orderNotice, readBankAccount, transferCode, vietQrPayload } from './premiumOrder.ts'

function eq(got: unknown, want: unknown, note = '') { if (JSON.stringify(got) !== JSON.stringify(want)) throw new Error(`premiumOrder ${note}: ${JSON.stringify(got)} ≠ ${JSON.stringify(want)}`) }

eq(PREMIUM_PLANS.map(p => [p.weeks, formatVnd(p.amount)]), [[1, '500.000đ'], [2, '900.000đ']], '가격(대표 2026-12-28)')
eq(transferCode('sb-5942', 2), 'NB5942T2')

// 견본 문자열(계좌 0011012345678, 970403)과 글자 하나까지 같아야 한다.
eq(vietQrPayload({ bin: '970403', account: '0011012345678' }), '00020101021138570010A00000072701270006970403011300110123456780208QRIBFTTA53037045802VN63049E6F')
const paid = vietQrPayload({ bin: '970403', account: '0011012345678' }, 500000, 'NB5942T1')
eq([paid.startsWith('000201010212'), paid.includes('5406500000'), paid.includes('62120808NB5942T1')], [true, true, true], '금액·이체 내용')

const env = { VITE_PAY_BANK_BIN: ' 970403 ', VITE_PAY_BANK_NAME: 'Bank', VITE_PAY_ACCOUNT: '0011012345678', VITE_PAY_HOLDER: 'TEST' }
eq(readBankAccount(env)?.bin, '970403')
for (const key of Object.keys(env)) eq(readBankAccount({ ...env, [key]: '' }), null, `${key}가 없으면 QR 없음`)
eq(readBankAccount({}), null)

const now = Date.parse('2026-12-28T05:00:00Z')
eq(orderNotice({ hasSalary: false, deadline: '' }, 1, now), 'noSalary')
eq(orderNotice({ hasSalary: true, deadline: '2027-01-05' }, 1, now), null)
eq(orderNotice({ hasSalary: true, deadline: '2027-01-05' }, 2, now), 'endsEarly')
eq(orderNotice({ hasSalary: true, deadline: '' }, 2, now), null, '상시 모집')
console.log('premiumOrder: ok')
