import { useState } from 'react'
import './SeasonMascot.css'

/* PC 메인 오른쪽 아래 계절 장식(대표 2026-12-23 요청) — 데모: 설날(Tết) 모습만.
   클릭을 막지 않고(닫기 단추만 눌림), 옆 여백이 좁은 창에서는 숨긴다. */
const CLOSED = 'vgb:season-mascot-closed'
const closedNow = () => { try { return sessionStorage.getItem(CLOSED) === '1' } catch { return false } }

function Blossom({ x, y, s = 1, r = 0 }: { x: number; y: number; s?: number; r?: number }) {
  return (
    <g transform={`translate(${x} ${y}) rotate(${r}) scale(${s})`}>
      {[0, 72, 144, 216, 288].map(a => <ellipse key={a} cx="0" cy="-30" rx="23" ry="28" fill="url(#smPetal)" transform={`rotate(${a})`} />)}
      <circle r="13" fill="#e11d62" />
      {[0, 60, 120, 180, 240, 300].map(a => <circle key={a} cx="0" cy="-18" r="4.5" fill="#fde047" transform={`rotate(${a})`} />)}
    </g>
  )
}

export default function SeasonMascot() {
  const [closed, setClosed] = useState(closedNow)
  if (closed) return null
  return (
    <aside className="season-mascot">
      <button type="button" className="season-mascot__close" aria-label="Ẩn hình trang trí"
        onClick={() => { try { sessionStorage.setItem(CLOSED, '1') } catch { /* 저장 불가 창 */ } setClosed(true) }}>×</button>
      <div className="season-mascot__art" aria-hidden>
        <img src="/images/mascot-turtle-mint.webp" alt="" width={1310} height={1190} />
        <svg viewBox="0 0 1310 1190">
          <defs>
            <radialGradient id="smPetal" cx="50%" cy="85%" r="90%"><stop offset="0%" stopColor="#f472a8" /><stop offset="100%" stopColor="#ffd3e4" /></radialGradient>
            <linearGradient id="smEnvelope" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stopColor="#f43f3f" /><stop offset="100%" stopColor="#b91c1c" /></linearGradient>
          </defs>
          {/* 복숭아꽃 가지 */}
          <g fill="none" stroke="#7c4a2d" strokeLinecap="round">
            <path d="M210 1180 C190 960 250 800 170 600 C130 490 160 380 110 250" strokeWidth="24" />
            <path d="M205 760 C260 690 250 620 285 545" strokeWidth="14" />
            <path d="M205 900 C130 840 110 780 60 730" strokeWidth="14" />
            <path d="M145 470 C200 400 200 330 240 270" strokeWidth="12" />
          </g>
          <Blossom x={110} y={240} s={1.35} /><Blossom x={245} y={262} s={1.1} r={30} /><Blossom x={150} y={420} s={1.15} r={12} />
          <Blossom x={282} y={530} s={1.05} r={50} /><Blossom x={165} y={610} s={1.35} r={24} /><Blossom x={58} y={722} s={1.15} r={8} />
          <Blossom x={222} y={775} s={1.05} r={40} /><Blossom x={120} y={870} s={1} r={16} /><Blossom x={215} y={985} s={1.3} r={34} />
          {[[55, 330], [265, 400], [95, 540], [285, 690]].map(([x, y]) => <circle key={x} cx={x} cy={y} r="15" fill="#ec4899" />)}
          {/* 모자 위 꽃 */}
          <Blossom x={455} y={250} s={1.25} r={20} /><Blossom x={530} y={205} s={0.85} r={50} />
          {/* 세뱃돈 봉투(lì xì) */}
          <g transform="translate(1085 430) rotate(16)">
            <rect x="-85" y="-125" width="170" height="250" rx="16" fill="url(#smEnvelope)" />
            <path d="M-85 -109 a16 16 0 0 1 16 -16 h138 a16 16 0 0 1 16 16 L0 -40 Z" fill="#dc2626" stroke="#fbbf24" strokeWidth="6" strokeLinejoin="round" />
            <circle cy="28" r="48" fill="#fbbf24" /><circle cy="28" r="38" fill="none" stroke="#b45309" strokeWidth="4" />
            <text y="47" textAnchor="middle" fontSize="54" fontWeight="800" fill="#b91c1c">Tết</text>
          </g>
          {/* 떨어진 꽃잎 */}
          {[[420, 1165, 20], [640, 1150, -30], [1120, 1140, 40], [1220, 1000, 10], [1190, 700, 60]].map(([x, y, a]) => <ellipse key={x} cx={x} cy={y} rx="24" ry="13" fill="#fbb6d0" transform={`rotate(${a} ${x} ${y})`} />)}
        </svg>
      </div>
      <p className="season-mascot__sign">Chúc mừng năm mới</p>
    </aside>
  )
}
