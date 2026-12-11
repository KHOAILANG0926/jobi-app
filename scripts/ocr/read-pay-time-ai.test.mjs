// 급여·근무시간 AI 읽기 시험 — AI 호출은 가짜(ask)로 바꿔 넣는다: 원문 글자 그대로만 인정·직무별/교대별·포스터·없음·지어낸 값 차단·오류는 그대로 던짐.
import assert from 'node:assert/strict'
import { readPayTimeByAi, readPayTimeOnce, clearPayTimeRead, aiSalaryReader, PAY_TIME_PROMPT } from './read-pay-time-ai.mjs'
import { fillSalary } from './salary-fill.mjs'

// 실제 #7520 Yuzhan 모양(교대별 일급, 번호는 가짜)
const yz = 'CÔNG TY YUZHAN tuyển công nhân\nCa ngày: 380.000đ / 11 giờ\nCa đêm: 410.000đ / 11 giờ\nLương trả theo tuần\nLàm xoay ca\nLiên hệ 0900000000'
const say = (a) => async () => a

{
  const r = await readPayTimeByAi({ text: yz }, say({ pay: ['Ca ngày: 380.000đ / 11 giờ', 'Ca đêm: 410.000đ / 11 giờ'], pay_by_role: false, period: 'day', hours: ['11 giờ'], hours_by_role: false, shift: 'rotating', shifts: 2 }))
  assert.deepEqual(r.salary, { salary: 'Ca ngày: 380.000đ / 11 giờ · Ca đêm: 410.000đ / 11 giờ', period: 'day', evidence: ['Ca ngày: 380.000đ / 11 giờ', 'Ca đêm: 410.000đ / 11 giờ'] }, '교대별 금액은 각각 그대로(합치거나 범위로 만들지 않음)')
  assert.deepEqual(r.work, { hours: '11 giờ', shiftType: 'rotating', rotatingShifts: 2 })
  assert.equal(r.reason, 'ok')
}
// 직무마다 급여가 다르면 숫자를 합치지 않고 'Theo vị trí'
{
  const post = 'Phục vụ: 6 triệu/tháng\nPha chế: 7 triệu/tháng\nPhục vụ: 8h-16h\nPha chế: 14h-22h'
  const r = await readPayTimeByAi({ text: post }, say({ pay: ['6 triệu/tháng', '7 triệu/tháng'], pay_by_role: true, period: 'month', hours: ['8h-16h', '14h-22h'], hours_by_role: true, shift: null, shifts: null }))
  assert.equal(r.salary.salary, 'Theo vị trí — xem chi tiết'); assert.equal(r.salary.period, null)
  assert.deepEqual(r.work, {}, '직무마다 시간이 다르면 공통 칸은 비움')
}
// 지어낸 금액·시간은 인정하지 않음(한 조각이라도 원문에 없으면 그 칸 전부)
{
  const r = await readPayTimeByAi({ text: yz }, say({ pay: ['Ca ngày: 380.000đ / 11 giờ', '12 triệu/tháng'], period: 'day', hours: ['8h-17h'], shift: null }))
  assert.equal(r.salary, null); assert.equal(r.work.hours, undefined); assert.equal(r.reason, 'pay_not_in_source,hours_not_in_source')
}
// 성조·띄어쓰기 유무가 다르면 원문 글자가 아님(원문 대조 한 곳 sourceVerbatim, 기준 그대로)
{
  const r = await readPayTimeByAi({ text: 'Lương: 8 - 12 triệu/tháng' }, say({ pay: ['8-12 triệu/tháng'], period: 'month', hours: [], shift: null }))
  assert.equal(r.salary, null); assert.equal(r.reason, 'pay_not_in_source')
  const t = await readPayTimeByAi({ text: 'Lương: 8 - 12 triệu/tháng' }, say({ pay: ['8 - 12 trieu/thang'], period: 'month', hours: [], shift: null }))
  assert.equal(t.salary, null)
}
// 포스터에만 있는 급여는 'Theo poster:'
{
  const r = await readPayTimeByAi({ text: 'Tuyển công nhân', poster: 'LƯƠNG 8-10 triệu/tháng' }, say({ pay: ['8-10 triệu/tháng'], period: 'month', hours: [], shift: null }))
  assert.equal(r.salary.salary, 'Theo poster: 8-10 triệu/tháng')
}
// 없음 / 이상한 값
{
  const r = await readPayTimeByAi({ text: 'Tuyển công nhân' }, say({ pay: [], period: null, hours: [], shift: 'evening', shifts: 5 }))
  assert.equal(r.salary, null); assert.deepEqual(r.work, {}, '알 수 없는 교대 값은 버림')
}
await assert.rejects(readPayTimeByAi({ text: yz }, say({ pay: '380.000đ' })), /bad_answer/)
await assert.rejects(readPayTimeByAi({ text: yz }, async () => { throw new Error('no_json') }), /no_json/)   // 오류는 '없음'으로 세지 않음
// 같은 원문은 한 번만 부른다(급여·근무시간 단계가 나눠 씀)
{
  clearPayTimeRead()
  let n = 0
  const ask = async () => { n++; return { pay: ['Ca ngày: 380.000đ / 11 giờ'], period: 'day', hours: [], shift: null } }
  await readPayTimeOnce({ source_text: yz }, ask); await readPayTimeOnce({ source_text: yz }, ask)
  assert.equal(n, 1)
  clearPayTimeRead()
}
// 급여 저장 한 곳(salary-fill)에 AI 읽기를 넘기면 그 값이 ingest_job 한 입구로 간다. AI 오류는 칸을 쓰지 않고 그대로 던진다(그 공고만 실패 → 다음 실행에 다시).
{
  clearPayTimeRead()
  const q = []; const client = { query: async (sql, params) => { q.push(params); return { rows: [{ job_id: 9 }] } } }
  const job = { id: 9, origin: 'crawler', salary: '', source_text: yz, images: [] }
  const got = await fillSalary(client, job, null, 'refresh', aiSalaryReader(say({ pay: ['Ca ngày: 380.000đ / 11 giờ', 'Ca đêm: 410.000đ / 11 giờ'], period: 'day', hours: [], shift: null })))
  assert.ok(got && got.salary.includes('410.000đ')); assert.equal(JSON.parse(q[0][0]).salary_period, 'day')
  clearPayTimeRead()
  const none = []; const c2 = { query: async (...a) => { none.push(a); return { rows: [{ job_id: 9 }] } } }
  await assert.rejects(fillSalary(c2, job, null, 'refresh', aiSalaryReader(async () => { throw new Error('AI HTTP 529') })), /529/)
  assert.equal(none.length, 0, 'AI 오류면 DB를 부르지 않음')
  // 사람이 쓴 관리자 값은 AI를 부르지도 않음(정책을 먼저 봄)
  let asked = 0
  await fillSalary(c2, { ...job, origin: 'admin', salary: '5 triệu' }, null, 'refresh', aiSalaryReader(async () => { asked++; return {} }))
  assert.equal(asked, 0)
  clearPayTimeRead()
}
const p = PAY_TIME_PROMPT('POST', 'PIC')
assert.ok(p.includes('POST') && p.includes('PIC') && /Not pay: allowances/i.test(p) && /interview times/i.test(p) && /make a range/i.test(p))
console.log('read-pay-time-ai: 시험 통과')
