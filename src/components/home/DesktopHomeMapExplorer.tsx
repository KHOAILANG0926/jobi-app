import SalaryTicket from './SalaryTicket'
import type { Job, JobCategory } from '../../types/job'
import { planJobDirections } from '../../lib/directionsPlan'
import { getUserLocation, onUserLocation } from '../../lib/userLocation'
import { fitWithNearest } from '../../lib/fitPins'
// 메인 중간 영역 — "내 주변 일자리 지도 + 선택한 공고 패널" (2026-10-01).
// 왼쪽: 탐색 조건(위치·반경 / 급여 / 업종 / Thêm điều kiện) + 지도, 오른쪽: 선택 공고 1차 판단 패널.
// 지도·거리에는 확인된 근무지만 쓴다(homeMapFilters.verifiedJobPoints). 데이터 필드가 아직 없는
// 조건은 비활성으로만 보여주고 가짜 판정을 하지 않는다.
import { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react'
import { NavLink } from 'react-router-dom'
import { BadgeCheck, Briefcase, CalendarDays, Clock, Info, List, LocateFixed, Map as MapIcon, MapPin, Maximize, Search, Wallet, X } from 'lucide-react'
import { useJobs } from '../../context/JobsContext'
import { CATEGORY_SHORT } from '../../data/categories'
import { REGION_MACRO_TABS } from '../../data/jobRegions'
import { calcDistanceKm, findRegionCenter } from '../../lib/jobCoords'
import JobCard from '../JobCard'
import { conditionBadges } from '../../lib/jobConditions'
import {
  DEFAULT_FILTERS, RADIUS_MAX_KM, RADIUS_MIN_KM,
  formatSalaryOption, monthlySalaryAmount, verifiedJobPoints,
  type HomeMapFilterState, type MapJobPoint,
} from '../../lib/homeMapFilters'
import { formatSearchRadius, normalizeSearchRadius } from '../../lib/homeMapSearch'
import type { HomeMapMode, NearbyState } from './map/HomeMapTypes'
import NearbyLifePanel from './NearbyLifePanel'
import SearchRadiusInput from './SearchRadiusInput'
import PlaceDetailPanel from './PlaceDetailPanel'
import { chainWheelToPage } from './pageScrollChain'
import MobileDetailSheet from './MobileDetailSheet'
import { jobsNearPlace, type PickedPlace } from '../../lib/mapPlace'
import { DEFAULT_VIEWPORT, VIEWPORT_KEY, readViewport, mapSearch, selectedMapEntry, LOCATION_LABELS, validPoint, type RepresentativePoints, type MapBounds } from '../../lib/mapR1'
import type { HomeMapViewport } from './map/HomeMapTypes'
import { loadOrigin, saveOrigin, type MapOrigin } from '../../lib/mapOrigin'
import { observeInViewOnce } from '../../lib/inViewOnce'
import SalaryText from '../SalaryText'
import { T, useT } from '../../lib/i18n'

const HomeMapCanvas = lazy(() => import('./DesktopHomeMapCanvas'))
/** 'Ngành nghề'에 처음부터 보이는 그룹 수(공고 많은 순). 나머지는 'Xem thêm'. */

const DEFAULT_REGION = 'Hà Nội'
/** index.css의 .hme 모바일 레이아웃 기준과 같은 값. */
const MOBILE_LAYOUT_QUERY = '(max-width: 760px)'

type Origin = MapOrigin

function regionOrigin(label: string): Origin | null {
  const point = findRegionCenter(label)
  return point ? { kind: 'region', label, point } : null
}

export interface MapSummaryResult {
  jobs: Job[]
  categories: JobCategory[]
  selectionVersion: number
}

export default function HomeMapExplorer({ onResultsChange, clearCategoryRequest = 0 }: {
  onResultsChange?: (result: MapSummaryResult) => void
  clearCategoryRequest?: number
} = {}) {
  const { jobs, mapAcceptanceJobs, loading, jobsError } = useJobs()
  const tr = useT()
  const mapJobs = useMemo(() => [...jobs, ...mapAcceptanceJobs], [jobs, mapAcceptanceJobs])
  // 한 번 정한 위치는 다음 방문 때 그대로(대표 2026-12-21). 없으면 기본 Hà Nội(Hoàn Kiếm 좌표).
  const [savedOrigin] = useState<Origin | null>(() => loadOrigin())
  const [origin, setOrigin] = useState<Origin>(() => savedOrigin ?? regionOrigin(DEFAULT_REGION) ?? { kind: 'region', label: 'Hà Nội', point: { lat: 21.0285, lng: 105.8542 } })
  const originSaveReady = useRef(false)
  useEffect(() => { if (!originSaveReady.current) { originSaveReady.current = true; return } saveOrigin(origin) }, [origin])
  const [initialViewport, setInitialViewport] = useState<HomeMapViewport>(DEFAULT_VIEWPORT)
  const [viewportReady, setViewportReady] = useState(false)
  const [bounds, setBounds] = useState<MapBounds | null>(null)
  const [cameraRequest, setCameraRequest] = useState<HomeMapViewport | undefined>()
  const [radiusActive, setRadiusActive] = useState(() => savedOrigin?.kind === 'user' || savedOrigin?.kind === 'chosen')
  const [pickingOrigin, setPickingOrigin] = useState(false)
  const representatives = useMemo<RepresentativePoints>(() => ({}), [])
  useEffect(() => {
    try { setInitialViewport(readViewport(localStorage.getItem(VIEWPORT_KEY)) ?? DEFAULT_VIEWPORT) } catch { /* storage disabled */ }
    setViewportReady(true)
  }, [])
  // Public job coordinates only. Never send camera/GPS/selected origin to our server.
  const onViewportChange = (v: HomeMapViewport) => {
    setBounds(v.bounds ?? null)
    try { if (validPoint(v.center)) localStorage.setItem(VIEWPORT_KEY, JSON.stringify({ center: v.center, zoom: v.zoom })) } catch { /* optional persistence */ }
  }
  const [filters, setFilters] = useState<HomeMapFilterState>(DEFAULT_FILTERS)
  const [selectionVersion] = useState(0)
  useEffect(() => {
    if (clearCategoryRequest > 0) setFilters(f => ({ ...f, categories: [] }))
  }, [clearCategoryRequest])
  const [selectedPoint, setSelectedPoint] = useState<MapJobPoint | null>(null)
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [geoState, setGeoState] = useState<'idle' | 'loading' | 'denied' | 'unsupported'>('idle')
  const [recenterRequest, setRecenterRequest] = useState(0)
  const [nearbyState, setNearbyState] = useState<NearbyState>({ status: 'idle' })
  const [pickedPlace, setPickedPlace] = useState<PickedPlace | null>(null)
  const [placeZoomRequest, setPlaceZoomRequest] = useState(0)
  const [mapMode, setMapMode] = useState<HomeMapMode>('street')
  const [sortBy, setSortBy] = useState<'distance' | 'salary'>('distance')
  const [bigMap, setBigMap] = useState(false)
  const locationRequest = useRef(0)
  // 지도는 화면 근처에 처음 보일 때만 불러온다(그 전엔 타일 요청 0). 한 번 불러오면 유지.
  const mapBoxRef = useRef<HTMLDivElement>(null)
  const [mapInView, setMapInView] = useState(false)
  useEffect(() => {
    const el = mapBoxRef.current
    if (!el || mapInView) return
    return observeInViewOnce(el, () => setMapInView(true))
  }, [mapInView])
  useEffect(() => () => { locationRequest.current += 1 }, [])
  // 모바일 레이아웃(index.css의 .hme 760px 기준)에서만 상세를 하단 sheet로 띄운다. SSR·데스크톱은 false.
  const [isMobileLayout, setIsMobileLayout] = useState(false)
  useEffect(() => {
    const query = window.matchMedia(MOBILE_LAYOUT_QUERY)
    const update = () => setIsMobileLayout(query.matches)
    update()
    query.addEventListener('change', update)
    return () => query.removeEventListener('change', update)
  }, [])
  const controlsRef = useRef<HTMLDivElement>(null)
  const panelRef = useRef<HTMLElement>(null)
  // 필터·패널 스크롤이 끝에 닿으면 같은 휠 동작을 페이지 스크롤로 잇는다(pageScrollChain.ts).
  useEffect(() => {
    const cleanups = [controlsRef.current, panelRef.current].filter((el): el is HTMLElement => !!el).map(chainWheelToPage)
    return () => cleanups.forEach((cleanup) => cleanup())
  }, [])

  const searchOrigin = radiusActive ? origin.point : null
  const result = useMemo(() => mapSearch(mapJobs, filters, searchOrigin, radiusActive ? filters.radiusKm : null, bounds, representatives), [mapJobs, filters, origin, radiusActive, bounds, representatives])
  const nearby = result.entries
  const selected = selectedMapEntry(nearby.find(n => n.job.id === selectedId) ?? null, selectedPoint, searchOrigin)
  const listEntries = result.visibleEntries
  useEffect(() => {
    onResultsChange?.({ jobs: result.visibleEntries.map(e => e.job), categories: filters.categories, selectionVersion })
  }, [result.visibleEntries, filters.categories, selectionVersion, onResultsChange])
  const directions = selected ? planJobDirections(selected.job) : null
  // Google 길찾기 주소 하나만(확인 좌표 → 공단 입구 → 주소·회사+지역 글자 순, planJobDirections가 정함). 위치 정보가 전혀 없으면 버튼 없음.
  const directionsHref = !directions ? null
    : directions.tier === 'approved' || directions.tier === 'address' ? directions.links[0]?.href ?? null
      : directions.tier === 'gate' ? directions.link.href : null

  // 필터·위치 변경으로 선택 공고가 결과에서 빠지면 선택을 해제한다.
  useEffect(() => {
    if (selectedId && !nearby.some((n) => n.job.id === selectedId)) setSelectedId(null)
  }, [nearby, selectedId])

  // 클릭한 건물/시설 주변 공고: 필터와 무관하게 확인된 근무지 좌표가 있는 모든 공고 기준.
  const verifiedJobs = useMemo(() => mapJobs.map((job) => ({ job, points: verifiedJobPoints(job) })).filter((j) => j.points.length > 0), [mapJobs])
  const placeJobs = useMemo(() => (pickedPlace ? jobsNearPlace(pickedPlace, verifiedJobs) : []), [pickedPlace, verifiedJobs])
  const selectableIds = useMemo(() => new Set(nearby.map((n) => n.job.id)), [nearby])
  const selectJob = (id: string, point?: MapJobPoint) => { setPickedPlace(null); setSelectedId(id); setSelectedPoint(point ?? null) }

  const markers = result.markers
  // 내 위치를 켜면 내 위치와 가까운 공고 핀이 함께 보이게 지도를 맞춘다(2026-10-21 Lee "메인 화면에 핀이 없어").
  const markersRef = useRef(markers)
  markersRef.current = markers
  const userPointKey = origin.kind === 'user' ? `${origin.point.lat},${origin.point.lng}` : null
  // 핀이 위치보다 늦게 도착할 수 있다(이미 허용한 기기는 접속하자마자 위치를 받음, 2026-10-21 Lee "핀이 아예 없어").
  // 그래서 위치가 바뀔 때와, 그 위치에서 핀이 처음 생길 때 한 번 더 맞춘다(같은 위치에서 핀까지 맞춘 뒤에는 다시 움직이지 않음).
  const fittedWithPins = useRef<string | null>(null)
  const hasPins = markers.length > 0
  useEffect(() => {
    if (!userPointKey || origin.kind !== 'user') return
    if (fittedWithPins.current === userPointKey) return
    // 지도가 위치로 먼저 이동한 뒤에 맞추도록 다음 틱에 요청한다
    const t = setTimeout(() => {
      setCameraRequest(fitWithNearest(origin.point, markersRef.current))
      if (hasPins) fittedWithPins.current = userPointKey
    }, 0)
    return () => clearTimeout(t)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [userPointKey, hasPins])

  // 첫 방문 위치 허용(LocationPrompt)으로 받은 위치를 바로 지도 출발점으로 쓴다(2026-10-20 Lee).
  useEffect(() => {
    const apply = (p: { lat: number; lng: number; accuracy: number }) => {
      if (!validPoint({ lat: p.lat, lng: p.lng })) return
      setRadiusActive(true)
      setOrigin({ kind: 'user', point: { lat: p.lat, lng: p.lng }, accuracyMeters: p.accuracy })
      // 지도 이동은 아래 '내 위치 + 가까운 핀' 맞춤이 한다(2026-10-21)
    }
    const now = getUserLocation()
    if (now) apply(now)
    return onUserLocation(apply)
  }, [])

  const useCurrentLocation = () => {
    setPickingOrigin(false)
    if (typeof navigator === 'undefined' || !navigator.geolocation) { setGeoState('unsupported'); return }
    setGeoState('loading')
    const request = ++locationRequest.current
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        if (request !== locationRequest.current) return
        if (!validPoint({ lat: pos.coords.latitude, lng: pos.coords.longitude })) { setGeoState('denied'); return }
        setRadiusActive(true)
        setOrigin({ kind: 'user', point: { lat: pos.coords.latitude, lng: pos.coords.longitude }, accuracyMeters: pos.coords.accuracy })
        // 지도 이동은 아래 '내 위치 + 가까운 핀' 맞춤이 한다(2026-10-21)
        setGeoState('idle')
      },
      () => { if (request === locationRequest.current) { setGeoState('denied') } },
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 },
    )
  }

  const chooseRegion = (label: string) => {
    const next = regionOrigin(label)
    if (next) { locationRequest.current += 1; setRadiusActive(false); setPickingOrigin(false); setOrigin(next); setCameraRequest({center: next.point, zoom: 10}); setGeoState('idle') }
  }

  const update = (patch: Partial<HomeMapFilterState>) => setFilters((f) => ({ ...f, ...patch }))
  // 반경을 고르면 거리 검색을 켠다(기준: 고른 지역 중심, Gần tôi를 눌렀으면 내 위치).
  const setRadius = (radiusKm: number) => { update({ radiusKm }); setRadiusActive(true) }

  const originLabel = origin.kind === 'user' ? 'Vị trí hiện tại của bạn' : origin.kind === 'chosen' ? 'Điểm đã chọn' : origin.label
  const emptyReason = loading ? 'Đang tải việc làm…' : jobsError ? 'Chưa tải được đầy đủ việc làm. Vui lòng thử lại sau.' : 'Chưa có việc làm phù hợp với điều kiện đã chọn.'
  const clearRadius = () => { locationRequest.current += 1; setRadiusActive(false); setPickingOrigin(false); setGeoState('idle') }
  const pickOrigin = (point: MapJobPoint) => {
    if (!pickingOrigin || !validPoint(point)) return
    locationRequest.current += 1
    setOrigin({kind:'chosen', point}); setRadiusActive(true); setPickingOrigin(false); setPickedPlace(null); setRecenterRequest(v => v + 1)
  }

  // 선택 상세(장소·건물 또는 공고). 데스크톱은 오른쪽 패널, 모바일(≤760px)은 하단 sheet(MobileDetailSheet).
  const detail = pickedPlace ? (
    <PlaceDetailPanel
      place={pickedPlace}
      origin={radiusActive ? { label: originLabel, point: origin.point } : null}
      selectedJob={selected?.point?.kind === 'exact' ? { title: selected.job.title, point: selected.point } : null}
      jobs={placeJobs}
      selectableIds={selectableIds}
      mapMode={mapMode}
      onMapModeChange={setMapMode}
      onSelectJob={selectJob}
      onRequestZoom={() => setPlaceZoomRequest((v) => v + 1)}
      onClose={() => setPickedPlace(null)}
    />
  ) : selected ? (
    <div className="hme-job">
      <button type="button" className="hme-job__close" aria-label="Bỏ chọn tin" onClick={() => setSelectedId(null)}><X size={18} /></button>
      <div className="hme-job__company">{selected.job.company}</div>
      <h3 className="hme-job__title">{selected.job.title}</h3>
      <div className="hme-job__chips">
        <span className="hme-tag">{selected.point ? LOCATION_LABELS[selected.point.kind] : 'Đang xác minh vị trí'}</span>
        {selected.job.salary && <span className="hme-tag hme-tag--salary"><SalaryText job={selected.job} /></span>}
        {selected.job.urgent && <span className="hme-tag hme-tag--urgent"><T>Tuyển gấp</T></span>}
        <span className="hme-tag"><T>{CATEGORY_SHORT[selected.job.category]}</T></span>
        {conditionBadges(selected.job).map((b) => (
          <span key={b.key} className={`hme-tag hme-tag--${b.tone}`}>{b.label}</span>
        ))}
      </div>
      <dl className="hme-job__rows">
        <div><dt><MapPin size={14} aria-hidden /> <T>Khu vực</T></dt><dd>{selected.job.location || 'Chưa cập nhật'}</dd></div>
        <div><dt><Clock size={14} aria-hidden /> <T>Giờ làm</T></dt><dd>{selected.job.hours || 'Chưa cập nhật'}</dd></div>
        {selected.job.workPeriod && <div><dt><Briefcase size={14} aria-hidden /> <T>Hình thức</T></dt><dd>{selected.job.workPeriod}</dd></div>}
      </dl>
      {/* 2026-10-21 Lee B안: 버튼 2개(상세 보기 / Google 길찾기). 파란 버튼 3개·긴 안내 문장은 뺐다(전화는 상세 화면에 있음). */}
      <div className="hme-job__actions">
        <NavLink to={`/viec-lam/${selected.job.id}${selected.job.id.startsWith('acceptance-') ? '?mapAcceptance=1' : ''}`} className="hme-job__detail"><T>Xem chi tiết</T></NavLink>
        {directionsHref && <a className="hme-job__dir" href={directionsHref} target="_blank" rel="noopener noreferrer"><T>Chỉ đường</T></a>}
      </div>
      {selected.point?.kind === 'exact' && <NearbyLifePanel state={nearbyState} jobId={selected.job.id} />}
    </div>
  ) : null

  // 대표 2026-12-21 시안(PC): 위쪽 필터 한 줄(위치·검색 반경·급여 최소~최대·근무 형태·일자리 검색) → 제목·정렬·보기 전환 줄 →
  // 왼쪽 공고 목록 40%(기존 JobCard) · 오른쪽 일자리 지도 60%(제목·지도 크게 보기·범례) → 화면 안내 줄. 모바일 배치는 예전 그대로.
  const regionValue = origin.kind === 'region' ? origin.label : origin.kind === 'user' ? '__user' : '__chosen'
  const onLocationSelect = (v: string) => { if (v === '__user') useCurrentLocation(); else if (v !== '__chosen') chooseRegion(v) }
  const sortedEntries = useMemo(() => {
    if (sortBy === 'salary') return [...listEntries].sort((a, b) => (monthlySalaryAmount(b.job) ?? -1) - (monthlySalaryAmount(a.job) ?? -1))
    const d = (e: typeof listEntries[number]) => e.point ? calcDistanceKm(origin.point.lat, origin.point.lng, e.point.lat, e.point.lng) : Number.POSITIVE_INFINITY
    return [...listEntries].sort((a, b) => d(a) - d(b))
  }, [listEntries, sortBy, origin])
  const fitToResults = () => { if (markers.length) setCameraRequest(fitWithNearest(origin.point, markers)) }
  const salaryOptions = [5, 6, 7, 8, 9, 10, 12, 15, 20].map(m => m * 1_000_000)

  if (isMobileLayout) return (
    <section className="hme hme--pc" aria-label="Tìm việc quanh bạn trên bản đồ">
      <div className="hme__controls" ref={controlsRef}>
        {/* 위치 + 검색 반경 — 하나의 기능 */}
        <div className="hme-block">
          <div className="hme-block__head"><MapPin size={16} aria-hidden /> <span><T>Vị trí</T></span></div>
          {/* 2026-11-03 Lee "저거 꼭 필요한 거야?": 펼침 메뉴·중복 Gần tôi 없이 Gần tôi 1개 + 성 선택 1개만 바로 보인다. */}
          <div className="hme-loc">
            <div className="hme-loc__menu">
              <button type="button" className="hme-loc__use" onClick={useCurrentLocation} disabled={geoState === 'loading'}>
                <LocateFixed size={15} aria-hidden /> <T>{geoState === 'loading' ? 'Đang xác định vị trí…' : 'Gần tôi'}</T>
              </button>
              {geoState === 'denied' && <p className="hme-loc__hint"><T>Không lấy được vị trí. Hãy chọn khu vực bên dưới.</T></p>}
              {geoState === 'unsupported' && <p className="hme-loc__hint"><T>Trình duyệt không hỗ trợ định vị. Hãy chọn khu vực.</T></p>}
              <label className="hme-loc__select-label" htmlFor="hme-region"><T>Chọn khu vực</T></label>
              <select id="hme-region" className="hme-loc__select" value={origin.kind === 'region' ? origin.label : ''}
                onChange={(e) => chooseRegion(e.target.value)}>
                {origin.kind !== 'region' && <option value="">{originLabel}</option>}
                {REGION_MACRO_TABS.map((t) => (
                  <optgroup key={t.id} label={t.label}>
                    {t.provinces.map((p) => <option key={p.id} value={p.label}>{p.label}</option>)}
                  </optgroup>
                ))}
              </select>
            </div>
          </div>
          {/* 2026-11-03 Lee "거리재는 거 어디 갔냐 — 그냥 보이게 해": 반경 칸은 항상 보인다. 반경을 고르면 그때부터
              고른 지역(또는 Gần tôi를 눌렀으면 내 위치) 기준으로 거리 검색. 전에는 Gần tôi를 눌러야만 나타났다(#99). */}
          {radiusActive
            ? <button type="button" className="hme-more-link" onClick={clearRadius}><T>Bỏ giới hạn bán kính</T></button>
            : <p className="hme-loc__hint"><T>Không giới hạn khoảng cách. Chọn bán kính để tìm quanh</T> {originLabel}.</p>}
          <div className="hme-radius">
            <div className="hme-radius__row">
              <span><T>Bán kính tìm kiếm</T></span>
              <SearchRadiusInput value={filters.radiusKm} onChange={(radiusKm) => setRadius(radiusKm)} />
            </div>
            <input type="range" min={RADIUS_MIN_KM} max={RADIUS_MAX_KM} step={0.1} value={filters.radiusKm}
              aria-label="Bán kính tìm kiếm (km)" aria-valuetext={formatSearchRadius(filters.radiusKm)} onChange={(e) => setRadius(normalizeSearchRadius(Number(e.target.value)))} />
            <div className="hme-radius__scale"><span>{formatSearchRadius(RADIUS_MIN_KM)}</span><span>{formatSearchRadius(RADIUS_MAX_KM)}</span></div>
            <div className="hme-radius__quick" aria-label="Chọn nhanh bán kính">
              {[0.1, 0.3, 0.5, 1, 3, 5, 10, 20].map((km) => (
                <button key={km} type="button" aria-pressed={radiusActive && filters.radiusKm === km} className={radiusActive && filters.radiusKm === km ? 'is-active' : ''} onClick={() => setRadius(km)}>{formatSearchRadius(km)}</button>
              ))}
            </div>
          </div>
        </div>

        <SalaryTicket filters={filters} onChange={update} />
        {/* 2026-11-03 Lee "거리하고 기본 금액만 남기면 될 것 같고" — PC 왼쪽 칸은 위치·급여만. 업종·조건 더보기 칸 제거(모바일은 그대로). */}
      </div>

      <div className="hme__map" ref={mapBoxRef}>
        {!mapInView || !viewportReady ? <div className="hme-map hme-map--loading"><T>Đang tải bản đồ…</T></div> : (
        <Suspense fallback={<div className="hme-map hme-map--loading"><T>Đang tải bản đồ…</T></div>}>
          <HomeMapCanvas initialViewport={initialViewport} cameraRequest={cameraRequest} onViewportChange={onViewportChange} radiusActive={radiusActive} pickingOrigin={pickingOrigin} onOriginPick={pickOrigin} origin={origin.point} originIsUser={origin.kind === 'user'} radiusKm={filters.radiusKm} recenterRequest={recenterRequest}
            markers={markers} selectedId={selectedId} selectedPoint={selected?.point} onSelect={selectJob} onNearbyChange={setNearbyState}
            mapMode={mapMode} onMapModeChange={setMapMode} pickedPlace={pickedPlace} onPlacePick={setPickedPlace} placeZoomRequest={placeZoomRequest} />
        </Suspense>
        )}
      </div>

      <aside className="hme__panel" aria-live="polite" ref={panelRef}>
        {detail ? null : (
          <div className="hme-intro">
            <h2 className="hme-intro__title"><T>Tìm việc quanh bạn</T></h2>
            <p className="hme-intro__summary">{radiusActive ? `${originLabel} · ${formatSearchRadius(filters.radiusKm)}` : 'Hà Nội · Bắc Ninh / Khu vực trên bản đồ · Không giới hạn khoảng cách'}</p>
            <div className="hme-intro__count"><strong>{result.visibleCount}</strong> <T>việc làm trong khung bản đồ hiện tại</T></div>
            {radiusActive && <p>{result.radiusJobs.length} việc làm trong bán kính (gồm vị trí đại diện)</p>}
            <p>{result.unresolvedCount} tin chưa xác định được vị trí · Ghim nét đứt: vị trí đại diện</p>
            <div className="hme-map-r1-results">
              {listEntries.map(e => <button type="button" key={e.job.id} onClick={() => selectJob(e.job.id)}>{e.job.title}<small>{e.point ? LOCATION_LABELS[e.point.kind] : 'Đang xác minh vị trí'}</small></button>)}
            </div>
            <p className="hme-intro__hint">
              {nearby.length > 0 ? 'Chọn một ghim trên bản đồ để xem thông tin tin tuyển dụng.' : emptyReason}
            </p>
            {origin.kind !== 'user' && (
              <button type="button" className="hme-intro__locate" onClick={useCurrentLocation} disabled={geoState === 'loading'}>
                <LocateFixed size={16} aria-hidden /> <T>{geoState === 'loading' ? 'Đang xác định vị trí…' : 'Gần tôi'}</T>
              </button>
            )}
            {geoState === 'denied' && <p className="hme-loc__hint"><T>Không lấy được vị trí. Bạn có thể chọn khu vực ở mục Vị trí.</T></p>}
          </div>
        )}
      </aside>
      {isMobileLayout && detail && (
        <MobileDetailSheet selectionKey={pickedPlace?.key ?? selectedId ?? ''} label={pickedPlace ? 'Thông tin địa điểm' : 'Thông tin tin tuyển dụng'}
          onClose={() => { setPickedPlace(null); setSelectedId(null) }}>
          {detail}
        </MobileDetailSheet>
      )}
      <span hidden data-testid="home-map-job-counts" data-loaded={new Set(mapJobs.map(j => j.id)).size}
        data-in-radius={result.radiusJobs.length} data-matched={result.visibleCount} data-unverified={result.unresolvedCount} data-radius-active={radiusActive} />
    </section>
  )

  return (
    <section className={`hme hme--pc hmx${bigMap ? ' hmx--big' : ''}`} aria-label="Tìm việc quanh bạn trên bản đồ">
      <div className="hmx-bar" ref={controlsRef}>
        <label className="hmx-field">
          <span className="hmx-field__label"><MapPin size={15} aria-hidden /> <T>Vị trí</T></span>
          <select aria-label="Vị trí" value={regionValue} onChange={(e) => onLocationSelect(e.target.value)} disabled={geoState === 'loading'}>
            <option value="__user">{tr(geoState === 'loading' ? 'Đang xác định vị trí…' : 'Vị trí hiện tại')}</option>
            {origin.kind === 'chosen' && <option value="__chosen">{tr('Điểm đã chọn')}</option>}
            {REGION_MACRO_TABS.map((t) => (
              <optgroup key={t.id} label={t.label}>
                {t.provinces.map((p) => <option key={p.id} value={p.label}>{p.label}</option>)}
              </optgroup>
            ))}
          </select>
        </label>
        {/* 대표 2026-12-21: 반경은 숫자 메뉴가 아니라 기존처럼 마우스로 끄는 막대. 끌면 그 반경으로 거리 검색을 켠다. */}
        <div className="hmx-field hmx-radius">
          <span className="hmx-field__label"><LocateFixed size={15} aria-hidden /> <T>Bán kính tìm kiếm</T></span>
          <input type="range" min={RADIUS_MIN_KM} max={RADIUS_MAX_KM} step={0.1} value={filters.radiusKm}
            aria-label="Bán kính tìm kiếm (km)" aria-valuetext={formatSearchRadius(filters.radiusKm)} onChange={(e) => setRadius(normalizeSearchRadius(Number(e.target.value)))} />
          <span className="hmx-radius__value">{radiusActive ? formatSearchRadius(filters.radiusKm) : tr('Không giới hạn')}</span>
          {radiusActive && <button type="button" className="hmx-radius__clear" aria-label="Bỏ giới hạn bán kính" onClick={clearRadius}><X size={14} aria-hidden /></button>}
        </div>
        <div className="hmx-field">
          <span className="hmx-field__label"><Wallet size={15} aria-hidden /> <T>Lương</T></span>
          <select aria-label="Lương tối thiểu" value={filters.minSalary ?? ''} onChange={(e) => update({ minSalary: e.target.value ? Number(e.target.value) : null, salaryMode: undefined })}>
            <option value="">{tr('Lương tối thiểu')}</option>
            {salaryOptions.map((v) => <option key={v} value={v}>{formatSalaryOption(v)}</option>)}
          </select>
          <span aria-hidden>~</span>
          <select aria-label="Lương tối đa" value={filters.maxSalary ?? ''} onChange={(e) => update({ maxSalary: e.target.value ? Number(e.target.value) : null, salaryMode: undefined })}>
            <option value="">{tr('Lương tối đa')}</option>
            {salaryOptions.map((v) => <option key={v} value={v}>{formatSalaryOption(v)}</option>)}
          </select>
        </div>
        <label className="hmx-field">
          <span className="hmx-field__label"><CalendarDays size={15} aria-hidden /> <T>Hình thức làm việc</T></span>
          <select aria-label="Hình thức làm việc" value={filters.workType ?? ''} onChange={(e) => update({ workType: (e.target.value || null) as HomeMapFilterState['workType'] })}>
            <option value="">{tr('Tất cả')}</option>
            <option value="full_time">{tr('Toàn thời gian')}</option>
            <option value="part_time">{tr('Bán thời gian')}</option>
            <option value="seasonal">{tr('Thời vụ')}</option>
          </select>
        </label>
        <button type="button" className="hmx-search" onClick={fitToResults}><Search size={15} aria-hidden /> <T>Tìm việc làm</T></button>
      </div>
      {geoState === 'denied' && <p className="hme-loc__hint hmx-hint"><T>Không lấy được vị trí. Hãy chọn khu vực bên dưới.</T></p>}

      <div className="hmx-head">
        <h2 className="hmx-head__title"><T>Việc làm gần bạn</T> <strong data-testid="map-summary-total">{loading ? '…' : sortedEntries.length}</strong></h2>
        <span className="hmx-head__origin">{originLabel}{radiusActive ? ` · ${formatSearchRadius(filters.radiusKm)}` : ''}</span>
        <label className="hmx-head__sort"><T>Sắp xếp</T>
          <select aria-label="Sắp xếp" value={sortBy} onChange={(e) => setSortBy(e.target.value as 'distance' | 'salary')}>
            <option value="distance">{tr('Gần nhất')}</option>
            <option value="salary">{tr('Lương cao nhất')}</option>
          </select>
        </label>
        <div className="hmx-head__views">
          <button type="button" className={bigMap ? '' : 'is-active'} aria-pressed={!bigMap} onClick={() => setBigMap(false)}><List size={15} aria-hidden /> <T>Xem danh sách</T></button>
          <button type="button" className={bigMap ? 'is-active' : ''} aria-pressed={bigMap} onClick={() => setBigMap(true)}><MapIcon size={15} aria-hidden /> <T>Xem bản đồ lớn</T></button>
        </div>
      </div>

      <aside className="hme__panel" aria-live="polite" ref={panelRef}>
        {detail ?? (
          <div className="hme-list__cards" data-testid="map-job-list">
            {jobsError ? <p role="status"><T>Chưa tải được đầy đủ việc làm. Vui lòng thử lại sau.</T></p>
              : sortedEntries.length === 0 ? <p className="hmx-empty">{loading ? tr('Đang tải việc làm…') : tr('Chưa có việc làm phù hợp với điều kiện đã chọn.')}</p>
              : sortedEntries.map(e => (
                <NavLink key={e.job.id} className="home-card-wrap" to={`/viec-lam/${e.job.id}${e.job.id.startsWith('acceptance-') ? '?mapAcceptance=1' : ''}`}>
                  <JobCard job={e.job} isApplied={false} />
                </NavLink>
              ))}
          </div>
        )}
      </aside>

      <div className="hmx-mapcard">
        <div className="hmx-mapcard__head">
          <div>
            <h2><MapPin size={16} aria-hidden /> <T>Bản đồ việc làm</T></h2>
            <p><T>Xem việc làm phù hợp với điều kiện đã chọn trên bản đồ.</T></p>
          </div>
          <button type="button" className="hmx-big" onClick={() => setBigMap(v => !v)}><Maximize size={15} aria-hidden /> <T>{bigMap ? 'Xem danh sách' : 'Xem bản đồ lớn'}</T></button>
        </div>
        <div className="hme__map" ref={mapBoxRef}>
        {!mapInView || !viewportReady ? <div className="hme-map hme-map--loading"><T>Đang tải bản đồ…</T></div> : (
        <Suspense fallback={<div className="hme-map hme-map--loading"><T>Đang tải bản đồ…</T></div>}>
          <HomeMapCanvas initialViewport={initialViewport} cameraRequest={cameraRequest} onViewportChange={onViewportChange} radiusActive={radiusActive} pickingOrigin={pickingOrigin} onOriginPick={pickOrigin} origin={origin.point} originIsUser={origin.kind === 'user'} radiusKm={filters.radiusKm} recenterRequest={recenterRequest}
            markers={markers} selectedId={selectedId} selectedPoint={selected?.point} onSelect={selectJob} onNearbyChange={setNearbyState}
            mapMode={mapMode} onMapModeChange={setMapMode} pickedPlace={pickedPlace} onPlacePick={setPickedPlace} placeZoomRequest={placeZoomRequest} />
        </Suspense>
        )}
      </div>
        <div className="hmx-legend">
          <span><MapPin size={14} aria-hidden /> <T>Vị trí việc làm</T></span>
          <span><BadgeCheck size={14} aria-hidden /> <T>Việc làm đã xác minh vị trí</T></span>
        </div>
      </div>

      <p className="hmx-guide"><Info size={16} aria-hidden /> <strong><T>Hướng dẫn</T></strong> <span><T>{bigMap ? 'Đang ở chế độ bản đồ lớn. Bấm “Xem danh sách” để xem lại danh sách việc làm bên cạnh bản đồ.' : 'Đang ở chế độ danh sách (mặc định). Bấm “Xem bản đồ lớn” để xem bản đồ toàn màn hình rộng hơn.'}</T></span></p>
      <span hidden data-testid="home-map-job-counts" data-loaded={new Set(mapJobs.map(j => j.id)).size}
        data-in-radius={result.radiusJobs.length} data-matched={result.visibleCount} data-unverified={result.unresolvedCount} data-radius-active={radiusActive} />
    </section>
  )
}

