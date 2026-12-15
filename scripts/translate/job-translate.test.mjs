// 공고 번역 실행기 시험 — AI는 가짜(ask): 저장된 번역 다시 쓰기(새 줄만 물음)·숫자 바뀐 번역 버리기·답 모양이 틀리면 오류·지문.
import assert from 'node:assert/strict'
import { translateTexts, sourceHash, TRANSLATE_PROMPT } from './job-translate.mjs'

const texts = ['Tuyển nhân viên phục vụ', 'Lương 8.000.000đ/tháng', 'Làm ca đêm']
const asked = []
const fake = async (p) => {
  const items = JSON.parse(p.slice(p.lastIndexOf('Items:') + 6))
  asked.push(...items)
  const ko = { 'Tuyển nhân viên phục vụ': '서빙 직원 모집', 'Lương 8.000.000đ/tháng': '급여 800만 동/월', 'Làm ca đêm': '야간 근무' }
  const en = { 'Tuyển nhân viên phục vụ': 'Hiring servers', 'Lương 8.000.000đ/tháng': 'Salary 8.000.000 VND/month', 'Làm ca đêm': 'Night shift' }
  return { ko: items.map((t) => ko[t]), en: items.map((t) => en[t]) }
}
// 1) 이미 번역된 글은 다시 묻지 않음
const prev = { ko: { 'Tuyển nhân viên phục vụ': '서빙 직원 모집(저장됨)' }, en: { 'Tuyển nhân viên phục vụ': 'Hiring servers (saved)' } }
const r = await translateTexts(texts, prev, fake)
assert.deepEqual(asked, ['Lương 8.000.000đ/tháng', 'Làm ca đêm'])
assert.equal(r.pairs.ko['Tuyển nhân viên phục vụ'], '서빙 직원 모집(저장됨)')
// 2) 숫자가 바뀐 번역(800만)은 버림 → 화면은 원문 그대로, 영어는 받음
assert.equal(r.pairs.ko['Lương 8.000.000đ/tháng'], undefined)
assert.equal(r.pairs.en['Lương 8.000.000đ/tháng'], 'Salary 8.000.000 VND/month')
assert.equal(r.rejected, 1)
assert.equal(r.pairs.ko['Làm ca đêm'], '야간 근무')
// 3) 답의 줄 수가 다르면 오류(저장하지 않음 → 다음 실행에 다시)
await assert.rejects(translateTexts(['Làm ca đêm'], {}, async () => ({ ko: [], en: ['x'] })), /bad_answer_ko/)
await assert.rejects(translateTexts(['Làm ca đêm'], {}, async () => { throw new Error('cut_off') }), /cut_off/)
// 4) 모두 저장돼 있으면 AI를 부르지 않음
let called = false
await translateTexts(['Làm ca đêm'], { ko: { 'Làm ca đêm': 'a' }, en: { 'Làm ca đêm': 'b' } }, async () => { called = true; return {} })
assert.equal(called, false)
// 5) 지문은 글자 목록이 같으면 같고 다르면 다름 · 지시문에 숫자 보존·전화번호 금지·고유명사 보존
assert.equal(sourceHash(texts), sourceHash([...texts]))
assert.notEqual(sourceHash(texts), sourceHash(texts.slice(1)))
const p = TRANSLATE_PROMPT(texts)
assert.ok(/Keep every number exactly/.test(p) && /Never add phone numbers/.test(p) && /company names/.test(p) && p.includes(JSON.stringify(texts)))
console.log('job-translate: 시험 통과')
