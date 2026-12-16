// 처리 엔진 판정 흐름 시험 — 예전 크롤러 입구(파이썬, #1503 8단계에서 삭제)의 새 공고 판정 사례를 그대로 옮긴 것이다.
// 부품(AI 판독·위치 확인)은 가짜로 넣고, 순서·사유·지점 나누기·동시 실행만 본다.
import { IntakeEngine, saveBranches, withOverloadRetry, type IntakeDeps, type IntakeJob } from './intakeEngine.ts'

function eq(a: unknown, b: unknown, name: string) {
  if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error(`${name}: ${JSON.stringify(a)} ≠ ${JSON.stringify(b)}`)
}

type Calls = string[]
function deps(over: Partial<IntakeDeps>, calls: Calls = []): IntakeDeps {
  const log = <T>(name: string, v: T) => { calls.push(name); return Promise.resolve(v) }
  return {
    readCompany: () => log('company', { name: 'Công ty ABC' }),
    readWorkplace: () => log('workplace', { name: '' }),
    readAddresses: () => log('addresses', { addresses: [] }),
    readOccupation: () => log('occupation', { code: '9329', evidence: 'đóng gói' }),
    readWorkDays: () => log('workdays', { work_days: '' }),
    readPoster: () => log('poster', null),
    readAddress: () => log('readAddress', {}),
    precheck: () => log('precheck', { findable: true, location: 'Số 1 Lê Lợi, Bắc Ninh' }),
    ...over,
  }
}
const site = (over: IntakeJob = {}): IntakeJob => ({ title: 'Tuyển công nhân', company: 'Công ty ABC', source_text: 'Tuyển công nhân đóng gói', location: 'Bắc Ninh', ...over })
const fb = (over: IntakeJob = {}): IntakeJob => site({ company: '', description: '[source:facebook] x', ...over })

// 1) 정상: 등록 1건, 직업분류가 붙고 원본은 그대로
{
  const job = site()
  const r = await new IntakeEngine(deps({})).decide(job)
  if (r.kind !== 'register') throw new Error(`정상: ${r.kind}`)
  eq(r.jobs.length, 1, '정상 건수')
  eq(r.jobs[0]!.occupation_code, '9329', '직업분류')
  eq(r.jobs[0]!.location, 'Số 1 Lê Lợi, Bắc Ninh', '근무지 칸 없으면 확인한 위치')
  eq(job.occupation_code, undefined, '원본 불변')
}

// 2) 사이트 공고는 회사 이름을 AI로 읽지 않는다, Facebook은 읽는다
{
  const calls: Calls = []
  await new IntakeEngine(deps({}, calls)).decide(site())
  eq(calls.includes('company'), false, '사이트 공고 회사 AI 안 부름')
  const calls2: Calls = []
  const r = await new IntakeEngine(deps({}, calls2)).decide(fb())
  eq(calls2.includes('company'), true, 'Facebook 회사 AI 부름')
  if (r.kind === 'register') eq(r.jobs[0]!.company, 'Công ty ABC', 'Facebook 회사 이름')
}

// 3) AI 장애는 보류(held), 사유는 입구와 같은 글자
for (const [over, reason] of [
  [{ readCompany: () => Promise.resolve(null) }, 'company_ai_unavailable'],
  [{ readAddresses: () => Promise.resolve(null) }, 'address_ai_unavailable'],
  [{ readOccupation: () => Promise.resolve(null) }, 'occupation_ai_unavailable'],
  [{ precheck: () => Promise.resolve({ findable: false, reason: 'google_quota' }) }, 'google_quota'],
] as const) {
  const r = await new IntakeEngine(deps(over as Partial<IntakeDeps>)).decide(fb({ source_text: 'Tuyển ở Số 1 Lê Lợi' }))
  eq([r.kind, 'reason' in r ? r.reason : ''], ['held', reason], `보류 ${reason}`)
}

// 4) 근무일 AI 실패는 등록을 막지 않는다
{
  const r = await new IntakeEngine(deps({ readWorkDays: () => Promise.reject(new Error('x')) as never })).decide(site())
  eq(r.kind, 'register', '근무일 실패 무시')
}

