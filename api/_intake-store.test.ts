// 받는 곳의 보관·보류·같은 공고 판정 시험. _intake-store.cases.json = 크롤러 입구(crawler/ingest_gateway.py·job_criteria.py·pin_guard.py)의 같은 함수에
// 같은 입력을 넣어 얻은 출력(대조값)이다 — 옛 길과 새 길이 같은 줄 이름·같은 판정을 내야 전환 동안 같은 공고를 두 번 보류·등록하지 않는다.
import cases from './_intake-store.cases.json' with { type: 'json' }
import { IntakeEngine, type IntakeDeps } from '../src/lib/intakeEngine.ts'
import { receiveJob, archiveSource, buildPayload, canonicalSourceUrl, coreHoldReason, holdJob, holdName, knownJob, locationIdentity, locationRecord, recordOverflow,
  sameLocation, sourceOrigin, textHash, HOLD_KIND, SOURCE_KIND, StoreError, type ArtifactRow, type ExistingRow, type IntakeDb } from './_lib/intake-store.ts'

function eq(a: unknown, b: unknown, name: string) {
  if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error(`${name}: ${JSON.stringify(a)} ≠ ${JSON.stringify(b)}`)
}
type Job = Record<string, unknown>

// 1) 줄 이름·원문 해시·원본 식별자·입구 묶음이 파이썬과 같다
for (const c of cases.jobs as { job: Job; name: string; hash: string; canon: string | null; payload: Job; refresh: Job; origin: string | null }[]) {
  eq(await holdName(c.job), c.name, `줄 이름(${c.job.source})`)
  eq(await textHash(c.job), c.hash, `원문 해시(${c.job.source})`)
  eq(canonicalSourceUrl(c.job.source_url), c.canon, `원본 식별자(${c.job.source})`)
  eq(buildPayload(c.job), c.payload, `입구 묶음(${c.job.source})`)
  eq(buildPayload(c.job, { jobId: 7, updateFields: ['salary'] }), c.refresh, `다시 수집 묶음(${c.job.source})`)
  eq(sourceOrigin(String(c.job.source ?? ''), c.job.source_url), c.origin, `사이트 주소(${c.job.source})`)
}

// 2) 위치 식별자·같은 지점 판정이 파이썬(pin_guard)과 같다
for (const [text, key] of cases.ident as [string, string][]) eq(locationIdentity(text), key, `위치 식별자(${text})`)
for (const [a, b, same] of cases.same as [string, string, boolean][]) eq(sameLocation(a, b), same, `같은 지점(${a} | ${b})`)

// 3) 핵심 정보 사전 검사(마감·연락처)
for (const [job, today, want] of cases.core as [Job, string, string | null][]) eq(coreHoldReason(job, today), want, `사전 검사(${JSON.stringify(job)})`)

// 4) 위치 제외 기록
for (const [reason, verdict, job, want] of cases.records as [string, Job, Job, Job][]) eq(locationRecord(reason, verdict, job), want, `제외 기록(${reason})`)

// 가짜 DB(좁은 통로)
function fakeDb(rows: ExistingRow[] = []) {
  const store = new Map<string, ArtifactRow>()
  const db: IntakeDb & { store: Map<string, ArtifactRow>; fail?: boolean } = {
    store,
    async artifactGet(kind, name) { if (db.fail) throw new Error('db'); return store.get(`${kind}/${name}`) ?? null },
    async artifactInsertIfAbsent(kind, name, payload, meta) { if (db.fail) throw new Error('db'); if (!store.has(`${kind}/${name}`)) store.set(`${kind}/${name}`, structuredClone({ payload, meta })) },
    async artifactSetMeta(kind, name, meta) { if (db.fail) throw new Error('db'); store.get(`${kind}/${name}`)!.meta = structuredClone(meta) },
    async ingest() { return 1 },
    // 실제 통로처럼 목록에는 판정 칸만, 찾은 한 줄은 전체 칸으로
    async existingRows() { if (db.fail) throw new Error('db'); return rows.map(({ id, title, company, location, source_url }) => ({ id, title, company, location, source_url })) },
    async existingRow(id) { if (db.fail) throw new Error('db'); return rows.find((r) => r.id === id) ?? null },
  }
  return db
}

