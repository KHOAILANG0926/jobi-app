import { timeAgo } from './communityView.ts'

function assert(c: unknown, m: string): asserts c { if (!c) throw new Error('FAIL: ' + m) }
const now = Date.parse('2026-11-10T12:00:00Z')
assert(timeAgo('2026-11-10T11:59:50Z', now) === 'Vừa xong', '방금')
assert(timeAgo('2026-11-10T11:30:00Z', now) === '30 phút trước', '분')
assert(timeAgo('2026-11-10T09:00:00Z', now) === '3 giờ trước', '시간')
assert(timeAgo('2026-11-08T12:00:00Z', now) === '2 ngày trước', '일')
console.log('app communityView: 상대 시간 통과')
