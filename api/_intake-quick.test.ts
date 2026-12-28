// 간편공고 등록(대표 2026-12-28) — 열쇠 없는 사람이 보내는 길: 모양·연락처·횟수 제한, 보류함 한 줄, 방금 보낸 그 줄만 한 번 이어서 처리.
import { createIntakeHandler } from './intake.js'
import { needsPhone, overLimit, QUICK_LIMITS, QUICK_REASON, QUICK_SOURCE, quickJob, quickResult, readQuick, receiveQuick, senderOf } from './_lib/intake-quick.ts'
import { quickReceive, quickRun } from './_lib/intake-runtime.mjs'
import { HOLD_KIND, holdName, retryHeld, stored } from './_lib/intake-store.ts'

const eq = (a: unknown, b: unknown, m: string) => { if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error(`FAIL: ${m}\n  got ${JSON.stringify(a)}\n want ${JSON.stringify(b)}`) }
const jpg = `data:image/jpeg;base64,${Buffer.from([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3, 4]).toString('base64')}`
const TEXT = 'Tuyển 20 công nhân đóng gói\nLương 9 triệu\nLH 0900 000 001'

// 1) 받을 모양: 글이나 사진 하나는 있어야 하고, 사진은 JPEG 4장까지, 핀은 베트남 안만
eq(readQuick({ text: ` ${TEXT} ` }), { text: TEXT, phone: '', photos: [], pin: null }, '글만')
eq(readQuick({ photos: [jpg] })?.photos.length, 1, '사진만')
for (const [bad, why] of [[{}, '빈 요청'], [null, '없음'], [[TEXT], '목록'], [{ text: 'a'.repeat(5001) }, '너무 긴 글'], [{ text: TEXT, photos: Array(5).fill(jpg) }, '사진 5장'],
  [{ text: TEXT, photos: ['https://example.com/a.jpg'] }, '밖의 주소'], [{ text: TEXT, photos: ['data:image/svg+xml;base64,AAAA'] }, 'JPEG 아님'], [{ text: TEXT, pin: { lat: 48.8, lng: 2.3 } }, '베트남 밖'], [{ text: TEXT, pin: { lat: '21', lng: 106 } }, '숫자 아님']] as [unknown, string][])
  eq(readQuick(bad), null, `거절: ${why}`)

// 2) 번호: 글이 있는데 번호가 없으면 묻고, 사진만이면 묻지 않는다
eq([needsPhone(readQuick({ text: 'Tuyển phụ bếp' })!), needsPhone(readQuick({ text: 'Tuyển phụ bếp', phone: '0900000001' })!), needsPhone(readQuick({ text: TEXT })!), needsPhone(readQuick({ photos: [jpg] })!)], [true, false, false, false], '번호 묻기')

// 3) 묶음: 회사·주소는 비워 두고(판정은 받는 곳), 올린 칸 말고는 넣지 못한다. 같은 날 같은 내용은 같은 줄
{
  const q = readQuick({ text: 'Tuyển phụ bếp', phone: '0900000001', pin: { lat: 21.2, lng: 106.05 }, company: 'X', active: false, source: 'muaban' })!
  const j = quickJob(q, 'k', '2026-12-28') as Record<string, unknown>
  eq([j.source, j.company, j.location, j.title, j.employer_phone, j.origin, j._given_pin, j.source_posted_on], [QUICK_SOURCE, '', '', 'Tuyển phụ bếp', '0900000001', 'crawler', '21.200000, 106.050000', '2026-12-28'], '묶음')
  eq(j.source_text, 'Tuyển phụ bếp\nLiên hệ: 0900000001', '따로 적은 번호도 원문에 남는다')
  eq(await holdName(j as never) === await holdName(quickJob(q, 'k', '2026-12-28')), true, '두 번 눌러도 한 줄')
  eq(await holdName(j as never) === await holdName(quickJob(q, 'k', '2026-12-29')), false, '다른 날은 새 글')
  eq((stored(j as never) as Record<string, unknown>)._given_pin, '21.200000, 106.050000', '핀은 보류함에 남는다')
}

