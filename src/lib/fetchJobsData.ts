import type { SupabaseClient } from '@supabase/supabase-js'
import { isPublicJobAllowed } from './jobQualityFilter'
import { filterOpenJobs } from './jobDetailView'
import { fetchCanonicalLocations, rowToJob, type JobsQueryClient } from './jobRows'
import type { Job } from '../types/job'

/** Browser and SSR share paginated public jobs and the complete canonical location set.
 * Source read failures are distinct from an empty public list. */
export interface FetchJobsResult {
  jobs: Job[]
  /** DB 조회 실패(네트워크/쿼리 오류) — true면 jobs는 항상 []. 진짜
   *  "0건"과 반드시 구분해서 써야 한다(0건인데 이 값이 true인 척하거나
   *  그 반대로 취급하면 안 됨). */
  jobsError: boolean
}

export async function fetchJobsData(client: SupabaseClient): Promise<FetchJobsResult> {
  const PAGE_SIZE = 1000
  const rows: Record<string, unknown>[] = []
  let fetchFailed = false
  for (let page = 0; ; page++) {
    const from = page * PAGE_SIZE
    const { data, error } = await client
      .from('local_jobs')
      .select('id,title,company,category,subcategory,occupation_code,occupation_evidence,salary,location,hours,employer_id,application_deadline,urgent,posted_at,lat,lng,active,created_at,image_url,company_domain,source,work_period,job_duration,gender_requirement,age_requirement,age_min,age_max,work_days,education,preference,num_hires,company_verified,company_founded_year,hire_count,labor_contract_pledge,social_insurance_pledge,images,recruitment_regions,shift_type,shuttle_bus,dormitory,meal_provided,immediate_start,recruitment_type,work_schedule,weekend_work,salary_basis,salary_note,employment_type,employment_type_extra,rotating_shifts,benefit_tags,required_documents,salary_period,language_requirement,business_trip,representative_image_id,photo_class')
      .eq('active', true)
      .eq('admin_hidden', false)
      .order('posted_at', { ascending: false })
      .order('id', { ascending: false })
      .range(from, from + PAGE_SIZE - 1)
    if (error) {
      console.error('fetchJobsData: local_jobs query failed', error)
      fetchFailed = true
      break
    }
    const pageRows = data ?? []
    rows.push(...pageRows)
    if (pageRows.length < PAGE_SIZE) break
  }
  const seenIds = new Set<unknown>()
  const dedupedRows = rows.filter((r) => {
    if (seenIds.has(r.id)) return false
    seenIds.add(r.id)
    return true
  })
  rows.length = 0
  rows.push(...dedupedRows)

  // 대표 2026-12-21 공개 응답 전화번호 노출 차단: 전화·Zalo·원문 설명 칸은 공개 조회에서 읽지 않는다(비로그인은 DB가 거부).
  // 설명은 DB 함수가 상세 화면과 같은 판정으로 번호를 지운 글을, 연락처는 있는지 여부만 준다. 연락 버튼의 번호는 상세에서 한 건씩(useJobContact).
  try {
    await mergePublicTexts(client, rows)
  } catch (error) {
    console.error('fetchJobsData: public_job_texts failed', error)
    return { jobs: [], jobsError: true }
  }

  let locationsByJobId: Map<number, NonNullable<Job['workLocations']>>
  try {
    locationsByJobId = await fetchCanonicalLocations(rows.map(r => r.id as number), client as unknown as JobsQueryClient)
  } catch (error) {
    console.error('fetchJobsData: canonical locations query failed', error)
    return { jobs: [], jobsError: true }
  }

  // 마감 지난 공고는 공개 조회(목록·검색·지도·상세·SSR·sitemap)에서 뺀다. 마감 크론(deactivate_expired_jobs)은 하루 한 번이라 그 사이를 이 기준이 메운다.
  const fetched = filterOpenJobs(rows.map((r) => rowToJob(r, locationsByJobId.get(r.id as number))).filter(isPublicJobAllowed))

  return {
    jobsError: fetchFailed,
    jobs: fetchFailed ? [] : fetched,
  }
}

async function mergePublicTexts(client: SupabaseClient, rows: Record<string, unknown>[]): Promise<void> {
  const CHUNK = 1000
  const byId = new Map<unknown, Record<string, unknown>>(rows.map((r) => [r.id, r]))
  for (let i = 0; i < rows.length; i += CHUNK) {
    const ids = rows.slice(i, i + CHUNK).map((r) => r.id as number)
    const { data, error } = await client.rpc('public_job_texts', { p_ids: ids })
    if (error) throw error
    for (const t of (data ?? []) as { id: number; description: string | null; description_html: string | null; has_contact: boolean }[]) {
      const r = byId.get(t.id)
      if (!r) continue
      r.description = t.description ?? ''
      r.description_html = t.description_html
      r.has_contact = t.has_contact === true
    }
  }
}
