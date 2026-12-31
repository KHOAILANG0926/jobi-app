// 급여 글자 해석·급여순 묶기(#1171 블록화 — 08 검색·필터와 10 추천이 함께 쓰는 순수 계산).
// 예전에는 추천 설정 저장소(recommendStorage.ts) 안에 있어 검색·정렬이 추천 저장소에 의존했다. 내용은 그대로 옮겼다.
import type { Job } from '../types/job'
import { rolePayRows } from './jobQuyenLoi.ts'

// ---------------------------------------------------------------------------
// Salary parsing
// ---------------------------------------------------------------------------
// 2026-09-14 1차 수정(사용자 지시) — 실제 운영 데이터(local_jobs 활성 265건)
// 기준: 227건(86%)이 "15 - 20 triệu" 같은 "N - M triệu" 표기, 36건(14%)이
// "협의"/"thương lượng" 계열, 시급 명시 공고는 0건. 예전 코드는 "triệu"(백만)
// 단위를 전혀 해석 못 해 [15, 20]을 평균(17.5)낸 뒤 "avg < 500_000 → 시급"
// 휴리스틱에 걸려 시급 17.5원(!)으로 계산했었다. "협의"는 28,000원/시급,
// "건당"은 25,000원으로 없는 근거를 지어내던 것도 제거했다.
//
// 2026-09-14 2차 수정(같은 날, 후속 지시) — 1차 수정에서도 "Lương cao" 정렬
// 전용 parseSalaryToHourly()가 여전히 월급÷160/일급÷8라는 근거 없는 상수
// 환산을 남겨뒀었다("화면에 노출 안 되니 정렬 내부 근사치로는 허용"이라고
// 판단했으나, 사용자가 "화면 노출 여부와 관계없이 사용 금지"로 재지시) — 이제
// 정렬에서도 그런 환산을 완전히 제거한다. 대신 급여를 (통화, 지급 주기) 축으로
// 묶어 "같은 통화·같은 지급 단위" 안에서만 비교하고, 통화/단위가 다르거나
// 지급 주기를 알 수 없는 공고는 별도 집단으로 구분해 표시한다(아래
// groupJobsForSalarySort 참고) — 금액 배율(triệu/k)과 지급 주기(월/일/시간)는
// 서로 별개의 정보이므로, 배율 접미사가 있다고 지급 주기를 추정하지 않는다.
const MILLION = 1_000_000
const THOUSAND = 1_000

export interface SalaryRange {
  min: number
  max: number
}

export type SalaryCurrency = 'VND' | 'USD'
export type SalaryPeriod = 'hour' | 'day' | 'shift' | 'month' | 'unknown'

export interface SalaryInfo {
  /** 협의/건당(시간 근거 없음)/파싱 불가 등 금액 자체를 알 수 없으면 null —
   *  0과 혼동하지 않도록 별도로 구분한다. */
  range: SalaryRange | null
  isNegotiable: boolean
  /** "$"/"usd" 표기가 없으면 VND로 본다 — 이 저장소가 베트남 구인구직
   *  사이트이므로 통화 기호 부재는 "통화 불명"이 아니라 "베트남 동"이라는
   *  이 사이트의 기본 통화 관례로 취급한다(지급 주기처럼 금액 텍스트 안에서
   *  추정하는 것과는 다른 층위의 판단 — 사이트 전체의 고정 전제). */
  currency: SalaryCurrency
  /** 텍스트에 "/giờ"·"/ngày"·"/ca"·"/tháng" 등 지급 주기가 명시된 경우에만
   *  채운다. "triệu"/"k" 같은 금액 배율 접미사만으로는 지급 주기를 추정하지
   *  않는다 — 배율과 주기는 별개다(2026-09-14 사용자 지시). 이 필드가
   *  'unknown'이면 금액은 알아도 "월급인지 시급인지"는 모른다는 뜻이다.
   */
  period: SalaryPeriod
}

/** 협의/건당(시간 근거 없음) 등 금액 자체를 알 수 없는 표기. */
function isUnknownAmount(lower: string): boolean {
  return /thỏa thuận|thoả thuận|thương lượng|theo đơn|theo sản phẩm|\bkhoán\b/.test(lower)
}