// 4-1) AI가 답했는데 값이 없던 읽기만 입력을 적어 둔다(job._ai_asked → 저장 때 지문, 저장 뒤 보충이 같은 입력을 다시 묻지 않음 — 2단계 중복 제거).
//      실제 사례: Jollibee 서비스 공고 직업분류 ai_none을 저장 뒤 occupation-fill이 같은 원문으로 다시 물음. 오류(못 부름)는 적지 않는다(다시 물어야 함).
{
  const r = await new IntakeEngine(deps({ readOccupation: () => Promise.resolve({ code: '', evidence: '' }) })).decide(site())
  if (r.kind !== 'register') throw new Error(`분류 불가 등록: ${r.kind}`)
  eq(r.jobs[0]!._ai_asked, { occupation: 'Tuyển công nhân|Tuyển công nhân đóng gói', work_days: 'Tuyển công nhân đóng gói' }, '답 없음 입력 기록')
  const ok = await new IntakeEngine(deps({ readWorkDays: () => Promise.resolve({ work_days: 'Thứ 2 - Thứ 6' }) })).decide(site())
  if (ok.kind === 'register') eq(ok.jobs[0]!._ai_asked, undefined, '값을 얻은 읽기는 기록 없음')
  const err = await new IntakeEngine(deps({ readWorkDays: () => Promise.resolve(null) })).decide(site())
  if (err.kind === 'register') eq(err.jobs[0]!._ai_asked, undefined, '못 부른 읽기는 기록 없음')
}

