// Play 심사 준비 스크립트 시험(#1031 11). 실행: node scripts/ops/play-review-prep.test.mjs
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { REVIEW_ACCOUNTS, passwordProblem, MIN_PASSWORD_LENGTH } from './play-review-accounts.mjs'
import { summarize, AD_SELECTORS } from './web-ad-probe.mjs'

// 심사용 계정은 일회용 시험 계정 정리 절차(scripts/ops/e2e-cleanup.mjs: vgb-e2e-<표식>-* 이메일 + e2e_marker)와 겹치지 않는다
assert.equal(REVIEW_ACCOUNTS.length, 2)
assert.deepEqual(REVIEW_ACCOUNTS.map((a) => a.role).sort(), ['employer', 'seeker'])
for (const a of REVIEW_ACCOUNTS) {
  assert.ok(!/^vgb-e2e-/.test(a.email) && /@example\.invalid$/.test(a.email), `${a.email}: 시험 계정 정리 이름과 분리 + 실제 메일이 나가지 않는 주소`)
}
const src = readFileSync(new URL('./play-review-accounts.mjs', import.meta.url), 'utf8')
assert.ok(/app_metadata: \{ play_review: true \}/.test(src) && !/e2e_marker/.test(src.replace(/^\/\/.*$/gm, '')), '표식은 play_review만(e2e_marker 없음)')
assert.ok(!/console\.log\([^)]*password/i.test(src.replace(/pwProblem/g, '')), '비밀번호를 출력하지 않음')
assert.ok(!/ingest_job|local_jobs/.test(src.replace(/^\/\/.*$/gm, '')), '공고를 만들지 않음')

// 비밀번호 검사
assert.match(passwordProblem(''), /비밀값 없음/)
assert.match(passwordProblem('a'.repeat(MIN_PASSWORD_LENGTH - 1)), /너무 짧음/)
assert.equal(passwordProblem('a'.repeat(MIN_PASSWORD_LENGTH)), null)

// 광고 관찰 요약: 스크립트만 있고 광고 칸이 없으면 '광고 있음'이 아니다
const rows = [
  { path: '/app/', scripts: 0, slots: 0, iframes: 0, houseSlots: 0 },
  { path: '/dieu-khoan', scripts: 1, slots: 0, iframes: 0, houseSlots: 0 },
  { path: '/ho-tro', scripts: 1, slots: 1, iframes: 0, houseSlots: 0 },
]
assert.deepEqual(summarize(rows), { checked: 3, withAds: ['/ho-tro'], withScriptOnly: ['/dieu-khoan'] })
assert.ok(Object.values(AD_SELECTORS).every((s) => typeof s === 'string' && s.length > 0))

// 워크플로: 열쇠 잡은 ops-keys, 광고 관찰 잡은 열쇠·환경 없음
const wf = readFileSync(new URL('../../.github/workflows/play-review-prep.yml', import.meta.url), 'utf8')
const adsJob = wf.slice(wf.indexOf('\n  ads:'))
assert.ok(/accounts:[\s\S]*environment: ops-keys/.test(wf.slice(0, wf.indexOf('\n  ads:'))))
assert.ok(!/secrets\.|environment:/.test(adsJob.replace(/^#.*$/gm, '')), '광고 관찰 잡에는 비밀값·환경이 없음')
console.log('play-review-prep 시험 통과')
