import { useState, useRef, useEffect } from 'react'
import { supabase } from '../lib/supabase'
import './TopcvTest.css'

type Draft = {id:string, title:string, company:string, salary:string, address:string, deadline:string, body:string}
export default function TopcvTest() {
  const [url,setUrl] = useState('https://www.topcv.vn/viec-lam-tot-nhat')
  const [rows,setRows] = useState<Draft[]>([])
  const [busy,setBusy] = useState(false)
  const [note,setNote] = useState('Đọc tối đa 20 tin mỗi lượt. Chọn Đọc tin để tiếp tục.')
  const today = new Date().toLocaleDateString('sv-SE',{timeZone:'Asia/Ho_Chi_Minh'})
  const stop = useRef(false)
  const batch = useRef({source:'',next:'',jobs:[] as [string,string][],page:0})
  useEffect(()=>()=>{stop.current=true},[])
  async function read(link:string) {
    if (busy) return
    setBusy(true)
    stop.current=false
    setNote('Đang đọc TopCV…')
    const seen=new Set(rows.map(r=>r.id))
    async function request(url:string) {
      const token=(await supabase.auth.getSession()).data.session?.access_token
      if (!token) throw Error('Hãy đăng nhập lại.')
      const response=await fetch('/api/admin?action=topcv-preview',{
        method:'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},
        body:JSON.stringify({url,seen:[...seen].slice(-100)})
      })
      const data=await response.json()
      if (!response.ok) throw Error(data.error==='busy'?'Chờ 4 giây rồi thử lại.':'Không đọc được dữ liệu TopCV. Kiểm tra link hoặc thử lại sau.')
      return data
    }
    function save(job:Draft) {
      seen.add(job.id)
      setRows(prev=>[job,...prev.filter(r=>r.id!==job.id)])
    }
    try {
      const state=batch.current
      if (!link || state.source!==link || (!state.jobs.length&&!state.next)) {
        const data=await request(link)
        if (!data.jobs) {
          setNote((seen.has(data.id)?'Đã cập nhật':'Đã tạo bản nháp')+' · #'+data.id)
          save(data)
          return
        }
        Object.assign(state,data,{source:link})
      }
      let count=0
      while (!stop.current && count<20 && (state.jobs.length||state.next)) {
        const item=state.jobs[0]
        if (item && seen.has(item[0])) {state.jobs.shift();continue}
        setNote('Trang '+state.page+' · Đã nhập '+count+(item?' · Đang đọc #'+item[0]:' · Đang chuyển trang'))
        await new Promise(resolve=>setTimeout(resolve,4200))
        if (stop.current) break
        if (!item) {Object.assign(state,await request(state.next));continue}
        save(await request(item[1]))
        state.jobs.shift()
        count++
      }
      setNote('Đã nhập '+count+' · '+(state.jobs.length||state.next?'Chọn Đọc tin để tiếp tục':'Đã hết danh sách'))
    } catch(e) {setNote(e instanceof Error?e.message:'Đã dừng. Hãy thử lại.')}
    finally {setBusy(false)}
  }
  return <main className="tcv-lab">
    <strong>VIỆC GẦN BẠN　 /　 THỬ NGHIỆM</strong>
    <h1>Nhập tin từ TopCV</h1>
    <p>Chỉ quản trị viên xem được. Bản nháp mất khi tải lại trang. Không đăng lên website.</p>
    <form onSubmit={e=>{e.preventDefault();if(url.trim()) void read(url.trim())}}>
      <input aria-label="Link TopCV" placeholder="Dán link TopCV" value={url} onChange={e=>setUrl(e.target.value)}/>
      <button disabled={busy||!url.trim()}>Đọc tin</button>
      <button disabled={busy} type="button" onClick={()=>read('')}>Tìm tin mới</button>
      {busy&&<button type="button" onClick={()=>{stop.current=true}}>Dừng</button>}
      <output>{note}</output>
    </form>
    <h2>Bản nháp ({rows.length})</h2>
    {rows.map(r=><article key={r.id}>
      <strong>#{r.id} · {r.deadline && r.deadline<today?'Đã hết hạn':'Chờ xác minh liên hệ'} · Hạn {r.deadline||'chưa rõ'}</strong>
      <h2>{r.title}</h2><p>{r.company}</p>
      <b>{r.salary.trim()||'Chưa rõ lương'}</b><p>{r.address}</p>
      <details><summary>Nội dung công việc</summary><p style={{whiteSpace:'pre-wrap'}}>{r.body}</p></details>
    </article>)}
  </main>
}