// 4-2) 제목: 사이트 칸이 없는 원문 글(Facebook)만 직업분류 읽기의 직무 이름(원문 글자 그대로)을 제목으로 — 추가 AI 호출 없음.
//      사이트 공고는 사이트 제목 칸 그대로, 직무 이름이 없거나 분류 불가면 수집기 제목 그대로.
{
  const titled = deps({ readOccupation: () => Promise.resolve({ code: '9329', evidence: 'đóng gói', title: 'công nhân đóng gói' }) })
  const f = await new IntakeEngine(titled).decide(fb({ title: 'BẮC NINH TUYỂN DỤNG GẤP', source_text: 'BẮC NINH TUYỂN DỤNG GẤP\nTuyển công nhân đóng gói' }))
  if (f.kind === 'register') eq(f.jobs[0]!.title, 'công nhân đóng gói', 'Facebook 제목 = AI 직무 이름')
  const w = await new IntakeEngine(titled).decide(site())
  if (w.kind === 'register') eq(w.jobs[0]!.title, 'Tuyển công nhân', '사이트 제목 칸 그대로')
  const none = await new IntakeEngine(deps({ readOccupation: () => Promise.resolve({ code: '', evidence: '', title: 'x' }) })).decide(fb({ title: 'T0' }))
  if (none.kind === 'register') eq(none.jobs[0]!.title, 'T0', '분류 불가면 수집기 제목 그대로')
}
// 4-3) 수집 대상 직무(대표 2026-12-14 A안): AI 직업분류 대분류 2·3·4(전문가·기술자·사무)는 수집 금지, 1(관리자)은 유지하고 사유 표시.
//  낱말이 아니라 AI 코드로만 가른다 — 제목에 'kế toán'이 있어도 AI가 생산직 코드를 주면 수집한다. 위치를 못 찾았어도 사무·전문직이면 '수집 대상 밖'이 사유.
{
  const occ = (code: string) => deps({ readOccupation: () => Promise.resolve({ code, evidence: 'x' }) })
  for (const [code, group] of [['2411', '2'], ['3313', '3'], ['4110', '4'], ['4', '4']] as const) {
    const r = await new IntakeEngine(occ(code)).decide(site())
    eq([r.kind, 'reason' in r ? r.reason : ''], ['refused', `office_professional: ${group}`], `대분류 ${group} 수집 금지`)
  }
  const m = await new IntakeEngine(occ('1420')).decide(site())
  eq([m.kind, m.kind === 'register' ? m.jobs[0]!._occupation_scope : ''], ['register', 'manager_kept'], '관리자는 유지 + 사유')
  for (const code of ['5131', '9329', '7', '']) {
    const r = await new IntakeEngine(occ(code)).decide(site({ title: 'Tuyển kế toán kho' }))
    eq([r.kind, r.kind === 'register' ? r.jobs[0]!._occupation_scope : 'x'], ['register', undefined], `대분류 ${code || '없음'} 수집(제목 낱말 무관)`)
  }
  const lost = await new IntakeEngine(deps({ readOccupation: () => Promise.resolve({ code: '2512', evidence: 'x' }), precheck: () => Promise.resolve({ findable: false, reason: 'not_found' }) })).decide(site())
  eq([lost.kind, 'reason' in lost ? lost.reason : ''], ['refused', 'office_professional: 2'], '위치 못 찾음보다 수집 대상 밖이 먼저')
  const quota = await new IntakeEngine(deps({ readOccupation: () => Promise.resolve({ code: '3', evidence: 'x' }), precheck: () => Promise.resolve({ findable: false, reason: 'google_quota' }) })).decide(site())
  eq([quota.kind, 'reason' in quota ? quota.reason : ''], ['refused', 'office_professional: 3'], '한도 보류 대신 수집 대상 밖')
  // 지도 비용: 수집 대상 밖이면 위치 확인(지도·장소 검색)을 부르지 않는다. 관리자·생산직은 그대로 부른다. 분류 장애면 막지 않고 기존 흐름.
  for (const [code, want] of [['4110', 0], ['1420', 1], ['8121', 1]] as const) {
    let maps = 0
    await new IntakeEngine(deps({ readOccupation: () => Promise.resolve({ code, evidence: 'x' }), precheck: () => { maps++; return Promise.resolve({ findable: true, location: 'Số 9 Trần Phú, Bắc Ninh' }) } })).decide(site())
    eq(String(maps), String(want), `대분류 ${code[0]} 지도 호출 ${want}번`)
  }
  let mapsDown = 0
  const down = await new IntakeEngine(deps({ readOccupation: () => Promise.resolve(null), precheck: () => { mapsDown++; return Promise.resolve({ findable: true, location: 'Số 9 Trần Phú, Bắc Ninh' }) } })).decide(site())
  eq([down.kind, 'reason' in down ? down.reason : '', String(mapsDown)], ['held', 'occupation_ai_unavailable', '1'], '분류 장애는 위치 확인 뒤 보류(기존 흐름)')
}

// 5) 위치 못 찾음 = 제외(rejected), 새 근거 없으면 다시 묻지 않는다
{
  const calls: Calls = []
  const r = await new IntakeEngine(deps({ precheck: () => { calls.push('precheck'); return Promise.resolve({ findable: false, reason: 'not_found' }) } }, calls)).decide(site())
  eq([r.kind, 'reason' in r ? r.reason : ''], ['rejected', 'not_found'], '못 찾음 제외')
  eq(calls.filter((c) => c === 'precheck').length, 1, '새 근거 없음 → 한 번만')
}

// 6) 다시 판독: 포스터가 새 주소를 주면 한 번 더 묻고 찾으면 등록
{
  let n = 0
  const r = await new IntakeEngine(deps({
    readPoster: () => Promise.resolve('Địa chỉ: Số 9 Trần Phú, Bắc Ninh'),
    readAddress: (input) => Promise.resolve({ location: String(input.poster_text ?? '') ? 'Số 9 Trần Phú' : '' }),
    precheck: () => Promise.resolve(++n === 1 ? { findable: false, reason: 'not_found' } : { findable: true, location: 'Số 9 Trần Phú, Bắc Ninh' }),
  })).decide(site({ images: ['https://x/p.jpg'] }))
  eq([r.kind, n], ['register', 2], '다시 판독 뒤 등록')
}

