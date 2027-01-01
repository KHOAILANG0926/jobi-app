import { renderToString } from 'react-dom/server'
import { StaticRouter, Routes, Route, Navigate } from 'react-router-dom'
import { Layout } from './components/Layout'
import { AuthProvider } from './context/AuthContext'
import { LangProvider } from './lib/i18n'
import { JobsProvider, type ServerView } from './context/JobsContext'
import { BrandsProvider } from './context/BrandsContext'
import { NotificationProvider } from './context/NotificationContext'
import { JobDetail } from './pages/JobDetail'
import UrgentJobsPage from './pages/jobsMenu/UrgentJobsPage'
import { RedirectKeepSearch } from './components/RedirectKeepSearch'
import { JobSearchPage } from './pages/JobSearchPage'
import { fetchJobsData } from './lib/fetchJobsData'
import { fetchWithRetry } from './lib/jobsRefresh'
import { supabaseServer } from './lib/supabaseServer'
import {
  computeSitemapEligiblePages,
  isRepresentativeCandidate,
  normalizeSearchQuery,
  buildRepresentativePageCopy,
} from './lib/representativeSearchPages'
import { filterAndSortJobs, parseJobSearchParamsFromQueryString } from './lib/jobSearch'
import { stripSourceTags, toPublicJobs } from './lib/sourceTag'
import { withoutPhonesText } from './lib/publicText'
import type { Job } from './types/job'

/** api/ssr.js(순수 컴파일된 JS, Vercel Node 런타임에서 TS 소스를 직접
 *  import 안 함)가 쓰는 단 하나의 진입점 — 데이터 fetch부터 렌더까지 이
 *  파일(빌드되면 dist/server/entry-server.js) 안에서 전부 끝낸다. */
export async function loadJobsForSSR(): Promise<{ jobs: Job[]; jobsError: boolean }> {
  // DB 제한 시간에 한 번 걸려도 바로 503을 내지 않고 한 번 더 받는다(2027-01-01 sb-9266). 브라우저와 같은 함수, 방문자가 기다리므로 1번만.
  return fetchWithRetry(() => fetchJobsData(supabaseServer), [1_000])
}

// api/ssr.js·api/sitemap.xml.js가 TS 소스를 직접 못 읽으므로 재수출.
export { NO_COMPANY } from './lib/industrialPark'
export { isRepresentativeCandidate, normalizeSearchQuery, buildRepresentativePageCopy, stripSourceTags, toPublicJobs }

/** SSR 검색 요약·JSON-LD 설명용 공개 글: 출처 표시를 빼고 전화번호를 지운다(대표 2026-12-08 비노출, 판정은 상세 화면과 같은 jobDetailSections). */
export function publicDescriptionText(raw: string | null | undefined): string {
  return withoutPhonesText(stripSourceTags(raw ?? ''))
}

// sitemap.xml.js가 대표 후보 중 지금 실제로 sitemap에 올릴 만큼(기준
// 이상) 공고가 있는 것만 뽑는다 — countSearchResults(아래)를 그대로
// 넘겨써서 "화면에 보이는 결과 수"와 완전히 같은 기준으로 판정한다.
export function computeSitemapPages(jobs: Job[]) {
  return computeSitemapEligiblePages(jobs, countSearchResults)
}

/** api/ssr.js가 /viec-lam/tim-kiem 요청의 빈 결과 여부·대표 페이지 판정에
 *  쓴다 — JobSearchPage.tsx가 실제로 렌더에 쓰는 것과 완전히 같은
 *  필터 함수라 "화면에 보이는 결과"와 "색인 판정에 쓰는 개수"가
 *  어긋나지 않는다(개인화 정렬(recommended)의 preferredCategories는
 *  빈 Map — 익명 크롤러 기준 개수 판정이라 로그인 개인화는 무관). */
export function countSearchResults(jobs: Job[], search: string): number {
  return filterAndSortJobs(jobs, parseJobSearchParamsFromQueryString(search), new Map()).length
}

/** api/ssr.js가 다루는 세 라우트(공고 상세/급구 목록/공개 검색)만
 *  직접(비-lazy) import해서 구성한다 — App.tsx의 전체 라우트 트리는 전부
 *  React.lazy()라 renderToString과 같이 못 쓴다(lazy는 프로미스를 던지는데
 *  renderToString은 그걸 기다려주지 않음). 이 파일은 App.tsx의 Routes 중
 *  이 세 개만 그대로 복제한 것이라, App.tsx에 이 라우트들의 path/element가
 *  바뀌면 여기도 같이 바꿔야 한다. */
export function render(url: string, jobs: Job[], jobsError: boolean, captureView?: (view: ServerView) => void): string {
  return renderToString(
    <StaticRouter location={url}>
      <LangProvider>
      <AuthProvider>
        <JobsProvider initialJobs={jobs} initialJobsError={jobsError} captureView={captureView}>
          <BrandsProvider>
            <NotificationProvider>
              <Routes>
                <Route element={<Layout />}>
                  <Route path="/viec-lam/tim-kiem" element={<JobSearchPage />} />
                  <Route path="/viec-lam/khu-vuc" element={<UrgentJobsPage />} />
                  <Route path="/viec-lam/tuyen-gap" element={<RedirectKeepSearch to="/viec-lam/khu-vuc" />} />
                  <Route path="/viec-lam/:id" element={<JobDetail />} />
                  <Route path="*" element={<Navigate to="/" replace />} />
                </Route>
              </Routes>
            </NotificationProvider>
          </BrandsProvider>
        </JobsProvider>
      </AuthProvider>
      </LangProvider>
    </StaticRouter>,
  )
}

/** 목록 카드가 쓰지 않는 칸을 뺀 공고(곧 브라우저가 받는 전체 목록으로 바뀐다). */
function cardJob(job: Job): Job {
  const { workLocations: _w, occupationEvidence: _o, descriptionHtml: _h, preference: _p, rawPreference: _rp, rawSalary: _rs, rawLocation: _rl, rawEducation: _re, requiredDocuments: _d, benefitTags: _b, ...card } = job
  return card
}

/** 화면 HTML과, 브라우저가 그 화면을 이어받는 데 필요한 값만 담은 상태. 전체 공고 목록은 싣지 않는다 —
 *  공고가 늘면 HTML이 같이 커져 구글 2MB·Vercel 4.5MB 한도를 넘는다(대표 2026-12-30). */
export function renderPage(url: string, jobs: Job[], jobsError: boolean): { html: string; state: { view?: ServerView } } {
  let view: ServerView | undefined
  const html = render(url, jobs, jobsError, (v) => { view = v })
  const data = view?.data as { visible?: Job[] } | undefined
  if (view && data?.visible) view = { ...view, data: { ...data, visible: data.visible.map(cardJob) } }
  return { html, state: { view } }
}
