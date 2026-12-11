// 20261211100000_job_intake_publish.sql — 실제 migration 전체를 올린 시험용 PostgreSQL에서 하는 시험(#1503 5-1). 운영 DB 접속 없음.
// 실행: PG_TEST_URL=<폐기용 서버> node supabase/tests/job_intake_publish.concurrent.mjs  (CI는 check-postgres-migrations.sh가 이름 규칙으로 호출)
// 확인하는 것: ① 받는 곳(서버 열쇠)이 방금 등록한 수집 공고만, 검사 기록과 함께 공개된다 ② 범위 밖 공고·권한 없는 역할·바뀐 공고·핀 없는 공고는 아무것도 쓰지 않는다
// ③ 지문(내용·사진·대조 칸)은 DB가 계산해 기존 검사표·OCR 단계가 그대로 '이미 처리함'으로 본다 ④ 기존 공개 트리거(R7 사진 대조 등)가 막으면 비공개로 남는다.
import assert from 'node:assert/strict'
import { makeChain } from './lib/pg-chain.mjs'
import { IDS, jobPayload, callSql, lastNum, isErr } from './lib/pg-race.mjs'

const c = await makeChain()
const opened = []
const sess = (n) => { const s = c.sess(n); opened.push(s); return s }
try {
  assert.ok(c.has(`to_regprocedure('public.job_intake_publish(bigint,jsonb)') is not null`), '함수가 올라와 있어야 함')
  c.admin(`do $r$ begin if not exists (select from pg_roles where rolname = 'authenticator') then create role authenticator nologin; end if; end $r$;
    grant anon, authenticated, service_role to authenticator;
    insert into auth.users(id) values ('${IDS.E1}') on conflict do nothing;
    insert into public.account_statuses(user_id,status) values ('${IDS.E1}','active') on conflict (user_id) do update set status='active';
    insert into public.account_roles(user_id,role) values ('${IDS.E1}','employer') on conflict (user_id) do update set role=excluded.role;`)

  const as = async (role, sub, sql) => { const S = sess('s'); await S.begin(role, sub); const out = await S.run(sql); await S.run(isErr(out) ? 'rollback' : 'commit'); S.close(); return out }
  const OCC = { occupation_code: '82022', occupation_evidence: 'làm linh kiện tai nghe' }
  const PIN = (tag) => [{ raw_address: `Lô ${tag}, KCN Yên Phong, Bắc Ninh`, lat: 21.2, lng: 105.95, geocode_source: 'google', location_verified: true, address_evidence: `Lô ${tag}, KCN Yên Phong` }]
  const job = (tag, o = {}) => jobPayload(tag, { channel: 'crawler_muaban', source_url: `https://src.example/${tag}`, source_text: `CTY ${tag} tuyển làm linh kiện tai nghe tại KCN Yên Phong`,
    description: 'Công nhân lắp ráp linh kiện tai nghe tại nhà máy, làm theo ca', ...OCC, work_locations: PIN(tag), ...o })
  const register = async (tag, o) => { const out = await as('service_role', null, callSql(job(tag, o))); assert.ok(!isErr(out), `등록 실패(${tag}): ${out}`); return lastNum(out) }
  const row = (id) => JSON.parse(c.scalar(`select jsonb_build_object('active', active, 'hold', ocr_check->>'inspect_hold', 'inspect', ocr_check->'inspect', 'check', ocr_check, 'ocr_text', ocr_text,
    'updated_at', updated_at, 'hash', public.job_inspect_content_hash(l)) from public.local_jobs l where id = ${id}`))
  const INSPECT = { version: 'intake-test', publishable: true, ok: true, checked_at: '2026-12-11T00:00:00.000Z', items: [{ key: 'pin', label: '지도 핀', ok: true }, { key: 'public', label: '공개됨', ok: true }] }
  const publish = async (id, p, role = 'service_role', sub = null) => {
    const out = await as(role, sub, `select public.job_intake_publish(${id}, $j$${JSON.stringify(p)}$j$::jsonb);`)
    return isErr(out) ? out : JSON.parse(out.trim().split('\n').filter(Boolean).pop())
  }
  const body = (id, o = {}) => ({ expect_updated_at: row(id).updated_at, inspect: INSPECT, ...o })

  // ── 1. 정상: 방금 등록한 수집 공고 → 비공개+검사 대기 → 검사 기록과 함께 공개 ──
  {
    const id = await register('ok1')
    const before = row(id)
    assert.deepEqual([before.active, before.hold, before.inspect], [false, 'true', null], '등록 직후는 비공개 + 검사 대기(기존 동작 그대로)')
    assert.deepEqual(await publish(id, body(id, { detail_fill: { mode: 'rebuild', unclassified: [] }, benefits_ai: { applied: [] } })), { published: true })
    const after = row(id)
    assert.equal(after.active, true, '공개됨')
    assert.equal(after.hold, null, '검사 대기 표지 제거')
    assert.equal(after.inspect.content_hash, after.hash, '검사 기록의 내용 지문은 DB가 계산한 지금 내용 지문')
    assert.equal(after.inspect.publishable, true)
    assert.equal(after.check.detail_fill.mode, 'rebuild', '상세 채우기 기록을 합침')
    assert.deepEqual(after.check.benefits_ai, { applied: [] }, '복리후생 판정 기록을 합침')
    // 한 번 공개된 공고는 다시 쓸 수 없다
    assert.deepEqual(await publish(id, body(id)), { published: false, reason: 'not_new_intake' })
    // 기존 검사표(DB 소유자)가 같은 공고를 다시 기록해도 그대로 공개(지문 일치)
    c.admin(`update public.local_jobs l set ocr_check = ocr_check || jsonb_build_object('inspect', (ocr_check->'inspect') || '{"version":"inspect-v1:x"}'::jsonb) where id = ${id}`)
    assert.equal(row(id).active, true)
  }

  // ── 2. 권한: 서버 열쇠만 ──
  {
    const id = await register('perm')
    for (const [role, sub] of [['anon', null], ['authenticated', IDS.E1]]) {
      assert.match(String(await publish(id, body(id), role, sub)), /permission denied for function job_intake_publish/, `${role}는 실행 거부`)
    }
    assert.equal(row(id).active, false)
  }

  // ── 3. 범위 밖 공고는 쓰지 않는다 ──
  {
    // 관리자 경로 공고
    const adm = lastNum(await as('service_role', null, callSql(jobPayload('adm', { channel: 'admin', source_text: 'CTY adm tuyển làm linh kiện tai nghe', description: 'Công nhân lắp ráp linh kiện tai nghe tại nhà máy', source_url: 'https://src.example/adm', ...OCC }))))
    assert.ok(adm > 0)
    assert.deepEqual(await publish(adm, body(adm)), { published: false, reason: 'not_new_intake' }, '관리자 공고는 대상 아님')
    // 고용주 공고
    const empOut = await as('authenticated', IDS.E1, callSql(jobPayload('emp', { employer_id: IDS.E1, description: 'Công nhân lắp ráp linh kiện tai nghe tại nhà máy' })))
    const emp = lastNum(empOut)
    assert.ok(emp > 0, `고용주 등록 실패: ${empOut}`)
    assert.deepEqual(await publish(emp, body(emp)), { published: false, reason: 'not_new_intake' }, '고용주 공고는 대상 아님')
    // 등록한 지 10분 넘은 보류 공고(기존 검사표 몫)
    const old = await register('old')
    c.admin(`alter table public.local_jobs disable trigger user; update public.local_jobs set created_at = now() - interval '11 minutes' where id = ${old}; alter table public.local_jobs enable trigger user;`)
    assert.deepEqual(await publish(old, body(old)), { published: false, reason: 'not_new_intake' }, '오래된 보류 공고는 대상 아님')
    // 이미 검사 기록이 있는 공고(기존 검사표가 실패로 기록)
    const seen = await register('seen')
    c.admin(`update public.local_jobs set ocr_check = ocr_check || '{"inspect":{"publishable":false}}'::jsonb where id = ${seen}`)
    assert.deepEqual(await publish(seen, body(seen)), { published: false, reason: 'not_new_intake' }, '이미 검사된 공고는 대상 아님')
    // 관리자가 숨긴 공고
    const hid = await register('hid')
    c.admin(`update public.local_jobs set admin_hidden = true where id = ${hid}`)
    assert.deepEqual(await publish(hid, body(hid)), { published: false, reason: 'not_new_intake' }, '관리자 숨김은 대상 아님')
    // 연락처가 없어 공개 게이트가 막은 공고: 검사 대기 표지가 없다 → 대상 아님
    const gate = await register('gate', { employer_phone: '' })
    assert.equal(row(gate).hold, null)
    assert.deepEqual(await publish(gate, body(gate)), { published: false, reason: 'not_new_intake' }, '공개 게이트가 막은 공고는 대상 아님')
    assert.deepEqual(await publish(999999, { expect_updated_at: '2026-01-01T00:00:00Z', inspect: INSPECT }), { published: false, reason: 'missing' })
    for (const id of [adm, emp, old, seen, hid, gate]) assert.equal(row(id).active, false, `#${id} 비공개 그대로`)
  }

  // ── 4. 읽은 뒤 바뀜·검사 실패·핀 없음·직업분류 없음 ──
  {
    const id = await register('chg')
    const stale = body(id)
    c.admin(`update public.local_jobs set title = 't-chg 2' where id = ${id}`)
    assert.notEqual(row(id).updated_at, stale.expect_updated_at, '수정하면 updated_at이 바뀐다')
    assert.deepEqual(await publish(id, stale), { published: false, reason: 'changed' }, '읽은 뒤 바뀐 공고는 쓰지 않음')
    assert.deepEqual(await publish(id, body(id, { inspect: { ...INSPECT, publishable: false } })), { published: false, reason: 'not_publishable' })
    assert.deepEqual([row(id).active, row(id).inspect], [false, null], '검사 기록도 쓰지 않음')

    const nopin = await register('nopin', { work_locations: [{ raw_address: 'Lô X, KCN Yên Phong, Bắc Ninh' }] })
    assert.deepEqual(await publish(nopin, body(nopin)), { published: false, reason: 'no_pin' }, '확정 좌표 핀이 없으면 공개하지 않음')
    assert.equal(row(nopin).active, false)

    const noocc = await register('noocc', { occupation_code: null, occupation_evidence: null })
    assert.deepEqual(await publish(noocc, body(noocc)), { published: false, reason: 'unclassified' }, '직업 코드가 없으면 공개하지 않음')
    assert.equal(row(noocc).active, false)
  }

  // ── 5. 사진 공고: 포스터 대조 기록 필수, 지문은 DB가 계산, 기존 R7 트리거가 그대로 판정 ──
  {
    const images = ['facebook/aaaa.jpg']
    const check = { status: 'ok', reader: 'ai-v1', compare_version: 'source-aware-v3', checked_at: '2026-12-11T00:00:00.000Z', mismatches: [] }
    const a = await register('img1', { images })
    assert.deepEqual(await publish(a, body(a)), { published: false, reason: 'ocr_required' }, '사진이 있는데 대조 기록이 없으면 공개하지 않음')
    assert.deepEqual(await publish(a, body(a, { ocr: { text: 'x', check: { ...check, status: 'mismatch' } } })), { published: false, reason: 'ocr_mismatch' })
    assert.equal(row(a).check?.status, undefined, '불일치는 기록하지 않음(기존 OCR 단계가 다시 대조·보류)')
    assert.deepEqual(await publish(a, body(a, { ocr: { text: 'CTY img1 tuyển dụng\nLương 8 triệu', check } })), { published: true })
    const r = row(a)
    assert.equal(r.active, true)
    assert.equal(r.ocr_text, 'CTY img1 tuyển dụng\nLương 8 triệu', '포스터 글자 저장')
    assert.equal(r.inspect.content_hash, r.hash, '내용 지문은 포스터 글자까지 넣어 계산')
    assert.equal(c.scalar(`select (ocr_check->>'images_hash' = md5(images::text))::text || '/' || (ocr_check->>'compared_hash' = md5(to_jsonb(array[employer_phone, contact_zalo, salary, contact_name, company, age_min::text, age_max::text])::text))::text from public.local_jobs where id = ${a}`),
      'true/true', '사진·대조 칸 지문은 기존 OCR 단계와 같은 식')
    // 글자 없는 사진(no_text)은 검사표는 통과지만 기존 R7 트리거가 공개를 막는다 → 비공개로 남고 기록을 실제 상태로 맞춤
    const b = await register('img2', { images })
    assert.deepEqual(await publish(b, body(b, { ocr: { text: '', check: { ...check, status: 'no_text' } } })), { published: false, reason: 'held_by_rule', gate: 'ok', duplicate: null })
    const rb = row(b)
    assert.equal(rb.active, false, '기존 공개 규정이 막으면 비공개')
    assert.equal(rb.inspect.ok, false)
    assert.equal(rb.inspect.items.find((i) => i.key === 'public').detail, '다른 공개 규정이 비공개 유지')
    assert.equal(rb.inspect.items[0].key, 'pin', '항목 순서 유지')
    // 받지 않는 키
    const d = await register('img3', { images })
    assert.match(String(await publish(d, body(d, { ocr: { text: 'x', check: { ...check, images_hash: 'forged' } } }))), /ocr\.check가 받지 않는 키 images_hash/, '지문을 넘겨받지 않음')
  }

  // ── 6. 입력 모양 ──
  {
    const id = await register('shape')
    assert.match(String(await publish(id, { ...body(id), active: true })), /받지 않는 키 active/)
    assert.match(String(await publish(id, { expect_updated_at: row(id).updated_at })), /inspect\(검사 기록\)가 필요함/)
    assert.match(String(await publish(id, { inspect: INSPECT })), /expect_updated_at이 필요함/)
    assert.match(String(await publish(id, body(id, { detail_fill: 'x' }))), /detail_fill 는 객체/)
    assert.equal(row(id).active, false)
  }

  // ── 7. 서버 열쇠는 여전히 검사 기록을 직접 쓸 수 없다(R7 그대로) ──
  {
    const id = await register('r7')
    const out = await as('service_role', null, `select public.job_judgment_write(${id}, '{"merge":{"inspect":{"publishable":true}},"active":true}'::jsonb);`)
    assert.match(out, /job_rule_R7/, '판정 칸 입구로는 서버 열쇠가 검사 기록을 못 씀')
    assert.equal(row(id).active, false)
  }
  console.log('job_intake_publish: 실제 PostgreSQL 시험 통과')
} finally {
  for (const s of opened) { try { s.close() } catch {} }
  c.drop()
}
