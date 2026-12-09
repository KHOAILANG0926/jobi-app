// Read-only composition check. Matching real postings will be checked after data accumulates.
import { chromium } from 'playwright'
import assert from 'node:assert/strict'
import { skipImages } from './skip-images.mjs'
import { mkdirSync, writeFileSync } from 'node:fs'
const base=process.env.BASE_URL||'http://localhost:4173'
const out=process.env.SCREENSHOT_DIR||'menu-search-proof'
mkdirSync(out,{recursive:true})
const browser=await chromium.launch()
const checks=[]
try {
 for(const width of [1366,390]) {
  const context=await browser.newContext({viewport:{width,height:width===390?844:900},isMobile:width===390,hasTouch:width===390,permissions:[]})
  await skipImages(context,new URL(base).origin)
  const page=await context.newPage()
  const errors=[];page.on('pageerror',e=>errors.push(e.message))
  const panel=page.locator('#home-job-filters')
  const duration=panel.getByRole('combobox',{name:'Thời gian làm việc',exact:true})
  const pledge=panel.getByRole('checkbox',{name:'Có cam kết hợp đồng / BHXH',exact:true})
  const verify=async (selected='',checked=false)=>{
   await page.waitForFunction(({selected,checked})=>{
    const p=new URL(location.href).searchParams
    const root=document.querySelector('#home-job-filters')
    return location.pathname==='/' && root?.querySelector('select')?.value===selected
     && root?.querySelector('input[type=checkbox]')?.checked===checked
     && (p.get('duration')||'')===selected && (p.get('pledge')==='1')===checked
   },{selected,checked},{timeout:45000})
   await panel.getByRole('status').filter({hasText:/\d+ việc làm/}).waitFor({timeout:45000})
   assert.equal(await panel.getByRole('checkbox',{name:'Chỉ tuyển gấp',exact:true}).count(),0)
   assert.equal(await panel.evaluate(el=>{
    const card=document.querySelector('.discovery-featured, .home-discovery-section, .home-featured, .home-section')
    return Boolean(card && el.compareDocumentPosition(card)&Node.DOCUMENT_POSITION_FOLLOWING)
   }),true,'conditions precede existing home job listings')
  }
  const menu=async name=>{
   await page.getByRole('button',{name:'Mở danh mục Việc làm',exact:true}).hover()
   await page.getByRole('button',{name,exact:true}).click()
  }
  await page.goto(base+'/',{waitUntil:'domcontentloaded'})
  await panel.waitFor()
  if(width===1366)await menu('Một ngày')
  else await page.goto(base+'/?duration='+encodeURIComponent('Một ngày')+'#home-job-filters',{waitUntil:'domcontentloaded'})
  await verify('Một ngày')
  // Menu entry brings the condition panel into view below the sticky header.
  await page.waitForFunction(()=>{
   const r=document.querySelector('#home-job-filters')?.getBoundingClientRect()
   const bottom=Math.max(0,...[...document.querySelectorAll('.layout__header, .home-mobile-header')].map(e=>e.getBoundingClientRect().bottom))
   return r && r.top>=bottom-2 && r.top<innerHeight-100
  },null,{timeout:15000})
  await page.screenshot({path:out+`/viewport-${width}.png`})
  await panel.screenshot({path:out+`/duration-${width}.png`})
  if(width===1366){
   await menu('Dưới 1 tuần');await verify('Dưới 1 tuần')
   await menu('Có cam kết hợp đồng / BHXH');await verify('',true)
  }else {
   await duration.selectOption('');await verify()
   await pledge.click();await verify('',true)
  }
  if(await panel.locator('.home-job-filters__notice').count()) {
   const cards=page.locator(width===1366 ? '.jc[data-job-id]' : '.discovery-job')
   assert.ok(await cards.count()>0,'zero condition matches retain the existing actual postings')
  }
  await panel.screenshot({path:out+`/pledge-${width}.png`})
  // Combining and clearing filters stays on Home and changes the visible summary.
  await duration.selectOption('Một ngày');await verify('Một ngày',true)
  await panel.getByRole('button',{name:'Xóa điều kiện',exact:true}).click();await verify()
  assert.equal(await panel.getByRole('button',{name:'Xóa điều kiện',exact:true}).count(),0)
  {
   if(width===390) {
    // 모바일 필터 칸은 첫 화면 아래(약 1660px)에 있고, 이 칸만 Playwright 자동 스크롤·가림 판정이 끝나지 않는다(#1480: 칸은 보이는데
    // 클릭이 nav·고정 머리줄에 가려졌다고 30초 반복). 사람이 누르는 것과 같게 '칸 한가운데에서 실제로 칸이 눌리는지'를 직접 확인한 뒤 누른다.
    const chip=page.getByRole('button',{name:'Mức lương',exact:true})
    await chip.evaluate(el=>el.scrollIntoView({block:'center',inline:'center',behavior:'instant'}))
    assert.equal(await chip.evaluate(el=>{const r=el.getBoundingClientRect();const hit=document.elementFromPoint(r.x+r.width/2,r.y+r.height/2);return hit===el||el.contains(hit)}),true,'Mức lương chip is not covered at its center')
    await chip.evaluate(el=>el.click())
   }
   const ticket=page.locator('.salary-ticket')
   const fontSizes=await ticket.evaluate(el=>({
    title:getComputedStyle(el.querySelector('.hme-block__head')).fontSize,
    labels:[...el.querySelectorAll('.salary-ticket__amounts strong, .salary-ticket__footer button')].map(node=>getComputedStyle(node).fontSize)
   }))
   assert.ok(fontSizes.labels.every(size=>size===fontSizes.title),'all salary labels use the title font size')
   const salary=ticket.getByRole('button',{name:'15M+',exact:true})
   await salary.click();await salary.click()
   assert.equal(await salary.getAttribute('aria-pressed'),'true')
   assert.equal(await ticket.locator('.salary-ticket__header').count(),0,'no duplicate dark salary heading')
   assert.equal(await ticket.getByText('MỨC LƯƠNG MONG MUỐN',{exact:true}).count(),0)
   for(const name of ['Lương ngày / giờ','Thỏa thuận','Tất cả mức lương']) {
    const button=ticket.getByRole('button',{name,exact:true})
    await button.click();await button.click();assert.equal(await button.getAttribute('aria-pressed'),'true')
    assert.equal(await salary.getAttribute('aria-pressed'),'false')
   }
   await ticket.screenshot({path:out+`/salary-all-${width}.png`})
   await ticket.getByRole('button',{name:'Lương ngày / giờ',exact:true}).click()
   await ticket.getByRole('button',{name:'← Lương tháng',exact:true}).click()
   assert.equal(await salary.getAttribute('aria-pressed'),'true','return to last selected monthly amount')
   await ticket.getByRole('button',{name:'8M+',exact:true}).click()
   await ticket.screenshot({path:out+`/salary-${width}.png`})
   if(width===390) await page.getByRole('button',{name:'Đóng bộ lọc',exact:true}).click()
   else {await menu('Việc làm theo khu vực');await page.waitForURL('**/viec-lam/khu-vuc')}
  }
  assert.deepEqual(errors,[])
  checks.push({width,ok:true,scope:'home condition controls, placement, menu route, combine and clear; real matching-data acceptance deferred'})
  await context.close()
 }
}finally {await browser.close();writeFileSync(out+'/result.json',JSON.stringify({base,checks},null,2))}
console.log(JSON.stringify(checks))
