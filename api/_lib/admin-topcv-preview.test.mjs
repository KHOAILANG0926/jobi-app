import assert from 'node:assert/strict'
import handler from '../admin.js'
import { draft } from './admin-topcv-preview.js'

await handler({query:{action:'topcv-preview'},headers:{}},{
  setHeader(){},status(code){assert.equal(code,401);return this},json(){}
})
const url = 'https://www.topcv.vn/viec-lam/abc/123.html'
const sample = '<script type="application/ld+json">{"@type":"JobPosting","title":"Kho","description":"<p>Kho A</p>","validThrough":"2027-01-01"}</script>'
const row = await draft(url+'?foo=123',[],path=>{
  assert.equal(path,'/viec-lam/abc/123.html')
  return sample
})
assert.equal(row.id,'123')
assert.equal(row.body,'Kho A')
assert.equal(row.deadline,'2027-01-01')
await assert.rejects(draft(url.replace('www.topcv.vn','example.org'),[],()=>assert.fail()), /invalid/)
await assert.rejects(draft('', ['123'],()=>'<a href="'+url+'">'), /empty/)
await assert.rejects(draft(url,[],()=>'<p>empty</p>'), /missing/)
