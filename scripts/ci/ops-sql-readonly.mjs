// 운영 배포 잠금(S6) 중에도 대표 승인 없이 통과시킬 수 있는 '읽기 전용 조회 SQL' 판정(대표 2026-12-31).
// 부르는 곳은 approval-checks.mjs locksFor 한 곳. 실행 경계(허용 문장·READ ONLY 트랜잭션)는 run-sql-plan.mjs 그대로 쓴다.
// 실행 결과는 공개 저장소의 실행 기록에 남으므로 '쓰기 없음'만으로는 부족하다 — 개인정보 칸이 가려졌는지도 본다.
// 아는 것만 통과(닫힌 방향): 아래 목록에 없는 표·칸·함수가 하나라도 있거나 읽지 못하면 통과시키지 않고 예전처럼 잠금에 걸린다.
// 한계: 가림 검사는 전화·이메일·주소(URL)만 본다. 글 안에 적힌 사람 이름은 기계가 가려졌는지 판정하지 못한다.
import { planSql } from '../ops/run-sql-plan.mjs'

const set = (s) => new Set(s.trim().split(/\s+/))
const TABLES = set('local_jobs job_work_locations job_ingest_log job_ingest_raw research_artifacts map_r1_deleted_log occupation_master')
// 그대로 찍어도 되는 칸(번호·상태·코드·시각)
const SAFE = set(`id job_id raw_id origin active admin_hidden created_at updated_at deleted_at since at step outcome kind
  occupation_code category publish_gate_reason duplicate_status duplicate_reason duplicate_of reason company_id company_branch_id recruitment_type policy_decision application_deadline channel received_at
  source_posted_on num_hires salary_min salary_max salary_period geocode_status geocode_source location_verified point_kind point_authority sort_order code level`)
// 자유 글·묶음 칸: 줄인 값(길이·건수·있음/없음·비교)이거나 전화·이메일·주소를 가린 뒤에만
const TEXT = set(`title company location salary hours description source_text ocr_text occupation_evidence
  raw_address normalized_address province district ward images ocr_check detail_fill photo_class occupation_roles payload meta submitted point_evidence`)
// 연락처·원문 주소·출처(작성자 이름이 적히기도 함) 칸: 가려도 찍지 않는다 — 줄인 값만
const CONTACT = set('employer_phone contact_zalo contact_name contact_email source_url source')
// 묶음 칸 안에서 그대로 찍어도 되는 값(정해진 상태 글자·번호)
const SAFE_KEYS = set('reader read_full status stage outcome attempts hash job_id key ok reviewOnly publishable at code checkedAt')
// 안에 무엇이 들어도 결과가 숫자·종류뿐인 함수
const REDUCE = set('length char_length count position jsonb_array_length jsonb_typeof')
const FUNCS = new Set([...REDUCE, ...set(`sum min max avg round floor ceil abs coalesce nullif greatest least left right lower upper btrim
  regexp_replace string_agg to_char now date_trunc bool_or bool_and row_number rank array_position`)])
const TABLE_FUNCS = set('unnest generate_series jsonb_array_elements jsonb_array_elements_text')
const TYPES = set('text int integer bigint numeric boolean date timestamptz jsonb interval')
const CLAUSES = set('select where group order having limit offset union')
const KEYWORDS = new Set([...CLAUSES, ...set(`with as from join left right inner full cross lateral on by and or not in is null true false case when then else end
  asc desc nulls first last distinct all any exists filter over partition between like ilike interval at time zone ordinality`)])
const COMPARE = set('= <> != < > <= >= ~ ~* !~ !~* is like ilike')
const SUSPECT_NAME = /phone|zalo|contact|mail|url|user|token|key|secret|password|text|descr|payload|meta/

const PHONE_LITERAL = /(?:\+?84|\b0)[ .-]?[1-9](?:[ .-]?\d){7,9}\b/
const EMAIL_LITERAL = /[\w.+-]+@[\w-]+\.[A-Za-z]{2,}/
const PHONES = ['0912345678', '0912 345 678', '0833.210.308', '0912-345-678', '+84 912 345 678', '02223 456 789']
const EMAILS = ['nguyen.van-a_1@gmail.com', 'hr@cong-ty.com.vn']
const URLS = ['https://www.facebook.com/nguyen.van.a/posts/12', 'http://zalo.me/nguyenvana']