// 5) 같은 공고 판정(원본 글 + 지점)이 파이썬 known_job과 같다
{
  const db = fakeDb(cases.rows as ExistingRow[])
  for (const [probe, want] of cases.known as [Job, number | null][]) eq((await knownJob(db, probe))?.id ?? null, want, `같은 공고(${probe.title} @ ${probe.location})`)
  db.fail = true
  eq(await knownJob(db, (cases.known as [Job, number | null][])[0]![0]), null, '조회 실패는 막지 않음(DB 입구 판정에 맡김)')
}

// 6) 보류함: 내부 칸은 빼고(_company_from_text만 남김), 이미 있는 줄은 덮어쓰지 않으며, 보관 실패는 StoreError
{
  const db = fakeDb()
  const job = { source: 'facebook', source_url: 'https://fb.com/p/1', title: 'T', _company_from_text: true, _poster_text: 'x' }
  await holdJob(db, job, 'google_quota')
  const row = db.store.get(`${HOLD_KIND}/${await holdName(job)}`)!
  eq(Object.keys(row.payload).sort(), ['_company_from_text', 'source', 'source_url', 'title'], '보류 원본 칸')
  eq([row.meta.status, row.meta.reason, row.meta.attempts, row.meta.next_at === row.meta.held_at || String(row.meta.next_at) >= String(row.meta.held_at)], ['held', 'google_quota', 0, true], '보류 상태')
  await holdJob(db, job, 'not_found', 'rejected', { stage: 'map' })
  eq(db.store.get(`${HOLD_KIND}/${await holdName(job)}`)!.meta.status, 'held', '이미 있는 보류 줄은 덮어쓰지 않음')
  const other = { ...job, source_url: 'https://fb.com/p/2' }
  await holdJob(db, other, 'not_found', 'rejected', { stage: 'map' })
  const r2 = db.store.get(`${HOLD_KIND}/${await holdName(other)}`)!.meta
  eq([r2.status, r2.location_check, String(r2.next_at) > String(r2.held_at)], ['rejected', { stage: 'map' }, true], '제외 줄(위치 기록 포함)')
  // 검증 저장(숨김)은 보류하지 않고 원본만 보관
  const hidden = { ...job, source_url: 'https://fb.com/p/3', admin_hidden: true }
  await holdJob(db, hidden, 'google_quota')
  eq([db.store.has(`${HOLD_KIND}/${await holdName(hidden)}`), db.store.has(`${SOURCE_KIND}/${await holdName(hidden)}`)], [false, true], '숨김 저장은 원본만')
  db.fail = true
  let code = ''
  try { await holdJob(db, { ...job, source_url: 'https://fb.com/p/4' }, 'x') } catch (e) { code = e instanceof StoreError ? e.code : '' }
  eq(code, 'hold_store_failed', '보관 실패는 오류(글을 처리 완료로 세지 않음)')
}

// 7) 원본 보관: 처음은 원문 그대로, 같은 사건 반복은 한 줄(횟수), 바뀐 원문은 versions에 한 번만, 지점마다 다른 줄
{
  const db = fakeDb()
  const job = { source: 'muaban', source_url: 'https://muaban.net/a-id1.html', source_text: '원문 1', _x: 1 }
  const name = await archiveSource(db, job, { stage: 'ingest', outcome: 'registered', job_id: 5, note: '' })
  await archiveSource(db, job, { stage: 'ingest', outcome: 'registered', job_id: 5 })
  await archiveSource(db, { ...job, source_text: '원문 2' }, { stage: 'ingest', outcome: 'refreshed', job_id: 5 })
  await archiveSource(db, { ...job, source_text: '원문 2' }, { stage: 'ingest', outcome: 'refreshed', job_id: 5 })
  const row = db.store.get(`${SOURCE_KIND}/${name}`)!
  const history = row.meta.history as Job[], versions = row.meta.versions as Job[]
  eq([row.payload.source_text, '_x' in row.payload, 'note' in history[0]!], ['원문 1', false, false], '처음 원문 그대로·내부 칸·빈 값 제외')
  eq(history.map((h) => [h.outcome, h.count ?? 1]), [['registered', 2], ['refreshed', 2]], '같은 사건은 한 줄로 접음(원문이 바뀌면 새 줄)')
  eq(versions.map((v) => v.source_text ?? null), [null, '원문 2'], '바뀐 원문 글자는 한 번만')
  const branch = await archiveSource(db, { ...job, branch_location: 'Số 9 Trần Phú' }, { stage: 'ingest', outcome: 'registered' })
  eq(branch !== name, true, '지점마다 다른 줄')
  // 못 찾은 지점·상한 초과 기록, 기록 실패는 막지 않음
  await recordOverflow(db, job, { unfound: ['A', ' '], unfound_kinds: ['no_number'], overflow: ['F', 'G'], trace: { reasons: ['google:not_found'] } })
  const outcomes = (db.store.get(`${SOURCE_KIND}/${name}`)!.meta.history as Job[]).map((h) => h.outcome)
  eq(outcomes.slice(-2), ['stores_not_found', 'stores_over_limit'], '지점 기록')
  db.fail = true
  await recordOverflow(db, job, { unfound: ['A'] })
}

