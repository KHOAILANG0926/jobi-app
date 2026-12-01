// 12개 기능 블록의 파일 소유 목록(#1171, docs/architecture/blocks.md의 블록 표를 기계가 읽는 형태로 둔 것).
// 경로 하나는 정확히 한 블록에 속한다(위에서부터 처음 맞는 규칙). blocks.test.ts가 ① 모든 소스 파일이 블록을 갖는지
// ② 블록 사이 가져오기가 허용된 방향인지 ③ 다른 블록을 가져올 때 그 블록이 공개한 모듈(연결 계약)만 쓰는지를 검사한다.
// 앱↔웹 화면 경계는 src/app/boundary.test.ts, 계층(엔진이 화면을 가져오지 않음)은 layers.test.ts가 그대로 맡는다 — 여기는 그 위의 블록 단위만 본다.
export type BlockId = '01' | '02' | '03' | '04' | '05' | '06' | '07' | '08' | '09' | '10' | '11' | '12'

export const BLOCK_NAMES: Record<BlockId, string> = {
  '01': '웹 화면', '02': '앱', '03': '공통 엔진', '04': '서버 API', '05': '크롤링', '06': '데이터 저장공간',
  '07': '지도·위치', '08': '검색·필터', '09': '공고 처리·검증', '10': '회원·지원', '11': '자동화·운영', '12': '한국 일자리',
}

const lib = (names: string[]) => names.map((n) => `src/lib/${n}`)
const LIB_07 = lib(['addressLocate', 'addressParse', 'administrativeArea', 'autoLocationResolver', 'chototAutoLocate', 'companyPlaceSearch', 'directionsPlan', 'fitPins', 'geoapify', 'goongLocate', 'industrialPark', 'jobArea', 'jobAreaWards', 'jobCoords', 'locationCandidateMatch', 'locationLevel', 'locationPrecheck', 'locationReviewClue', 'logoLookup', 'mapPlace', 'mapPushPin', 'mapR1', 'nearbyFacilities', 'parkLocate', 'shortArea', 'userLocation', 'vietmapErrors', 'wardArea', 'wardLocate'])
const LIB_08 = lib(['homeDiscovery', 'homeMapFilters', 'homeMapSearch', 'jobListFilter', 'jobSearch', 'jobSuggestions', 'jobsListView', 'mainJobCards', 'regionKeywords', 'representativeSearchPages'])
const LIB_09 = lib(['adminJobDraft', 'businessType', 'inspectReading', 'jobDescriptionExtract', 'jobInspect', 'jobRepair', 'screenAudit'])
const LIB_10 = lib(['accountCvStorage', 'adminOperations', 'applicationNotesStorage', 'accountMigrationStorage', 'accountProfileStorage', 'accountRoles', 'applicationsStorage', 'applySubmit', 'authStorage', 'communityStorage', 'cvAccountSync', 'cvCompleteness', 'cvPdf', 'cvStorage', 'interviewSchedule', 'interviewStorage', 'jobAlerts', 'jobPolicyWrite', 'messagesStorage', 'notificationsStorage', 'ownRowSave', 'postJobForm', 'postJobPreview', 'postJobSubmit', 'recommendStorage', 'reviewsStorage', 'supportInquiries', 'viewHistoryStorage'])

const stem = (p: string) => p.replace(/\.(?:d\.)?(?:[cm]?[jt]sx?)$/, '').replace(/\.(?:test|fixtures?)$/, '')
const inList = (list: string[], p: string) => list.includes(stem(p))