/** 가림 규칙(regexp_replace 묶음, 안쪽부터)을 견본에 실제로 돌려 전화·이메일·주소가 모두 지워지는지 본다. */
export function masksHide(masks) {
  const steps = []
  for (const { pattern, to, flags } of masks) {
    if (!/^[gi]*$/.test(flags) || !flags.includes('g') || to.includes('\\')) return false
    const src = pattern.replaceAll('[:space:]', '\\s').replaceAll('[:alnum:]', 'A-Za-z0-9').replaceAll('[:alpha:]', 'A-Za-z').replaceAll('[:digit:]', '0-9')
    if (src.includes('[:')) return false
    try { steps.push([new RegExp(src, flags), to]) } catch { return false }
  }
  const run = (s) => steps.reduce((t, [re, to]) => t.replace(re, () => to), `LH ${s} nhe`)
  return PHONES.every((s) => run(s).replace(/\D/g, '').length <= 3)
    && EMAILS.every((s) => !/@|nguyen|gmail|cong-ty/.test(run(s)))
    && URLS.every((s) => !/nguyen|https?:/.test(run(s)))
}

function tokenize(sql) {
  const out = []
  const re = /\s+|'((?:[^']|'')*)'|([A-Za-z_][A-Za-z0-9_]*)|(\d+(?:\.\d+)?)|(::|->>|->|!~\*|~\*|!~|\|\||<>|!=|<=|>=|[-+*/%=<>~(),.;[\]])/y
  while (re.lastIndex < sql.length) {
    const at = re.lastIndex, m = re.exec(sql)
    if (!m) throw new Error(`읽지 못한 글자 '${sql.slice(at, at + 12)}'`)
    if (m[1] !== undefined) out.push({ k: 'str', v: m[1].replaceAll("''", "'") })
    else if (m[2]) out.push({ k: 'id', v: m[2].toLowerCase() })
    else if (m[3]) out.push({ k: 'num', v: m[3] })
    else if (m[4]) out.push({ k: 'op', v: m[4] })
  }
  return out
}

