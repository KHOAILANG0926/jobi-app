// Real handler with the DB boundary enforcing the live R7 rule: service_role
// cannot modify ocr_check. Section choices must enqueue regeneration separately.
import assert from 'node:assert/strict'
import {mock} from 'node:test'

const line='E2E original line'
const writes:{table:string;value:unknown}[]=[]
const service={from(table:string) {
  return {
    select() {return this},
    eq() {return this},
    async maybeSingle() {return {data:table==='local_jobs'
      ? {id:123,source_text:line,ocr_check:{detail_fill:{unclassified:[line]}}}
      : null,error:null}},
    async upsert(value:unknown) {writes.push({table,value});return {error:null}},
    update() {return {async eq() {return {error:{message:'job_rule_R7: ocr_text/ocr_check는 기계만 쓸 수 있음'}}}}},
  }
}}
mock.module('@supabase/supabase-js',{namedExports:{createClient:()=>service}})
const {createAdminUsersHandler}=await import('./_lib/admin-users.js')
const request={method:'POST',url:'/api/admin?action=users&operation=line-picks',
  headers:{authorization:'Bearer unit-test-session'},body:{action:'line-pick',jobId:123,line,code:'02'}}
function response() {
  return {statusCode:0,body:null as unknown,status(code:number){this.statusCode=code;return this},json(value:unknown){this.body=value;return this}}
}
const res=response()
await createAdminUsersHandler({verifyCaller:async()=>({app_metadata:{role:'admin'}})})(request,res)
assert.equal(res.statusCode,200,JSON.stringify(res.body))
assert.deepEqual(writes.map(x=>x.table),['detail_line_kinds','job_signal_queue'])
assert.deepEqual(writes[0].value,{line_key:'e2e original line',section:'02',example:line,decided_by:'lee'})
assert.equal((writes[1].value as {workflow:string}).workflow,'job-ocr-check.yml')
assert.equal((res.body as {rebuild_required:boolean}).rebuild_required,true)
const forbidden=response()
await createAdminUsersHandler({verifyCaller:async()=>({app_metadata:{role:'seeker'}})})(request,forbidden)
assert.equal(forbidden.statusCode,403)
assert.equal(writes.length,2,'non-admin must not write choices or signals')
console.log('admin line picks: section choice queues rebuild under R7; non-admin denied')

// 복리후생 선택(#1171 B단계 2차): R7 아래에서 공고 표(ocr_check·복리후생 칸)를 고치지 않고 선택만 기존 기록 표(job_ai_suggestions)에 남긴 뒤
// 같은 검사 신호를 예약한다 — 반영은 검사 작업(ai-classify, DB 소유자)이 한다. 예전에는 서버 키로 ocr_check를 고쳐 R7에 항상 거부됐다.
{
  writes.length=0
  const benefit=response()
  await createAdminUsersHandler({verifyCaller:async()=>({app_metadata:{role:'admin'}})})({...request,body:{action:'line-pick',jobId:123,line,code:'fuel'}},benefit)
  assert.equal(benefit.statusCode,200,JSON.stringify(benefit.body))
  assert.deepEqual(writes.map(x=>x.table),['job_ai_suggestions','job_signal_queue'],'benefit choice is recorded, not written to local_jobs')
  assert.deepEqual(writes[0].value,{job_id:123,field:'fuel',value:true,evidence:line,role:null,model:'lee',status:'suggested'})
  assert.equal((writes[1].value as {workflow:string}).workflow,'job-ocr-check.yml')
  assert.equal((benefit.body as {rebuild_required:boolean}).rebuild_required,true)
  const notInSource=response()
  await createAdminUsersHandler({verifyCaller:async()=>({app_metadata:{role:'admin'}})})({...request,body:{action:'line-pick',jobId:123,line:'khác',code:'fuel'}},notInSource)
  assert.equal(notInSource.statusCode,409,'line not pending is refused')
  console.log('admin line picks: benefit choice recorded for the machine step under R7')
}
