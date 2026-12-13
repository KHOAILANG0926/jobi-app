// 웹 3개 국어(베트남어·한국어·영어) 1단계 — 대표 2026-12-13 확정 시안: 메뉴·버튼·필터·업종·복리후생·급여 단위·고용형태·4칸 제목은 고정 사전으로 바꾼다.
// 사전은 베트남어 원문 글자를 열쇠로 쓴다(사전에 없는 글자는 원문 그대로 — 회사 이름·주소·자유 서술은 사전에 넣지 않는다).
// 서버 그림(SSR)은 늘 베트남어로 그리고, 브라우저가 붙은 뒤 이 기기에 저장한 언어로 바꾼다(hydration 불일치 방지).
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import { kvLocal } from './kvStore'
import { KO } from '../data/i18n/ko'
import { EN } from '../data/i18n/en'

export type Lang = 'vi' | 'ko' | 'en'
export const LANGS: readonly { code: Lang; label: string; short: string }[] = [
  { code: 'vi', label: 'Tiếng Việt', short: 'VI' },
  { code: 'ko', label: '한국어', short: 'KO' },
  { code: 'en', label: 'English', short: 'EN' },
]
const DICT: Record<Exclude<Lang, 'vi'>, Record<string, string>> = { ko: KO, en: EN }
const STORE_KEY = 'vgb:lang'

/** 사전 한 곳. vars는 {이름} 자리에 넣는다(사전 열쇠도 같은 {이름} 모양). */
export function translate(lang: Lang, vi: string, vars?: Record<string, string | number>): string {
  let s = lang === 'vi' ? vi : DICT[lang][vi] ?? vi
  if (vars) for (const [k, v] of Object.entries(vars)) s = s.split(`{${k}}`).join(String(v))
  return s
}

/** ' · '로 이은 구조화 값(업종 묶음·복리후생 목록)을 조각마다 사전으로 — 사전에 없는 조각은 그대로. */
export function translateJoined(lang: Lang, text: string, sep = ' · '): string {
  return lang === 'vi' ? text : text.split(sep).map((p) => translate(lang, p.trim())).join(sep)
}

/** 급여 금액 글자의 단위 낱말만 바꾼다(숫자는 그대로). */
export function localizeSalaryUnits(lang: Lang, text: string): string {
  if (lang === 'vi' || !text) return text
  const U = lang === 'ko'
    ? [[/triệu/gi, '백만'], [/nghìn|ngàn/gi, '천'], [/\/\s*tháng/gi, '/월'], [/\/\s*ngày/gi, '/일'], [/\/\s*giờ/gi, '/시간'], [/\/\s*ca/gi, '/교대'], [/\s*giờ\b/gi, '시간'], [/Thỏa thuận/gi, '협의']]
    : [[/triệu/gi, 'million'], [/nghìn|ngàn/gi, 'thousand'], [/\/\s*tháng/gi, '/month'], [/\/\s*ngày/gi, '/day'], [/\/\s*giờ/gi, '/hour'], [/\/\s*ca/gi, '/shift'], [/\s*giờ\b/gi, ' hours'], [/Thỏa thuận/gi, 'Negotiable']]
  return (U as [RegExp, string][]).reduce((s, [re, to]) => s.replace(re, to), text)
}

/** lang = 이 화면 조각에 보이는 언어, selected = 사용자가 고른 언어('원문 보기' 안에서도 그대로). */
type Ctx = { lang: Lang; selected: Lang; setLang: (l: Lang) => void }
const LangContext = createContext<Ctx>({ lang: 'vi', selected: 'vi', setLang: () => {} })

export function LangProvider({ children }: { children: ReactNode }) {
  const [lang, setLangState] = useState<Lang>('vi')
  useEffect(() => {
    try { const v = kvLocal.get(STORE_KEY); if (v === 'ko' || v === 'en') setLangState(v) } catch { /* 저장소 없음 — 베트남어 */ }
  }, [])
  useEffect(() => { if (typeof document !== 'undefined') document.documentElement.lang = lang }, [lang])
  const setLang = useCallback((l: Lang) => { setLangState(l); try { kvLocal.set(STORE_KEY, l) } catch { /* 저장 못 해도 이번 화면은 바뀜 */ } }, [])
  const value = useMemo(() => ({ lang, selected: lang, setLang }), [lang, setLang])
  return <LangContext.Provider value={value}>{children}</LangContext.Provider>
}

/** 상세 화면 '원문 보기': 그 안만 베트남어로 보여 준다(저장한 언어는 그대로). */
export function LangScope({ lang, children }: { lang: Lang; children: ReactNode }) {
  const outer = useContext(LangContext)
  const value = useMemo(() => ({ lang, selected: outer.selected, setLang: outer.setLang }), [lang, outer.selected, outer.setLang])
  return <LangContext.Provider value={value}>{children}</LangContext.Provider>
}

export function useLang(): Ctx { return useContext(LangContext) }

export function useT() {
  const { lang } = useContext(LangContext)
  return useCallback((vi: string, vars?: Record<string, string | number>) => translate(lang, vi, vars), [lang])
}

/** 화면 글자 한 조각을 사전으로 — <T>Việc làm</T>. 글자가 아니면 그대로. */
export function T({ children }: { children?: ReactNode }) {
  const t = useT()
  return <>{typeof children === 'string' ? t(children) : children}</>
}