// 7) 회사 이름 없음 = 수집 금지(refused), 대행 표시
{
  const r = await new IntakeEngine(deps({ readCompany: () => Promise.resolve({ name: '' }) })).decide(fb())
  eq([r.kind, 'reason' in r ? r.reason : ''], ['refused', 'no_company_text'], '회사 이름 없음')
  const a = await new IntakeEngine(deps({ precheck: () => Promise.resolve({ findable: true, location: 'L', agency: true, workplace_key: 'kcn que vo' }) })).decide(site())
  if (a.kind !== 'register') throw new Error('대행 등록')
  eq([a.jobs[0]!.recruitment_type, a.jobs[0]!.agency_workplace_key], ['agency', 'kcn que vo'], '소개소 표시')
}

// 8) 여러 매장 = 지점별 독립 공고(첫 지점이 확인한 위치와 같을 때만), 응답 이상이면 나누지 않음
{
  const ok = await new IntakeEngine(deps({ precheck: () => Promise.resolve({ findable: true, location: 'A', stores: ['A', 'B', 'C'], unfound: ['D'] }) })).decide(site())
  if (ok.kind !== 'register') throw new Error('지점')
  eq(ok.jobs.map((j) => [j.location, j.branch_location, (j.work_locations as { raw_address: string }[])[0]!.raw_address]), [['A', 'A', 'A'], ['B', 'B', 'B'], ['C', 'C', 'C']], '지점 3개')
  eq(ok.unfound, ['D'], '못 찾은 지점 기록')
  const odd = await new IntakeEngine(deps({ precheck: () => Promise.resolve({ findable: true, location: 'A', stores: ['B', 'A'] }) })).decide(site())
  if (odd.kind === 'register') eq(odd.jobs.length, 1, '응답 이상 나누지 않음')
}

// 9) 근무지 칸 한 줄 + 본문의 다른 곳 하나만 찾음 → 그곳을 근무지로(입구 apply_single_workplace)
{
  const r = await new IntakeEngine(deps({ precheck: () => Promise.resolve({ findable: true, location: 'Số 9 Trần Phú, Bắc Ninh', stores: ['Số 9 Trần Phú, Bắc Ninh'] }) }))
    .decide(site({ work_locations: [{ raw_address: 'Số 1 Lê Lợi, Bắc Ninh' }] }))
  if (r.kind !== 'register') throw new Error('한 곳')
  eq([r.jobs[0]!.location, (r.jobs[0]!.work_locations as { raw_address: string }[])[0]!.raw_address], ['Số 9 Trần Phú, Bắc Ninh', 'Số 9 Trần Phú, Bắc Ninh'], '다른 곳 한 곳')
}

// 10) 서로 기다릴 필요 없는 읽기는 동시에: 직업분류가 위치 확인을 기다리지 않는다
{
  let release!: () => void
  const gate = new Promise<void>((r) => { release = r })
  let occStarted = false
  const p = new IntakeEngine(deps({
    precheck: async () => { await gate; return { findable: true, location: 'L' } },
    readOccupation: () => { occStarted = true; return Promise.resolve({ code: '9329', evidence: 'đóng gói' }) },
  })).decide(site())
  await new Promise((r) => setTimeout(r, 0))
  eq(occStarted, true, '직업분류 동시 시작')
  release()
  eq((await p).kind, 'register', '동시 실행 결과')
}

// 11) 지점 일부 실패: 성공한 지점은 그대로, 실패한 지점만 보류 사유와 함께(전부 실패면 오류 그대로)
{
  const jobs = ['A', 'B', 'C'].map((a) => ({ branch_location: a }))
  let id = 100
  const r = await saveBranches(jobs, async (j) => { if (j.branch_location === 'B') throw new TypeError('x'); return ++id })
  eq([r.firstId, r.saved, r.failed.map((f) => [f.job.branch_location, f.reason])], [101, [101, 102], [['B', 'branch_register_failed: TypeError']]], '지점 일부 실패')
  let threw = ''
  try { await saveBranches(jobs, async () => { throw new RangeError('all') }) } catch (e) { threw = (e as Error).message }
  eq(threw, 'all', '전부 실패면 첫 오류')
}

