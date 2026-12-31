// 읽기 전용 조회 SQL 자동 통과 판정 시험(대표 2026-12-31): 통과해야 할 조회 / 쓰기·개인정보·모르는 것은 막음 / 배포 잠금·승인 판정과의 연결
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { autoReadOnlySql, onlyAutoReadOnlySql, masksHide } from './ops-sql-readonly.mjs'
import { locksFor, verdicts, mergeLockDecision } from './approval-checks.mjs'

const RO = 'set transaction read only;\n'
const good = (q, why) => { const r = autoReadOnlySql(`-- 조회\n${RO}${q}\n`); assert.equal(r.ok, true, `${why}: ${r.reason}`) }
const bad = (q, why, re) => { const r = autoReadOnlySql(`-- 조회\n${RO}${q}\n`); assert.equal(r.ok, false, why); if (re) assert.match(r.reason, re, why) }
const MASK = (x) => `regexp_replace(regexp_replace(regexp_replace(${x}, 'https?://[^[:space:]]+', '(주소)', 'g'), '[^[:space:]]+@[^[:space:]]+', '(메일)', 'g'), '[0-9][0-9 .-]{7,}', '(숫자)', 'g')`
const J = ' from public.local_jobs j'

// ① 통과: 건수·상태, 길이·있음/없음, 가린 글, WITH·조인·펼친 묶음
good('select count(*) as n, j.origin from public.local_jobs j where j.active group by j.origin order by n desc;', '건수')
good(`select j.id, length(j.source_text) as len, j.contact_name is not null as has_name, position('THU MUA' in j.ocr_text) > 0 as hit${J} where coalesce(j.employer_phone, '') = '';`, '줄인 값만')
good(`select '공고 ' || j.id || ' ' || left(${MASK("coalesce(j.title, '-')")}, 80)${J};`, '가린 제목')
good(`with x as (select id, active from public.local_jobs where created_at > now() - interval '7 days') select x.active, count(*) from x group by 1;`, 'WITH')
good(`select '게이트 ' || coalesce(public.job_publish_gate_reason(j), '-') || ' ' || coalesce(j.ocr_check->>'status', '-') || ' ' || o.id${J} left join public.local_jobs o on o.id = j.duplicate_of;`, '공개 게이트 사유·상태 값')
good(`select j.id, i->>'key' as k, ${MASK("coalesce(i->>'note', '')")} as note${J}, jsonb_array_elements(case when jsonb_typeof(j.ocr_check->'inspect'->'items') = 'array' then j.ocr_check->'inspect'->'items' else '[]'::jsonb end) i where i->>'ok' = 'false';`, '펼친 검사 항목(가림)')

// ② 읽기 전용이 아님
assert.equal(autoReadOnlySql('select count(*) from public.local_jobs;\n').ok, false, '읽기 전용 선언 없음')
assert.equal(autoReadOnlySql(`select 1;\n${RO}select 2;\n`).ok, false, '선언이 첫 문장이 아님')
for (const q of ['update public.local_jobs set active = true;', 'delete from public.local_jobs;', 'insert into public.local_jobs(id) values (1);', 'drop table public.local_jobs;', 'create table public.x (id int);', 'commit;', 'set transaction read write;',
  'with d as (delete from public.local_jobs returning id) select count(*) from d;', 'with u as (update public.local_jobs set active = false returning id) select id from u;', 'with n as (insert into public.local_jobs(id) values (1) returning id) select id from n;',
  'select id into public.x from public.local_jobs;', 'select id from public.local_jobs for update;', "select nextval('public.s');", "select public.ingest_job('{}'::jsonb);"]) bad(q, `쓰기 거부: ${q}`)

// ③ 개인정보: 날것·별명 세탁·줄 전체·덜 가림
for (const c of ['employer_phone', 'contact_zalo', 'contact_name', 'source_url', 'source']) { bad(`select j.${c}${J};`, `${c} 날것`, /연락처/); bad(`select ${MASK(`j.${c}`)}${J};`, `${c}는 가려도 안 됨`) }
for (const c of ['source_text', 'ocr_text', 'description', 'title', 'company', 'ocr_check']) bad(`select ${c} from public.local_jobs;`, `${c} 날것`, /가림/)
bad(`with x as (select source_text as id from public.local_jobs) select id from x;`, '별명으로 바꿔 찍기')
bad(`select 1 as email, email from public.local_jobs;`, '모르는 칸을 AS 이름으로 가장')
bad(`select 1 as full_name, j.full_name${J};`, '표의 모르는 칸은 AS 이름이 있어도 거부')
for (const q of ['select * from public.local_jobs;', `select j.*${J};`, `select j${J};`, `select j::text${J};`, `select to_jsonb(j)${J};`, `select row_to_json(j)${J};`, `select string_agg(j::text, ',')${J};`]) bad(q, `줄 전체 거부: ${q}`)
bad(`select left(j.source_text, 40)${J};`, '일부만 잘라 찍기')
bad(`select md5(j.employer_phone)${J};`, '번호 해시(되돌릴 수 있음)')
bad(`select regexp_replace(j.title, '[0-9]{8,}', '#', 'g')${J};`, "띄어 쓴 번호('0833.210.308')를 못 가리는 규칙")
bad(`select regexp_replace(j.title, '[0-9][0-9 .-]{7,}', '#', 'g')${J};`, '이메일·주소를 안 가림')
bad(`select ${MASK('j.title').replace("'(숫자)', 'g'", "'(숫자)', 'i'")}${J};`, 'g 없는 가림(첫 번호만)')
bad(`select ${MASK('right(j.source_text, 30)')}${J};`, '자른 뒤 가림(잘린 번호가 남음)')
bad(`select ${MASK("'x'")} || j.source_text${J};`, '다른 글자만 가리고 원문을 붙임')
bad(`select i${J}, jsonb_array_elements(j.images) i;`, '펼친 값 날것')
bad(`select t.line${J}, jsonb_array_elements_text(j.images) t(line);`, '펼친 칸 별명 날것')
bad(`select meta->>'reason' from public.research_artifacts;`, '묶음 칸의 자유 글')
bad(`select id from public.local_jobs where employer_phone = '0912345678';`, '파일에 전화번호를 적음', /전화번호/)

