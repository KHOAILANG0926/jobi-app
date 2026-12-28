/** 메인 맨 위 유료 자리(A등급) 신청 — 대표 2026-12-28: 1주 500.000đ, 2주 900.000đ. 입금은 관리자가 통장에서 확인하고 직접 올린다. */
export const PREMIUM_PLANS = [
  { weeks: 1, label: '1 tuần', amount: 500_000 },
  { weeks: 2, label: '2 tuần', amount: 900_000 },
] as const
export type PremiumPlan = (typeof PREMIUM_PLANS)[number]

export const formatVnd = (amount: number) => `${String(amount).replace(/\B(?=(\d{3})+$)/g, '.')}đ`

/** 이체 내용 — 관리자가 통장에서 어느 공고 입금인지 찾는 글자(은행 앱이 받는 영문·숫자만). */
export const transferCode = (jobId: string, weeks: number) => `NB${jobId.replace(/^sb-/, '')}T${weeks}`

export interface BankAccount { bin: string; bankName: string; account: string; holder: string }

/** 계좌는 코드에 두지 않고 Vercel 환경변수로만 받는다. 하나라도 비거나 모양이 틀리면 null → QR 없이 '연락드리겠다' 안내. */
export function readBankAccount(env: Record<string, string | undefined>): BankAccount | null {
  const read = (name: string) => env[name]?.trim() ?? ''
  const bank = { bin: read('VITE_PAY_BANK_BIN'), bankName: read('VITE_PAY_BANK_NAME'), account: read('VITE_PAY_ACCOUNT'), holder: read('VITE_PAY_HOLDER') }
  return /^\d{6}$/.test(bank.bin) && /^[A-Za-z0-9]{4,19}$/.test(bank.account) && bank.bankName && bank.holder ? bank : null
}

const field = (id: string, value: string) => `${id}${String(value.length).padStart(2, '0')}${value}`

/** CRC-16/CCITT-FALSE (EMVCo QR 검사값) */
function crc16(text: string): string {
  let crc = 0xffff
  for (const ch of text) {
    crc ^= ch.charCodeAt(0) << 8
    for (let i = 0; i < 8; i++) crc = crc & 0x8000 ? ((crc << 1) ^ 0x1021) & 0xffff : (crc << 1) & 0xffff
  }
  return crc.toString(16).toUpperCase().padStart(4, '0')
}

/** VietQR(NAPAS 계좌이체) 글자 — 은행 앱에 금액·이체 내용이 채워진다. 외부 QR 사이트를 부르지 않는다. */
export function vietQrPayload(bank: Pick<BankAccount, 'bin' | 'account'>, amount?: number, content?: string): string {
  const beneficiary = field('00', bank.bin) + field('01', bank.account)
  const merchant = field('00', 'A000000727') + field('01', beneficiary) + field('02', 'QRIBFTTA')
  const body = field('00', '01') + field('01', amount ? '12' : '11') + field('38', merchant) + field('53', '704')
    + (amount ? field('54', String(amount)) : '') + field('58', 'VN')
    + (content ? field('62', field('08', content)) : '') + '6304'
  return body + crc16(body)
}

/** 신청할 때 미리 알릴 것: noSalary = 금액이 없어 메인 카드에 못 나옴(mainCardJobs), endsEarly = 접수 마감이 유료 기간보다 먼저 끝남. */
export function orderNotice(job: { hasSalary: boolean; deadline: string }, weeks: number, now = Date.now()): 'noSalary' | 'endsEarly' | null {
  if (!job.hasSalary) return 'noSalary'
  const until = new Date(now + weeks * 7 * 86_400_000).toISOString().slice(0, 10)
  return /^\d{4}-\d\d-\d\d/.test(job.deadline) && job.deadline.slice(0, 10) < until ? 'endsEarly' : null
}
