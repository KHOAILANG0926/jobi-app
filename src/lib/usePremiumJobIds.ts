import { useEffect, useState } from 'react'
import { supabase } from './supabase'

/** 유료 공고 등급(대표 2026-12-23): A = 메인 맨 위 칸(기존), B = 이미지형, C = 기본형 */
export type PremiumTier = 'A' | 'B' | 'C'
export type PremiumIds = Record<PremiumTier, string[]>
const NONE: PremiumIds = { A: [], B: [], C: [] }

/** endsAt = 기간이 끝나는 예정 시각(없으면 기간 없는 지정) */
export interface PremiumRow { id: string; tier: PremiumTier; endsAt: string | null }

/** 지금 유료인 공고(최근 지정 순). 기간이 지난 줄은 DB 조회 정책이 서버 시각으로 빼므로 여기서 다시 거르지 않는다.
 *  기간 칸이 아직 없는 DB(migration 적용 전)면 기간 없음으로 본다. */
export async function fetchPremiumRows(): Promise<PremiumRow[]> {
  const read = (columns: string) => supabase.from('job_premium').select(columns).is('ended_at', null).order('started_at', { ascending: false })
  let { data, error } = await read('job_id,tier,ends_at')
  if (error?.code === '42703') ({ data, error } = await read('job_id,tier'))
  if (error) throw new Error(error.message)
  return ((data ?? []) as unknown as { job_id: number; tier: PremiumTier; ends_at?: string | null }[])
    .map(row => ({ id: `sb-${row.job_id}`, tier: row.tier, endsAt: row.ends_at ?? null }))
}

/** 조회에 실패하면 유료 없음으로 본다(A·B·C 칸 모두 일반 공고로 채워진다). */
export function usePremiumJobIds(): PremiumIds {
  const [ids, setIds] = useState<PremiumIds>(NONE)
  useEffect(() => {
    let cancelled = false
    fetchPremiumRows().then(rows => {
      const of = (tier: PremiumTier) => rows.filter(row => row.tier === tier).map(row => row.id)
      if (!cancelled) setIds({ A: of('A'), B: of('B'), C: of('C') })
    }).catch(() => {})
    return () => { cancelled = true }
  }, [])
  return ids
}
