// 매일 아침 Facebook 페이지 글 1~2건을 Buffer에 예약한다(이슈 #1925 홍보 1번, 대표 2027-01-02).
// 공고는 화면과 같은 공개 조회(fetchJobsData)만 읽는다 — DB 쓰기·AI 호출·유료 호출 없음. 이미 올린 공고는 Buffer에 남은 글로 가린다(따로 저장하지 않음).
// 기본은 DRY_RUN: 글만 보여 주고 예약하지 않는다. DRY_RUN=false일 때만 예약한다. 열쇠는 BUFFER_API_KEY 하나, Facebook 페이지는 그 계정에서 찾는다.
// 사용: node --experimental-strip-types --import ./scripts/ts-extensionless-register.mjs scripts/ops/facebook-promo.mjs
import { appendFileSync } from 'node:fs'
import { cardSalary } from '../../src/lib/mainJobCards.ts'
import { NO_COMPANY, foldText } from '../../src/lib/industrialPark.ts'
import { phonesIn } from '../../src/lib/jobDetailSections.ts'
import { toPublicJobs } from '../../src/lib/sourceTag.ts'

const SITE = 'https://viecgantoi.vn'
const SLOTS = ['07:30', '07:55']   // 베트남 시각(UTC+7), 글 하나에 공고 하나
const NEW_DAYS = 3                  // 오늘 포함 최근 3일에 올라온 공고
const DAY = 86_400_000
const VN = 7 * 3_600_000
const vnDay = (ms) => new Date(ms + VN).toISOString().slice(0, 10)
const MAIN_AREAS = /\b(?:bac ninh|que vo|yen phong)\b/

const payText = (job) => {
  const pay = cardSalary(job)
  if (!pay || (pay.lines && !pay.lines.length)) return ''   // 금액이 없는 공고('Theo vị trí'만 있는 것 포함)는 홍보하지 않는다
  return pay.lines ? pay.lines.join(' · ') : pay.text
}
const benefitsOf = (job) => [[job.mealProvided, 'Ăn ca'], [job.shuttleBus, 'Xe đưa đón'], [job.dormitory, 'Ký túc xá']].filter(([on]) => on === true).map(([, label]) => label)
export const jobUrl = (job) => `${SITE}/viec-lam/${job.id}`

/** 고정 틀 글. 없는 값은 줄을 뺀다(지어내지 않음). */
export function postText(job) {
  const benefits = benefitsOf(job)
  return [
    `📌 ${job.title}`,
    job.company && job.company !== NO_COMPANY ? `🏢 ${job.company}` : '',
    `📍 ${job.location}`,
    `💰 ${payText(job)}`,
    benefits.length ? `🎁 ${benefits.join(', ')}` : '',
    '',
    `👉 Xem chi tiết và ứng tuyển: ${jobUrl(job)}`,
  ].filter((line, i) => line || i === 5).join('\n')
}

// 전화번호(화면과 같은 판정)·다른 사이트 주소·이메일이 섞인 글은 올리지 않는다.
const clean = (job) => {
  const own = postText(job).replace(jobUrl(job), '')
  return !phonesIn(own.replace(/\n/g, ' ')).length && !/https?:|www\.|@|\.(?:com|vn|net)\b/i.test(own)
}

/** 새로 올라온 공고 가운데 금액이 있는 것: 박닌(꾸에보·옌퐁) 먼저 → 복지 많은 순 → 새 공고 순. 같은 회사는 하나만. */
export function pickJobs(jobs, postedIds, now, count = SLOTS.length) {
  const since = vnDay(now - (NEW_DAYS - 1) * DAY)
  const score = (job) => (MAIN_AREAS.test(foldText(job.location)) ? 10 : 0) + benefitsOf(job).length
  const companies = new Set()
  return jobs
    .filter((job) => String(job.postedAt).slice(0, 10) >= since && !postedIds.has(job.id) && job.title && job.location && payText(job) && clean(job))
    .sort((a, b) => score(b) - score(a) || String(b.postedAt).localeCompare(String(a.postedAt)) || Number(b.id.replace(/\D/g, '')) - Number(a.id.replace(/\D/g, '')))
    .filter((job) => {
      if (job.company === NO_COMPANY) return true
      const key = foldText(job.company)
      return !companies.has(key) && companies.add(key)
    })
    .slice(0, count)
}

/** 다음 아침 자리(UTC). 오늘 첫 자리가 지났으면 내일 — GitHub 예약 실행이 늦어도 지난 시각으로 보내지 않는다. 이미 예약된 자리는 뺀다. */
export function openSlots(now, taken) {
  const at = (day) => SLOTS.map((slot) => new Date(`${day}T${slot}:00+07:00`).toISOString())
  const today = at(vnDay(now))
  const slots = Date.parse(today[0]) > now + 5 * 60_000 ? today : at(vnDay(now + DAY))
  return slots.filter((slot) => !taken.has(slot))
}

