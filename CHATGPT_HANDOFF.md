# HANDOFF — 2026-11-29 (Claude) · 이슈 #1223 앱 브랜드 상세 화면
## 1. 현재 작업
- 이슈 #1223: `/app`에서 브랜드를 누르면 열리는 브랜드 상세 화면(로고·이름·업종, 그 브랜드의 공개 공고 목록·건수, 공고 → 기존 앱 상세, 0건이면 빈 상태 안내). 앱 전용(`src/app/`), DB 변경 없음.
## 2. 변경 내용
- 새 `src/app/brand/brandDetailModel.ts`(주소 키로 브랜드 찾기 + `jobMatchesBrand`로 공고·건수 계산), `BrandDetailScreen.tsx`(화면, 로고는 `brandImageUrl` 한 곳, 공고는 기존 `AppJobCard`), 시험 `brandDetailModel.test.ts`(가짜 브랜드·공고 픽스처).
- `AppRoot.tsx`에 `/thuong-hieu/:key` 경로, `HomeScreen.tsx` 브랜드 칸이 새 화면으로 이동(「Xem tất cả」는 기존 목록 유지), `app.css`에 브랜드 머리 줄 스타일 4줄.
## 3. 테스트 결과
- 미실행: 이 실행에서는 샌드박스 스크립트(작업 폴더 밖)와 `npx tsc`·`node` 실행 권한이 거절되어 tsc·test·build를 하나도 돌리지 못했다. 통과로 보고하지 않는다 — 게시 단계·PR 필수 검사 결과가 기준.
## 4. 발견된 문제
- `scripts/ops/app-smoke.mjs`(검사 스크립트)에 새 화면 연결과 `supabase/tests` 격리 스택 시험은 게시 단계가 거절하는 경로라 이번에 못 고쳤다. 사람 세션에서 `/app/thuong-hieu/<키>` 검사 추가 필요.
## 5. 다음 결정사항
- 위 app-smoke 연결을 사람 세션(또는 Lee 승인)에서 할지 결정. 필수 규칙: CLAUDE.md·.claude/RULES_CORE.md 먼저, 운영 DB 직접 접근 금지, 승인된 화면 틀 변경 금지.