// 4) 횟수 제한: 한 곳·사이트 전체. 막히면 저장하지 않는다. 접속 주소는 남기지 않는다
eq([overLimit({ senderHour: QUICK_LIMITS.senderHour - 1, senderDay: 0, siteDay: 0 }), overLimit({ senderHour: QUICK_LIMITS.senderHour, senderDay: 0, siteDay: 0 }), overLimit({ senderHour: 0, senderDay: QUICK_LIMITS.senderDay, siteDay: 0 }), overLimit({ senderHour: 0, senderDay: 0, siteDay: QUICK_LIMITS.siteDay })], [false, true, true, true], '상한')
const run = async (raw: unknown, over: Record<string, unknown> = {}) => {
  const kept: { name: string; payload: Record<string, unknown>; meta: Record<string, unknown> }[] = []
  const got = await receiveQuick(raw, { ip: '203.0.113.7', key: 'secret', at: Date.parse('2026-12-28T20:00:00Z'), counts: async () => ({ senderHour: 0, senderDay: 0, siteDay: 0 }), storeImages: async () => 1,
    insert: async (name, payload, meta) => { kept.push({ name, payload, meta }) }, nameOf: holdName, stored, ...over })
  return { got, kept }
}
{
  const { got, kept } = await run({ text: TEXT })
  eq([got.code, got.body.id === kept[0]!.name, kept.length], [200, true, 1], '받음')
  eq([kept[0]!.meta.status, kept[0]!.meta.reason, kept[0]!.meta.attempts, kept[0]!.payload.source_posted_on], ['held', QUICK_REASON, 0, '2026-12-29'], '보류함 줄(베트남 날짜)')
  eq([kept[0]!.meta.sender, JSON.stringify(kept[0]).includes('203.0.113.7')], [senderOf('203.0.113.7', 'secret'), false], '접속 주소는 섞은 값만')
  const no = await run({ text: TEXT }, { counts: async () => ({ senderHour: 99, senderDay: 99, siteDay: 99 }) })
  eq([no.got.code, no.kept.length], [429, 0], '많이 보냄')
  const ph = await run({ text: 'Tuyển phụ bếp' })
  eq([ph.got.body.error, ph.kept.length], ['need_phone', 0], '번호 없음')
  const img = await run({ photos: [jpg, jpg] }, { storeImages: async () => 0 })
  eq([img.got.code, img.kept.length], [503, 0], '사진을 못 올리면 받지 않은 것으로')
}

// 5) 결과 글자: 안쪽 사유를 내보내지 않는다
eq([quickResult({ status: 'registered', reason: '' }, { id: 7, active: true }), quickResult({ status: 'registered', reason: '' }, { id: 7, active: false }), quickResult({ status: 'review', reason: 'no_contact' }, null), quickResult({ status: 'rejected', reason: 'no_company_text' }, null), quickResult({ status: 'rejected', reason: 'agency_fee' }, null), quickResult({ status: 'held', reason: 'google_quota' }, null), quickResult(null, null)],
  [{ status: 'published', job_id: 7 }, { status: 'waiting' }, { status: 'need_phone' }, { status: 'need_place' }, { status: 'not_accepted' }, { status: 'waiting' }, { status: 'waiting' }], '결과')