// 12) AI 과부하(529)만 2·5·10초 뒤 다시, 한도 초과(429)·그 밖의 오류는 바로 올림
{
  const waited: number[] = []
  const sleep = (ms: number) => { waited.push(ms); return Promise.resolve() }
  let n = 0
  eq(await withOverloadRetry(async () => { if (++n < 3) throw new Error('AI HTTP 529: overloaded'); return 'ok' }, undefined, sleep), 'ok', '과부하 뒤 성공')
  eq(waited, [2000, 5000], '기다린 시간')
  waited.length = 0; n = 0
  let msg = ''
  try { await withOverloadRetry(async () => { n++; throw new Error('AI HTTP 529: overloaded') }, undefined, sleep) } catch (e) { msg = (e as Error).message }
  eq([n, waited, msg.startsWith('AI HTTP 529')], [4, [2000, 5000, 10000], true], '세 번 다시 뒤 오류 그대로')
  n = 0
  try { await withOverloadRetry(async () => { n++; throw new Error('AI HTTP 429: rate') }, undefined, sleep) } catch { /* 올림 */ }
  eq(n, 1, '한도 초과는 다시 부르지 않음')
}


// 포스터는 같은 사진을 실행 하나에서 한 번만 읽는다 — 회사 이름(빈 글)·위치(no_company_text)·다시 판독·기존 공고 보완 사본(locate)이 같은 사진을 다시 읽지 않게
{
  const calls: Calls = []
  const e = new IntakeEngine(deps({ readCompany: (t) => { calls.push('company'); return Promise.resolve({ name: t.includes('CÔNG TY') ? 'CÔNG TY XYZ' : '' }) },
    readPoster: () => { calls.push('poster'); return Promise.resolve('CÔNG TY XYZ') },
    precheck: () => { calls.push('precheck'); return Promise.resolve({ findable: false, reason: 'not_found' }) } }, calls))
  const job = fb({ source_text: 'Tuyển gấp', images: ['https://x.fbcdn.net/p.jpg'] })
  await e.decide(job)
  await e.locate(job)
  await e.locate(job)
  eq(calls.filter((c) => c === 'poster').length, 1, '같은 사진은 한 번만 읽음')
}

