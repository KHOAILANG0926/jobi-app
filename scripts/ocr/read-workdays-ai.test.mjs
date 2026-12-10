// 근무일 AI 읽기 시험 — AI 호출은 가짜(ask)로 바꿔 넣는다: 원문 글자 그대로만 인정·없음·지어낸 말 차단·오류는 그대로 던짐.
import assert from 'node:assert/strict'
import { readWorkDaysByAi, WORKDAYS_PROMPT } from './read-workdays-ai.mjs'

const post = 'Jollibee tuyển nhân viên phục vụ. Ca sáng 7h-15h, làm 6 ngày/tuần, nghỉ 1 ngày luân phiên. Phỏng vấn thứ 2 hàng tuần.'
const say = (v) => async () => ({ work_days: v })

assert.deepEqual(await readWorkDaysByAi({ text: post }, say('làm 6 ngày/tuần, nghỉ 1 ngày luân phiên')), { work_days: 'làm 6 ngày/tuần, nghỉ 1 ngày luân phiên', reason: 'ok' })
assert.deepEqual(await readWorkDaysByAi({ text: post }, say('làm 6 ngày/tuần / nghỉ 1 ngày luân phiên')), { work_days: 'làm 6 ngày/tuần / nghỉ 1 ngày luân phiên', reason: 'ok' })
assert.deepEqual(await readWorkDaysByAi({ text: post }, say('làm 5 ngày/tuần')), { work_days: '', reason: 'ai_not_in_source' })        // 지어낸 말은 인정하지 않음
assert.deepEqual(await readWorkDaysByAi({ text: post }, say('làm 6 ngày/tuần / làm 7 ngày')), { work_days: '', reason: 'ai_not_in_source' }) // 한 조각이라도 원문에 없으면 인정하지 않음
assert.deepEqual(await readWorkDaysByAi({ text: post }, say(null)), { work_days: '', reason: 'ai_none' })                                   // 원문에 없으면 빈칸
await assert.rejects(readWorkDaysByAi({ text: post }, say(6)), /bad_answer/)
await assert.rejects(readWorkDaysByAi({ text: post }, async () => { throw new Error('no_json') }), /no_json/)                              // 오류는 '없음'으로 세지 않음
assert.ok(WORKDAYS_PROMPT(post).includes(post) && /null/.test(WORKDAYS_PROMPT(post)))
console.log('read-workdays-ai: 시험 통과')
