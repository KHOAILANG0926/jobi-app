// 공고 내용 번역 2단계(대표 2026-12-15): 저장된 번역(public.job_translations)을 화면에서 읽는다. 화면은 AI를 부르지 않는다.
// 베트남어를 고르면 아무것도 읽지 않는다. 번역이 없거나 읽기에 실패하면 원문 그대로(빈칸을 만들지 않음).
// 열쇠 규칙은 번역기와 같은 src/lib/jobTranslation.ts 한 곳. 읽은 짝은 화면 번역기(i18n)에도 올려, 공고 글을 자르거나 이어 그린 곳
// (급여 줄·근무조건 조각·복리후생 이름표·요약 칸)도 사전과 같은 길로 바뀐다. tr()은 짝 → 사전(조각·급여 단위) 순으로 찾는다.
import { useEffect, useMemo, useState } from 'react'
import { supabase } from './supabase'
import { lookup, registerJobPairs, useLang, type Lang } from './i18n'
import { translationLookup, type TrLang } from './jobTranslation'
import { toDbJobId } from './jobId'

const isTr = (l: Lang): l is TrLang => l === 'ko' || l === 'en'
const identity = (s: string) => s

// 상세: 공고 하나의 번역 짝(언어·공고마다 한 번 읽고 기억)
const pairsCache = new Map<string, Promise<Record<string, string> | null>>()
function loadPairs(jobId: number, lang: TrLang): Promise<Record<string, string> | null> {
  const key = `${lang}:${jobId}`
  let p = pairsCache.get(key)
  if (!p) {
    p = Promise.resolve(supabase.from('job_translations').select('pairs').eq('job_id', jobId).eq('lang', lang).maybeSingle())
      .then(({ data, error }) => (error || !data ? null : (data.pairs as Record<string, string>)))
      .catch(() => null)
    p.then((v) => { if (v === null) pairsCache.delete(key) }) // 없음·실패는 다음 방문에 다시 읽음(번역은 주기적으로 생김)
    pairsCache.set(key, p)
  }
  return p
}

/** 이 공고의 화면 글자 번역기: tr(베트남어 글자) → 번역 또는 원문. */
export function useJobTranslation(id: number | string | undefined): (text: string) => string {
  const { lang } = useLang()
  const n = id === undefined ? NaN : toDbJobId(String(id))   // 화면 Job.id는 'sb-<번호>'(jobId.ts) — 번호가 아니면 읽지 않음
  const jobId = Number.isInteger(n) && n > 0 ? n : undefined
  const [pairs, setPairs] = useState<Record<string, string> | null>(null)
  useEffect(() => {
    setPairs(null)
    if (!jobId || !isTr(lang)) return
    let alive = true
    void loadPairs(jobId, lang).then((p) => { if (alive) setPairs(p) })
    return () => { alive = false }
  }, [jobId, lang])
  useEffect(() => (pairs && isTr(lang) ? registerJobPairs(lang, pairs) : undefined), [pairs, lang])
  return useMemo(() => {
    if (!isTr(lang)) return identity
    const look = translationLookup(pairs)
    return (text: string) => look(text) ?? lookup(lang, text) ?? text
  }, [pairs, lang])
}

// 목록: 카드 제목 번역 전체(언어마다 한 번). 1,000건이면 제목 1,000줄 — 상세 짝은 읽지 않는다.
const titleCache = new Map<TrLang, Promise<Map<number, string>>>()
function loadTitles(lang: TrLang): Promise<Map<number, string>> {
  let p = titleCache.get(lang)
  if (!p) {
    p = (async () => {
      const out = new Map<number, string>()
      for (let from = 0; ; from += 1000) {
        const { data, error } = await supabase.from('job_translations').select('job_id,title').eq('lang', lang).not('title', 'is', null).range(from, from + 999)
        if (error) break
        for (const r of data ?? []) if (r.title) out.set(Number(r.job_id), String(r.title))
        if (!data || data.length < 1000) break
      }
      return out
    })().catch(() => new Map<number, string>())
    titleCache.set(lang, p)
  }
  return p
}

/** 카드 제목 번역: title(공고 번호) → 번역 또는 null(원문 그대로). */
export function useJobTitleTranslations(): (jobId: number | string) => string | null {
  const { lang } = useLang()
  const [titles, setTitles] = useState<Map<number, string> | null>(null)
  useEffect(() => {
    setTitles(null)
    if (!isTr(lang)) return
    let alive = true
    void loadTitles(lang).then((m) => { if (alive) setTitles(m) })
    return () => { alive = false }
  }, [lang])
  return useMemo(() => (jobId: number | string) => titles?.get(toDbJobId(String(jobId))) ?? null, [titles])
}
