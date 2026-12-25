## 2026-12-25 (Claude, 디자인방) — PC 일자리 검색: 깨진 필터 줄
- 요청: 대표 "하단 누르면 오른쪽으로 나와. 왜 저기 구성 왜 저러냐?" → 그림 확인 뒤 "검색 화면 적용".
- 원인: 지역별 페이지용 줄바꿈 금지 규칙(.jm-urgent-filters)을 같이 써서 체크 글자가 세로로 눌리고 선택 칸이 늘어남.
- 변경: PC만 필터 칸을 글자 길이로·모자라면 다음 줄, 폭 1080 → 1280(맨 위 줄과 같게). '20 tin/trang' 한국어·영어 번역(휴대폰도).
- 파일: JobSearchPage.tsx·jobSearch.css(새)·i18n ko/en. 검증: tsc·build·npm test 201/201, 1366·1024·390 화면.

## 2026-12-25 (Claude, 디자인방) — 프로필: 로그인 전 이력서가 사라지지 않게
- 요청: 대표 "로그인 하다가 이력서가 사라지면 어떡해?"·"두 개나 있을 필요가 있나?"·"프로필 화면 적용".
- 변경: 로그인하지 않고 쓴 이력서는 쓰는 대로 이 기기에 저장 / 로그인하면 계정에 저장할지 묻고, 계정에도 이력서가 있으면 고르게 함(고르기 전에는 계정 것을 바꾸지 않음) / 프로필 머리의 로그인·가입·이력서 만들기 단추와 '테스트' 문구 삭제 / 가짜 예시 이름·전화(Nguyễn Văn A)를 미리 채우던 것 삭제(앱도 같이) / '프로필에서 동기화'는 로그인한 사람만, 빈 값으로 덮지 않음.
- 파일: CvBuilder·Profile·Login·Signup·accountMigrationStorage(+시험)·storage·profile.css.
- 검증: tsc·build·npm test 199/199, 실제 브라우저(가짜 응답)에서 저장 안 누르고 로그인 → 남음, 고르기 3가지, 390 폭.
- 고장: 병합 직후 웹 공고 상세가 전부 500(deploy-verify 실패). 가짜 이메일을 지우자 회사 후기 칸이 서버에서 sessionStorage를 읽음 → CompanyReviews 수정, 서버 그리기 시험 api/_ssr-render.test.ts 추가.
- 남음: 로그인한 사람이 저장을 안 누르고 나가면 고친 내용은 사라짐. 앱(src/app) 이력서 화면은 자동 저장 없음.

## 2026-12-25 (Claude, 디자인방) — 계정 화면 세 가지
- 요청: 대표 "기본적으로 다 있어야 될 거는 좀 만들어야"·"만들어. 진행해"·"그 나머지는 수정해".
- 변경: 비밀번호 찾기·재설정을 로그인과 같은 모양으로 / 내 정보에 비밀번호 바꾸기·로그인 방법·계정 삭제 링크 / 로그인 단추로 처음 온 Zalo는 계정을 만들지 않고 가입 화면으로, 처음 온 Google은 종류·약관 동의를 받고 마침(전부터 있던 계정은 바로 로그인).
- 파일: ForgotPassword·ResetPassword·Signup·ZaloCallback·Profile·AccountSecurityCard·AuthContext·accountSecurity·api/zalo-token.js.
- 검증: tsc·build·npm test 198/198·PC 잠금 8/8, 가짜 응답으로 가입 순서 11가지. 실제 Zalo·Google 계정은 운영에서 확인 필요.
- 남음: 비밀번호 찾기 메일을 보내는 메일 연결. Google로 처음 와서 가입을 마치지 않고 나가면 구직자 계정이 남음.

