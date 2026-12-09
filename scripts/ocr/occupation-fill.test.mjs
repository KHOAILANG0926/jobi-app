// 직업분류 채우기 시험 — AI가 정한 것만 저장하고, 키워드·기존 코드는 건드리지 않는다. 실제 DB·AI 없이 가짜 연결·가짜 AI로.
import assert from 'node:assert/strict'
import { fillOne, fillOccupations, pendingRows } from './occupation-fill.mjs'

const calls = []
const client = (rows = []) => ({ async query(sql, args) {
  calls.push({ sql, args })
  if (/from public\.local_jobs/.test(sql)) return { rows }
  if (/ingest_job/.test(sql)) return { rows: [{ job_id: JSON.parse(args[0]).job_id }] }
  return { rows: [] }
} })
const job = { id: 7, origin: 'employer', title: 'Nhân viên bán hàng', text: 'Bán hàng tại cửa hàng', images: [], src_hash: 'h1', tried: null }

// ① AI가 코드를 정하면 입구(ingest_job)로 코드·근거만 고치고(update_fields) 판정 기록을 남긴다. 경로 이름은 공고 origin을 따른다.
calls.length = 0
assert.equal(await fillOne(client(), job, async () => ({ code: '52', evidence: 'Bán hàng', reason: 'ok', calls: 2, tokens_in: 1, tokens_out: 1 })), 'set')
const door = JSON.parse(calls.find((c) => /ingest_job/.test(c.sql)).args[0])
assert.deepEqual([door.channel, door.job_id, door.update_fields, door.occupation_code, door.occupation_evidence], ['employer', 7, ['occupation_code', 'occupation_evidence'], '52', 'Bán hàng'])
assert.ok(calls.some((c) => /job_judgment_write/.test(c.sql) && /occupation_ai/.test(c.args[1])))

// ② 분류 불가는 코드를 쓰지 않고 기록만(같은 원문은 다시 하지 않음). 키워드로 대신 채우지 않는다.
calls.length = 0
assert.equal(await fillOne(client(), { ...job, origin: 'crawler' }, async () => ({ code: '', evidence: '', reason: 'ai_none', calls: 1, tokens_in: 1, tokens_out: 1 })), 'none')
assert.ok(!calls.some((c) => /ingest_job/.test(c.sql)) && calls.some((c) => /occupation_ai/.test(c.args?.[1] ?? '')))

// ③ AI 오류(열쇠·한도·장애)는 '분류 불가'로 기록하지 않는다 — 아무것도 쓰지 않고 다음 실행에 다시.
calls.length = 0
assert.equal(await fillOne(client(), job, async () => { throw new Error('ai_http_529') }), 'error')
assert.equal(calls.length, 0)

// ④ 대상: 같은 원문으로 이미 판정한 줄·빈 원문은 제외. 쿼리는 코드 없는 줄만 본다(이미 코드가 있는 공고는 대상이 아님).
const rows = await pendingRows(client([job, { ...job, id: 8, tried: 'h1' }, { ...job, id: 9, text: ' ' }]), 'created_at > now()')
assert.deepEqual(rows.map((r) => r.id), [7])
assert.match(calls.at(-1).sql, /occupation_code is null/)

// ⑤ 한 번 돌리면 건수 요약.
const count = await fillOccupations(client([job]), 'true', async () => ({ code: '52', evidence: 'Bán hàng', reason: 'ok', calls: 2, tokens_in: 1, tokens_out: 1 }))
assert.deepEqual(count, { set: 1, none: 0, error: 0 })

// ⑥ 같은 원문 공고(Jollibee 사례)는 AI를 한 번만 부르고 같은 코드를 쓴다 — 같은 실행 안에서도, 이미 코드가 정해진 같은 원문 공고가 있을 때도.
const same = [{ ...job, id: 11 }, { ...job, id: 12 }, { ...job, id: 13 }]
const codes = []
const siblingSql = []
const sharedClient = (siblings) => ({ async query(sql, args) {
  const isDoor = /ingest_job/.test(sql)
  const isSibling = /occupation_code is not null/.test(sql)
  siblingSql.push(...(isSibling ? [sql] : []))
  const p = isDoor ? JSON.parse(args[0]) : {}
  codes.push(...(isDoor ? [p.occupation_code] : []))
  const rows = isDoor ? [{ job_id: p.job_id }] : isSibling ? siblings : /from public\.local_jobs/.test(sql) ? same : []
  return { rows }
} })
let asked = 0
assert.deepEqual(await fillOccupations(sharedClient([]), 'true', async () => { asked++; return { code: asked === 1 ? '9401' : '51200', evidence: 'Bán hàng', reason: 'ok', calls: 2, tokens_in: 1, tokens_out: 1 } }), { set: 3, none: 0, error: 0 })
assert.equal(asked, 1)
assert.deepEqual(codes, ['9401', '9401', '9401'])
codes.length = 0; asked = 0
await fillOccupations(sharedClient([{ h: 'h1', occupation_code: '9401', occupation_evidence: 'Bán hàng' }]), 'true', async () => { asked++; return { code: '51200', evidence: 'x', reason: 'ok', calls: 2, tokens_in: 1, tokens_out: 1 } })
assert.equal(asked, 0)
assert.deepEqual(codes, ['9401', '9401', '9401'])
// 재사용 대상은 이 AI 판독이 같은 원문으로 정해 기록한 공고뿐 — 기록 없는 예전 코드(키워드·사람)는 다른 공고로 퍼지지 않는다.
assert.ok(siblingSql.length >= 2 && siblingSql.every((q) => /occupation_ai'->>'result' = 'ok'/.test(q) && /occupation_ai'->>'src_hash' = md5/.test(q)))
console.log('occupation-fill: 6 tests passed')
