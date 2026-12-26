import test from 'node:test'
import assert from 'node:assert/strict'
import { createAdminLocationReviewHandler, coordinatesFromGoogleUrl, resolveGoogleShareLink } from '../../api/_lib/admin-location-review.js'

test('accept explicit Google Maps Vietnam destination coordinates',()=>{
  assert.deepEqual(coordinatesFromGoogleUrl('https://www.google.com/maps?q=21.186100,106.076300'),{lat:21.1861,lng:106.0763})
  assert.deepEqual(coordinatesFromGoogleUrl('https://www.google.com/maps/place/test/data=!3d21.1861!4d106.0763'),{lat:21.1861,lng:106.0763})
})
test('refuse viewport, foreign, SSRF, malformed coordinates',()=>{
  for(const link of [
    'https://www.google.com/maps/@21.1861,106.0763,16z',
    'https://maps.app.goo.gl/short',
    'https://maps.app.goo.gl.evil.example/a?q=21.1,106.1',
    'https://127.0.0.1/maps?q=21.1,106.1',
    'http://maps.app.goo.gl/a',
    'https://www.google.com/maps?q=10,20',
    'https://www.google.com/maps?q=46.0000,106.0763',
  ])assert.equal(coordinatesFromGoogleUrl(link),null,link)
})
test('unshorten maps.app.goo.gl through a whitelisted redirect only',async()=>{
  const result=await resolveGoogleShareLink('https://maps.app.goo.gl/Example',async()=>{
    return {status:302,headers:{get:(key)=>key==='location'?'https://www.google.com/maps?q=21.186100,106.076300':null}}
  })
  assert.equal(result.lat,21.1861);assert.equal(result.lng,106.0763)
})
test('reject redirect to arbitrary hosts',async()=>{
  await assert.rejects(()=>resolveGoogleShareLink('https://maps.app.goo.gl/Example',async()=>({
    status:302,headers:{get:()=> 'https://private.example/path'}
  })),/Google Maps links only/)
})
// 2026-12-26: '수정 완료'(confirm)가 없는 변수(auth)를 읽어 'auth is not defined'로 끝났다 — 시험이 링크 해석만 보고 저장 경로를 안 거쳤던 것.
// 실제 createClient를 그대로 쓰고 네트워크만 막아, 승인 두 단계가 로그인한 관리자 토큰으로 나가는지 본다(서버 열쇠로 승인하지 않음).
test('confirm runs both approval RPCs with the signed-in admin token',async()=>{
  const env=process.env.SUPABASE_SERVICE_ROLE_KEY, realFetch=globalThis.fetch, calls=[]
  process.env.SUPABASE_SERVICE_ROLE_KEY='test-server-key'
  globalThis.fetch=async(input,init={})=>{
    const url=new URL(typeof input==='string'?input:input.url??String(input))
    const path=url.pathname.split('/').pop(), headers=new Headers(init.headers)
    const reply=body=>new Response(JSON.stringify(body),{status:200,headers:{'content-type':'application/json'}})
    if(path==='user')return reply({id:'admin-1',app_metadata:{role:'admin'}})
    if(path==='local_jobs')return reply([{id:9005,location:'Lô A, KCN Yên Phong',company:'CTY A'}])
    if(path==='job_work_locations')return reply([{id:71,raw_address:'Lô A, KCN Yên Phong'}])
    if(path==='job_location_candidates')return reply([])
    if(url.pathname.includes('/rpc/')){calls.push({name:path,auth:headers.get('authorization'),body:JSON.parse(init.body)});return reply({id:55})}
    throw new Error('unexpected request '+url.pathname)
  }
  try {
    const out={}
    const res={setHeader(){},status(code){out.code=code;return this},json(body){out.body=body;return this}}
    await createAdminLocationReviewHandler()({method:'POST',headers:{authorization:'Bearer admin-token'},
      body:{action:'confirm',jobId:9005,address:'Lô A, KCN Yên Phong',workLocationId:71,lat:21.1861,lng:106.0763}},res)
    assert.deepEqual(out,{code:200,body:{ok:true,candidateId:55,jobId:9005}})
    assert.deepEqual(calls.map(c=>[c.name,c.auth]),[
      ['admin_add_location_candidate','Bearer admin-token'],['admin_review_location_candidate','Bearer admin-token']])
    assert.equal(calls[0].body.p_work_location_id,71)
    assert.equal(calls[1].body.p_candidate_id,55)
  } finally {
    globalThis.fetch=realFetch
    if(env===undefined)delete process.env.SUPABASE_SERVICE_ROLE_KEY;else process.env.SUPABASE_SERVICE_ROLE_KEY=env
  }
})
