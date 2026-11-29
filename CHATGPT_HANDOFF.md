# HANDOFF — 2026-11-29 (Claude) · 이슈 #1225 인기 검색어 실제 집계
## 1. 현재 작업
- 이슈 #1225: 앱 검색 진입 화면의 '인기 검색어'를 업종 이름 대체에서 익명 검색어 집계(최근 7일·최소 5회)로 교체. 집계가 비면 기존 업종 이름 대체 유지.
- (직전, 병합됨) 이슈 #1223 앱 브랜드 상세 화면(#1228) — 앱 전용, DB 변경 없음.
## 2. 변경 내용
- 앱: 새 `src/app/data/searchTermNormalize.ts`(정규화·1차 제외), `popularSearch.ts`(DB 함수 `record_search_term`·`top_search_terms` 호출, 실패는 조용히 무시), 시험 `popularSearch.test.ts`. `SearchScreen.tsx`가 검색 실행 때 기록하고 집계가 있으면 그것을 표시.
- DB 초안: `supabase/pending/20261129000000_search_term_counts.sql`(표 2개 RLS·직접 접근 차단, 쓰기 함수 1회 +1·검색어 일 200·전체 일 20000 상한, 금지어·전화·이메일 형태 제외, 읽기 함수), 시험 `supabase/tests/search_term_counts.{local,_production_check}.sql`·`.pglite.test.mjs`.
## 3. 테스트 결과
- 미실행: 샌드박스 스크립트(`/home/runner/work/_temp/trusted/...`)가 작업 폴더 밖이라 권한 거절 — tsc·test·build와 PGlite 시험(패키지 미설치) 모두 돌리지 못했다. 통과로 보고하지 않는다 — PR 필수 검사 결과가 기준.
## 4. 발견된 문제
- `supabase/migrations/`는 게시 단계가 거절하는 경로라 migration 파일을 못 만들었다. SQL은 `supabase/pending/`에 있고, 사람 세션에서 같은 이름으로 `migrations/`에 옮겨야 DB 변경이 적용된다(그 전에는 앱이 빈 집계로 보고 업종 이름 대체를 보여 준다). 격리 실제 스택 E2E(`supabase/tests/*.mjs`)·`app-smoke` 연결도 못 했다.
## 5. 다음 결정사항
- 대표(Lee) Approve + 사람 세션이 pending SQL을 migrations로 옮기고 PGlite·production_check를 돌릴지 결정(DB 구조 변경이라 Approve 대상). 필수 규칙: CLAUDE.md·.claude/RULES_CORE.md 먼저, 운영 DB 직접 접근 금지, 승인된 화면 틀 변경 금지.
