import assert from 'node:assert/strict'
import { endsWithPermissionAsk, lastAssistantText } from './ask-permission.mjs'

// 막아야 하는 것: 작업 중 허락 구하기(2026-12-06 세션 사례)
for (const t of [
  '질문입니다.\n1. PR을 만들어 검사를 통과시키고 병합까지 진행할까요?',
  '요약\n\n이 PR을 계속 지켜볼까요?',
  '위치 확인이 끝나면 알려드리겠습니다. 이제 PR 검사 결과를 지켜볼까요?',
]) assert.equal(endsWithPermissionAsk(t), true, t)

// 허용: 대표만 정할 수 있는 시점, 질문이 아닌 보고
for (const t of [
  '검사가 모두 통과했습니다. Approve 해 주시겠습니까?',
  '운영 DB 전환 dry-run 결과입니다. 실행할까요?',
  '삭제가 필요하시면 삭제 범위를 정해 주세요. 진행할까요? 규정 변경이라 대표님이 정해 주세요',
  'PR을 Ready로 전환했습니다. 대표 Approve만 남았습니다.',
  '',
]) assert.equal(endsWithPermissionAsk(t), false, t)

// 마지막 응답만 본다(앞쪽 문단의 물음표는 무시)
assert.equal(endsWithPermissionAsk('왜 그랬을까요?\n\n다음 단계를 실행합니다.'), false)

const jsonl = [
  JSON.stringify({ type: 'assistant', message: { role: 'assistant', content: [{ type: 'text', text: '처음' }] } }),
  JSON.stringify({ type: 'user', message: { role: 'user', content: '네' } }),
  JSON.stringify({ type: 'assistant', message: { role: 'assistant', content: [{ type: 'tool_use' }, { type: 'text', text: '진행할까요?' }] } }),
].join('\n')
assert.equal(lastAssistantText(jsonl), '진행할까요?')
console.log('ask-permission: ok')
