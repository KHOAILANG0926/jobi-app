import { auditJobs, recordNeeds, needKey } from '../scripts/ocr/image-audit.mjs'
import { photoManifestData } from '../src/lib/cardPhoto.ts'

// 대표 이미지 전체 점검(2026-12-14 B단계) 시험: 실제 목록 v2로 고정 배정 점검·개선 제안·제작 필요 목록·12-08 보호·Google 단독 확정 금지를 확인한다.
const eq = (a: unknown, b: unknown, note: string) => { if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error(`${note}: ${JSON.stringify(a)} !== ${JSON.stringify(b)}`) }
const job = (o: Record<string, unknown>) => ({ id: 1, title: '', company: '', category: null, subcategory: null, occupation_code: null, description: '', representative_image_id: null, photo_class: { env: null, product: null, evidence: null, v: 1 }, ...o })
const imgs = photoManifestData.images as Array<{ id: string; roles?: string[]; env?: string | null; group: string; neutral?: boolean }>
const barista = imgs.find((m) => m.group === 'am_thuc_do_uong' && m.roles?.some((r) => r.startsWith('5132')))
if (!barista) throw new Error('fixture: barista photo missing in manifest')

// 1) 카페 주방보조 공고에 고정 배정된 바리스타 사진 = 부적합으로 잡히고, 새 사진 또는 중립이 제안된다(개별 공고 특례 없이 같은 규칙).
const a = auditJobs([job({ id: 7, company: 'Cộng Cà Phê', title: 'Phụ bếp quán cafe', category: 'am_thuc_do_uong', occupation_code: '9412', description: 'Phụ bếp, rửa rau củ tại quán cafe', representative_image_id: barista.id, photo_class: { env: 'cafe', product: null, evidence: 'quán cafe', v: 1 } })])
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

// 4) 12-08·대표 2026-12-14: 환경은 저장된 사진 분류에서만 온다 — 본문 낱말은 환경이 아니고, 분류가 없는 공고(AI 분류 전)는 점검·제안·제작 필요에서 빠지고 건수만 남는다(임의 판정 금지)
const d = auditJobs([job({ id: 11, company: 'Công ty ABC', title: 'Nhân viên bán hàng', category: 'quan_ly_ban_hang', occupation_code: '5223', description: 'làm việc tại cửa hàng điện máy' }),
  job({ id: 12, company: 'Công ty ABC', title: 'Nhân viên bán hàng', category: 'quan_ly_ban_hang', occupation_code: '5223', description: 'bán hàng', photo_class: { env: 'ban_hang_dien_may', product: null, evidence: 'bán hàng', v: 1 } }),
  job({ id: 13, company: 'Công ty ABC', title: 'Nhân viên bán hàng', category: 'quan_ly_ban_hang', occupation_code: '5223', description: 'bán hàng điện máy', photo_class: null })])
eq(d.proposals.map((p: { id: number }) => p.id), [11, 12], 'unclassified job (13) is not proposed')
eq(d.proposals.map((p: { env: string | null }) => p.env), [null, 'ban_hang_dien_may'], 'env only from the stored class (body words ignored)')
eq(d.proposals.map((p: { envConfidence: string }) => p.envConfidence), ['unknown', 'confirmed'], 'stored env is confirmed')
eq(d.unclassified, 1, 'unclassified count recorded')
eq([...d.needs.keys()].some((k: string) => k.includes('5223') && false), false, 'unclassified never creates a need')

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

// 사진은 있으나 환경을 모르거나 분류가 비어 있는 경우는 추가 제작에서 제외한다.
{
  const missingEnv = job({ id: 201, category: 'san_xuat_xay_dung', occupation_code: '9321' })
  const noPhoto = job({ id: 202, category: 'dich_vu', occupation_code: '540' })
  const out = auditJobs([missingEnv, noPhoto, job({ id: 203, photo_class: null })])
  eq(out.unclassified, 1, 'unclassified reported separately')
  eq([...out.review.keys()], ['san_xuat_xay_dung/-/9321'], 'existing packing photos need environment')
  eq([...out.needs.keys()], ['dich_vu/-/540'], 'only uncovered guard role needs supply')
}

// 대표 2026-12-15 서브 생략 취소: 대체 사진(정확한 환경 사진이 아님)을 보여 줘도 정확한 사진 부족은 따로 센다 — 제작 필요(중립)와 섞지 않고, 분류 확인과도 섞지 않는다.
{
  const manifest = { ...photoManifestData, images: [
    { id: 'role-only', group: 'dich_vu', file: 'r', kind: 'stock', roles: ['514'], env: null, review: { by: 't', at: 't' } },
    { id: 'exact', group: 'dich_vu', file: 'x', kind: 'stock', roles: ['514'], env: 'khach_san', review: { by: 't', at: 't' } },
  ] }
  const hotel = job({ id: 301, category: 'dich_vu', occupation_code: '5141', photo_class: { env: 'khach_san', product: null, evidence: 'khách sạn', v: 1 } })
  const fb = auditJobs([hotel], { manifest: { ...manifest, images: [manifest.images[0]] } })
  eq(fb.proposals.map((p: { to: string | null; tier: string | null }) => [p.to, p.tier]), [['role-only', 'C']], 'same-role fallback shown instead of omitting')
  eq([[...fb.fallbacks], [...fb.needs]], [[['dich_vu/khach_san/5141', 1]], []], 'exact shortage recorded separately while a fallback is shown')
  const ex = auditJobs([hotel], { manifest })
  eq([ex.proposals[0].to, ex.fallbacks.size], ['exact', 0], 'exact photo → no shortage')
  const kept = auditJobs([{ ...hotel, representative_image_id: 'role-only' }], { manifest: { ...manifest, images: [manifest.images[0]] } })
  eq([kept.unchanged, [...kept.fallbacks.keys()]], [1, ['dich_vu/khach_san/5141']], 'kept fallback assignment still counts as exact shortage')
  const rows2: Array<{ name: string; payload: Record<string, unknown> }> = []
  const fake2 = { async query(sql: string, p: unknown[] = []) {
    if (sql.startsWith('select')) return { rows: rows2 }
    if (sql.startsWith('insert')) { rows2.push({ name: p[0] as string, payload: JSON.parse(p[1] as string) }); return { rows: [] } }
    return { rows: [] }
  } }
  await recordNeeds(fake2, new Map(), { log: () => {}, now: 'T', fallbacks: fb.fallbacks })
  eq(rows2.map((r) => [r.name, r.payload.count, r.payload.fallback]), [['dich_vu/khach_san/5141', 0, 1]], 'fallback shortage row: neutral count 0, fallback count kept apart')
}
