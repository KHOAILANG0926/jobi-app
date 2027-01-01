// 공고 목록 60초 자동 다시 받기(#1503 6단계): 실패한 재조회는 보이던 목록을 지우지 않고, 숨겨진 화면은 받지 않으며, 다시 보이면 바로 한 번 받는다.
import { applySilentRefresh, fetchWithRetry, startJobsPolling, JOBS_REFRESH_MS } from './jobsRefresh.ts'
import type { Job } from '../types/job'

function assert(cond: boolean, msg: string) { if (!cond) throw new Error(`FAIL: ${msg}`) }
type Timers = { enable: (o: unknown) => void; tick: (ms: number) => void; reset: () => void }
const nodeTest = 'node:' + 'test'
const { mock } = await import(nodeTest) as { mock: { timers: Timers } }
const mk = (id: string) => ({ id } as unknown as Job)

const a = mk('sb-1')
const b = mk('sb-2')
const prev = { jobs: [a], jobsError: false }
assert(applySilentRefresh(prev, { jobs: [b, a], jobsError: false }).jobs.length === 2, '성공하면 새 목록')
assert(applySilentRefresh(prev, { jobs: [], jobsError: true }) === prev, '실패하면 보이던 목록·오류 표시 그대로')
assert(applySilentRefresh({ jobs: [a], jobsError: true }, { jobs: [a], jobsError: false }).jobsError === false, '성공하면 오류 표시도 풀린다')
assert(JOBS_REFRESH_MS === 60_000, '60초')

const apis = ['setInterval', 'Date']
mock.timers.enable({
  apis,
  now: 0,
})
let calls = 0
let visible = true
let onChange: () => void = () => {}
const stop = startJobsPolling(() => { calls++ }, {
  isVisible: () => visible,
  onVisibleChange: (cb) => { onChange = cb; return () => { onChange = () => {} } },
})
mock.timers.tick(59_000); assert(calls === 0, '60초 전에는 받지 않는다')
mock.timers.tick(1_000); assert(calls === 1, '60초에 한 번')
visible = false
mock.timers.tick(180_000); assert(calls === 1, '숨겨진 화면은 받지 않는다')
visible = true; onChange(); assert(calls === 2, '다시 보이면 오래됐을 때 바로 한 번')
onChange(); assert(calls === 2, '곧바로 또 보여도 중복해서 받지 않는다')
stop(); mock.timers.tick(120_000); assert(calls === 2, '해제 뒤에는 받지 않는다')
mock.timers.reset()
console.log('jobsRefresh: silent refresh keeps list on failure, 60s polling passed')

// 처음 받기: 잠깐 실패하면 쉬었다 다시 받고, 끝까지 실패하면 조회 실패(0건 아님)를 그대로 알린다.
{
  const run = async (fails: number) => {
    let n = 0
    const slept: number[] = []
    const r = await fetchWithRetry(async () => (++n <= fails ? { jobs: [], jobsError: true } : { jobs: [a], jobsError: false }), [10, 20], async (ms) => { slept.push(ms) })
    return { r, n, slept }
  }
  const ok = await run(0); assert(ok.n === 1 && ok.slept.length === 0 && ok.r.jobs[0] === a, '성공하면 한 번만 받는다')
  const once = await run(1); assert(once.n === 2 && once.slept.join() === '10' && !once.r.jobsError && once.r.jobs[0] === a, '한 번 실패하면 다시 받아 목록을 보인다')
  const all = await run(9); assert(all.n === 3 && all.slept.join() === '10,20' && all.r.jobsError && all.r.jobs.length === 0, '계속 실패하면 정해진 횟수에서 멈추고 조회 실패로 남는다')
  const zero = await fetchWithRetry(async () => ({ jobs: [], jobsError: false }), [10], async () => { throw new Error('FAIL: 0건은 실패가 아니다') }); assert(!zero.jobsError, '진짜 0건은 다시 받지 않는다')
  console.log('jobsRefresh: first load retries a failed read and then reports it')
}
