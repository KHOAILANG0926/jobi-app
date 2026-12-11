// 저장 없는 시험 실행(scripts/ops/intake-shadow.mjs)의 비교·집계·출력 시험 — 네트워크·DB 없음.
import assert from 'node:assert/strict'
import { compare, expectedKind, line, reasonCode, summarize, tryRow } from './intake-shadow.mjs'

assert.equal(reasonCode('deadline_expired: 2026-11-01'), 'deadline_expired')
assert.equal(reasonCode('job_rule_R2: 연락처 0912345678 없음'), 'job_rule_r2', '사유는 종류만(뒤의 원문 조각은 버린다)')
assert.equal(reasonCode(''), '')
assert.equal(reasonCode('주소 없음'), '', '종류 글자가 아니면 찍지 않는다')

assert.equal(expectedKind({ status: 'registered' }), 'register')
assert.equal(expectedKind({ status: 'rejected', reason: 'not_found' }), 'rejected')
assert.equal(expectedKind({ status: 'review', reason: 'no_contact' }), 'review')
assert.equal(expectedKind({ status: 'unfound', reason: 'company_unconfirmed' }), 'refused')
assert.equal(expectedKind({ status: 'unfound', reason: 'approximate_only' }), 'rejected', '옛 못 찾음 줄은 지금 규정으로 제외')
assert.equal(expectedKind({ status: 'held', reason: 'google_quota' }), null, '그때 확인 못 한 줄은 견줄 수 없다')
assert.equal(expectedKind({ status: 'expired' }), null)

assert.equal(compare({ status: 'rejected' }, { status: 'dry_run', kind: 'rejected' }), 'same')
assert.equal(compare({ status: 'rejected' }, { status: 'dry_run', kind: 'register' }), 'differ')
assert.equal(compare({ status: 'held' }, { status: 'dry_run', kind: 'register' }), 'skip')
assert.equal(compare({ status: 'rejected' }, { error: 'unauthorized' }), 'error')
assert.equal(compare({ status: 'rejected' }, null), 'error')

const rows = [
  { verdict: 'same', kind: 'rejected', ms: 4000 }, { verdict: 'differ', kind: 'register', branches: 3, unfound: 1, overflow: 0, ms: 61000 },
  { verdict: 'skip', kind: 'register', branches: 1, unfound: 0, overflow: 0, ms: 9000 }, { verdict: 'error', kind: '' },
]
assert.deepEqual(summarize(rows), { total: 4, same: 1, differ: 1, skip: 1, error: 1, kinds: { rejected: 1, register: 2, error: 1 }, partial_branches: 1, multi_branches: 1,
  ms_median: 9000, ms_p95: 61000, ms_max: 61000, over_60s: 1 })
assert.deepEqual(summarize([]), { total: 0, same: 0, differ: 0, skip: 0, error: 0, kinds: {}, partial_branches: 0, multi_branches: 0, ms_median: 0, ms_p95: 0, ms_max: 0, over_60s: 0 })

// 한 줄 보내기: 보내는 모양·열쇠 머리글·답 읽기. 출력 줄에는 원문·회사·주소·전화가 없다.
const row = { name: 'abcdef0123456789', payload: { source: 'muaban', title: 'Tuyển công nhân', company: 'Công ty Bí Mật', source_text: 'Liên hệ 0912345678, Lô 5 KCN', location: 'Bắc Ninh' }, meta: { status: 'rejected', reason: 'not_found: Lô 5 KCN' } }
let sent
const ok = await tryRow(row, { url: 'https://example.test/api/intake', key: 'k'.repeat(40), model: 'm1',
  fetchImpl: async (url, init) => { sent = { url, init }; return { ok: true, json: async () => ({ status: 'dry_run', kind: 'rejected', reason: 'not_found', ms: 1234 }) } } })
assert.equal(sent.init.headers.authorization, `Bearer ${'k'.repeat(40)}`)
assert.deepEqual(JSON.parse(sent.init.body), { job: row.payload, dry_run: true, model: 'm1' }, '보류함 원문 그대로 + 저장 없는 실행 표시')
assert.deepEqual(ok, { id: 'abcdef01', old_status: 'rejected', old_reason: 'not_found', kind: 'rejected', reason: 'not_found', branches: 0, unfound: 0, overflow: 0, ms: 1234, verdict: 'same' })
const printed = line(ok)
for (const secret of ['Bí Mật', '0912345678', 'Lô 5', 'Tuyển', 'Bắc Ninh', 'k'.repeat(40)]) assert.ok(!printed.includes(secret), `출력에 ${secret} 없음`)
assert.equal(printed, 'abcdef01 | 예전 rejected:not_found | 새 rejected:not_found | 1234ms | same')
assert.equal(line({ id: 'x', old_status: 'registered', old_reason: '', kind: 'register', reason: '', branches: 3, unfound: 1, overflow: 0, ms: 10, verdict: 'same' }),
  'x | 예전 registered:- | 새 register:- 지점 3(못 찾음 1·상한 밖 0) | 10ms | same')
const noModel = await tryRow(row, { url: 'u', key: 'k', fetchImpl: async (_u, init) => { sent = init; return { ok: false, status: 401 } } })
assert.ok(!('model' in JSON.parse(sent.body)), '모델을 안 주면 운영과 같은 판독')
assert.deepEqual([noModel.verdict, noModel.reason], ['error', 'http_401'])
const down = await tryRow(row, { url: 'u', key: 'k', fetchImpl: async () => { throw new Error('secret network detail') } })
assert.deepEqual([down.verdict, down.reason], ['error', 'request_failed'], '오류 내용은 싣지 않는다')

console.log('intake-shadow: 사유 종류·기대 판정·비교·집계·출력 가림·요청 모양 시험 통과')
