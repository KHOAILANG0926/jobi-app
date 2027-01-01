import { timeAgo as sharedTimeAgo } from '../../lib/timeAgo'

// 상대 시간은 공용 src/lib/timeAgo.ts 한 곳(#1171). 앱 화면 호출 모양(timeAgo(iso, now))은 그대로. 목록 거르기·정렬은 웹과 같은 lib/communityBoard.boardPosts.
export function timeAgo(iso: string, now = Date.now()): string {
  return sharedTimeAgo(iso, { now })
}