## 2026-12-25 (Claude) — Google Play 등록: 새 주소 앱 파일·Play 입력·앱 서명 지문
- 요청: 대표 "빨리 앱 등록 먼저 빨리 진행하자".
- 변경: 앱·검색용 주소를 viecgantoi.vn으로(#1816), 새 AAB(run 51728740124, versionCode 1)를 비공개 테스트에 임시저장. Play 선언(광고 ID·데이터 보안·로그인 정보·18세 이상)·카테고리·연락처·스토어 소개와 사진 저장. `public/.well-known/assetlinks.json`(새)에 Play 앱 서명 SHA-256 3개(앱에서 주소창이 사라지게).
- 검증: tsc·build(dist에 파일 포함)·AAB 안 주소 확인. 실기기 확인은 테스트 배포 뒤.
- 남은 문제: 콘텐츠 등급(IARC 약관 동의)·판매자 상태·테스터 12명 이메일은 대표 답 대기. Matbao 이름 서버가 12-25 오전 응답하지 않아 두 주소가 잠시 안 열림(복구됨).

## 2026-12-25 (Claude) — PC 메인 지도 위 근무 형태 칸 글자 잘림
- 요청: 대표 "세 번째 칸 폭이 좁아서 끝의 ệc가 잘려 … 칸 너비만 조금 넓히면".
- 변경(PC만): 선택 칸 최대 너비 140 → 170px. 실제로는 세 번째 칸만 넓어짐(베트남어 156px).
- 파일: `src/components/home/nearHome.css`. 검증: 베트남어·한국어·영어 × 1024·1280·1366·1920에서 잘림 없음, 줄 높이 그대로.

## 2026-12-25 사이트 점검 목록 8가지 + 기업 Zalo 가입 + 약관 동의 (Claude, 디자인방)
- 요청: 대표 "최소월급, 최대월급 두개나 있을 필요가 없어"·"고용자나 구직자나 둘 다 잘로 가입이 되도록"·약관 동의 칸·점검 목록 "일단 진행하고".
- 변경: 최대 월급 칸 삭제 / 맨 아래 '전체 N건' = 고른 위치의 건수·목록 / 메뉴 화살표 눌러도 안 닫힘 / 위치 확인 문구 한 번 / 가짜 소셜 링크 삭제 / 없는 주소 안내 화면 / 공고 등록 제목 중복 삭제 / 'Theo poster' 번역 / 한국어 '500만 동 이상' / 가입 화면에서 고른 종류로 Zalo 계정 생성(이미 있는 계정은 그대로) / 약관 동의(필수).
- 파일: DesktopHomeMapExplorer·HomeDesktop·HomeRows·LayoutDesktop·JobDetail·SiteFooter·App·NotFound·AlbamonTemplate·i18nLookup·homeMapFilters·AuthContext·Signup·ZaloCallback·api/zalo-token.js.
- 검증: tsc·build·npm test 196/196·PC 잠금 8/8·메뉴 검사 1366·390, 실제 화면(박닌 55·하이퐁 1건 일치, 동의 없이 가입 막힘). 실제 Zalo 계정으로 가입하는 것은 확인 못 함(운영에서 확인 필요).
- 추가(대표 "구글 가입은 왜 안 해놓냐"·약관은 아래로): Google 단추를 로그인·구직자·기업 가입에 항상 표시(VITE_GOOGLE_LOGIN 삭제), 기업은 방금 만든 Google 계정만 api/google-role.js가 기업으로 정함(시험 api/_google-role.test.ts), 약관 동의를 단추 아래로. 실제 Google 계정 가입은 운영에서 확인 필요.
- 남음: 로그인 화면·머리 줄의 Zalo 단추로 처음 들어온 사람은 구직자로 만들어짐. 한국 사이트 돌아오는 버튼은 korea-site.

## 2026-12-25 (Claude) — 웹 로그인·구직자 가입: Google 단추(열쇠 넣기 전까지 숨김)
- 요청: 대표 "구글 자동 로그인은 만들기로 했잖아", 시안 뒤 "구글 로그인 진행".
- 변경: Zalo 아래 「Google로 계속하기」. 빌드 변수 `VITE_GOOGLE_LOGIN`이 있을 때만 보인다(운영은 열쇠를 넣고 켠다). 처음 들어오면 기존 DB 규칙대로 구직자 계정, 기업 가입에는 없음. 앱 로그인 화면은 그대로.
- 수정 파일: `AuthContext.tsx`(loginWithGoogle)·`Login.tsx`·`Signup.tsx`·`login.css`·`GoogleIcon.tsx`(새)·`src/data/i18n/{ko,en}.ts`.
- 검증: tsc·build·`npm test`, 실제 화면(PC·휴대폰, 변수 있음/없음). 실제 Google 로그인은 열쇠를 넣은 뒤 확인.

## 2026-12-25 (Claude) — 웹 가입 화면: 구직자 Zalo 가입, 흰둥이·파랑둥이
- 요청: 대표 "구직자 가입에 잘로 로그인이 없어 … 저 캐릭터도 바꿔", 기업은 보내 준 서 있는 파랑둥이로, 시안 뒤 "가입 화면 적용".
- 변경: `/dang-ky` 구직자 = Zalo·이메일 단추(로그인과 같은 틀 `login.css`), 기업 = 이메일 칸 바로(지금 Zalo로 들어오면 구직자로 만들어짐). 첫 화면 캐릭터·로고 교체. 휴대폰에서 기업 카드가 화면 밖으로 밀리던 것을 고침. 가입 처리는 그대로, 앱 가입 화면은 변경 없음.
- 수정 파일: `src/pages/Signup.tsx`·`src/pages/login.css`·`src/data/i18n/{ko,en}.ts`·`public/images/mascot-blue.webp`(새).
- 검증: tsc·build·`npm test`, 실제 화면(PC·휴대폰, 구직자·기업, 가입 성공·오류, Zalo로 넘어가기, 가로 넘침 0).

## 2026-12-24 (Claude) — 웹 로그인 화면: 로고·문구·단추 두 개
- 요청: 대표가 다방 로그인 화면을 보내며 "이것도 다시 구성하자", 시안 뒤 "두 단추로 먼저 적용".
- 변경: PC·휴대폰 웹 `/dang-nhap`을 로고 + 문구 + Zalo·이메일 단추로. 이메일 칸은 단추를 누르면 열린다(Zalo를 못 쓰는 빌드는 바로 열림). 오류 문구는 로그인 단추 바로 위. 로그인 처리·돌아갈 주소는 그대로. 앱 로그인·회원가입은 그대로. 휴대폰 번호 로그인은 기능이 없어 넣지 않음.
- 수정 파일: `src/pages/Login.tsx`·`src/pages/login.css`(새)·`src/data/i18n/{ko,en}.ts`, 이 화면으로 로그인하는 운영 검사 4개가 같이 쓰는 `scripts/ops/web-login.mjs`(새)·`desktop-header-production-check.mjs` 문구.
- 검증: tsc·build·`npm test` 196/196, 실제 화면(PC·휴대폰, Zalo 있음/없음, 로그인 성공·실패, 가로 넘침 0).

## 2026-12-24 — PC 메인 「꼭 봐야 할 공고」 4칸씩 최대 10줄 (Claude)
- 요청: 대표 "꼭 봐야 할 공고 밑에 4줄만 있으니까 너무 허전하잖아. 한 10줄까진 만들자."
- 변경(PC만): 가로로 넘기던 8건 → 4칸씩 아래로 최대 40건. 다른 회사 먼저, 모자라면 같은 회사의 다른 공고. 위 칸(주요 일자리·주목할 기업)과 지도 옆 첫 목록의 공고는 되풀이하지 않고, 공고가 모자라면 꽉 찬 줄까지만(공개 53건 기준 8줄 32건, 늘면 자동으로 10줄).
- 10줄 아래 흰둥이 띠 「전체 N건 보기 →」(대표 시안 A·B 중 "B 흰둥이 띠로") → 전체 공고 화면(`/viec-lam/tim-kiem`, 쪽 넘김 20·50·100건). 숫자는 그 화면의 총 건수와 같음.
- 파일: `premiumJobs.ts`·`HomeRows.tsx`·`HomeDesktop.tsx`·`nearHome.css`, 시험 `premiumJobs.test.ts`·`test-mobile-home.mjs`·`test-desktop-baseline.mjs`. 카드 모양·주요 일자리·모바일은 그대로.

## 2026-12-20 — 관리자 중복 의심·처리 필요 화면 미번역 정리 (Claude)
- 요청: 대표 캡처(중복 의심 버튼 3개·상태 배지·사유 혼용) + 같은 화면 미번역·혼용 전수 점검.
- 변경: `src/data/i18n/ko.ts`·`en.ts` 누락 키 44개 추가(중복 의심 버튼·배지·사유 4종·처리 결과 4종, 저장된 선택 목록, 처리 필요 화면 구역·상태), 안 쓰는 옛 키 4개 삭제 · `AdminLinePicks.tsx` 사유 글자와 덧붙임(':코드')을 따로 그림, 공고 제목·원문 줄 translate="no" · `AdminJobs.tsx` 제목·회사 translate="no".
- 검증: tsc·build 통과, i18nLookup 시험 통과, 두 파일 문구 사전 대조 스크립트 누락 0(따옴표 안 조각 1건 제외).
- 추가 전수 대조: 혼용된 사유·관리자 판정 문구를 베트남어 원문으로 정리하고, 펼쳐보기 패널의 제목·회사·OCR·상세요강에 `translate="no"`를 보강. R7 상태 문구·저장 선택 꼬리표 사전 키 추가. 실제 브라우저 확인은 관리자 페이지 로그인 세션 부재로 미완료.
