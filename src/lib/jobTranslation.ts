// 공고 내용 번역 2단계(대표 2026-12-15 "베트남 사이트는 Haiku"): 1단계 고정 사전(src/lib/i18n.tsx)이 못 바꾸는 공고 글
// (제목·상세요강 줄·자유 서술 칸)을 미리 AI로 옮겨 public.job_translations에 저장하고, 화면은 저장된 번역만 보여 준다(화면에서 AI를 부르지 않음).
// 번역기(scripts/translate/job-translate.mjs)와 화면(JobDetail·JobCard)이 이 파일 한 곳의 열쇠 규칙을 같이 쓴다 — 화면에 보이는 글자 그대로를 열쇠로.
// 전화번호: 화면에 번호를 보이지 않는 규정(Lee 2026-12-08)대로 번역할 글에서 번호를 먼저 지우고, 번역 결과에 번호 모양이 있으면 버린다.
// 숫자(급여·시간·인원): 번역 결과의 숫자 묶음이 원문과 같지 않으면 버린다(원문 그대로 보임). 번역이 없는 글은 베트남어 원문 그대로.
import { detailTitle } from './companyBranch'
import { cardTitle } from './cardText'
import { PHONE_RE, phonesIn, sourceLines, stripPhones } from './jobDetailSections'
import { splitRoleLine } from './jobRolePresentation'

export type TrLang = 'ko' | 'en'
export const TR_LANGS: readonly TrLang[] = ['ko', 'en']
/** 지시문·열쇠 규칙이 바뀌면 올린다 → 모든 공고를 다시 번역(원문 지문에 들어감). */
export const TRANSLATE_VERSION = 'tr-v1'

const VI_LETTER = /[ăâđêôơưàáảãạằắẳẵặầấẩẫậèéẻẽẹềếểễệìíỉĩịòóỏõọồốổỗộờớởỡợùúủũụừứửữựỳýỷỹỵ]/i
const LATIN_WORD = /\p{Script=Latin}{2,}/u

/** 열쇠: 앞 글머리 기호·공백 차이를 없앤 글자. */
export function trKey(text: string): string {
  return String(text ?? '').replace(/^\s*[-•*+]\s+/, '').replace(/\s+/g, ' ').trim()
}

/** 화면과 같은 방식으로 줄의 전화번호를 모두 지운 글자(jobDetailSections.stripPhones). */
export function withoutPhones(line: string): string {
  const p = phonesIn(line)
  return p.length ? stripPhones(line, new Set(p)) : String(line ?? '')
}

export type TranslatableJob = {
  title?: string | null; company?: string | null; description?: string | null
  hours?: string | null; work_days?: string | null; job_duration?: string | null; age_requirement?: string | null
  education?: string | null; preference?: string | null; required_documents?: string | null
  language_requirement?: string | null; gender_requirement?: string | null; salary_note?: string | null; shift_type?: string | null
}
const FREE_FIELDS = ['hours', 'work_days', 'job_duration', 'age_requirement', 'education', 'preference', 'required_documents', 'language_requirement', 'gender_requirement', 'salary_note', 'shift_type'] as const

/** 번역할 글자 목록(중복 없음, 순서 고정). 베트남어·라틴 낱말이 없는 글(숫자뿐)은 뺀다. */
export function translatableTexts(job: TranslatableJob): string[] {
  const out: string[] = []
  const seen = new Set<string>()
  const add = (s: string | null | undefined) => {
    const k = trKey(withoutPhones(String(s ?? '')))
    if (!k || k.length > 1500 || seen.has(k) || !(VI_LETTER.test(k) || LATIN_WORD.test(k))) return
    seen.add(k); out.push(k)
  }
  add(cardTitle(job.title, job.company))
  add(detailTitle(job.title, job.company))
  add(job.title)
  // 여러 직무 공고는 화면이 'ROLE — 내용' 줄을 직무 제목과 내용으로 나눠 보여 준다(jobRolePresentation.splitRoleLine) — 나뉜 글자도 열쇠로.
  for (const line of sourceLines(job.description)) {
    add(line)
    const parts = splitRoleLine(trKey(withoutPhones(line)))
    if (parts.role) { add(parts.role); add(parts.line) }
  }
  for (const f of FREE_FIELDS) for (const line of sourceLines(job[f])) add(line)
  return out
}

/** 저장된 번역 짝에서 화면 글자 하나를 찾는다(없으면 null → 원문 그대로). */
export function translationLookup(pairs: Record<string, string> | null | undefined): (text: string) => string | null {
  if (!pairs) return () => null
  return (text) => {
    const k = trKey(text)
    if (!k) return null
    return pairs[k] ?? pairs[trKey(withoutPhones(k))] ?? null
  }
}

const digitRuns = (s: string) => (String(s).match(/\d+/g) ?? []).map((d) => d.replace(/^0+(?=\d)/, '')).sort()

/** 번역 한 줄을 받아도 되는가: 비어 있지 않음 · 전화번호 모양 없음 · 숫자 묶음이 원문과 같음 · 지나치게 길지 않음. */
export function acceptTranslation(src: string, out: unknown): out is string {
  if (typeof out !== 'string') return false
  const t = out.trim()
  if (!t || t.length > src.length * 4 + 80) return false
  if (new RegExp(PHONE_RE.source).test(t)) return false
  return JSON.stringify(digitRuns(src)) === JSON.stringify(digitRuns(t))
}
