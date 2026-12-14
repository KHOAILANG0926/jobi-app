import { existsSync, statSync, readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

// 대표 이미지 목록의 파일 확인(2026-11-27 Lee): 목록에 적힌 파일이 public/images에 실제로 있고, 전송량 상한(Vercel·Supabase 사용량 개선)을 넘지 않는다.
// src 시험은 tsconfig에 node 형식이 없어 파일 시스템을 못 쓰므로 api 시험으로 둔다(photoManifest.test.ts가 나머지 무결성을 본다).
const MAX_BYTES = 300_000
const manifestPath = fileURLToPath(new URL('../data/industry-photos/manifest.json', import.meta.url))
const images = JSON.parse(readFileSync(manifestPath, 'utf8')).images as Array<{ id: string; file: string; stage?: string }>
const oversizedV2: string[] = []
for (const m of images) {
  const path = fileURLToPath(new URL(`../public${m.file}`, import.meta.url))
  if (!existsSync(path)) throw new Error(`${m.id}: missing file ${m.file}`)
  const size = statSync(path).size
  if (size > MAX_BYTES) {
    // 옛 사진·템플릿 그림(stage='v2')은 이미 화면에 쓰이는 파일을 목록에 올린 것이라 이 PR에서 파일을 다시 압축하지 않는다(화면 불변). 새 대조로 전환할 때 stage를 지우므로 그때 이 상한을 통과해야 한다.
    if (m.stage === 'v2') { oversizedV2.push(m.id); continue }
    throw new Error(`${m.id}: ${m.file} is ${size} bytes (> ${MAX_BYTES}) — resize before adding`)
  }
}
console.log(`photo manifest files: ${images.length} files exist; non-v2 within ${MAX_BYTES} bytes (v2 over limit, resize before switching: ${oversizedV2.length})`)
