// 다시 처리할 공고 고르기 시험(폐기용 PGlite DB, 운영 접속 없음) — 기존 공고 1,000건·10,000건이 있어도 바뀐 공고만 고르는지, 고르는 시간은 얼마인지.
// 실행: npm i --no-save @electric-sql/pglite@0.5.8 && node --experimental-strip-types --import ./scripts/ts-extensionless-register.mjs scripts/ocr/fill-scope.test.mjs
import { PGlite } from '@electric-sql/pglite'
import assert from 'node:assert/strict'
import { needsFillSql, contentHashSql, fillStages, kindStamp, classifyNeedSql, fillStamps } from './fill-scope.mjs'
import { settledSql } from '../ops/inspect-scope.mjs'
import { canSkipRecord } from '../ops/inspect-scope.mjs'
import { KIND_RULES } from '../../src/lib/jobDetailFill.ts'

const S = { build: 'aaaaaaaa', salary: 'bbbbbbbb', hours: 'cccccccc' }

// ── 순수 함수: 단계 판정·번호표 지문
assert.deepEqual(fillStages({ hash: 'h', stamps: S }, 'h', S), { salary: false, hours: false, urgent: false }, '바뀐 것 없음 → 단계 없음')
assert.deepEqual(fillStages({ hash: 'h', stamps: S }, 'h2', S), { salary: true, hours: true, urgent: true }, '내용 바뀜 → 전부')
assert.deepEqual(fillStages({ hash: 'h', stamps: { ...S, salary: 'x' } }, 'h', S), { salary: true, hours: false, urgent: false }, '급여 규칙만 바뀜 → 급여 단계만')
assert.deepEqual(fillStages({ hash: 'h', stamps: { ...S, hours: 'x' } }, 'h', S), { salary: false, hours: true, urgent: false }, '시간 규칙만 바뀜 → 시간 단계만')
assert.deepEqual(fillStages({ hash: 'h', stamps: { ...S, build: 'x' } }, 'h', S), { salary: true, hours: true, urgent: true }, '만들기 규칙 바뀜 → 전부')
assert.deepEqual(fillStages(null, 'h', S), { salary: true, hours: true, urgent: true }, '처음 → 전부')
assert.deepEqual(kindStamp(['a', 'b', 'a', ''], { a: { section: '03', by: 'ai' } }), { line_keys: ['a', 'b'], kinds: { a: '03:ai' } })
const real = fillStamps(KIND_RULES, 'executor v1')
assert.match(real.build + real.salary + real.hours, /^[0-9a-f]{24}$/)
assert.notEqual(fillStamps(KIND_RULES, 'executor v2').build, real.build, '실행기 글이 바뀌면 build 지문이 바뀜')
assert.equal(fillStamps(KIND_RULES, 'executor v2').salary, real.salary, '실행기 글은 급여·시간 지문에 영향 없음')

// ── 검사표 건너뛰기(2026-12-10): 같은 결과·내용·공개 상태면 보류 공고(비공개)도 다시 기록하지 않는다
const K = { prevHash: 'h', hash: 'h', prevContent: 'c', content: 'c', decidedActive: false, active: false, hold: true }
assert.equal(canSkipRecord(K), true, '보류 공고(비공개·같은 결과) → 건너뜀')
assert.equal(canSkipRecord({ ...K, decidedActive: true }), false, '보류 해제(공개로 바뀜) → 다시 기록')
assert.equal(canSkipRecord({ ...K, hash: 'h2' }), false, '판정 결과가 바뀜 → 다시 기록')
assert.equal(canSkipRecord({ ...K, content: 'c2' }), false, '내용이 바뀜 → 다시 기록')
assert.equal(canSkipRecord({ ...K, prevHash: undefined }), false, '검사 기록 없음 → 기록')
assert.equal(canSkipRecord({ ...K, active: true, decidedActive: true }), false, '공개 중인데 보류 표지가 남음 → 지우려고 다시 기록')
assert.equal(canSkipRecord({ ...K, active: true, decidedActive: true, hold: false }), true, '공개 중 같은 결과 → 건너뜀')
assert.equal(canSkipRecord({ ...K, adminHidden: true }), false, '관리자가 숨겼는데 보류 표지가 남음 → 지우려고 다시 기록')
assert.equal(canSkipRecord({ ...K, adminHidden: true, hold: false }), true, '관리자 숨김·표지 없음 → 건너뜀')