// ④ 목록에 없는 표·함수
for (const q of ['select count(*) from auth.users;', 'select id from public.user_profiles;', 'select j.id from public.local_jobs j, public.messages m;', 'select id from messages;', 'select public.public_job_contact(1);', "select id from public.job_private_fields(1);", 'select usename from pg_stat_activity;', `select "id" from public.local_jobs;`]) bad(q, `목록 밖 거부: ${q}`)
assert.equal(masksHide([{ pattern: '(', to: '', flags: 'g' }]), false, '읽지 못하는 가림 규칙')

// ⑤ PR 단위: 전부 새 조회 파일일 때만
const add = (name, text) => { const l = text.replace(/\n$/, '').split('\n'); return { filename: name, status: 'added', additions: l.length, patch: `@@ -0,0 +1,${l.length} @@\n${l.map((x) => `+${x}`).join('\n')}` } }
const okFile = add('scripts/ops/jobs/read-a.sql', `-- 조회\n${RO}select count(*) from public.local_jobs;\n`)
const rawFile = add('scripts/ops/jobs/read-b.sql', `-- 조회\n${RO}select source_text from public.local_jobs;\n`)
const fixFile = add('scripts/ops/jobs/fix-a.sql', `-- 고치기\nselect public.ingest_job($ingest$${JSON.stringify({ job_id: 1, update_fields: ['salary'], salary: '1' })}$ingest$::jsonb) as job_id \\gset\n`)
const src = { filename: 'src/a.ts', status: 'modified', additions: 1, patch: '@@\n+x' }
assert.equal(onlyAutoReadOnlySql([okFile]), true)
for (const [files, why] of [[[], '빈 목록'], [null, '목록 모름'], [['scripts/ops/jobs/read-a.sql'], '이름만'], [[okFile, src], '다른 파일 섞임'], [[okFile, rawFile], '가림 없는 조회 섞임'], [[fixFile], '고치기'], [[{ ...okFile, status: 'modified' }], '고친 파일'], [[{ ...okFile, status: 'removed' }], '지운 파일'],
  [[{ ...okFile, patch: undefined }], '내용 못 받음'], [[{ ...okFile, additions: 99 }], '잘린 내용'], [[{ ...okFile, filename: 'scripts/ops/read-a.sql' }], '다른 폴더']]) assert.equal(onlyAutoReadOnlySql(files), false, why)

// ⑥ 연결: 배포 잠금 중 — 조회만 통과, 나머지·needs-lee는 그대로 막힘
const locks = [{ number: 1, sha: 'abcdef1' }], sha = 'a'.repeat(40)
const v = (files, more = {}) => verdicts({ files, reviews: [], labels: [], sha, headDate: '2026-12-31T00:00:00Z', now: new Date('2026-12-31T00:10:00Z'), author: 'viecganban-bot', repo: 'o/r', framePaths: [], locks, ...more }).approval.state
assert.deepEqual(locksFor(locks, [okFile]), []); assert.deepEqual(locksFor(locks, [src]), locks); assert.deepEqual(locksFor(locks, null), locks)
assert.equal(v([okFile]), 'success', '잠금 중 읽기 전용 조회 통과')
assert.equal(v([src]), 'blocked'); assert.equal(v([rawFile]), 'blocked'); assert.equal(v([fixFile]), 'blocked'); assert.equal(v([okFile, src]), 'blocked')
assert.equal(v([okFile], { labels: ['needs-lee'] }), 'blocked', 'needs-lee 라벨은 그대로 대표 승인')
{ // 봇 병합 직전 재확인도 같은 판정
  const real = globalThis.fetch
  globalThis.fetch = async (u) => ({ ok: true, json: async () => (String(u).includes('/issues?') ? [{ number: 1, state: 'open', user: { login: 'github-actions[bot]' }, title: '운영 배포 검증 실패: abcdef1' }] : { workflow_runs: [] }) })
  try {
    assert.equal((await mergeLockDecision({ token: 't', repo: 'o/r', sha, author: 'b', files: [okFile] })).ok, true)
    assert.equal((await mergeLockDecision({ token: 't', repo: 'o/r', sha, author: 'b', files: [src] })).state, 'locked')
  } finally { globalThis.fetch = real }
}
assert.match(readFileSync(new URL('./approval-checks.mjs', import.meta.url), 'utf8'), /policyDigest[^\n]*ops-sql-readonly\.mjs[^\n]*run-sql-plan\.mjs/, '판정 코드가 바뀌면 예전 판정을 재사용하지 않음')
console.log('ops-sql-readonly: all assertions passed')