// 회사 이름이 글·첫 사진에 없고 뒤 사진에만 있음 → 사진을 차례로 읽어 이름이 나온 사진에서 멈춘다(최대 5장). AI에는 원문 + 읽은 사진 글자만 준다.
{
  const asked: string[] = [], read: string[] = []
  const texts: Record<string, string> = { 'https://x.fbcdn.net/1.jpg': 'Tuyển gấp lương cao', 'https://x.fbcdn.net/2.jpg': '', 'https://x.fbcdn.net/3.jpg': 'CÔNG TY TNHH SAO VIỆT', 'https://x.fbcdn.net/4.jpg': 'CÔNG TY KHÁC' }
  const e = new IntakeEngine(deps({
    readCompany: (t) => { asked.push(t); return Promise.resolve({ name: t.includes('SAO VIỆT') ? 'CÔNG TY TNHH SAO VIỆT' : '' }) },
    readPoster: (url) => { read.push(url); return Promise.resolve(texts[url] ?? null) },
  }))
  const job = fb({ source_text: 'Tuyển gấp', images: Object.keys(texts) })
  const r = await e.decide(job)
  if (r.kind !== 'register') throw new Error(`뒤 사진 회사 이름: ${r.kind}`)
  eq(read, ['https://x.fbcdn.net/1.jpg', 'https://x.fbcdn.net/2.jpg', 'https://x.fbcdn.net/3.jpg'], '이름이 나온 사진에서 멈춤(4번째는 읽지 않음)')
  eq(r.jobs[0]!.company, 'CÔNG TY TNHH SAO VIỆT', '뒤 사진의 회사 이름')
  eq(asked[asked.length - 1], 'Tuyển gấp\nTuyển gấp lương cao\nCÔNG TY TNHH SAO VIỆT', 'AI에 준 글 = 원문 + 지금까지 읽은 사진 글자')
  eq(r.jobs[0]!._poster_reads, { 'https://x.fbcdn.net/1.jpg': 'Tuyển gấp lương cao', 'https://x.fbcdn.net/2.jpg': '', 'https://x.fbcdn.net/3.jpg': 'CÔNG TY TNHH SAO VIỆT' }, '읽은 사진 글자를 사진별로 남김(저장 전 대조가 다시 읽지 않게)')
  // 상한: 사진이 6장이어도 5장까지만, 어디에도 없으면 회사 이름 없음(수집 금지)
  const many = Array.from({ length: 6 }, (_, i) => `https://x.fbcdn.net/m${i}.jpg`), seen: string[] = []
  const none = await new IntakeEngine(deps({ readCompany: () => Promise.resolve({ name: '' }), readPoster: (url) => { seen.push(url); return Promise.resolve('Tuyển gấp') } }))
    .decide(fb({ source_text: 'Tuyển gấp', images: many }))
  eq([none.kind, (none as { reason?: string }).reason, seen.length], ['refused', 'no_company_text', 5], '최대 5장, 없으면 회사 이름 없음')
  // 뒤 사진을 못 읽음(일시 오류) → 지금 확인 못 함(보류, 다음에 다시)
  const later = await new IntakeEngine(deps({ readCompany: () => Promise.resolve({ name: '' }), readPoster: (url) => Promise.resolve(url.endsWith('1.jpg') ? '' : null) }))
    .decide(fb({ source_text: 'Tuyển gấp', images: ['https://x.fbcdn.net/1.jpg', 'https://x.fbcdn.net/2.jpg'] }))
  eq([later.kind, (later as { reason?: string }).reason], ['held', 'poster_read_failed'], '뒤 사진 못 읽음 → 보류')
  // 우리 저장소 경로(보류할 때 옮긴 사진)도 읽는다, http 주소는 읽지 않는다
  const paths: string[] = []
  await new IntakeEngine(deps({ readCompany: () => Promise.resolve({ name: '' }), readPoster: (url) => { paths.push(url); return Promise.resolve('') } }))
    .decide(fb({ source_text: 'Tuyển gấp', images: ['http://x/a.jpg', 'facebook/abc.jpg'] }))
  eq(paths, ['facebook/abc.jpg'], '저장소 경로는 읽고 http 주소는 읽지 않음')
}

// 사진 분류(대표 2026-12-14): 직업분류와 같은 AI 호출이 읽은 근무환경·생산 제품이 새 공고에 실리고, 코드가 먼저 있는 글은 단독 호출로 채운다 — 못 불러도 등록은 막지 않는다.
{
  const pc = { env: 'nha_may_nhua', product: null, evidence: 'ép nhựa', v: 1 }
  const calls: Calls = []
  const r = await new IntakeEngine(deps({ readOccupation: () => { calls.push('occupation'); return Promise.resolve({ code: '9329', evidence: 'đóng gói', photo_class: pc }) }, readPhotoClass: () => { calls.push('photoclass'); return Promise.resolve({ photo_class: { ...pc, env: 'cafe' } }) } }, calls)).decide(site())
  if (r.kind !== 'register') throw new Error('사진 분류: 등록 아님')
  eq(r.jobs[0]!.photo_class, pc, '직업분류 호출이 읽은 사진 분류가 공고에 실림')
  eq(calls.includes('photoclass'), false, '같은 호출에서 받았으면 단독 호출 안 함(중복 AI 호출 없음)')
  // 코드가 이미 있는 글: 사진 분류만 단독 호출
  const calls2: Calls = []
  const r2 = await new IntakeEngine(deps({ readPhotoClass: () => { calls2.push('photoclass'); return Promise.resolve({ photo_class: pc }) } }, calls2)).decide(site({ occupation_code: '9329', occupation_evidence: 'đóng gói' }))
  if (r2.kind !== 'register') throw new Error('사진 분류: 코드 있는 글 등록 아님')
  eq([calls2.includes('occupation'), calls2.includes('photoclass'), r2.jobs[0]!.photo_class], [false, true, pc], '코드가 있으면 직업분류는 안 부르고 사진 분류만')
  // 사진 분류 AI를 못 불러도 등록·공개는 막지 않는다(칸은 비워 둠 → 다음 채우기)
  const r3 = await new IntakeEngine(deps({ readPhotoClass: () => Promise.resolve(null) })).decide(site({ occupation_code: '9329', occupation_evidence: 'đóng gói' }))
  if (r3.kind !== 'register') throw new Error('사진 분류 못 불러도 등록은 그대로')
  eq(r3.jobs[0]!.photo_class, undefined, '못 불렀으면 칸 비움')
}

