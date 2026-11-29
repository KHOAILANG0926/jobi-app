import { supabase } from '../../lib/supabase'

/** 지원자 메모(이슈 #1226): 지원서 하나에 기업만 보는 비공개 메모 1개. 접근 제어는 서버(RLS: 해당 지원서의 기업 본인만)가 지킨다. */
export const NOTE_MAX = 1000

export type NoteCheck = { ok: true; note: string } | { ok: false; reason: 'empty' | 'too_long' }
/** 저장 전 확인: 앞뒤 공백을 지우고 1~1000자만 허용한다(서버 제약과 같은 기준). */
export function checkNote(raw: string): NoteCheck {
  const note = raw.trim()
  if (!note) return { ok: false, reason: 'empty' }
  if (note.length > NOTE_MAX) return { ok: false, reason: 'too_long' }
  return { ok: true, note }
}

/** 내 지원서들의 메모(지원서 번호 → 메모). 실패하면 빈 표(메모 없이 화면은 계속 동작). */
export async function loadNotes(applicationIds: string[]): Promise<Map<string, string>> {
  if (!applicationIds.length) return new Map()
  const { data, error } = await supabase.from('application_notes').select('application_id, note').in('application_id', applicationIds)
  if (error) { console.error('loadNotes failed', error); return new Map() }
  return new Map((data ?? []).map((r) => [r.application_id as string, r.note as string]))
}

/** 저장(없으면 만들고 있으면 고침). 성공 여부만 돌려준다. */
export async function saveNote(applicationId: string, note: string): Promise<boolean> {
  const { error } = await supabase.from('application_notes').upsert({ application_id: applicationId, note }, { onConflict: 'application_id' })
  if (error) { console.error('saveNote failed', error); return false }
  return true
}

export async function deleteNote(applicationId: string): Promise<boolean> {
  const { error } = await supabase.from('application_notes').delete().eq('application_id', applicationId)
  if (error) { console.error('deleteNote failed', error); return false }
  return true
}