// 8) 받은 공고 1건 처리 — 입구 ingest_job(새 공고)과 같은 순서·같은 사유
{
  const engine = (over: Partial<IntakeDeps> = {}) => new IntakeEngine({
    readCompany: async () => ({ name: 'ABC' }), readWorkplace: async () => ({ name: '' }), readAddresses: async () => ({ addresses: [] }),
    readOccupation: async () => ({ code: '9329', evidence: 'đóng gói' }), readWorkDays: async () => ({ work_days: '' }), readPoster: async () => null,
    readAddress: async () => ({}), precheck: async () => ({ findable: true, location: 'Số 1 Lê Lợi, Bắc Ninh' }), ...over })
  const post = (over: Job = {}): Job => ({ source: 'muaban', source_url: 'https://muaban.net/x-id9.html', title: 'Tuyển công nhân', company: 'ABC',
    source_text: 'Tuyển công nhân đóng gói', location: 'Bắc Ninh', employer_phone: '0912345678', ...over })
  const history = async (db: ReturnType<typeof fakeDb>, job: Job) => ((db.store.get(`${SOURCE_KIND}/${await holdName(job)}`)?.meta.history ?? []) as Job[]).map((h) => h.outcome ?? h.stage)
  const held = async (db: ReturnType<typeof fakeDb>, job: Job) => db.store.get(`${HOLD_KIND}/${await holdName(job)}`)?.meta

  // 정상 등록: 원본 먼저 보관 → 입구에 내부 칸 없이 → 이력에 받은 시각·저장 시각
  {
    const db = fakeDb(); const sent: Job[] = []
    db.ingest = async (p) => { sent.push(p); return 41 }
    const r = await receiveJob(db, engine(), post(), { times: { read_at: '2026-12-11T01:00:00Z', received_at: '2026-12-11T01:00:02Z' } })
    eq(r, { status: 'registered', job_ids: [41], held_branches: 0 }, '정상 등록')
    eq([sent[0]!.channel, sent[0]!.occupation_code, Object.keys(sent[0]!).some((k) => k.startsWith('_'))], ['crawler_muaban', '9329', false], '입구 묶음')
    const h = db.store.get(`${SOURCE_KIND}/${await holdName(post())}`)!.meta.history as Job[]
    eq([h[0]!.stage, h[0]!.read_at, h[1]!.outcome, h[1]!.job_id, typeof h[1]!.saved_at], ['collected', '2026-12-11T01:00:00Z', 'ingested', 41, 'string'], '이력: 받음 → 저장')
  }
  // 이미 있는 같은 공고: 새로 등록·보류하지 않음(AI·위치 확인도 부르지 않음)
  {
    const db = fakeDb([{ id: 7, title: 'Tuyển công nhân', company: 'ABC', location: 'Bắc Ninh', source_url: 'https://muaban.net/x-id9.html', description: 'Tuyển công nhân đóng gói', occupation_code: '93', active: true, origin: 'crawler' }])
    let asked = 0
    const r = await receiveJob(db, engine({ precheck: async () => { asked++; return { findable: true, location: 'L' } } }), post())
    eq([r, asked, await history(db, post()), await held(db, post())], [{ status: 'existing', job_id: 7 }, 0, ['collected', 'branches_scanned', 'existing'], undefined], '이미 있는 공고(새 지점 점검 기록만, 지도 조회 없음)')
  }
  // 마감 지남 → 제외 줄, 연락처 없음 → 판단 보류 줄(위치 확인 전에)
  {
    const db = fakeDb(); let asked = 0
    const e = engine({ precheck: async () => { asked++; return { findable: true, location: 'L' } } })
    const old = post({ application_deadline: '2020-01-01' }), mute = post({ source_url: 'https://muaban.net/y-id8.html', employer_phone: '', admin_hidden: false })
    eq((await receiveJob(db, e, old)).status, 'rejected', '마감 지남')
    eq([(await held(db, old))!.status, String((await held(db, old))!.reason)], ['rejected', 'deadline_expired: 2020-01-01'], '마감 줄')
    eq(await receiveJob(db, e, mute), { status: 'review', reason: 'no_contact' }, '연락처 없음')
    eq([(await held(db, mute))!.status, asked], ['review', 0], '연락처 줄·위치 확인 안 함')
  }
  // 지금 확인 못 함 → 보류(held), 위치 못 찾음 → 제외(위치 기록 포함), 회사 이름 없음 → 보관 없이 이력만
  {
    const db = fakeDb()
    const a = post({ source_url: 'https://muaban.net/a-id1.html' }), b = post({ source_url: 'https://muaban.net/b-id2.html' })
    const c = post({ source_url: 'https://fb.com/p/3', source: 'facebook', company: '', description: '[source:facebook] x' })
    eq(await receiveJob(db, engine({ precheck: async () => ({ findable: false, reason: 'google_quota' }) }), a), { status: 'held', reason: 'google_quota' }, '보류')
    eq(await receiveJob(db, engine({ precheck: async () => ({ findable: false, reason: 'not_found', location: 'Số 5 Ngô Gia Tự' }) }), b), { status: 'rejected', reason: 'not_found' }, '제외')
    eq([(await held(db, a))!.status, (await held(db, b))!.status, ((await held(db, b))!.location_check as Job).exclusion], ['held', 'rejected', 'address_not_found'], '보류·제외 줄')
    eq(await receiveJob(db, engine({ readCompany: async () => ({ name: '' }) }), c), { status: 'refused', reason: 'no_company_text' }, '회사 이름 없음')
    eq([await held(db, c), await history(db, c)], [undefined, ['collected', 'ingest_rejected']], '수집 금지는 보류함 없이 이력만')
  }
  // 지점 일부 실패: 성공한 지점은 등록, 실패한 지점만 지점별 보류 줄
  {
    const db = fakeDb(); let n = 50
    db.ingest = async (p) => { if (p.branch_location === 'B') throw new Error('network'); return ++n }
    const j = post({ source_url: 'https://muaban.net/c-id3.html' })
    const r = await receiveJob(db, engine({ precheck: async () => ({ findable: true, location: 'A', stores: ['A', 'B', 'C'] }) }), j)
    eq(r, { status: 'registered', job_ids: [51, 52], held_branches: 1 }, '지점 일부 실패')
    eq([(await held(db, { ...j, branch_location: 'B' }))!.reason, await held(db, { ...j, branch_location: 'A' })], ['branch_register_failed: Error', undefined], '실패한 지점만 보류')
  }
  // 입구 규칙 거부 → 제외 줄(사유 코드), 그 밖의 오류 → 오류로 답하고 보류하지 않음(수집기가 다시 보냄)
  {
    const db = fakeDb()
    const j = post({ source_url: 'https://muaban.net/d-id4.html' }), k = post({ source_url: 'https://muaban.net/e-id5.html' })
    db.ingest = async () => { throw new Error('job_rule_R4: 연락처 필요') }
    eq(await receiveJob(db, engine(), j), { status: 'rejected', reason: 'job_rule_R4' }, '규칙 거부')
    eq((await held(db, j))!.reason, 'job_rule_R4: 연락처 필요', '규칙 거부 줄')
    db.ingest = async () => { throw new Error('fetch failed') }
    eq([(await receiveJob(db, engine(), k)).status, await held(db, k)], ['error', undefined], '그 밖의 오류')
  }
  // 원본 보관 실패는 그대로 오류(아무것도 처리하지 않음)
  {
    const db = fakeDb(); db.fail = true
    let code = ''
    try { await receiveJob(db, engine(), post()) } catch (e) { code = e instanceof StoreError ? e.code : '' }
    eq(code, 'source_store_failed', '원본 보관 실패')
  }
}

