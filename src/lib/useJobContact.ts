import { useEffect, useState } from 'react'
import { supabase } from './supabase'
import type { Job } from '../types/job'

/** 대표 2026-12-21 공개 응답 전화번호 노출 차단: 공개 목록에는 전화·Zalo가 없고(연락 가능 여부 hasContact만), 상세 화면이 연락 버튼을 만들 때
 *  그 공고 하나의 연락처만 DB 함수 public_job_contact로 받아 붙인다. 이미 연락처가 있는 공고(기업 본인·관리자 미리보기)는 그대로 쓴다. */
export function useJobContact<T extends Job | undefined>(job: T): T {
  const [got, setGot] = useState<{ id: string; phone?: string; zalo?: string } | null>(null)
  const id = job?.id
  const need = !!job && !!job.hasContact && !job.employerPhone?.trim() && !job.zalo?.trim()
  useEffect(() => {
    if (!need || !id) return
    const num = Number(String(id).replace(/^sb-/, ''))
    if (!Number.isSafeInteger(num)) return
    let live = true
    void supabase.rpc('public_job_contact', { p_id: num }).then(({ data, error }) => {
      if (!live || error) return
      const row = (Array.isArray(data) ? data[0] : data) as { employer_phone?: string | null; contact_zalo?: string | null } | null
      setGot({ id, phone: row?.employer_phone?.trim() || undefined, zalo: row?.contact_zalo?.trim() || undefined })
    })
    return () => { live = false }
  }, [need, id])
  if (!job || !need || !got || got.id !== id) return job
  return { ...job, employerPhone: got.phone ?? '', zalo: got.zalo } as T
}
