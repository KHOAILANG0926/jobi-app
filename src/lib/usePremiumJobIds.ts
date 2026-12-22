import { useEffect, useState } from 'react'
import { supabase } from './supabase'

/** 유료 공고 번호(최근 지정 순). 조회에 실패하면 유료 없음으로 보고 상단 칸은 일반 공고로 채운다. */
export async function fetchPremiumJobIds(): Promise<string[]> {
  const { data, error } = await supabase.from('job_premium').select('job_id').is('ended_at', null).order('started_at', { ascending: false })
  if (error) throw new Error(error.message)
  return (data ?? []).map(row => `sb-${row.job_id}`)
}

export function usePremiumJobIds(): string[] {
  const [ids, setIds] = useState<string[]>([])
  useEffect(() => {
    let cancelled = false
    fetchPremiumJobIds().then(next => { if (!cancelled) setIds(next) }).catch(() => {})
    return () => { cancelled = true }
  }, [])
  return ids
}