/** "N.NNN"/"N,NNN"처럼 3자리씩 반복되는 자릿수 구분자와 "N.N"/"N,N"처럼
 *  1~2자리로 끝나는 소수점을 구분해서 숫자 토큰 하나를 정확한 값으로 바꾼다.
 *  베트남 공고는 "9.5 triệu"(소수점)와 "9.000.000đ"(자릿수 구분자), 드물게
 *  "$ 1,500"(영문식 자릿수 구분자)까지 섞여 있어 단순히 구분자를 전부
 *  지우면(예전 구현) "9.5"가 95가 되는 등 오차가 난다. */
function tokenToNumber(token: string): number {
  const m = token.match(/^(.*?)([.,])(\d+)$/)
  if (!m) return parseInt(token, 10)
  const [, head, , tail] = m
  if (tail.length >= 3) {
    // 마지막 구분자 뒤가 3자리 이상 → 자릿수 구분자였다. 전체를 정수로 합친다.
    return parseInt((head + tail).replace(/[.,]/g, ''), 10)
  }
  // 마지막 구분자 뒤가 1~2자리 → 소수점. 앞쪽에 남은 구분자(있다면)는 자릿수
  // 구분자이므로 마저 제거한다.
  return parseFloat(`${head.replace(/[.,]/g, '')}.${tail}`)
}

const NUMBER_TOKEN_RE = /\d{1,3}(?:[.,]\d{3})+(?:[.,]\d{1,2})?|\d+[.,]\d{1,2}(?!\d)|\d+/g
// 돈 단위가 붙은 금액(범위 포함) — 월급 필터(homeMapFilters)와 월급순이 이 하나로 읽는다(대표 2026-12-31).
// 원문 표기: "15 - 20 triệu", "15-30tr", "7tr5"(7,5 triệu), "6tr850", "8.000.000 – 10.000.000 VNĐ", "20 – 35+ triệu", "25k".
const AMOUNT = String.raw`\d{1,3}(?:[.,]\d{3})+(?:[.,]\d{1,2})?|\d+(?:[.,]\d{1,2})?`
const UNIT = String.raw`(triệu|trieu|tr|m|nghìn|nghin|k|vnđ|vnd|đồng|đong|dong|đ|₫)(?!\p{L})(\d{1,3}(?!\d))?`
const MONEY_RE = new RegExp(String.raw`(?<![\p{L}\d.,])(${AMOUNT})\+*\s*(?:${UNIT})?\+*(?:\s*(?:-|–|—|~|đến|đen|den|tới|toi)\s*(${AMOUNT})\+*\s*${UNIT})?`, 'gu')
// 단위 글자가 없어도 백만 이상을 자릿수대로 적은 금액("8.000.000/tháng")은 동 금액이다.
const FULL_DONG = /(?<![\p{L}\d.,])([1-9]\d{0,2}(?:[.,]\d{3}){2,})(?![\d.,]*\d)/gu

function withUnit(token: string, unit: string, rest?: string): number {
  if (unit === 'm' || unit.startsWith('tr')) {
    // "8,735tr"는 소수(8,735 triệu)이고, 이미 완성된 금액("8.000.000 triệu" 같은 오기)은 다시 곱하지 않는다.
    const value = /^\d{1,2}[.,]\d{3}$/.test(token) ? parseFloat(token.replace(',', '.')) : tokenToNumber(token)
    return value < 1000 ? Math.round((value + (rest ? Number(`0.${rest}`) : 0)) * MILLION) : value
  }
  const value = tokenToNumber(token)
  return /^(?:k|ngh)/.test(unit) && value < 100_000 ? value * THOUSAND : value
}

/** 글에서 돈 단위가 붙은 금액을 나온 순서대로. 시간·인원·근무일 같은 숫자는 읽지 않는다. */
export function readMoney(text: string): SalaryRange[] {
  const lower = (text || '').normalize('NFC').toLowerCase()
  const found = [...lower.matchAll(MONEY_RE)].flatMap((m) => {
    const unit = m[2] ?? m[5]
    if (!unit) return []
    const from = withUnit(m[1], unit, m[2] ? m[3] : undefined)
    const to = m[4] ? withUnit(m[4], m[5], m[6]) : from
    return from > 0 && to > 0 ? [{ min: Math.min(from, to), max: Math.max(from, to) }] : []
  })
  if (found.length) return found
  const full = [...lower.matchAll(FULL_DONG)].map((m) => tokenToNumber(m[1]))
  return full.length ? [{ min: Math.min(...full), max: Math.max(...full) }] : []
}

