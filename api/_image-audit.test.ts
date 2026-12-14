import { auditJobs, recordNeeds, needKey } from '../scripts/ocr/image-audit.mjs'
import { photoManifestData } from '../src/lib/cardPhoto.ts'

// 대표 이미지 전체 점검(2026-12-14 B단계) 시험: 실제 목록 v2로 고정 배정 점검·개선 제안·제작 필요 목록·12-08 보호·Google 단독 확정 금지를 확인한다.
const eq = (a: unknown, b: unknown, note: string) => { if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error(`${note}: ${JSON.stringify(a)} !== ${JSON.stringify(b)}`) }
const job = (o: Record<string, unknown>) => ({ id: 1, title: '', company: '', category: null, subcategory: null, occupation_code: null, description: '', representative_image_id: null, google_types: null, ...o })
const imgs = photoManifestData.images as Array<{ id: string; roles?: string[]; env?: string | null; group: string; neutral?: boolean }>
const barista = imgs.find((m) => m.group === 'am_thuc_do_uong' && m.roles?.some((r) => r.startsWith('5132')))
if (!barista) throw new Error('fixture: barista photo missing in manifest')

// 1) 카페 주방보조 공고에 고정 배정된 바리스타 사진 = 부적합으로 잡히고, 새 사진 또는 중립이 제안된다(개별 공고 특례 없이 같은 규칙).
const a = auditJobs([job({ id: 7, company: 'Cộng Cà Phê', title: 'Phụ bếp quán cafe', category: 'am_thuc_do_uong', occupation_code: '9412', description: 'Phụ bếp, rửa rau củ tại quán cafe', representative_image_id: barista.id })])
eq(a.fixedUnfit, 1, 'barista photo on kitchen assistant is flagged')
eq(a.proposals.length, 1, 'one proposal')
if (a.proposals[0].to === barista.id) throw new Error('proposal must not keep the unfit photo')

// 2) 맞는 고정 배정은 바꾸지 않는다(제안 0건)
const fit = imgs.find((m) => m.group === 'am_thuc_do_uong' && m.roles?.some((r) => r.startsWith('9412')))
if (fit) {
  const b = auditJobs([job({ id: 8, company: 'Quán ABC', title: 'Phụ bếp nhà hàng', category: 'am_thuc_do_uong', occupation_code: '9412', description: 'Phụ bếp nhà hàng', representative_image_id: fit.id })])
  eq([b.fixedFit, b.proposals.length], [1, 0], 'fitting assignment is left alone')
}

// 3) 맞는 사진이 없는 곳은 중립 + 제작 필요 목록(같은 곳은 한 줄, 건수만 늘어남)
const c = auditJobs([job({ id: 9, title: 'Nhân viên', category: 'xay_dung', occupation_code: '9999', description: 'x' }), job({ id: 10, title: 'Nhân viên', category: 'xay_dung', occupation_code: '9999', description: 'x' })])
eq(c.proposals.every((p: { to: string | null }) => p.to === null), true, 'no fitting photo → neutral')
eq([...c.needs.values()], [2], 'same need key accumulates as count, not rows')

// 4) 12-08: 판매 가게 종류는 회사 이름·제목에서만(본문 낱말로 가전 매장 환경이 되지 않음) + Google 단독 확정 금지
const d = auditJobs([job({ id: 11, company: 'Công ty ABC', title: 'Nhân viên bán hàng', category: 'quan_ly_ban_hang', occupation_code: '5223', description: 'làm việc tại cửa hàng điện máy' }),
  job({ id: 12, company: 'Công ty ABC', title: 'Nhân viên bán hàng', category: 'quan_ly_ban_hang', occupation_code: '5223', description: 'bán hàng', google_types: ['electronics_store', 'store'] })])
eq(d.proposals.map((p: { env: string | null }) => p.env), [null, 'ban_hang_dien_may'], 'text env null; Google-only env is carried as evidence')
eq(d.proposals.map((p: { envConfidence: string }) => p.envConfidence), ['unknown', 'unconfirmed'], 'Google-only is unconfirmed, never confirmed')

// 5) 제작 필요 목록 기록: 같은 줄 덮어쓰기(누적 없음) + 더 이상 필요 없는 줄은 closed
const rows: Array<{ name: string; payload: Record<string, unknown> }> = [{ name: 'old/-/-', payload: { status: 'open', count: 3, first_seen: 'T0' } }, { name: 'keep/-/-', payload: { status: 'open', count: 1, first_seen: 'T0' } }]
const fake = { async query(sql: string, p: unknown[] = []) {
  if (sql.startsWith('select name, payload')) return { rows }
  if (sql.startsWith('insert into')) { const [name, json] = p as [string, string]; const payload = JSON.parse(json); const i = rows.findIndex((r) => r.name === name); if (i >= 0) rows[i].payload = payload; else rows.push({ name, payload }); return { rows: [] } }
  if (sql.startsWith('update public.research_artifacts')) { const [name, json] = p as [string, string]; rows.find((r) => r.name === name)!.payload = JSON.parse(json); return { rows: [] } }
  throw new Error('unexpected sql ' + sql.slice(0, 40))
} }
await recordNeeds(fake, new Map([['keep/-/-', 5], ['new/-/-', 2]]), { log: () => {}, now: 'T1' })
eq(rows.find((r) => r.name === 'keep/-/-')!.payload, { status: 'open', count: 5, first_seen: 'T0', updated: 'T1' }, 'existing need overwritten, first_seen kept')
eq((rows.find((r) => r.name === 'old/-/-')!.payload as { status: string }).status, 'closed', 'no longer needed → closed, row kept')
eq(rows.length, 3, 'no duplicate rows')
eq(needKey({ industry: 'a', env: null, roleCode: '5' }), 'a/-/5', 'need key format')
console.log('image-audit: fixed-assignment audit, proposals, need list lifecycle and evidence rules passed')
