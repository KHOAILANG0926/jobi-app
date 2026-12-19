import { useState } from 'react'
import { supabase } from '../lib/supabase'
import './TopcvTest.css'

type Draft = {id:string, title:string, company:string, salary:string, address:string, deadline:string, body:string}
export default function TopcvTest() {
  const [url,setUrl] = useState('https://www.topcv.vn/viec-lam/quan-ly-giam-sat-dich-vu-toa-nha/1742212.html')
  const [rows,setRows] = useState<Draft[]>([])
  const [busy,setBusy] = useState(false)
  const [note,setNote] = useState('Đã điền sẵn một tin. Bạn cũng có thể dán link khác.')
  const today = new Date().toLocaleDateString('sv-SE',{timeZone:'Asia/Ho_Chi_Minh'})
  async function read(link:string) {
    if (busy) return
    setBusy(true)
    setNote('Đang đọc TopCV…')
    try {
      const token = (await supabase.auth.getSession()).data.session?.access_token
      if (!token) throw Error()
      const response = await fetch('/api/admin?action=topcv-preview',{
        method:'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},
        body: JSON.stringify({url:link,seen:rows.map(r=>r.id)})
      })
      const job = await response.json()
      if (!response.ok) {
        setNote(job.error==='busy'?'Vui lòng chờ 4 giây rồi thử lại.':job.error==='empty'?'Không tìm thấy tin mới trên trang đầu.':'Không đọc được tin. Kiểm tra link và quyền truy cập TopCV.')
        return
      }
      const existing = rows.some(r=>r.id===job.id)
      setRows([job,...rows.filter(r=>r.id!==job.id)].slice(0,100))
      setNote((existing?'Đã cập nhật, không tạo bản trùng':'Đã tạo bản nháp')+' · #'+job.id)
    } catch {setNote('Không kết nối được. Kiểm tra phiên đăng nhập quản trị.')}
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