function checkQuery(sql) {
  const t = tokenize(sql)
  const is = (i, v) => t[i] !== undefined && t[i].k !== 'str' && t[i].v === v
  const isName = (i) => t[i]?.k === 'id' && !KEYWORDS.has(t[i].v)
  const fail = (m) => { throw new Error(m) }
  // 괄호 짝과 각 토큰을 둘러싼 괄호
  const close = {}, parent = [], stack = []
  t.forEach((x, i) => {
    if (is(i, ')')) { const o = stack.pop(); if (o === undefined) fail('괄호 짝이 안 맞음'); close[o] = i }
    parent[i] = stack.at(-1) ?? -1
    if (is(i, '(')) stack.push(i)
  })
  if (stack.length) fail('괄호 짝이 안 맞음')

  // 1차: WITH 이름·FROM의 표와 별명·AS 이름 모으기
  const ctes = new Set(), rows = new Set(), names = new Set(), done = new Set()
  const spread = new Set(), spreadAt = new Set() // 표 함수(jsonb_array_elements 등)로 펼친 값의 별명 — 자유 글 칸과 똑같이 가림을 확인한다
  t.forEach((x, i) => { if (isName(i) && is(i + 1, 'as') && is(i + 2, '(') && (is(i - 1, 'with') || is(i - 1, ','))) { ctes.add(x.v); done.add(i) } })
  const alias = (i, into) => { // i = 표·함수·괄호 바로 다음
    if (is(i, 'with') && is(i + 1, 'ordinality')) i += 2
    if (is(i, 'as')) i++
    if (!isName(i)) { if (into === spread) fail('표 함수에 별명이 없음'); return }
    into.add(t[i].v); done.add(i)
    if (is(i + 1, '(')) for (let c = i + 2; c < close[i + 1]; c++) if (isName(c)) { (into === rows ? names : into).add(t[c].v); done.add(c) } else if (!is(c, ',')) fail('별명 칸 목록을 읽지 못함')
  }
  const clause = {}
  t.forEach((x, i) => {
    // 공개 게이트 사유(정해진 코드만 돌려주는 함수)는 공고 한 줄을 그대로 받는다
    if (is(i, 'public') && is(i + 1, '.') && is(i + 2, 'job_publish_gate_reason') && is(i + 3, '(') && isName(i + 4) && is(i + 5, ')')) for (const c of [i, i + 2, i + 4]) done.add(c)
    const p = parent[i]
    if (x.k === 'id' && CLAUSES.has(x.v)) clause[p] = x.v
    if (is(i, 'from')) clause[p] = 'from'
    if (!(is(i, 'from') || is(i, 'join') || (is(i, ',') && clause[p] === 'from'))) return
    let r = i + 1
    if (is(r, 'lateral')) r++
    if (is(r, '(')) return alias(close[r] + 1, names)
    if (is(r, 'public') && is(r + 1, '.')) { done.add(r); r += 2 }
    if (!isName(r)) fail('FROM 뒤를 읽지 못함')
    done.add(r)
    if (is(r + 1, '(')) { if (!TABLE_FUNCS.has(t[r].v) || is(r - 1, '.')) fail(`허용 목록에 없는 함수 ${t[r].v}`); spreadAt.add(r + 1); return alias(close[r + 1] + 1, spread) }
    if (is(r + 1, '.')) fail(`허용 목록에 없는 표 ${t[r].v}.${t[r + 2]?.v}`)
    const cte = ctes.has(t[r].v) && !is(r - 1, '.')
    if (!cte && !TABLES.has(t[r].v)) fail(`허용 목록에 없는 표 ${t[r].v}`)
    if (!cte) rows.add(t[r].v)
    alias(r + 1, cte ? names : rows)
  })
  t.forEach((x, i) => { if (is(i - 1, 'as') && isName(i) && !done.has(i)) { names.add(x.v); done.add(i) } })

  const fnOf = (open) => (open > 0 && t[open - 1].k === 'id' && !is(open - 2, '.') ? t[open - 1].v : '')
  // 개인정보가 들 수 있는 칸 하나(토큰 s~e)가 줄인 값·가린 값으로만 쓰이는지
  const hidden = (s, e, contact) => {
    for (let p = parent[s]; p !== -1; p = parent[p]) if (REDUCE.has(fnOf(p)) || (!contact && spreadAt.has(p))) return true
    const masks = []
    for (;;) {
      let key = null
      while ((is(e + 1, '->') || is(e + 1, '->>')) && (t[e + 2]?.k === 'str' || t[e + 2]?.k === 'num')) { key = t[e + 2]; e += 2 }
      if (key?.k === 'str' && SAFE_KEYS.has(key.v) && !contact) return true
      while (is(e + 1, '::') && TYPES.has(t[e + 2]?.v)) e += 2
      if (t[e + 1] && t[e + 1].k !== 'str' && COMPARE.has(t[e + 1].v)) return true
      const p = parent[s]
      if (p === -1 || !(is(s - 1, '(') || is(s - 1, ',')) || !(is(e + 1, ')') || is(e + 1, ','))) return false
      const fn = fnOf(p)
      if (fn === 'regexp_replace' && !contact) {
        const a = [e + 2, e + 4, e + 6]
        if (!is(s - 1, '(') || a.some((i) => t[i]?.k !== 'str') || !is(e + 3, ',') || !is(e + 5, ',') || close[p] !== e + 7) return false
        masks.push({ pattern: t[a[0]].v, to: t[a[1]].v, flags: t[a[2]].v })
        if (masksHide(masks)) return true
      } else if (!(fn === 'coalesce' || fn === 'nullif' || (is(p - 1, '(') || is(p - 1, ',')) && close[p] === e + 1)) return false
      s = fn ? p - 1 : p
      e = close[p]
    }
  }

  // 2차: 모든 낱말이 아는 것인지, 칸은 규칙대로 쓰였는지
  t.forEach((x, i) => {
    if (is(i, '*') && !(is(i - 1, '(') && is(i - 2, 'count') && is(i + 1, ')'))) fail('* 는 count(*)만')
    if (x.k !== 'id' || done.has(i)) return
    if (is(i - 1, '::')) { if (!TYPES.has(x.v)) fail(`허용 목록에 없는 형식 ${x.v}`); return }
    const qualified = is(i - 1, '.')
    if (!qualified && is(i + 1, '(') && FUNCS.has(x.v)) return
    if (!qualified && KEYWORDS.has(x.v)) return
    if (is(i + 1, '(')) fail(`허용 목록에 없는 함수 ${x.v}`)
    if (is(i + 1, '.')) { if (qualified || !(rows.has(x.v) || names.has(x.v) || ctes.has(x.v) || spread.has(x.v))) fail(`모르는 이름 ${x.v}`); return }
    const spreadValue = spread.has(qualified ? t[i - 2].v : x.v)
    if (spreadValue || TEXT.has(x.v) || CONTACT.has(x.v)) {
      if (!hidden(qualified ? i - 2 : i, i, CONTACT.has(x.v))) fail(CONTACT.has(x.v) ? `연락처 칸 ${x.v}은 길이·건수·있음/없음만 가능` : `${x.v} 칸에 전화·이메일·주소(URL) 가림이 확인되지 않음`)
      return
    }
    if (SAFE.has(x.v)) return
    if (!qualified && rows.has(x.v)) fail(`줄 전체 ${x.v} 출력 금지`)
    const fromBase = qualified && rows.has(t[i - 2]?.v)
    if (names.has(x.v) && !fromBase && !SUSPECT_NAME.test(x.v)) return
    fail(`허용 목록에 없는 칸 ${x.v}`)
  })
}

