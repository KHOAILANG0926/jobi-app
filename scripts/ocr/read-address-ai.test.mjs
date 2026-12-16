// 근무지 주소 AI 읽기 시험 — AI 호출은 가짜(ask)로 바꿔 넣는다: 원문 글자 그대로만 인정·없음·지어낸 주소 차단·오류는 그대로 던짐.
import assert from 'node:assert/strict'
import { readAddressesByAi, ADDRESS_PROMPT, addressPost } from './read-address-ai.mjs'

// 실제 Muaban 71431458 모양(번호는 가짜): 규칙은 "Khu vực làm việc:" 줄을 못 읽어 지역만 남겼다.
const post = 'CÔNG TY TNHH SỨC BẬT tuyển nhân viên bán hàng\nKhu vực làm việc: NPP Minh Đức - gần Cầu Ngà, TP Bắc Ninh (đi tuyến TP, Từ Sơn, Yên Phong)\nTrụ sở: Số 9 Lê Lợi, Hà Nội\nLiên hệ: 0900.000.000'
const say = (v) => async () => ({ addresses: v })

assert.deepEqual(await readAddressesByAi({ text: post }, say(['NPP Minh Đức - gần Cầu Ngà, TP Bắc Ninh'])), { addresses: ['NPP Minh Đức - gần Cầu Ngà, TP Bắc Ninh'], reason: 'ok' })
assert.deepEqual(await readAddressesByAi({ text: post }, say(['Số 1 Lý Thái Tổ, Bắc Ninh'])), { addresses: [], reason: 'ai_not_in_source' })          // 지어낸 주소
assert.deepEqual(await readAddressesByAi({ text: post }, say(['NPP Minh Đức - gần Cầu Ngà, TP Bắc Ninh', 'Kho Đông Anh'])), { addresses: ['NPP Minh Đức - gần Cầu Ngà, TP Bắc Ninh'], reason: 'partial' })
assert.deepEqual(await readAddressesByAi({ text: post }, say([])), { addresses: [], reason: 'ai_none' })
// 사이트 근무지 칸도 원문으로 본다
assert.deepEqual(await readAddressesByAi({ text: 'Tuyển công nhân', site: ['KCN Quế Võ, Bắc Ninh'] }, say(['KCN Quế Võ, Bắc Ninh'])), { addresses: ['KCN Quế Võ, Bắc Ninh'], reason: 'ok' })
assert.ok(addressPost('x', ['A, B']).startsWith('Địa chỉ làm việc: A, B\n'))
await assert.rejects(readAddressesByAi({ text: post }, say('NPP Minh Đức')), /bad_answer/)
await assert.rejects(readAddressesByAi({ text: post }, async () => { throw new Error('no_json') }), /no_json/)               // 오류는 '없음'으로 세지 않음
// 무엇이 찾아갈 곳이 아닌지는 지시문이 정한다(본사·연락처·이동 경로·지역 목록)
const p = ADDRESS_PROMPT(post)
assert.ok(p.includes(post) && /head office/i.test(p) && /travel routes/i.test(p) && /interview/i.test(p) && /exactly/i.test(p))
// 2026-12-16 ①(AN café): 한 줄에 여러 매장이 쉼표로 이어진 목록은 매장마다 따로 답하라고 지시문이 정한다(한 주소로 합치지 않음), AI가 나눠 준 조각은 각각 남는다
assert.ok(/several different places/i.test(p) && /each place as its own entry/i.test(p) && /do not answer the whole list as one address/i.test(p))
{
  const line = 'AN café tuyển pha chế\nCơ sở: Võ Cường, Ngô Sĩ Liên, Lý Thái Tổ (Bắc Ninh)'
  assert.deepEqual((await readAddressesByAi({ text: line }, say(['Võ Cường', 'Ngô Sĩ Liên', 'Lý Thái Tổ (Bắc Ninh)']))).addresses, ['Võ Cường', 'Ngô Sĩ Liên', 'Lý Thái Tổ (Bắc Ninh)'])
}
console.log('read-address-ai: 시험 통과')

assert.deepEqual((await readAddressesByAi({ text: post }, say(['NPP Minh Đức', 'NPP Minh Đức']))).addresses, ['NPP Minh Đức'])
{
  const address = 'Cửa hàng, Bắc Ninh', value = '53GF+H3P'
  const valid = {address, value}
  const read = await readAddressesByAi({text: address + '\n' + value}, async () => ({
    addresses: [address], pins: [valid, {address,value:'21.1111,106.1111'}, {address:'Wrong',value}]
  }))
  assert.deepEqual(read.pins, [valid])
}