// 9) 기존 공고 보완·마감 연장(Lee 2026-12-09) — 크롤러 입구 시험(test_ingest_gateway.run_refresh_known)과 같은 경우
{
  const engine = (over: Partial<IntakeDeps> = {}) => new IntakeEngine({
    readCompany: async () => ({ name: 'CTY R' }), readWorkplace: async () => ({ name: '' }), readAddresses: async () => ({ addresses: [] }),
    readOccupation: async () => ({ code: '93', evidence: 'công nhân' }), readWorkDays: async () => ({ work_days: '' }), readPoster: async () => null,
    readAddress: async () => ({}), precheck: async (input) => ({ findable: true, location: (input.addresses as string[])[0] ?? input.location }), ...over })
  const row = (id: number, location: string, over: Job = {}): ExistingRow => ({ id, title: 'Công nhân', company: 'CTY R', location, source_url: 'https://site.invalid/tin/9', description: 'Tuyển công nhân',
    occupation_code: '93', active: true, origin: 'crawler', admin_hidden: false, application_deadline: '2099-01-01', ...over })
  const base: Job = { title: 'Công nhân', company: 'CTY R', location: 'KCN Quế Võ, Bắc Ninh', source: 'siteX', source_url: 'https://site.invalid/tin/9',
    source_text: 'Tuyển công nhân', description: 'Tuyển công nhân', employer_phone: '0912345678' }
  const run = async (rows: ExistingRow[], job: Job, e = engine()) => {
    const db = fakeDb(rows); const calls: Job[] = []
    db.ingest = async (p) => { calls.push(p); return Number(p.job_id ?? 900 + calls.length) }
    const r = await receiveJob(db, e, job)
    return { r, db, updated: calls.filter((p) => p.job_id).map((p) => [p.job_id, [...(p.update_fields as string[])].sort()]), fresh: calls.filter((p) => !p.job_id), calls }
  }
  const longer = 'Tuyển công nhân nam nữ, làm ca ngày, có cơm trưa'
  // 보완할 게 없으면 existing(새로 등록·보류 안 함)
  { const x = await run([row(1, 'KCN Quế Võ, Bắc Ninh')], base); eq([x.r.status, x.updated], ['existing', []], '보완할 것 없음') }
  // 더 충분한 설명은 보완, 빈 값·짧아진 글은 기존 유지
  { const x = await run([row(1, 'KCN Quế Võ, Bắc Ninh', { salary: '10 triệu' })], { ...base, description: longer, salary: '' }); eq([x.r, x.updated], [{ status: 'refreshed', job_id: 1 }, [[1, ['description']]]], '설명 보완') }
  { const x = await run([row(1, 'KCN Quế Võ, Bắc Ninh', { description: longer })], base); eq(x.updated, [], '짧아진 글로 덮지 않음') }
  // 마감으로 닫힌 줄: 연장되면 다시 시도, 연장 없으면·새 마감이 지났으면 되살리지 않음
  { const x = await run([row(1, 'KCN Quế Võ, Bắc Ninh', { active: false, application_deadline: '2020-01-01' })], { ...base, application_deadline: '2099-06-30' }); eq(x.updated, [[1, ['active', 'application_deadline']]], '마감 연장') }
  { const x = await run([row(1, 'KCN Quế Võ, Bắc Ninh', { active: false, application_deadline: '2020-01-01' })], { ...base, application_deadline: '' }); eq(x.updated, [], '연장 근거 없이 되살리지 않음') }
  { const x = await run([row(1, 'KCN Quế Võ, Bắc Ninh', { active: false, application_deadline: '2020-01-01' })], { ...base, application_deadline: '2021-01-01', description: longer }); eq([x.r.status, x.updated], ['existing', []], '지난 마감은 갱신 안 함') }
  // 관리자 숨김 줄은 active를 보내지 않는다
  { const x = await run([row(1, 'KCN Quế Võ, Bắc Ninh', { active: false, admin_hidden: true, application_deadline: '2020-01-01' })], { ...base, application_deadline: '2099-06-30' }); eq(x.updated.every(([, f]) => !(f as string[]).includes('active')), true, '숨김 줄은 다시 열지 않음') }
  // 큰 지역 → 상세 주소: 위치 확인을 거친 주소로만(못 찾으면 위치 보완 없음)
  {
    const detail = 'Lô 5, KCN Quế Võ, Bắc Ninh'
    const x = await run([row(1, 'Bắc Ninh')], { ...base, location: detail }, engine({ precheck: async () => ({ findable: true, location: detail }) }))
    eq([x.updated, x.calls[0]!.work_locations], [[[1, ['location']]], [{ raw_address: detail }]], '상세 주소 보완')
    const y = await run([row(1, 'Bắc Ninh')], { ...base, location: detail }, engine({ precheck: async () => ({ findable: false, reason: 'not_found' }) }))
    eq([y.r.status, y.updated], ['existing', []], '못 찾으면 위치 보완 없음')
  }
  // 같은 글의 다른 실제 근무지 = 독립 새 공고(기존 줄은 건드리지 않음)
  { const x = await run([row(1, 'KCN Quế Võ, Bắc Ninh')], { ...base, location: 'KCN VSIP, Từ Sơn, Bắc Ninh' }); eq([x.r.status, x.updated, x.fresh.length], ['registered', [], 1], '다른 지점은 새 공고') }
  // 여러 지점 중 한 지점만 바뀜 → 그 지점 줄만 갱신
  { const x = await run([row(1, 'KCN Quế Võ, Bắc Ninh'), row(2, 'KCN VSIP, Từ Sơn, Bắc Ninh')], { ...base, location: 'KCN VSIP, Từ Sơn, Bắc Ninh', salary: '12 triệu' }); eq(x.updated, [[2, ['salary']]], '그 지점만 갱신') }
  // 기존 글에 새 지점이 생김 → 새 지점만 독립 공고로, 같은 원문 글자로는 다시 점검 안 함, 못 찾은 새 지점은 기록만
  {
    let asked = 0
    const e = engine({ readAddress: async () => ({ location: 'KCN Quế Võ, Bắc Ninh', locations: ['KCN Quế Võ, Bắc Ninh', 'KCN VSIP, Từ Sơn, Bắc Ninh'] }),
      precheck: async (input) => { asked++; return { findable: true, location: (input.addresses as string[])[0] ?? input.location } } })
    const db = fakeDb([row(1, 'KCN Quế Võ, Bắc Ninh')]); const calls: Job[] = []
    db.ingest = async (p) => { calls.push(p); return 901 }
    eq(await receiveJob(db, e, base), { status: 'refreshed', job_id: 901 }, '새 지점 등록')
    eq([calls.length, calls[0]!.branch_location, calls[0]!.job_id ?? null, asked], [1, 'KCN VSIP, Từ Sơn, Bắc Ninh', null, 1], '새 지점만 독립 공고')
    await receiveJob(db, e, base)
    eq(asked, 1, '같은 원문 글자는 새 지점 점검을 되풀이하지 않음')
    const lost = engine({ readAddress: async () => ({ locations: ['KCN Quế Võ, Bắc Ninh', 'KCN VSIP, Từ Sơn, Bắc Ninh'] }), precheck: async () => ({ findable: false, reason: 'not_found' }) })
    const z = await run([row(1, 'KCN Quế Võ, Bắc Ninh')], base, lost)
    const h = z.db.store.get(`${SOURCE_KIND}/${await holdName(base)}`)!.meta.history as Job[]
    eq([z.fresh.length, h.some((x) => x.outcome === 'branches_scanned' && String(x.reason).includes('못 찾음'))], [0, true], '못 찾은 새 지점은 등록하지 않고 기록')
    const later = engine({ readAddress: async () => ({ locations: ['KCN Quế Võ, Bắc Ninh', 'KCN VSIP, Từ Sơn, Bắc Ninh'] }), precheck: async () => ({ findable: false, reason: 'google_quota' }) })
    const w = await run([row(1, 'KCN Quế Võ, Bắc Ninh')], base, later)
    eq(((w.db.store.get(`${SOURCE_KIND}/${await holdName(base)}`)!.meta.history as Job[]).some((x) => x.outcome === 'branches_scanned')), false, '지금 확인 못 함은 점검 기록을 남기지 않음(다음에 다시)')
  }
  // 코드가 없는 줄만 직업분류를 채운다(원문도 새 글로 — 근거가 저장된 원문에 있어야 함)
  { const x = await run([row(1, 'KCN Quế Võ, Bắc Ninh', { occupation_code: '' })], base); eq(x.updated, [[1, ['occupation_code', 'occupation_evidence', 'source_text']]], '직업코드 채움') }
}

console.log('intakeStore: 파이썬 입구 대조(줄 이름·묶음·사전 검사·제외 기록·같은 공고 판정)·보류함·원본 보관·받은 공고 처리·기존 공고 보완 시험 통과')