/** 경로 → 블록. 소스가 아닌 파일·블록 밖 경로는 null. */
export function blockOf(p: string): BlockId | null {
  if (/^src\/(?:components\/korea\/|pages\/Korea[^/]*$|lib\/korea[^/]*$|types\/koreaJob\.ts$)/.test(p)) return '12'
  if (p.startsWith('src/app/') || p === 'app.html' || p === 'vite.app.config.mjs') return '02'
  if (/^api\/(?:location-hook|map-locations)\.js$/.test(p) || p === 'api/_lib/auto-location-runtime.mjs' || p === 'src/types/homeMap.ts' || inList(LIB_07, p)) return '07'
  if (inList(LIB_08, p)) return '08'
  if (p.startsWith('scripts/ocr/') || inList(LIB_09, p)) return '09'
  if (inList(LIB_10, p)) return '10'
  if (/^src\/(?:components|pages|context)\//.test(p) || /^src\/(?:App|main|entry-server)\.tsx$/.test(p) || /^src\/[^/]+\.css$/.test(p)) return '01'
  if (p.startsWith('api/')) return '04'
  if (p.startsWith('crawler/')) return '05'
  if (p.startsWith('supabase/')) return '06'
  if (p.startsWith('scripts/') || p.startsWith('ops/') || p.startsWith('.github/')) return '11'
  if (p === 'src/vite-env.d.ts') return '01'
  if (/^src\/(?:lib|data|types|archtest)\//.test(p) || p.startsWith('policy/') || p.startsWith('data/occupations/') || p.startsWith('config/')) return '03'
  return null
}

// ---- 블록 사이 가져오기 규칙 -------------------------------------------------------------------------------
// 키 블록이 가져와도 되는 다른 블록. 여기 없는 방향은 실패한다(같은 블록 안은 자유).
export const ALLOWED_DEPS: Record<BlockId, BlockId[]> = {
  '01': ['03', '07', '08', '09', '10', '12'],
  '02': ['01', '03', '07', '08', '10'], // 02→01은 boundary.test가 허용한 로그인·데이터 맥락과 공유 지도 부품만
  '03': ['07'], // 공통 판독이 주소·좌표 해석을 씀. 화면·회원·검색·처리·한국은 가져오지 않는다
  '04': ['03', '07'],
  '05': [],
  '06': [],
  '07': ['03', '08'],
  '08': ['03', '07'],
  '09': ['03', '07', '11'],
  '10': ['03', '07'],
  '11': ['01', '02', '03', '04', '05', '06', '07', '08', '09', '10', '12'], // 검사·운영 도구는 모든 블록을 읽는다
  '12': ['01', '03'],
}

// 연결 계약: 이 방향은 아래 모듈만 쓸 수 있다(그 블록이 공개한 입구). 새 입구가 필요하면 이 표와 blocks.md를 같은 PR에서 고친다.
export const CONTRACTS: Record<string, { targets: string[]; why: string }> = {
  '07>08': { targets: ['src/lib/homeMapFilters.ts'], why: '지도 범위 검색(mapR1.mapSearch)이 목록과 같은 조건(matchesFilters)을 쓴다 — 웹·앱 일치 시험(mapParity)이 보호' },
  '09>11': { targets: ['scripts/ops/auto-cutoff.mjs'], why: '자동 처리 기준 시각(config/auto-processing-cutoff.json) 읽기 한 곳' },
  '12>01': { targets: ['src/context/AuthContext.tsx', 'src/components/JobLocationMap.tsx'], why: '한국은 로그인 맥락과 공용 지도 부품만 공유(CLAUDE.md 「한국 일자리 모듈 분리」)' },
  '12>03': { targets: ['src/lib/storage.ts', 'src/lib/supabase.ts'], why: '한국은 저장 도구·DB 클라이언트만 공유 — 베트남 전용 공용 함수(jobCoords·jobRows·jobUtils 등)는 쓰지 않는다' },
}

export interface BlockViolation { kind: 'unmapped' | 'direction' | 'contract'; from: string; to?: string; detail: string }

/** files: 저장소 경로 → 소스. 시험·자료(fixture) 파일은 블록 규칙 대상이 아니다(소유만 본다). */
export function blockViolations(files: Map<string, string>, isSource: (p: string) => boolean, imports: (src: string) => string[], resolve: (files: Map<string, string>, from: string, spec: string) => string | null): BlockViolation[] {
  const out: BlockViolation[] = []
  for (const [p, src] of files) {
    if (!isSource(p)) continue
    const a = blockOf(p)
    if (!a) { out.push({ kind: 'unmapped', from: p, detail: '어느 블록에도 속하지 않음 — blocks.ts에 소유 블록을 적는다' }); continue }
    if (/\.test\.|\.fixtures?\.|fixture/.test(p)) continue
    for (const spec of imports(src)) {
      const t = resolve(files, p, spec)
      if (!t) continue
      const b = blockOf(t)
      if (!b || b === a) continue
      if (!ALLOWED_DEPS[a].includes(b)) { out.push({ kind: 'direction', from: p, to: t, detail: `${a} ${BLOCK_NAMES[a]} → ${b} ${BLOCK_NAMES[b]}는 허용되지 않은 방향` }); continue }
      const c = CONTRACTS[`${a}>${b}`]
      if (c && !c.targets.includes(t)) out.push({ kind: 'contract', from: p, to: t, detail: `${a}→${b} 연결 계약 밖의 모듈(허용: ${c.targets.join(', ')})` })
    }
  }
  return out
}

/** 블록 하나만 확인할 때 돌릴 시험: 그 블록이 소유한 시험 + 그 블록 파일을 직접 가져오는 시험. */
export function testsForBlock(block: BlockId, files: Map<string, string>, tests: string[], imports: (src: string) => string[], resolve: (files: Map<string, string>, from: string, spec: string) => string | null): string[] {
  return tests.filter((t) => blockOf(t) === block || imports(files.get(t) ?? '').some((s) => { const r = resolve(files, t, s); return !!r && blockOf(r) === block }))
}

// ---- 데이터 쓰기 입구(C2) ---------------------------------------------------------------------------------
// 브라우저 코드(src)에서 표에 직접 쓰는 호출(.from(표).insert/update/upsert/delete)과 파일 저장소 올리기·지우기는
// 회원·지원(10)의 데이터 모듈에서만 한다. DB 함수 호출(rpc)은 서버가 정한 단일 입구라 허용(공고 등록 입구·위치 쓰기 입구·관리자 함수 모두 rpc).
// 예외 없음(#1171: 공고 내리기·관리자 공고 사진 올리기도 공통 쓰기 함수로 옮김). 새 예외는 해소 조건·추적 번호와 함께만 적는다.
export const WRITE_OWNER_BLOCKS: BlockId[] = ['10']
export const KNOWN_DIRECT_WRITERS: Record<string, string> = {}
const WRITE_CALL = /\.from\(\s*['"][\w-]+['"]\s*\)[\s\S]{0,160}?\.(?:insert|update|upsert|delete)\(|\.storage\s*\.from\(\s*['"][\w-]+['"]\s*\)[\s\S]{0,120}?\.(?:upload|remove)\(/
// 주석만 있는 줄(//·/*·* 로 시작)만 뺀다. importGraph.stripComments는 'image/*' 같은 문자열을 주석 시작으로 읽어 뒤 코드를 지울 수 있어 여기서는 쓰지 않는다.
const dropCommentLines = (src: string) => src.split('\n').filter((l) => !/^\s*(?:\/\/|\/\*|\*)/.test(l)).join('\n')
export function directWriters(files: Map<string, string>): string[] {
  return [...files].filter(([p, s]) => p.startsWith('src/') && /\.(?:[cm]?[jt]sx?)$/.test(p) && !/\.test\.|fixture/.test(p) && WRITE_CALL.test(dropCommentLines(s))).map(([p]) => p).sort()
}

// ---- 서버·도구의 공고 표 쓰기 입구(C2, 04·05·09·11 — #1171 B단계) ----------------------------------------------
// 공고 표(local_jobs)는 DB 입구로만 쓴다: 내용 칸 = public.ingest_job, 판정 칸(ocr_check·ocr_text·admin_hidden·검사 공개 여부) = public.job_judgment_write.
// 아래 세 목록 밖의 서버 코드가 표에 직접 UPDATE·INSERT·DELETE하면 시험이 막는다.
// ① 입구 문장: 행 기준 조건이 함께 있어야 하는 공개 내림·올림 문장(R4·R7) — 한 파일에 모아 두고 회귀 시험(PGlite)이 실제 트리거와 함께 돌린다.
export const SERVER_JOB_WRITE_ENTRIES: Record<string, string> = {
  'scripts/ocr/ocr-check-write.mjs': 'OCR 대조 기록 + 불일치 보류(행의 사진·대조 칸 해시와 공개 중 여부를 같은 문장에서 읽음) — supabase/tests/ocr_check_merge·ocr_inspect_republish',
  'scripts/ops/job-inspect-write.mjs': '검사표 공개 판정 기록(읽은 내용 지문·공개 상태·OCR 상태가 그대로일 때만) — supabase/tests/ocr_inspect_republish',
}
// ② 시험 도구·migration 생성기: 자기가 만든 시험 공고(격리 DB 또는 표지 붙은 비공개 공고)만 쓰거나, 운영에 직접 쓰지 않고 migration SQL을 만든다.
export const SERVER_JOB_WRITE_TOOLING: Record<string, string> = {
  'scripts/ci/bomunttl-postgres.sh': '폐기용 시험 DB',
  'scripts/ops/isolated-stack-e2e.mjs': '격리 스택 시험 DB',
  'scripts/ops/e2e-cleanup.mjs': '격리 스택 시험 공고 정리',
  'scripts/e2e-admin-operations.mjs': '시험 공고(표지) 준비·정리',
  'scripts/e2e-p0-foundation.mjs': '시험 공고(표지) 준비·정리',
  'scripts/ops/admin-line-pick-e2e.mjs': '비공개 시험 공고 준비(관리자 줄 고르기 시험)',
  'scripts/ops/admin-location-review-e2e.mjs': '비공개 시험 공고 준비·정리(관리자 위치 확인 시험)',
  'scripts/generate-occupation-category.mjs': 'migration SQL 생성기(운영 직접 쓰기 없음)',
  'scripts/occupations/backfill_occupations.py': 'migration SQL 출력기(운영 직접 쓰기 없음)',
}
// ③ 남은 직접 쓰기(해소 조건과 추적 번호). 해소되면 지운다(시험이 지우게 강제).
export const KNOWN_SERVER_JOB_WRITERS: Record<string, string> = {
  'scripts/ocr/ai-classify.mjs': '복리후생 칸(내용)과 benefits_ai 기록(판정)을 한 문장으로 씀 — 해소: 내용 칸은 ingest_job, 기록은 job_judgment_write로 한 트랜잭션에서 (#1171)',
  'scripts/ocr/detail-fill.mjs': '근무시간·상세요강(내용)과 detail_fill 기록(행 원문으로 계산한 해시) — 해소: 내용 칸은 ingest_job, 기록은 job_judgment_write (#1171)',
  'scripts/ocr/assign-image.mjs': '대표 사진 번호를 비어 있을 때만 씀 — 해소: 조건부 내용 쓰기를 ingest_job으로 (#1171)',
  'scripts/ops/company-code-assign.mjs': '회사 코드·지점 번호(내용) — 해소: ingest_job update_fields로 (#1171)',
  'api/_lib/admin-users.js': '관리자 복리후생 줄 고르기가 서버 키로 ocr_check를 씀 — DB 규칙 R7(판정 칸은 DB 소유자만)에 막히는 기존 결함, 해소: 대표 결정 뒤 (#1171)',
  'crawler/crawl_topcv.py': '검증 저장 뒤 숨김(admin_hidden) — 해소: job_judgment_write 호출로 (#1171, 수집기 PR 따로)',
  'crawler/ingest_gateway.py': '보류함 복구 등록 뒤 숨김(admin_hidden·active) — 해소: job_judgment_write 호출로 (#1171, 수집기 PR 따로)',
  'crawler/reclassify_db.py': '업종 칸 수동 재분류(예전 도구, 지금은 직업코드 트리거가 업종을 정함) — 해소: 삭제 또는 ingest_job (#1171)',
  'scripts/research/bn_prepare_chotot_insert.py': '조사용 일회성 SQL 출력 — 해소: 삭제 검토 (#1171)',
  'scripts/research/cleanup_local_jobs_delete.sql': '조사용 일회성 SQL — 해소: 삭제 검토 (#1171)',
}
const SERVER_SQL_WRITE = /\b(?:update|insert\s+into|delete\s+from)\s+(?:public\.)?local_jobs\b/i
const SERVER_CLIENT_WRITE = /\.(?:from|table)\(\s*['"]local_jobs['"]\s*\)(?:(?!\.(?:from|table|select)\(|;)[\s\S]){0,200}?\.(?:insert|update|upsert|delete)\(/
const dropServerComments = (src: string) => src.split('\n').filter((l) => !/^\s*(?:\/\/|\/\*|\*|#|--)/.test(l)).join('\n')
export function serverJobWriters(files: Map<string, string>): string[] {
  return [...files].filter(([p]) => /^(?:api|scripts|crawler|ops)\//.test(p) && /\.(?:[cm]?[jt]s|py|sh|sql)$/.test(p) && !/\.test\.|(?:^|\/)test_|_test\.py$|fixture|\/tests?\//.test(p))
    .filter(([, s]) => { const t = dropServerComments(s); return SERVER_SQL_WRITE.test(t) || SERVER_CLIENT_WRITE.test(t) }).map(([p]) => p).sort()
}

// ---- 서버 함수 호출 계약(C6, 01·02·10 ↔ 04) ---------------------------------------------------------------
// 브라우저 코드가 부르는 서버 함수 경로(/api/이름)는 실제 api/이름.js가 있어야 한다(없는 주소를 부르면 운영에서야 404).
// 앱(02) 코드는 서버 함수를 직접 부르지 않고 공용 데이터 모듈·DB 함수(rpc)를 쓴다 — 새로 부르려면 이 목록에 경로와 이유를 적는다.
export const APP_DIRECT_API_CALLS: Record<string, string> = {}
const API_CALL = /['"`]\/api\/([A-Za-z0-9._-]+)/g
export function apiCalls(files: Map<string, string>): Array<{ from: string; route: string }> {
  const out: Array<{ from: string; route: string }> = []
  for (const [p, s] of files) {
    if (!p.startsWith('src/') || !/\.(?:[cm]?[jt]sx?)$/.test(p) || /\.test\.|fixture/.test(p)) continue
    for (const m of s.matchAll(API_CALL)) out.push({ from: p, route: m[1] })
  }
  return out
}
