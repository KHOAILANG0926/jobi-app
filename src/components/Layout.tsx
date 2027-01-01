import { Layout as DesktopLayout } from './LayoutDesktop'
import { Layout as MobileLayout } from './LayoutMobile'
import { useJobs } from '../context/JobsContext'
import SalaryRankWidget from '../lib/SalaryRankWidget'
import { useMobileLayout } from '../lib/useMobileLayout'

export function Layout() {
  return <>{useMobileLayout() ? <MobileLayout /> : <DesktopLayout />}<SalaryRankWidget useJobs={useJobs} /></>
}
