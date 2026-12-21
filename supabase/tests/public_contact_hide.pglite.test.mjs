// 20261221160000_public_contact_hide.sql 사전 점검(PGlite, 운영 DB 접속 없음) — 공개 응답 전화번호 노출 차단(대표 2026-12-21).
// 실행: npm i --no-save @electric-sql/pglite@0.5.8 && node --experimental-strip-types --import ./scripts/ts-extensionless-register.mjs supabase/tests/public_contact_hide.pglite.test.mjs
// ① DB 번호 지우기 = 상세 화면 판정(withoutPhonesText)과 같은 결과 — 실제 공고 사례(r2Oracle 원문) 전부 + 모양 사례
// ② 비로그인: 번호·원문 칸 직접 조회 거절, 공개 글 함수는 공개 행만·번호 없음, 연락 함수는 공개 행 하나만
// ③ 로그인 역할 권한은 그대로(기업 본인·관리자 화면 경로)
import { PGlite } from '@electric-sql/pglite'
import { readFileSync } from 'node:fs'
import assert from 'node:assert/strict'
import { withoutPhonesText } from '../../src/lib/publicText.ts'
import { phonesIn } from '../../src/lib/jobDetailSections.ts'
import { R2_ORACLE } from '../../src/lib/r2Oracle.fixtures.ts'

const mig = readFileSync(new URL('../migrations/20261221160000_public_contact_hide.sql', import.meta.url), 'utf8')
const db = new PGlite()
await db.exec(`
create role anon nologin; create role authenticated nologin;
create function public.local_job_is_visible(a boolean, h boolean, e uuid) returns boolean language sql immutable as $$ select a and not h $$;
create table public.local_jobs (id bigint primary key, title text, active boolean, admin_hidden boolean, employer_id uuid,
  employer_phone text, contact_zalo text, contact_name text, description text, description_html text, source_text text);
grant select (id, title, active, admin_hidden, employer_id, employer_phone, contact_zalo, contact_name, description, description_html) on public.local_jobs to anon, authenticated;
`)
await db.exec(mig)

// ① 같은 판정
const cases = [
  'Liên hệ: 0912 345 678', '- SĐT/Zalo: 0912.345.678 (chị Lan)', 'Phòng Nhân Sự KFC — 0907 123 456', 'Hotline 0901234567 hoặc 0987654321',
  'Lương 8.000.000đ/tháng', 'Mã 012345678901234', 'Gọi +84 912 345 678 để phỏng vấn', '• Zalo: 0912345678', 'Địa chỉ: Lô 0912, KCN Quế Võ',
  'Email: hr@example.com - 0912345678', '0012345678', 'Liên hệ chị Mai 0912 345 678, anh Nam 0987 654 321', 'Thu nhập 7-10tr',
  ...R2_ORACLE.map((o) => o.source),
]
let n = 0
for (const text of cases) {
  const sql = (await db.query('select public.public_phone_free_text($1) t', [text])).rows[0].t
  assert.equal(sql, withoutPhonesText(text), `DB 번호 지우기가 화면 판정과 다름: ${JSON.stringify(text.slice(0, 80))}`)
  assert.ok(!sql.split('\n').some((l) => phonesIn(l).length), '지운 글에 번호가 남음')
  n++
}

// ② 비로그인
await db.exec(`insert into public.local_jobs values
  (1, 'A', true, false, null, '0912345678', '0987654321', 'chị Lan', E'Bốc xếp\\nLiên hệ: 0912 345 678', '<p>Gọi 0912345678</p>', 'x'),
  (2, 'B', false, false, null, '0911111111', null, null, 'Liên hệ 0911111111', null, 'x'),
  (3, 'C', true, true, null, '0922222222', null, null, 'Liên hệ 0922222222', null, 'x'),
  (4, 'D', true, false, null, '', null, null, 'Không có số', null, 'x')`)
const as = async (role, sql, params = []) => { await db.exec(`set role ${role}`); try { return await db.query(sql, params).then((r) => ({ ok: true, rows: r.rows }), (e) => ({ ok: false, msg: e.message })) } finally { await db.exec('reset role') } }
for (const col of ['employer_phone', 'contact_zalo', 'contact_name', 'description', 'description_html'])
  assert.equal((await as('anon', `select ${col} from public.local_jobs`)).ok, false, `비로그인이 ${col}을 직접 읽음`)
assert.equal((await as('anon', 'select id, title from public.local_jobs')).ok, true, '비로그인의 다른 공개 칸 조회는 그대로')
const texts = await as('anon', 'select * from public.public_job_texts($1) order by id', [[1, 2, 3, 4]])
assert.deepEqual(texts.rows.map((r) => r.id), [1, 4], '공개 행만')
assert.equal(texts.rows[0].description, 'Bốc xếp', '번호·이름표뿐인 줄은 빠짐')
assert.equal(texts.rows[0].description_html, withoutPhonesText('<p>Gọi 0912345678</p>'), 'HTML 설명도 같은 판정')
assert.deepEqual(texts.rows.map((r) => r.has_contact), [true, false], '연락 가능 여부')
assert.equal((await as('anon', 'select * from public.public_job_texts($1)', [Array.from({ length: 1001 }, (_, i) => i)])).ok, false, '1000개 넘으면 거절')
assert.deepEqual((await as('anon', 'select * from public.public_job_contact(1)')).rows, [{ employer_phone: '0912345678', contact_zalo: '0987654321' }], '공개 공고 하나의 연락처')
for (const id of [2, 3, 99]) assert.equal((await as('anon', 'select * from public.public_job_contact($1)', [id])).rows.length, 0, `비공개·없는 공고(${id})는 연락처 없음`)
assert.equal((await as('anon', "select public.public_phone_free_text('0912345678')")).ok, false, '번호 지우기 함수는 직접 부르지 못함')

// ③ 로그인 역할은 그대로
assert.equal((await as('authenticated', 'select employer_phone, description from public.local_jobs')).ok, true, '로그인 역할 권한은 이번에 바꾸지 않음')
console.log(`public_contact_hide: 화면 판정과 같은 번호 지우기 ${n}건·비로그인 직접 조회 거절·공개 행만·연락처 한 건씩 — 통과`)
