// Real handler with the DB boundary enforcing the live R7 rule: service_role
// cannot modify ocr_check. Choices are recorded and regeneration is queued separately.
// 관리자 분류 재사용(대표 2026-12-17): 이번 공고만(기본)·다음 공고에도·수정·해제 — 결정은 기존 기록 표 job_ai_suggestions(model 'lee')에만 쓴다.
// #1633 보완(대표 2026-12-17): 결정 목록은 건수 제한 없이 페이지·검색으로, 공고 번호 없는 예전 관리자 칸도 수정·해제.
import assert from 'node:assert/strict'
import {mock} from 'node:test'

const line='E2E original line'
type Row=Record<string,unknown>
const writes:{table:string;value:Row}[]=[]
const tables:Record<string,Row[]>={local_jobs:[],detail_line_kinds:[],job_ai_suggestions:[],job_signal_queue:[]}
let suggestions:Row[]=[]
let legacyKind:Row|null=null
let unclassified=[line]
const job123=()=>({id:123,origin:'crawler',title:'Tin 123',source_text:line,ocr_check:{detail_fill:{unclassified}}})
const rowsOf=(table:string):Row[]=>{
  if(table==='job_ai_suggestions') return suggestions
  if(table==='local_jobs') return [job123(),...tables.local_jobs]
  if(table==='detail_line_kinds') return [...(legacyKind?[legacyKind]:[]),...tables.detail_line_kinds]
  return tables[table]
}
// PostgREST 모양 경로(a->b->>c)를 행에서 읽는다
const at=(r:Row,path:string):unknown=>path.split(/->>?/).reduce<unknown>((v,k)=>v==null?v:(v as Row)[k],r)
const service={from(table:string) {
  const tests:((r:Row)=>boolean)[]=[]
  const orders:[string,boolean][]=[]
  let window:[number,number]|null=null
  const run=()=>{
    let rows=rowsOf(table).filter(r=>tests.every(t=>t(r)))
    rows=[...rows].sort((a,b)=>{for(const [k,asc] of orders){const x=String(at(a,k)??''),y=String(at(b,k)??'');const c=typeof at(a,k)==='number'?(at(a,k) as number)-(at(b,k) as number):x.localeCompare(y);if(c)return asc?c:-c}return 0})
    return window?rows.slice(window[0],window[1]+1):rows
  }
  const builder={
    select() {return builder},
    eq(k:string,v:unknown) {tests.push(r=>at(r,k)===v);return builder},
    neq(k:string,v:unknown) {tests.push(r=>at(r,k)!==v);return builder},
    in(k:string,vs:unknown[]) {tests.push(r=>vs.includes(at(r,k)));return builder},
    ilike(k:string,p:string) {const needle=p.slice(1,-1).replace(/\\(.)/g,'$1').toLowerCase();tests.push(r=>String(at(r,k)??'').toLowerCase().includes(needle));return builder},
    filter(k:string,op:string,v:string) {assert.equal(op,'cs');const want=JSON.parse(v) as unknown[];tests.push(r=>{const got=at(r,k);return Array.isArray(got)&&want.every(w=>got.includes(w))});return builder},
    order(k:string,o?:{ascending?:boolean}) {orders.push([k,o?.ascending!==false]);return builder},
    limit(n:number) {window=[0,n-1];return builder},
    range(a:number,b:number) {window=[a,b];return builder},
    async maybeSingle() {return {data:run()[0]??null,error:null}},
    then(resolve:(v:unknown)=>void) {resolve({data:run(),error:null})},
    async upsert(value:Row) {
      writes.push({table,value})
      if(table==='job_ai_suggestions') {
        suggestions=suggestions.filter(r=>!(r.job_id===value.job_id&&r.field===value.field&&r.evidence===value.evidence))
        suggestions.push(value)
      }
      return {error:null}
    },
    update() {return {async eq() {return {error:{message:'job_rule_R7: ocr_text/ocr_check는 기계만 쓸 수 있음'}}}}},
  }
  return builder
}}
mock.module('@supabase/supabase-js',{namedExports:{createClient:()=>service}})
const {createAdminUsersHandler}=await import('./_lib/admin-users.js')
const request={method:'POST',url:'/api/admin?action=users&operation=line-picks',
  headers:{authorization:'Bearer unit-test-session'},body:{action:'line-pick',jobId:123,line,code:'02'} as Row}
