// Play 심사 준비 스크립트 시험(#1031 11). 실행: node scripts/ops/play-review-prep.test.mjs
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { REVIEW_ACCOUNTS, passwordProblem, MIN_PASSWORD_LENGTH } from './play-review-accounts.mjs'
import { shotSpecProblems, featureHtml, FEATURE } from './play-store-assets.mjs'
import { summarize, adTraces, AD_SELECTORS, AD_HOSTS } from './web-ad-probe.mjs'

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

// 광고 관찰 요약(앱 링크로 연 화면은 광고 흔적 0, 일반 웹 방문 대조군은 광고 스크립트 유지)
const zero = { requests: 0, scripts: 0, slots: 0, iframes: 0, houseSlots: 0, cookies: 0 }
assert.equal(adTraces(zero), 0)
assert.equal(adTraces({ ...zero, requests: 1, cookies: 1 }), 2)
const rows = [
  { path: '/app/', mode: 'app', ...zero },
  { path: '/dieu-khoan', mode: 'app', ...zero },
  { path: '/ho-tro', mode: 'app', ...zero, requests: 2, iframes: 1 },
  { path: '/dieu-khoan', mode: 'control', ...zero, scripts: 1, requests: 1 },
  { path: '/', mode: 'control', ...zero },
]
assert.deepEqual(summarize(rows), { appChecked: 3, appWithAds: ['/ho-tro'], controlChecked: 2, controlWithoutAds: ['/'] })
assert.ok(Object.values(AD_SELECTORS).every((s) => typeof s === 'string' && s.length > 0))
assert.ok(AD_HOSTS.test('https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js') && AD_HOSTS.test('https://securepubads.g.doubleclick.net/x') && !AD_HOSTS.test('https://fonts.googleapis.com/css2'), '광고 서버 판별(폰트는 광고 아님)')

// 워크플로: 열쇠 잡은 ops-keys, 광고 관찰 잡은 열쇠·환경 없음
const wf = readFileSync(new URL('../../.github/workflows/play-review-prep.yml', import.meta.url), 'utf8')
const adsJob = wf.slice(wf.indexOf('\n  ads:'))   // ads·store 잡(accounts 뒤 전부)
assert.ok(/accounts:[\s\S]*environment: ops-keys/.test(wf.slice(0, wf.indexOf('\n  ads:'))))
assert.ok(!/secrets\.|environment:/.test(adsJob.replace(/^#.*$/gm, '')), '광고 검증·스토어 이미지 잡에는 비밀값·환경이 없음')
// 스토어 이미지 규격(Play: 변 320~3840px, 비율 2:1 이내) + 홍보 이미지 크기
assert.deepEqual(shotSpecProblems(1080, 1920), [])
assert.equal(shotSpecProblems(300, 600).length, 1)
assert.equal(shotSpecProblems(1000, 2200).length, 1)
assert.deepEqual([FEATURE.w, FEATURE.h], [1024, 500])
assert.match(featureHtml({ logoB64: 'AA', shotB64: 'BB' }), /width:1024px;height:500px/)
console.log('play-review-prep 시험 통과')