const USD_RE = /\$|usd\b/
const HOURLY_UNIT_RE = /đ\s*\/\s*(giờ|gio)|\/\s*(giờ|gio)|\/\s*h\b/
const DAILY_UNIT_RE = /\/\s*ngày\b/
const SHIFT_UNIT_RE = /\/\s*ca\b/
const MONTHLY_UNIT_RE = /\/\s*tháng\b/

/**
 * 급여 텍스트를 금액 범위 + 통화 + 지급 주기로 분해한다. 금액 배율(triệu/k)과
 * 지급 주기(월/일/시간/교대)는 서로 다른 신호에서 따로 읽는다 — "15 - 20
 * triệu"처럼 배율만 있고 지급 주기 표기가 전혀 없으면 period는 'unknown'이
 * 된다(금액이 크다고 월급으로, 작다고 시급으로 단정하지 않는다).
 */
export function parseSalaryInfo(salary: string): SalaryInfo {
  const lower = (salary || '').toLowerCase()
  const currency: SalaryCurrency = USD_RE.test(lower) ? 'USD' : 'VND'
  let period: SalaryPeriod = 'unknown'
  if (HOURLY_UNIT_RE.test(lower)) period = 'hour'
  else if (DAILY_UNIT_RE.test(lower)) period = 'day'
  else if (SHIFT_UNIT_RE.test(lower)) period = 'shift'
  else if (MONTHLY_UNIT_RE.test(lower)) period = 'month'

  if (!salary || isUnknownAmount(lower)) {
    return { range: null, isNegotiable: !!salary && isUnknownAmount(lower), currency, period }
  }

  // 돈 단위가 붙은 금액이 있으면 그것만 읽는다("299.000đ / 8 giờ"의 8은 금액이 아니다).
  const money = readMoney(lower).flatMap((r) => [r.min, r.max])
  // 단위 없는 숫자는 예전처럼 읽되, 동으로 1.000 미만("Hoa hồng 50%", "LƯƠNG UPTO 2X", 시각)은 급여 금액이 아니다.
  const least = currency === 'VND' ? 1000 : 1
  const scaled = money.length ? money : (lower.match(NUMBER_TOKEN_RE) ?? []).map(tokenToNumber).filter((n) => n >= least)
  if (scaled.length === 0) return { range: null, isNegotiable: false, currency, period }
  return { range: { min: Math.min(...scaled), max: Math.max(...scaled) }, isNegotiable: false, currency, period }
}

/**
 * 공고 하나의 급여(월급순이 쓴다). 급여 글자에 지급 단위가 없으면 저장된 지급 단위(salaryPeriod)를 쓴다.
 * 직무마다 급여가 다른 공고('Theo vị trí …')는 저장된 직무별 급여에서 같은 지급 단위끼리만 최소~최대로 읽고
 * (월급이 있으면 월급), 직무별 급여가 없으면 금액을 모르는 공고다. 화면에 보이는 급여 글자는 바꾸지 않는다.
 */
export function jobSalaryInfo(job: Pick<Job, 'salary' | 'salaryPeriod' | 'salaryNote'>): SalaryInfo {
  const roles = rolePayRows(job.salary, job.salaryNote).map((row) => parseSalaryInfo(row.amount)).filter((i) => i.range && i.currency === 'VND')
  for (const period of ['month', 'day', 'shift', 'hour', 'unknown'] as const) {
    const same = roles.filter((i) => i.period === period).map((i) => i.range!)
    if (same.length) return { range: { min: Math.min(...same.map((r) => r.min)), max: Math.max(...same.map((r) => r.max)) }, isNegotiable: false, currency: 'VND', period }
  }
  const info = parseSalaryInfo(job.salary)
  const stored = job.salaryPeriod && job.salaryPeriod !== 'other' ? job.salaryPeriod : 'unknown'
  return info.period === 'unknown' ? { ...info, period: stored } : info
}

/** 예전 SalaryRange 반환 형태 — parseSalaryInfo의 range만 꺼낸다(하위 호환용,
 *  단위/통화 정보 없이 금액만 필요한 곳에서 쓴다). */
export function parseSalaryRange(salary: string): SalaryRange | null {
  return parseSalaryInfo(salary).range
}