/** SQL 파일 전체 → { ok, reason }. ok = 읽기 전용 선언 + 조회만 + 개인정보 가림 확인. */
export function autoReadOnlySql(text) {
  try {
    const first = String(text).split(/\r?\n/).map((l) => l.trim()).find((l) => l && !l.startsWith('--') && !l.startsWith('\\pset '))
    if (!/^set transaction read only;$/i.test(first ?? '')) return { ok: false, reason: '첫 문장이 set transaction read only; 가 아님' }
    if (PHONE_LITERAL.test(text) || EMAIL_LITERAL.test(text)) return { ok: false, reason: '파일 안에 전화번호·이메일이 적혀 있음' }
    const plan = planSql(text)
    if (!plan.ok) return { ok: false, reason: plan.errors[0] }
    if (plan.writes) return { ok: false, reason: '고치기(입구 호출) 파일' }
    for (const q of plan.queries) checkQuery(q)
    return { ok: true, reason: '' }
  } catch (e) { return { ok: false, reason: e.message } }
}

/** PR의 바뀐 파일이 전부 '새로 추가한 읽기 전용 조회 SQL'인가. 다른 파일이 하나라도 섞이거나 내용을 다 받지 못했으면 아니다. */
export function onlyAutoReadOnlySql(files) {
  return Array.isArray(files) && files.length > 0 && files.every((f) => {
    if (typeof f !== 'object' || f?.status !== 'added' || typeof f.patch !== 'string' || !/^scripts\/ops\/jobs\/[a-z0-9-]+\.sql$/.test(f.filename ?? '')) return false
    const lines = f.patch.split('\n').filter((l) => l.startsWith('+')).map((l) => l.slice(1))
    return lines.length === f.additions && autoReadOnlySql(lines.join('\n')).ok
  })
}

// 올리기 전 확인: node scripts/ci/ops-sql-readonly.mjs <파일.sql...> → 자동 통과 여부와 막힌 이유
if (process.argv[1]?.endsWith('ops-sql-readonly.mjs')) {
  const { readFileSync } = await import('node:fs')
  let bad = 0
  for (const p of process.argv.slice(2)) { const r = autoReadOnlySql(readFileSync(p, 'utf8')); if (!r.ok) bad++; console.log(`${r.ok ? '자동 통과' : '대표 승인 필요(잠금 중)'} ${p}${r.ok ? '' : ` — ${r.reason}`}`) }
  process.exit(bad ? 1 : 0)
}