export const postedJobIds = (posts) => new Set(posts.flatMap((p) => [...String(p.text ?? '').matchAll(/\/viec-lam\/(sb-\d+)/g)].map((m) => m[1])))

async function buffer(key, query, variables = {}) {
  const res = await fetch('https://api.buffer.com', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${key}` },
    body: JSON.stringify({ query, variables }),
    signal: AbortSignal.timeout(30_000),
  })
  const body = await res.json().catch(() => null)
  if (!res.ok || body?.errors?.length || !body?.data) throw new Error(`Buffer 응답 오류 HTTP ${res.status}: ${body?.errors?.map((e) => e.message).join(' / ') ?? '내용 없음'}`)
  return body.data
}

/** 이 Buffer 계정에 연결된 Facebook 페이지 하나. 없거나 여럿이면 짐작하지 않고 멈춘다. */
export async function facebookPage(key) {
  const { account } = await buffer(key, 'query { account { organizations { id } } }')
  const pages = []
  for (const { id } of account.organizations) {
    const { channels } = await buffer(key, 'query($input: ChannelsInput!) { channels(input: $input) { id name service type isDisconnected } }', { input: { organizationId: id } })
    pages.push(...channels.filter((c) => c.service === 'facebook' && c.type === 'page').map((c) => ({ ...c, organizationId: id })))
  }
  if (pages.length !== 1) throw new Error(`Buffer에 연결된 Facebook 페이지가 ${pages.length}개입니다(1개여야 합니다).`)
  if (pages[0].isDisconnected) throw new Error('Buffer의 Facebook 페이지 연결이 끊겼습니다. Buffer에서 다시 연결해야 합니다.')
  return pages[0]
}

export async function recentPosts(key, page) {
  const { posts } = await buffer(key, 'query($input: PostsInput!) { posts(first: 50, input: $input) { edges { node { id text dueAt } } } }', {
    input: { organizationId: page.organizationId, filter: { channelIds: [page.id], status: ['scheduled', 'sending', 'sent'] }, sort: [{ field: 'dueAt', direction: 'desc' }] },
  })
  return posts.edges.map((e) => e.node)
}

export async function schedule(key, page, job, dueAt) {
  const { createPost } = await buffer(key, 'mutation($input: CreatePostInput!) { createPost(input: $input) { __typename ... on PostActionSuccess { post { id dueAt } } ... on MutationError { message } } }', {
    input: {
      channelId: page.id, text: postText(job), schedulingType: 'automatic', mode: 'customScheduled', dueAt,
      metadata: { facebook: { type: 'post', linkAttachment: { url: jobUrl(job) } } },
    },
  })
  if (!createPost.post) throw new Error(`Buffer 예약 거절(${createPost.__typename}): ${createPost.message ?? ''}`)
  return createPost.post
}

async function main() {
  const live = process.env.DRY_RUN === 'false'
  const key = process.env.BUFFER_API_KEY
  if (live && !key) throw new Error('BUFFER_API_KEY 비밀값 없음')
  const { fetchJobsData } = await import('../../src/lib/fetchJobsData.ts')
  const { fetchWithRetry } = await import('../../src/lib/jobsRefresh.ts')
  const { supabaseServer } = await import('../../src/lib/supabaseServer.ts')
  const { jobs, jobsError } = await fetchWithRetry(() => fetchJobsData(supabaseServer))
  if (jobsError) throw new Error('공개 공고 조회 실패')   // 0건과 구분한다

  const page = key ? await facebookPage(key) : null
  const posts = page ? await recentPosts(key, page) : []
  const now = Date.now()
  const slots = openSlots(now, new Set(posts.filter((p) => p.dueAt).map((p) => new Date(p.dueAt).toISOString())))
  const picked = pickJobs(toPublicJobs(jobs), postedJobIds(posts), now, slots.length)

  const say = (line) => { console.log(line); if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, line + '\n') }
  say(`## Facebook 아침 글: ${live ? '예약' : '시험(게시 안 함)'}`)
  say(`- 공개 공고 ${jobs.length}건 · 빈 자리 ${slots.length}개 · 고른 공고 ${picked.length}건 · 페이지 ${page?.name ?? '확인 안 함(열쇠 없음)'}`)
  for (const [i, job] of picked.entries()) {
    const post = live ? await schedule(key, page, job, slots[i]) : null
    say(`\n### ${slots[i]}${post ? ` · 예약됨 ${post.id}` : ''}\n\n\`\`\`\n${postText(job)}\n\`\`\``)
  }
}

if (process.argv[1]?.endsWith('facebook-promo.mjs')) await main()
