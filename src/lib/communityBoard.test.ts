// 익명 게시판 판정 시험(대표 2026-12-26). 실행: npm test
import { boardError, boardPosts, categoryOf, channelOf, companyPath, hasPhone, randomNick, reviewedCompanies, sameCompany, shortCount, trendingKeywords, weeklyChannels, PHONE_MESSAGE } from './communityBoard.ts'
import type { CommunityPost, CompanyReview } from './communityStorage.ts'
function assert(ok: boolean, name: string) { if (!ok) throw new Error(name) }
const NOW = Date.parse('2026-12-26T12:00:00Z')
const post = (id: string, x: Partial<CommunityPost> = {}): CommunityPost => ({ id, category: 'question', channel: 'talk', title: 't', body: 'b', authorName: 'Sóc', photoUrls: [], likes: 0, commentsCount: 0, views: 0, createdAt: '2026-12-26T00:00:00Z', ...x })

// 전화번호: DB 규칙과 같은 사례(급여·시간·날짜는 막지 않음)
for (const t of ['gọi 0912 345 678', '0912.345.678', '+84 912 345 678', '02438251234', 'sđt:0912345678.']) assert(hasPhone(t), '번호 ' + t)
for (const t of ['Lương 8.000.000 - 10.000.000đ', 'ca 08:00 - 20:00', '26/12/2026', '30 phút, 2000 người', '1091234567890123']) assert(!hasPhone(t), '번호 아님 ' + t)

assert(sameCompany('Công ty TNHH Canon', 'canon') && sameCompany(' ABC  Vina ', 'abc vina'), '같은 회사')
assert(!sameCompany('Canon', 'Canonical') && !sameCompany('AB', 'Công ty AB') && !sameCompany('', 'A') && !sameCompany(undefined, undefined), '다른 회사')

const posts = [post('a', { likes: 5, channel: 'pay', company: 'Canon', body: 'Tăng ca nhiều', createdAt: '2026-12-20T00:00:00Z' }), post('b', { commentsCount: 9, title: 'Chậm lương' }), post('c', { category: 'tip', channel: undefined, body: 'tăng ca', createdAt: '2026-09-01T00:00:00Z' })]
assert(boardPosts(posts, { sort: 'hot' }).map((p) => p.id).join('') === 'bac' && boardPosts(posts, { sort: 'new' })[0].id === 'b', '정렬')
assert(boardPosts(posts, { sort: 'new', channel: 'pay' }).length === 1 && boardPosts(posts, { sort: 'new', company: 'Công ty Canon' }).length === 1, '채널·회사')
assert(boardPosts(posts, { sort: 'new', search: 'Tăng ca' }).map((p) => p.id).join('') === 'ac', '키워드 검색')
assert(trendingKeywords(posts, NOW).sort().join('|') === 'Chậm lương|Tăng ca' && trendingKeywords([], NOW).length === 0, '실제 글에 나온 말만')
assert(weeklyChannels(posts, NOW).join() === 'talk,pay' && weeklyChannels([], NOW).length === 0, '주간 채널(예전 분류 제외)')
assert(channelOf({ category: 'tip' }).label === 'Mẹo hay' && channelOf({ category: 'review', channel: 'boss' }).icon === '😤' && categoryOf('pay') === 'review' && categoryOf('love') === 'question', '예전 분류 이름 유지')

const rv = (company: string, n: number, recommend: boolean): CompanyReview => ({ id: company + n, company, recommend, pay: n, hours: n, boss: n, food: n, mood: n, headline: 'x', stillWorking: true, createdAt: '' })
const [top] = reviewedCompanies([rv('B', 1, false), rv('Canon', 5, true), rv(' canon ', 2, false)])
assert(top.count === 2 && top.score === 3.5 && top.recommendPct === 50 && top.items.pay === 3.5, '회사 점수')
assert(shortCount(820) === '820' && shortCount(8400) === '8,4K' && shortCount(18000) === '18K' && shortCount(1000) === '1K', '숫자 줄임')
assert(randomNick(() => 0) === 'Sóc đói bụng' && companyPath('A/B') === '/cong-dong/cong-ty/A%2FB', '별명·주소')
assert(boardError(new Error('community_phone_blocked'), 'x') === PHONE_MESSAGE && boardError(new Error('new row violates row-level security'), 'x') === 'x', '거절 안내')
console.log('communityBoard.test.ts: ok')
