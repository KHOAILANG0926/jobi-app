import type { Job } from '../types/job'

export type SsrPageSnapshot =
  | { kind: 'search'; query: string; totalJobs: number; resultCount: number; distances: [string, number][]; bandCounts: Record<string, number> }
  | { kind: 'region'; query: string; totalJobs: number; resultCount: number; provinceCounts: [string, number][]; wardPoints: { ward: string; lat: number; lng: number; count: number }[]; workPeriodOptions: string[] }

export type CaptureSsrPage = (visible: Job[], page: SsrPageSnapshot) => void

export interface SsrInitialState {
  jobs: Job[]
  jobsError: boolean
  partial?: boolean
  page?: SsrPageSnapshot
}

// JobCard reads the description for salary/meal labels and the existing photo
// inputs for its image. Keep these intact; omit detail-only fields from lists.
export function listInitialJob(job: Job): Job {
  const { descriptionHtml, requiredDocuments, languageRequirement, businessTrip,
    education, preference, rawEducation, rawPreference, numHires,
    companyFoundedYear, hireCount, occupationEvidence,
    ...card } = job
  return card
}