/**
 * 공고 급여 텍스트에 "시급"이라고 명시적으로 적혀 있고(period==='hour'),
 * 통화가 VND일 때만 그 금액 범위를 반환한다 — 월급/일급/교대당 금액은 실제
 * 근무시간 근거(하루 몇 시간, 월 며칠 근무) 없이 임의의 상수로 나눠 "시급"
 * 이라고 단정하지 않는다. USD 시급은 VND 희망 시급과 통화가 달라 직접 비교할
 * 수 없으므로 이 함수는 VND만 반환한다(2026-09-14 사용자 지시: "USD와 VND…
 * 직접 비교 없음"). 추천 매칭의 "희망 시급" 조건 비교는 반드시 이 함수만
 * 쓴다.
 */
export function parseExplicitHourlyRange(salary: string): SalaryRange | null {
  const info = parseSalaryInfo(salary)
  if (info.period !== 'hour' || info.currency !== 'VND') return null
  return info.range
}

export interface SalaryTierGroup {
  /** "VND:month", "USD:hour" 등 — 사람이 읽을 라벨은 salaryTierLabel() 참고. */
  key: string
  currency: SalaryCurrency
  period: SalaryPeriod
  /** 이 집단(같은 통화·같은 지급 주기) 안에서만 금액 중간값 기준 내림차순
   *  정렬됨 — 집단을 벗어난 비교(다른 통화/다른 주기와의 상대적 우열)는
   *  하지 않는다. */
  jobs: Job[]
}

export interface SalaryTierResult {
  /** 금액을 알 수 있는 공고만, (통화, 지급 주기)별로 묶여 각 집단 내부는
   *  금액 내림차순. 집단 간에는 순서 우열이 없다 — 집단이 여러 개면 화면에서
   *  구분해서 보여줘야 한다(집단을 하나로 합쳐 "고액 순위"를 만들지 않음). */
  groups: SalaryTierGroup[]
  /** 협의/건당/파싱 불가 등 금액 자체를 모르는 공고 — "고액" 판정에서 제외. */
  unpriced: Job[]
}

function salaryPeriodLabel(period: SalaryPeriod): string {
  switch (period) {
    case 'hour': return 'theo giờ'
    case 'day': return 'theo ngày'
    case 'shift': return 'theo ca'
    case 'month': return 'theo tháng'
    default: return 'chưa rõ đơn vị'
  }
}

export function salaryTierLabel(group: Pick<SalaryTierGroup, 'currency' | 'period'>): string {
  return `${group.currency} · ${salaryPeriodLabel(group.period)}`
}

/**
 * "Lương cao" 정렬 — 같은 통화·같은 지급 주기 안에서만 금액을 비교한다(2026-
 * 09-14 사용자 지시). 근무시간 근거 없는 월↔시급 변환, USD↔VND 변환을 전혀
 * 하지 않는다 — 서로 다른 (통화, 지급 주기) 조합은 별개 집단으로 남기고,
 * 화면은 이 집단 구분을 그대로 보여줘야 한다(임의 환산으로 하나의 순위를
 * 만들지 않음). 협의/건당/금액 미상은 unpriced로 분리해 "고액" 판정에서
 * 제외하고, 화면에서 그 상태를 그대로 노출한다(원래 salary 텍스트가 이미
 * "Thỏa thuận" 등으로 보여주고 있으므로 별도 배지 없이도 상태가 드러난다).
 */
export function groupJobsForSalarySort(jobs: Job[]): SalaryTierResult {
  const byKey = new Map<string, SalaryTierGroup>()
  const middle = new Map<Job, number>()
  const unpriced: Job[] = []

  for (const job of jobs) {
    const info = jobSalaryInfo(job)
    if (!info.range) {
      unpriced.push(job)
      continue
    }
    middle.set(job, (info.range.min + info.range.max) / 2)
    const key = `${info.currency}:${info.period}`
    let group = byKey.get(key)
    if (!group) {
      group = { key, currency: info.currency, period: info.period, jobs: [] }
      byKey.set(key, group)
    }
    group.jobs.push(job)
  }

  const groups = [...byKey.values()]
    .map((g) => ({
      ...g,
      jobs: [...g.jobs].sort((a, b) => middle.get(b)! - middle.get(a)!),
    }))
    // 가장 표본이 많은(=현재 이 사이트에서 가장 흔한) 집단을 먼저 보여준다 —
    // 특정 통화/주기를 임의로 "기본"이라고 우선시하지 않기 위한 중립적 기준.
    .sort((a, b) => b.jobs.length - a.jobs.length)

  return { groups, unpriced }
}
