/** Facebook 아침 글(scripts/ops/facebook-promo.mjs, 이슈 #1925) — 공고 고르기·글·예약 자리·Buffer 호출. 실제 네트워크 없음. */
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { facebookPage, openSlots, pickJobs, postText, postedJobIds, recentPosts, schedule } from '../scripts/ops/facebook-promo.mjs'
import { NO_COMPANY } from '../src/lib/industrialPark.ts'

const now = Date.parse('2027-01-02T05:13:00+07:00')
const job = (id: number, over = {}) => ({ id: `sb-${id}`, title: 'Công nhân sản xuất', company: `Công ty ${id}`, location: 'KCN Quế Võ, Bắc Ninh', salary: '9 - 12 triệu/tháng', description: '', postedAt: '2027-01-02', ...over })
const ids = (jobs: unknown[], posted = new Set<string>(), n = 2) => pickJobs(jobs, posted, now, n).map((j: { id: string }) => j.id)

// 고르기
assert.deepEqual(ids([job(1, { location: 'Hà Nội' }), job(2), job(3, { mealProvided: true })]), ['sb-3', 'sb-2'], '박닌 먼저, 복지 많은 순')
assert.deepEqual(ids([job(1), job(2, { postedAt: '2026-12-30' })]), ['sb-1'], '최근 3일 밖은 뺀다')
assert.deepEqual(ids([job(1), job(2)], new Set(['sb-2'])), ['sb-1'], '이미 올린 공고는 뺀다')
assert.deepEqual(ids([job(1, { company: 'A' }), job(2, { company: 'A' }), job(3, { company: 'B' })]), ['sb-3', 'sb-2'], '같은 회사는 하나만')
assert.deepEqual(ids([job(1, { company: NO_COMPANY }), job(2, { company: NO_COMPANY })]), ['sb-2', 'sb-1'], '회사 이름이 없는 공고끼리는 같은 회사로 보지 않는다')
for (const bad of [{ salary: 'Thỏa thuận' }, { salary: 'Theo vị trí — xem chi tiết', description: 'Lương phục vụ 7 triệu' }, { title: 'Tuyển gấp LH 0912 345 678' }, { company: 'topcv.vn' }, { title: 'Gửi CV a@b.com' }]) assert.deepEqual(ids([job(1, bad)]), [], `올리지 않는다: ${JSON.stringify(bad)}`)

// 글: 있는 값만, 우리 주소만
assert.equal(postText(job(7, { shuttleBus: true, dormitory: false })), '📌 Công nhân sản xuất\n🏢 Công ty 7\n📍 KCN Quế Võ, Bắc Ninh\n💰 9 - 12 triệu/tháng\n🎁 Xe đưa đón\n\n👉 Xem chi tiết và ứng tuyển: https://viecgantoi.vn/viec-lam/sb-7')
assert.ok(!postText(job(7, { company: NO_COMPANY })).includes('🏢'), '회사 이름이 없으면 그 줄을 뺀다')
assert.ok(!postText(job(7)).includes('🎁'), '복지를 모르면 그 줄을 뺀다')

// 예약 자리
const today = ['2027-01-02T00:30:00.000Z', '2027-01-02T00:55:00.000Z']
assert.deepEqual(openSlots(now, new Set()), today, '오늘 07:30·07:55(베트남)')
assert.deepEqual(openSlots(now, new Set([today[0]])), [today[1]], '이미 예약된 자리는 다시 쓰지 않는다')
assert.deepEqual(openSlots(Date.parse('2027-01-02T07:40:00+07:00'), new Set()), ['2027-01-03T00:30:00.000Z', '2027-01-03T00:55:00.000Z'], '늦게 돌면 내일 자리')
assert.deepEqual([...postedJobIds([{ text: postText(job(7)) }, { text: null }])], ['sb-7'])

// Buffer 호출
const realFetch = globalThis.fetch
const sent: { auth: string; variables: { input: Record<string, unknown> } }[] = []
let channels: unknown[] = []
let created: unknown = { __typename: 'PostActionSuccess', post: { id: 'p1', dueAt: today[0] } }
globalThis.fetch = (async (_url: string, init: { headers: Record<string, string>; body: string }) => {
  const { query, variables } = JSON.parse(init.body)
  sent.push({ auth: init.headers.Authorization, variables })
  const data = query.includes('createPost') ? { createPost: created } : query.includes('channels(') ? { channels } : query.includes('posts(') ? { posts: { edges: [{ node: { id: 'x', text: 'a', dueAt: today[0] } }] } } : { account: { organizations: [{ id: 'org' }] } }
  return new Response(JSON.stringify({ data }))
}) as unknown as typeof fetch
try {
  const page = { id: 'fb', name: 'Việc gần tôi', service: 'facebook', type: 'page', isDisconnected: false }
  channels = [{ id: 't', service: 'tiktok', type: 'account' }]
  await assert.rejects(facebookPage('k'), /0개/, 'TikTok 채널로 대신 보내지 않는다')
  channels = [page, { ...page, id: 'fb2' }]
  await assert.rejects(facebookPage('k'), /2개/, '여럿이면 짐작하지 않는다')
  channels = [{ ...page, isDisconnected: true }]
  await assert.rejects(facebookPage('k'), /끊겼/)
  channels = [page, { id: 't', service: 'tiktok', type: 'account' }]
  const found = await facebookPage('k')
  assert.equal((await recentPosts('k', found)).length, 1)
  await schedule('k', found, job(7), today[0])
  const last = sent.at(-1)!
  assert.equal(last.auth, 'Bearer k')
  assert.deepEqual(last.variables.input, { channelId: 'fb', text: postText(job(7)), schedulingType: 'automatic', mode: 'customScheduled', dueAt: today[0], metadata: { facebook: { type: 'post', linkAttachment: { url: 'https://viecgantoi.vn/viec-lam/sb-7' } } } })
  created = { __typename: 'LimitReachedError', message: 'limit' }
  await assert.rejects(schedule('k', found, job(7), today[0]), /LimitReachedError/, '거절을 성공으로 적지 않는다')
} finally { globalThis.fetch = realFetch }

// 기본값은 시험 실행
const wf = readFileSync(new URL('../.github/workflows/facebook-promo.yml', import.meta.url), 'utf8')
assert.match(wf, /DRY_RUN: \$\{\{ inputs\.dry_run \|\| vars\.FACEBOOK_PROMO_DRY_RUN \|\| 'true' \}\}/)
assert.match(wf, /default: 'true'/)
console.log('facebook promo: pick, text, slots, buffer calls passed')