function response() {
  return {statusCode:0,body:null as unknown,status(code:number){this.statusCode=code;return this},json(value:unknown){this.body=value;return this}}
}
const admin=createAdminUsersHandler({verifyCaller:async()=>({app_metadata:{role:'admin'}})})
const post=async(body:Row)=>{const r=response();await admin({...request,body},r);return r}
const strip=(v:Row)=>{const {created_at,...rest}=v;assert.match(String(created_at),/^\d{4}-/,'결정 시각을 새로 적음(수정·해제도)');return rest}

// ① 칸 선택 — 기본은 이번 공고에만. detail_line_kinds(모든 공고에 퍼지는 표)에는 쓰지 않는다.
{
  const res=await post(request.body)
  assert.equal(res.statusCode,200,JSON.stringify(res.body))
  assert.deepEqual(writes.map(x=>x.table),['job_ai_suggestions','job_signal_queue'])
  assert.deepEqual(strip(writes[0].value),{job_id:123,field:'line_kind',evidence:line,value:{section:'02',scope:'job'},role:null,model:'lee',status:'applied_by_lee'})
  assert.equal((writes[1].value as {workflow:string}).workflow,'job-ocr-check.yml')
  assert.equal((res.body as {rebuild_required:boolean}).rebuild_required,true)
  assert.equal((res.body as {scope:string}).scope,'job')
}
// 관리자 아님 → 쓰지 않음
{
  const forbidden=response()
  await createAdminUsersHandler({verifyCaller:async()=>({app_metadata:{role:'seeker'}})})(request,forbidden)
  assert.equal(forbidden.statusCode,403)
  assert.equal(writes.length,2,'non-admin must not write choices or signals')
}
// ② 다음 공고에도 — 명시해야만 common. 잘못된 범위는 거부.
{
  writes.length=0; suggestions=[]
  const res=await post({...request.body,scope:'common'})
  assert.equal(res.statusCode,200)
  assert.deepEqual((writes[0].value as {value:Row}).value,{section:'02',scope:'common'})
  assert.equal((await post({...request.body,scope:'all'})).statusCode,400,'목록 밖 범위 거부')
}
// ③ 수정: 이미 정한 줄(목록에서 빠진 뒤에도)을 다른 칸으로 — 새 값·새 시각. 칸→복리후생으로 바꾸면 예전 결정은 해제로 남김.
{
  unclassified=[]   // 다시 만들어져 더 이상 못 정한 줄이 아님
  writes.length=0
  const res=await post({...request.body,code:'07',scope:'common'})
  assert.equal(res.statusCode,200,'이미 정한 줄은 고칠 수 있음(예전: 409 Already selected)')
  assert.deepEqual((writes[0].value as {value:Row}).value,{section:'07',scope:'common'})
  writes.length=0
  const toBenefit=await post({...request.body,code:'fuel',scope:'job'})
  assert.equal(toBenefit.statusCode,200)
  assert.deepEqual(writes.map(w=>[w.value.field,w.value.status]),[['line_kind','rejected'],['fuel','suggested'],[undefined,undefined]],'예전 칸 결정은 해제로 남기고 복리후생 결정을 새로')
  assert.equal(writes[2].table,'job_signal_queue')
  assert.equal((await post({...request.body,line:'khác',code:'02'})).statusCode,409,'정하지 않은 다른 줄은 못 정한 줄이 아니면 거부')
}
// ④ 해제 — 지우지 않고 status 'rejected'(+시각). 없는 결정은 404.
{
  writes.length=0
  const res=await post({action:'line-pick-release',jobId:123,line,field:'fuel'})
  assert.equal(res.statusCode,200,JSON.stringify(res.body))
  assert.deepEqual(strip(writes[0].value),{job_id:123,field:'fuel',evidence:line,value:{scope:'job'},role:null,model:'lee',status:'rejected'})
  assert.equal((res.body as {released:boolean}).released,true)
  assert.equal((await post({action:'line-pick-release',jobId:123,line,field:'dormitory'})).statusCode,404)
  // 예전 관리자 칸(detail_line_kinds 'lee')의 해제: 그 표를 지우거나 바꾸지 않고 공통 해제 기록을 남긴다
  legacyKind={line_key:'e2e original line',section:'05',decided_by:'lee'}
  writes.length=0
  const old=await post({action:'line-pick-release',jobId:123,line,field:'line_kind'})
  assert.equal(old.statusCode,200)
  assert.equal(writes[0].table,'job_ai_suggestions','detail_line_kinds는 건드리지 않음')
  assert.deepEqual((writes[0].value as {value:Row}).value,{section:'07',scope:'common'},'이 공고의 결정(앞에서 고친 값)이 있으면 그것을 해제')
  suggestions=[]; writes.length=0
  const legacyOnly=await post({action:'line-pick-release',jobId:123,line,field:'line_kind'})
  assert.equal(legacyOnly.statusCode,200)
  assert.deepEqual(strip(writes[0].value),{job_id:123,field:'line_kind',evidence:line,value:{section:'05',scope:'common',legacy:true},role:null,model:'lee',status:'rejected'})
  legacyKind=null
}
// ⑤ 복리후생 선택: 원문 근거가 있어야 하고, 반영은 검사 작업(status 'suggested')
{
  unclassified=[line]; suggestions=[]; writes.length=0
  const benefit=await post({...request.body,code:'fuel'})
  assert.equal(benefit.statusCode,200,JSON.stringify(benefit.body))
  assert.deepEqual(writes.map(x=>x.table),['job_ai_suggestions','job_signal_queue'],'benefit choice is recorded, not written to local_jobs')
  assert.deepEqual(strip(writes[0].value),{job_id:123,field:'fuel',value:{scope:'job'},evidence:line,role:null,model:'lee',status:'suggested'})
  assert.equal((await post({...request.body,line:'khác',code:'fuel'})).statusCode,409,'line not pending is refused')
}
// ⑥ #1633 보완 ①: 결정이 500건을 넘어도 모두 조회·수정·해제 — 한 페이지 100건, 검색(q), 자동 적용 중인 공통만(scope=common)
const get=async(query='')=>{const r=response();await admin({method:'GET',url:'/api/admin?action=users&operation=line-picks'+query,headers:request.headers,body:{}},r);assert.equal(r.statusCode,200,JSON.stringify(r.body));return r.body as {pending:Row[];decisions:Row[];decisionPage:{page:number;size:number;more:boolean}}}
{
  const ts=(i:number)=>new Date(Date.UTC(2026,11,1)+i*60000).toISOString()
  const old='Được nghỉ lễ theo quy định'
  // 가장 오래된 기록 = 예전 관리자 칸(detail_line_kinds 'lee')의 공통 해제. 그 뒤로 650건이 쌓였다(예전 코드는 최근 500건만 봐서 해제를 놓쳤다).
  suggestions=[{job_id:1,field:'line_kind',evidence:old,value:{section:'05',scope:'common',legacy:true},role:null,model:'lee',status:'rejected',created_at:ts(0)}]
  for(let i=1;i<=650;i++) suggestions.push({job_id:1000+i,field:i%5===0?'meal_provided':'line_kind',evidence:`Dòng chung số ${String(i).padStart(4,'0')}`,
    value:i%5===0?{scope:'common'}:{section:'02',scope:i%3===0?'job':'common'},role:null,model:'lee',status:i%7===0?'rejected':(i%5===0?'suggested':'applied_by_lee'),created_at:ts(i)})
  suggestions.push({job_id:1,field:'line_kind',evidence:'AI chọn',value:{section:'02'},role:null,model:'claude-haiku-5-5',status:'suggested',created_at:ts(700)})
  tables.detail_line_kinds=[{line_key:'duoc nghi le theo quy dinh',section:'05',example:old,decided_by:'lee',decided_at:'2026-11-01T00:00:00Z'}]
  unclassified=[old]
  const first=await get()
  assert.deepEqual(first.pending.map(p=>p.line),[old],'500건 넘게 지난 해제도 읽음 — 해제된 예전 칸의 줄은 다시 고를 수 있음')
  assert.equal(first.decisions.length,100); assert.equal(first.decisionPage.more,true)
  const seen=new Set<string>()
  for(let page=0;;page++) {
    const r=await get(`&page=${page}`)
    for(const d of r.decisions) {assert.ok(!seen.has(`${d.jobId}|${d.field}|${d.line}`),'페이지끼리 겹치지 않음');seen.add(`${d.jobId}|${d.field}|${d.line}`)}
    if(!r.decisionPage.more) {assert.equal(page,6,'651건 = 7페이지');break}
  }
  assert.equal(seen.size,651,'관리자 결정 651건 전부 조회(AI 기록은 빠짐)')
  const found=await get('&q='+encodeURIComponent('số 0001'))
  assert.deepEqual(found.decisions.map(d=>[d.jobId,d.line,d.scope]),[[1001,'Dòng chung số 0001','common']],'가장 오래된 공통 결정도 검색으로 찾음')
  assert.equal((await get('&q=%25')).decisions.length,0,'검색 글자 %는 글자 그대로(전부 맞음 아님)')
  const onlyCommon=await get('&scope=common')
  assert.ok(onlyCommon.decisions.length===100&&onlyCommon.decisions.every(d=>d.scope==='common'&&!d.released),'자동 적용 중인 공통 결정만')
  let all=0; for(let page=0;;page++){const r=await get(`&scope=common&page=${page}`);all+=r.decisions.length;if(!r.decisionPage.more)break}
  assert.equal(all,suggestions.filter(r=>r.model==='lee'&&(r.value as Row).scope==='common'&&r.status!=='rejected').length,'공통 적용 중 결정 전부(500건 넘음)')
  assert.ok(all>400)
  // 500건 밖(가장 오래된) 공통 결정의 수정·해제
  const oldest=found.decisions[0]
  writes.length=0
  assert.equal((await post({action:'line-pick',jobId:oldest.jobId,line:oldest.line,code:'07',scope:'common'})).statusCode,404,'공고가 없으면 거부(시험 공고 1001은 공고 표에 없음)')
  tables.local_jobs=[{id:1001,origin:'crawler',title:'Tin 1001',source_text:String(oldest.line),ocr_check:{detail_fill:{line_keys:[]}}}]
  assert.equal((await post({action:'line-pick',jobId:1001,line:oldest.line,code:'07',scope:'common'})).statusCode,200)
  assert.equal((await post({action:'line-pick-release',jobId:1001,line:oldest.line,field:'line_kind'})).statusCode,200)
  const after=(await get('&q='+encodeURIComponent('số 0001'))).decisions[0]
  assert.deepEqual([after.code,after.released],['07',true],'수정 뒤 해제까지 반영')
  tables.detail_line_kinds=[]; tables.local_jobs=[]
}
// ⑦ #1633 보완 ②: 공고 번호가 없는 예전 관리자 칸(detail_line_kinds 'lee')도 수정·해제 — 번호 없는 결정이 영구히 남지 않음
{
  const {adminLineKinds}=await import('../src/lib/adminPicks.ts')
  suggestions=[]; unclassified=[]
  const lines={a:'Được nghỉ chủ nhật',b:'Có xe đưa đón ca đêm',c:'Ưu tiên biết tiếng Hàn'}
  const key=(l:string)=>l.normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/đ/g,'d').replace(/Đ/g,'D').toLowerCase().replace(/[^a-z0-9]+/g,' ').trim()
  tables.detail_line_kinds=[
    {line_key:key(lines.a),section:'05',example:lines.a,decided_by:'lee',decided_at:'2026-10-01T00:00:00Z'},
    {line_key:key(lines.b),section:'07',example:lines.b,decided_by:'lee',decided_at:'2026-10-02T00:00:00Z'},
    {line_key:key(lines.c),section:'02',example:lines.c,decided_by:'lee',decided_at:'2026-10-03T00:00:00Z'},
    {line_key:'ai line',section:'02',example:'AI line',decided_by:'ai',decided_at:'2026-10-03T00:00:00Z'}]
  // 900 = 가장 최근 공고(그 줄 없음), 50 = 줄 c를 쓴 공고
  tables.local_jobs=[{id:900,origin:'crawler',title:'Tin 900',ocr_check:{detail_fill:{line_keys:['khac']}}},{id:50,origin:'admin',title:'Tin 50',ocr_check:{detail_fill:{line_keys:[key(lines.c)]}}}]
  const listed=(await get()).decisions.filter(d=>d.legacy)
  assert.deepEqual(listed.map(d=>[d.line,d.jobId]).sort(),[[lines.a,null],[lines.b,null],[lines.c,50]].sort(),'번호 없는 예전 칸도 목록에 보임(줄을 쓴 공고가 있으면 그 번호)')
  const base=Object.fromEntries(tables.detail_line_kinds.map(k=>[k.line_key,{section:k.section,by:k.decided_by}])) as Parameters<typeof adminLineKinds>[0]
  const kindNow=(l:string)=>adminLineKinds(base,suggestions as never,null,`Tin mới\n${l}`)[key(l)]
  assert.deepEqual(kindNow(lines.a),{section:'05',by:'lee'},'해제 전: 새 공고에 예전 칸 적용')
  // 해제: 기록은 가장 최근 공고(900)에 공통 해제로 붙고(unlinked — 그 공고는 다시 만들지 않음), 예전 칸 표는 그대로(지우지 않음)
  writes.length=0
  const rel=await post({action:'line-pick-release',jobId:null,legacy:true,line:lines.a,field:'line_kind'})
  assert.equal(rel.statusCode,200,JSON.stringify(rel.body))
  assert.deepEqual(writes.map(w=>w.table),['job_ai_suggestions','job_signal_queue'],'detail_line_kinds는 바꾸지 않음')
  assert.deepEqual(strip(writes[0].value),{job_id:900,field:'line_kind',evidence:lines.a,value:{section:'05',scope:'common',legacy:true,unlinked:true},role:null,model:'lee',status:'rejected'})
  assert.equal(kindNow(lines.a),undefined,'해제 뒤 새 공고에 예전 칸을 쓰지 않음')
  // 수정: 번호 없는 예전 칸을 다른 칸으로 — 공통 결정으로(새 공고부터)
  writes.length=0
  const mod=await post({action:'line-pick',jobId:null,legacy:true,line:lines.b,code:'05',scope:'job'})
  assert.equal(mod.statusCode,200,JSON.stringify(mod.body))
  assert.deepEqual(strip(writes[0].value),{job_id:900,field:'line_kind',evidence:lines.b,value:{section:'05',scope:'common',unlinked:true},role:null,model:'lee',status:'applied_by_lee'},'예전 칸 수정은 공통 결정')
  assert.deepEqual(kindNow(lines.b),{section:'05',by:'lee'},'수정한 값이 새 공고에 쓰임')
  // 번호 없이 와도 그 줄을 쓴 공고를 전체 공고에서 찾으면(목록의 최근 200건 밖이어도) 그 공고에 붙인다 — 그 공고 하나만 다시 만든다(unlinked 아님)
  writes.length=0
  assert.equal((await post({action:'line-pick-release',jobId:null,legacy:true,line:lines.c,field:'line_kind'})).statusCode,200)
  assert.deepEqual(strip(writes[0].value),{job_id:50,field:'line_kind',evidence:lines.c,value:{section:'02',scope:'common',legacy:true},role:null,model:'lee',status:'rejected'})
  assert.equal(kindNow(lines.c),undefined)
  const now=(await get()).decisions
  assert.equal(now.filter(d=>d.legacy).length,0,'해제·수정한 예전 칸은 일반 결정으로 보임(번호 있음)')
  assert.deepEqual(now.map(d=>[d.line,d.jobId,d.code,d.released]).sort(),[[lines.a,900,'05',true],[lines.b,900,'05',false],[lines.c,50,'02',true]].sort())
  // 거부: 예전 칸이 아닌 줄(AI 칸)·없는 줄 → 404, 복리후생으로 바꾸기·잘못된 칸 → 400
  assert.equal((await post({action:'line-pick-release',jobId:null,legacy:true,line:'AI line',field:'line_kind'})).statusCode,404)
  assert.equal((await post({action:'line-pick',jobId:null,legacy:true,line:'Không có',code:'02'})).statusCode,404)
  assert.equal((await post({action:'line-pick',jobId:null,legacy:true,line:lines.b,code:'fuel'})).statusCode,400)
  assert.equal((await post({action:'line-pick',jobId:null,line:lines.b,code:'02'})).statusCode,400,'예전 칸 표시 없이 번호 없으면 거부')
  tables.detail_line_kinds=[]; tables.local_jobs=[]
}
console.log('admin line picks: scope job(default)/common, modify, release(no delete), R7 respected, non-admin denied, 500+ paged/search, jobless legacy modify/release')
