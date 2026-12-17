// Real handler with the DB boundary enforcing the live R7 rule: service_role
// cannot modify ocr_check. Choices are recorded and regeneration is queued separately.
// 관리자 분류 재사용(대표 2026-12-17): 이번 공고만(기본)·다음 공고에도·수정·해제 — 결정은 기존 기록 표 job_ai_suggestions(model 'lee')에만 쓴다.
import assert from 'node:assert/strict'
import {mock} from 'node:test'

const line='E2E original line'
type Row=Record<string,unknown>
const writes:{table:string;value:Row}[]=[]
let suggestions:Row[]=[]
let legacyKind:Row|null=null
let unclassified=[line]
const service={from(table:string) {
  const filters:Record<string,unknown>={}
  const builder={
    select() {return builder},
    eq(k:string,v:unknown) {filters[k]=v;return builder},
    in() {return builder}, order() {return builder}, limit() {return builder},
    async maybeSingle() {
      if(table==='local_jobs') return {data:{id:123,source_text:line,ocr_check:{detail_fill:{unclassified}}},error:null}
      if(table==='detail_line_kinds') return {data:legacyKind,error:null}
      return {data:null,error:null}
    },
    then(resolve:(v:unknown)=>void) {
      const rows=table==='job_ai_suggestions'?suggestions.filter(r=>Object.entries(filters).every(([k,v])=>r[k]===v)):[]
      resolve({data:rows,error:null})
    },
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
console.log('admin line picks: scope job(default)/common, modify, release(no delete), R7 respected, non-admin denied')