// 2026-12-16 감사 F5: 새 공고는 사이트 근무지 칸이 여러 줄이어도 찾은 지점마다 독립 공고(예전에는 칸 줄 수로 한 공고에 묶었다).
//  이미 등록된 공고의 위치 보완(locate)만 위치 확인에 keep_site_rows를 보내 기존 다중 근무지 줄을 그대로 둔다.
{
  const asked: Record<string, unknown>[] = []
  const three = ['Số 1 Lê Lợi, Bắc Ninh', 'Số 9 Trần Phú, Bắc Ninh', 'Số 3 Ngô Quyền, Bắc Ninh']
  const e = new IntakeEngine(deps({ precheck: (input) => { asked.push(input); return Promise.resolve({ findable: true, location: three[0], stores: three }) } }))
  const r = await e.decide(site({ work_locations: three.map((a) => ({ raw_address: a })) }))
  if (r.kind !== 'register') throw new Error('F5: ' + r.kind)
  eq(r.jobs.map((j) => [j.branch_location, (j.work_locations as unknown[]).length]), three.map((a) => [a, 1]), 'F5 새 공고 다중 근무지 칸 → 지점별 3개')
  eq(asked[0]!.keep_site_rows, undefined, 'F5 새 공고 판정은 칸을 나눔')
  await e.locate(site({ work_locations: three.map((a) => ({ raw_address: a })) }))
  eq(asked[1]!.keep_site_rows, true, 'F5 기존 공고 위치 보완은 칸 그대로')
}

// 2026-12-16 감사 F3: 보류한 지점 하나(branch_location)를 다시 판정할 때 원문 전체를 다시 읽어 다른 지점을 등록 후보로 만들지 않는다 — 그 지점만, 주소 AI도 다시 안 부름
{
  const calls: Calls = []
  const abc = ['Số 1 Lê Lợi, Bắc Ninh', 'Số 9 Trần Phú, Bắc Ninh', 'Số 3 Ngô Quyền, Bắc Ninh']
  const text = `Tuyển công nhân đóng gói\n${abc.join('\n')}`
  const asked: Record<string, unknown>[] = []
  const e = new IntakeEngine(deps({
    readAddresses: () => { calls.push('addresses'); return Promise.resolve({ addresses: abc }) },
    precheck: (input) => { asked.push(input); const list = (input.ai_addresses as string[]) ?? []
      return Promise.resolve({ findable: true, location: list[0], ...(list.length > 1 ? { stores: list } : {}) }) },
  }, calls))
  const b = abc[1]!
  const r = await e.decide(site({ source_text: text, location: b, work_locations: [{ raw_address: b }], branch_location: b }))
  if (r.kind !== 'register') throw new Error('F3: ' + r.kind)
  eq(r.jobs.map((j) => j.branch_location), [b], 'F3 보류 지점 하나만 등록 후보')
  eq([calls.includes('addresses'), asked[0]!.ai_addresses], [false, [b]], 'F3 주소 AI 다시 안 부르고 그 지점만 위치 확인')
  // 지점이 정해지지 않은 새 글은 예전대로 원문 전체를 읽어 지점마다 나눈다
  const fresh = await e.decide(site({ source_text: text }))
  eq(fresh.kind === 'register' ? fresh.jobs.map((j) => j.branch_location) : fresh.kind, abc, 'F3 새 글은 지점 3개')
}

console.log('intakeEngine: 판정 흐름 시험 통과')
