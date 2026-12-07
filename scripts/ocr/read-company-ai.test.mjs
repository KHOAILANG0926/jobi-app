// 회사 이름 AI 읽기(read-company-ai.mjs) 시험 — 네트워크·열쇠 없음. AI 자리는 가짜 답을 넣는다.
// 실행: node --experimental-strip-types --import ./scripts/ts-extensionless-register.mjs scripts/ocr/read-company-ai.test.mjs
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { readCompanyByAi, PROMPT } from './read-company-ai.mjs'

const text = 'HAIDILAO BẮC NINH - TUYỂN DỤNG FULL TIME\nĐịa điểm làm việc: Haidilao Bắc Ninh (NH19)\nBao cơm tại nhà hàng phát đồng phục miễn phí, Đóng BHXH'
const ans = (company) => async () => ({ company })

// AI가 읽은 이름이 원문 글자 그대로면 인정한다(AI는 1번만 부른다)
let calls = 0
assert.deepEqual(await readCompanyByAi({ text }, async () => { calls++; return { company: 'HAIDILAO BẮC NINH' } }), { name: 'HAIDILAO BẮC NINH', reason: 'ok' })
assert.equal(calls, 1)
// 원문에 없는 이름(지어냄)·없음 답은 이름 없음
assert.deepEqual(await readCompanyByAi({ text }, ans('HAIDILAO VIỆT NAM')), { name: '', reason: 'ai_not_in_source' })
assert.deepEqual(await readCompanyByAi({ text }, ans(null)), { name: '', reason: 'ai_none' })
// 오류는 '이름 없음'이 아니라 오류(입구는 '지금 확인 못 함'으로 보류)
await assert.rejects(readCompanyByAi({ text }, async () => { throw new Error('bad_json') }), /bad_json/)
// 이름이 글자가 아닌 답(숫자·목록)은 오류
await assert.rejects(readCompanyByAi({ text }, ans(1)), /bad_answer/)
// 지시문에 원문이 들어간다
assert.ok(PROMPT('CTY ABC tuyển dụng').includes('CTY ABC tuyển dụng'))
// 실제 실행: 열쇠가 없으면 종료 코드 1, 원문을 출력하지 않는다
const run = spawnSync(process.execPath, ['--experimental-strip-types', '--import', './scripts/ts-extensionless-register.mjs', 'scripts/ocr/read-company-ai.mjs'],
  { input: JSON.stringify({ text: 'SECRET-LOOKING TEXT 0912345678' }), env: { PATH: process.env.PATH }, encoding: 'utf8' })
assert.equal(run.status, 1)
assert.equal(run.stdout, '')
assert.ok(run.stderr.includes('company_ai_unavailable') && !run.stderr.includes('0912345678'))
console.log('read-company-ai: AI 1회 읽기·원문 대조·지어낸 이름·오류·열쇠 없음 시험 통과')