// 6) DB 통로: 세는 조건(수집원·보낸 사람)과 저장. 이어서 처리는 간편공고 줄에만, 한 번도 처리하지 않았을 때만
{
  const rows = new Map<string, { payload: any; meta: any }>(), filters: string[][] = []
  let total: number | null = 0
  const db: any = { from: () => {
    const f: string[] = []; let name = ''
    const q: any = { select: () => q, eq: (k: string, v: string) => { f.push(`${k}=${v}`); if (k === 'name') name = v; return q }, gte: (k: string) => { f.push(k); return q },
      limit: async () => ({ data: rows.has(name) ? [rows.get(name)] : [], error: null }),
      upsert: async (r: any) => { if (!rows.has(r.name)) rows.set(r.name, { payload: r.payload, meta: r.meta }); return { error: null } },
      then: (ok: (v: unknown) => void) => { filters.push(f); ok({ count: total, error: null }) } }
    return q } }
  const got = await quickReceive(db, { text: TEXT }, { ip: '1', key: 'k' })
  eq([got.code, rows.size], [200, 1], '저장')
  eq(filters.map((f) => [f.includes(`payload->>source=${QUICK_SOURCE}`), f.some((x) => x.startsWith('meta->>sender='))]), [[true, true], [true, true], [true, false]], '세는 조건')
  total = null
  let failed = false; await quickReceive(db, { text: TEXT }, { ip: '1', key: 'k' }).catch(() => { failed = true })
  eq(failed, true, '몇 번 보냈는지 못 세면 받지 않는다')
  const id = String(got.body.id); let ran = 0
  eq((await quickRun(db, 'x', async () => { ran++ })).code, 400, '줄 이름 모양')
  eq((await quickRun(db, 'f'.repeat(64), async () => { ran++ })).code, 404, '없는 줄')
  rows.set('e'.repeat(64), { payload: { source: 'facebook' }, meta: { status: 'held', reason: QUICK_REASON } })
  eq([(await quickRun(db, 'e'.repeat(64), async () => { ran++ })).code, ran], [404, 0], '수집기가 보낸 줄은 열쇠 없이 돌리지 못한다')
  const done = await quickRun(db, id, async (name: string) => { ran++; rows.get(name)!.meta = { status: 'review', reason: 'no_contact', attempts: 1 } })
  eq([done.body, ran], [{ status: 'need_phone' }, 1], '이어서 처리')
  await quickRun(db, id, async () => { ran++ })
  eq(ran, 1, '다시 불러도 또 돌리지 않는다')
}

// 7) 줄 이름을 지정한 다시 확인: 그 줄만, 한 번도 확인하지 않은 줄만 집는다
{
  const row = (attempts: number) => ({ payload: { source: QUICK_SOURCE }, meta: { status: 'held', reason: QUICK_REASON, attempts, next_at: '2026-01-01T00:00:00Z' } })
  const claimed: string[] = []
  const db: any = { artifactGet: async (_k: string, n: string) => (n === 'a' ? row(0) : n === 'b' ? row(1) : null), artifactsDue: async () => { throw new Error('다른 줄을 찾으면 안 된다') }, artifactClaim: async (k: string, n: string) => { claimed.push(`${k}/${n}`); return false } }
  for (const name of ['a', 'b', 'c']) eq(await retryHeld(db, {} as never, { accepts: () => true, name }).catch((e) => (name === 'a' ? 'x' : String(e))), null, `줄 ${name}`)
  eq(claimed, [`${HOLD_KIND}/a`], '새 줄만 집음')
}

// 8) 요청 처리: 열쇠 없이 되는 것은 간편공고 두 칸뿐이고, 그 칸을 달아도 수집기 기능은 열리지 않는다
{
  const res: any = { code: 0, body: null, setHeader() {}, status(c: number) { res.code = c; return res }, json(b: unknown) { res.body = b; return res } }
  let quick = 0, other = 0
  const deps: any = { keyName: () => null, quick: async (_b: unknown, ip: string) => { quick++; return { code: 200, body: { received: true, ip } } }, receive: async () => { other++ }, retry: async () => { other++ }, dryRun: async () => { other++ } }
  const call = async (body: unknown) => { await createIntakeHandler(deps)({ method: 'POST', headers: { 'x-real-ip': '9' }, body } as never, res as never); return res.code }
  eq([await call({ quick: { text: TEXT } }), res.body.ip, await call(JSON.stringify({ quick_run: 'x' })), quick], [200, '9', 200, 2], '열쇠 없이 받음')
  eq([await call({ quick: {}, job: { source: 'muaban', source_text: 'x' }, retry_held: true, dry_run: true }), other], [200, 0], '함께 보낸 수집기 칸은 무시')
  eq([await call({ job: { source: 'muaban', source_text: 'x' } }), await call({ retry_held: true }), other], [401, 401, 0], '수집기 기능은 열쇠 필요')
  deps.quick = async () => { throw new Error('비밀 글자') }
  eq([await call({ quick: {} }), res.body], [503, { error: 'unavailable' }], '오류 내용은 내보내지 않는다')
}
console.log('quick-post: all assertions passed')