// ── SQL: 기존 공고 규모별
async function run(total) {
  const db = new PGlite()
  await db.exec(`create table public.detail_line_kinds(line_key text primary key, section text, decided_by text);
    create table public.local_jobs(id bigint primary key, origin text, description text, source_text text, ocr_text text, ocr_check jsonb, active boolean, created_at timestamptz default now());
    create function public.job_inspect_content_hash(j public.local_jobs) returns text language sql stable as $$ select md5(coalesce(j.description,'') || coalesce(j.source_text,'')) $$;`)
  await db.exec(`alter table public.local_jobs add column admin_hidden boolean default false`)
  await db.exec(`insert into public.detail_line_kinds select 'k' || g, '03', 'ai' from generate_series(1, 300) g`)
  // 공고마다 자기 줄 키 30개(k1~k300 중 겹쳐서) — 처리 끝난 기록
  const stampsJson = JSON.stringify(S)
  await db.exec(`insert into public.local_jobs(id, origin, description, source_text, ocr_text, active)
    select g, 'crawler', 'd' || g, 's' || g, null, true from generate_series(1, ${total}) g`)
  await db.exec(`update public.local_jobs j set ocr_check = jsonb_build_object('detail_fill', jsonb_build_object(
      'hash', ${contentHashSql('j')}, 'stamps', '${stampsJson}'::jsonb,
      'line_keys', (select jsonb_agg('k' || (((j.id * 7 + n) % 300) + 1)) from generate_series(1, 30) n),
      'kinds', (select jsonb_object_agg('k' || (((j.id * 7 + n) % 300) + 1), '03:ai') from generate_series(1, 30) n)))`)
  const count = async (sql = '') => Number((await db.query(`select count(*)::int n from public.local_jobs j where ${needsFillSql('j', S)} ${sql}`)).rows[0].n)
  const timed = async () => { const t = Date.now(); const n = await count(); return [n, Date.now() - t] }
  const out = {}
  let [n, ms] = await timed(); assert.equal(n, 0, `${total}건 모두 처리됨 → 대상 0`); out.idle = ms
  // 새 공고 3건
  await db.exec(`insert into public.local_jobs(id, origin, description, source_text, active) values (${total + 1}, 'crawler', 'n', 'n', false), (${total + 2}, 'crawler', 'n', 'n', false), (${total + 3}, 'crawler', 'n', 'n', false)`)
  ;[n, ms] = await timed(); assert.equal(n, 3, '새 공고 3건만'); out.newJobs = ms
  await db.exec(`delete from public.local_jobs where id > ${total}`)
  // 번호표 한 줄 추가: 그 줄을 쓰는 공고만(예전에는 전부)
  await db.exec(`insert into public.detail_line_kinds values ('knew', '05', 'ai')`)
  assert.equal(await count(), 0, '아무 공고도 안 쓰는 새 줄 → 0건')
  await db.exec(`update public.local_jobs set ocr_check = jsonb_set(ocr_check, '{detail_fill,line_keys}', (ocr_check->'detail_fill'->'line_keys') || '"knew"'::jsonb) where id in (5, 6)`)
  ;[n, ms] = await timed(); assert.equal(n, 2, '새 줄을 쓰는 공고 2건만'); out.oneKind = ms
  // 번호표 칸이 바뀜(Lee가 고침): 그 줄을 쓰는 공고만
  await db.exec(`update public.detail_line_kinds set section = '09', decided_by = 'lee' where line_key = 'knew'`)
  assert.equal(await count(), 2, '칸이 바뀐 줄을 쓰는 공고 2건')
  // 내용 변경 1건
  await db.exec(`update public.local_jobs set description = 'changed' where id = 9`)
  assert.equal(await count(), 3, '내용이 바뀐 1건 추가')
  // 규칙 지문 변경: 전부(maintenance)
  const total2 = Number((await db.query(`select count(*)::int n from public.local_jobs j where ${needsFillSql('j', { ...S, salary: 'dddddddd' })}`)).rows[0].n)
  assert.equal(total2, total, '규칙 지문이 바뀌면 전부')
  // 예전 방식 비교(계산): 번호표 전체가 지문에 들어 있어 줄 하나만 늘어도 대상 = 전체
  out.oldWouldSelect = total
  // 검사표 정리된 공고 조건
  const V = 'inspect-v1:abc12345'
  await db.exec(`update public.local_jobs j set ocr_check = ocr_check || jsonb_build_object('inspect', jsonb_build_object('version', '${V}', 'content_hash', public.job_inspect_content_hash(j), 'ok', true))`)
  const settled = async () => Number((await db.query(`select count(*)::int n from public.local_jobs j where ${settledSql(V)}`)).rows[0].n)
  assert.equal(await settled(), total, '검사 통과·공개 중·지문 같음 → 모두 정리됨')
  await db.exec(`update public.local_jobs set description = 'edited' where id = 11`)
  assert.equal(await settled(), total - 1, '내용이 바뀌면 다시 검사 대상')
  await db.exec(`update public.local_jobs set active = false where id = 12; update public.local_jobs set ocr_check = ocr_check || '{"inspect_hold": true}'::jsonb where id = 13`)
  assert.equal(await settled(), total - 3, '비공개·검사 보류는 정리 안 됨')
  // 2026-12-10: 공개 중이면 검사 통과(ok) 여부와 무관하게 정리됨(공개 공고는 내려가지 않음) — ok=false로 저장된 공개 공고가 매 실행 조회되던 문제
  await db.exec(`update public.local_jobs set active = true where id = 12; update public.local_jobs set ocr_check = ocr_check || '{"inspect_hold": false}'::jsonb where id = 13; update public.local_jobs set ocr_check = jsonb_set(ocr_check, '{inspect,ok}', 'false') where id in (12, 13, 14)`)
  assert.equal(await settled(), total - 1, '공개 중이면 ok=false여도 정리됨(내용이 바뀐 11번만 남음)')
  await db.exec(`update public.local_jobs set active = false, admin_hidden = true where id = 12`)
  assert.equal(await settled(), total - 1, '관리자 숨김 비공개는 정리됨')
  await db.exec(`update public.local_jobs set admin_hidden = false where id = 12`)
  assert.equal(await settled(), total - 2, '그냥 비공개(검사 보류 포함)는 매 실행 판정을 다시 계산하므로 정리 안 됨')
  await db.exec(`update public.local_jobs set active = true where id = 12`)
  await db.exec(`update public.local_jobs set ocr_check = ocr_check || '{"ocr_hold": true}'::jsonb where id = 15`)
  assert.equal(await settled(), total - 2, '공개 중인데 OCR 보류 표지가 남은 공고는 지워야 하므로 정리 안 됨')
  await db.exec(`update public.local_jobs set ocr_check = ocr_check || '{"ocr_hold": false}'::jsonb where id = 15`)
  await db.exec(`update public.local_jobs set active = true where id = 12`)
  assert.equal(Number((await db.query(`select count(*)::int n from public.local_jobs j where ${settledSql('inspect-v1:zzzz')}`)).rows[0].n), 0, '규칙 버전이 바뀌면 전부 다시')
  // AI 칸 판정 대상
  await db.exec(`update public.local_jobs set ocr_check = ocr_check || jsonb_build_object('benefits_ai', jsonb_build_object('hash', md5('P|' || concat_ws(E'\\n', nullif(source_text, ''), nullif(ocr_text, ''))))), source_text = source_text`)
  const cls = async () => Number((await db.query(`select count(*)::int n from public.local_jobs where ${classifyNeedSql("'P|'")}`)).rows[0].n)
  assert.equal(await cls(), 0, '판정 끝난 공고는 대상 아님')
  await db.exec(`update public.local_jobs set ocr_check = jsonb_set(ocr_check, '{detail_fill,unclassified}', '["새 줄"]'::jsonb) where id = 21`)
  assert.equal(await cls(), 1, '새 줄이 있는 공고만')
  await db.exec(`update public.local_jobs set source_text = 'new text' where id = 22`)
  assert.equal(await cls(), 2, '원문이 바뀐 공고(복리후생 지문 다름)')
  await db.close()
  return out
}
for (const total of [1000, 10000]) {
  const r = await run(total)
  console.log(`기존 공고 ${total}건: 처리 끝난 공고만 있을 때 고르는 시간 ${r.idle}ms · 새 공고 3건일 때 ${r.newJobs}ms · 줄 하나 추가 때 ${r.oneKind}ms · 예전 방식이면 대상 ${r.oldWouldSelect}건(계산)`)
}
// ── 워크플로 연결: 새 공고 후처리는 DB 신호 한 곳(job_signal_dispatch)이 시작한다 — 수집 워크플로 끝남(workflow_run) 트리거를 다시 넣거나 psql을 매번 설치하지 않는다
import { readFileSync } from 'node:fs'
const wf = readFileSync(new URL('../../.github/workflows/job-ocr-check.yml', import.meta.url), 'utf8')
assert.ok(!/^\s{2}workflow_run:/m.test(wf), 'job-ocr-check.yml에 workflow_run 트리거 없음(저장 0건·미리 보기 실행에서 후처리가 시작되던 중복)')
assert.ok(!/apt-get install[^\n]*postgresql-client/.test(wf), '매 실행 psql 설치 없음')
assert.ok(/INSPECT_FULL:/.test(wf), '전체 재검사는 규칙 변경 실행에서만 켜는 값이 있음')
assert.ok(/job-ocr-check\.yml/.test(readFileSync(new URL('../../supabase/migrations/20261025160000_job_signal_dispatch.sql', import.meta.url), 'utf8')), 'DB 신호가 이 워크플로를 시작')
console.log('fill-scope: 시험 통과')
