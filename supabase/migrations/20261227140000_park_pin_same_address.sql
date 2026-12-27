-- 이미 찍힌 공단 위치 핀 바로잡기(대표 2026-12-27 "지금 찾아서 수정을 해"): 근무지 글자가 똑같은데 Google이 아닌 지도가 준 공단 점이
--  Google이 찍은 그 공단 자리와 300m 넘게 떨어져 있으면 Google 자리로 맞춘다("VSIP – Bắc Ninh" 핀이 국도 1호선 위에 있던 사례).
-- 공고 번호 고정 없음. 대상 = 공단 위치(auto_gate) 줄만 — 회사 확정 위치·관리자 확정·채용자 핀은 건드리지 않는다. Google 자리끼리 어긋나면 고르지 않는다.
-- 쓰기는 기존 위치 쓰기 함수(write_location) 하나, 예전 값은 그 함수의 기록(write_log)에 남는다.
do $fix$
declare item record; changed int := 0;
begin
 for item in
  with gates as (
   select w.job_id, w.id, w.raw_address, public.admin_location_key(w.raw_address) address_key, w.lat, w.lng, w.point_evidence->>'source' source, w.point_evidence->>'checkedAt' checked_at
   from public.job_work_locations w join public.local_jobs j on j.id = w.job_id
   where w.point_authority = 'auto_gate' and w.lat is not null and w.lng is not null
  ), google as (
   select address_key, (array_agg(lat order by checked_at desc, id desc))[1] lat, (array_agg(lng order by checked_at desc, id desc))[1] lng, max(checked_at) checked_at
   from gates where source = 'Google' and address_key <> '' group by address_key
   having (max(lat) - min(lat)) * 110574 <= 300 and (max(lng) - min(lng)) * 104000 <= 300
  )
  select g.job_id, g.id, g.raw_address, o.lat, o.lng, o.checked_at from gates g join google o using (address_key)
  where g.source is distinct from 'Google' and sqrt(power((g.lat - o.lat) * 110574, 2) + power((g.lng - o.lng) * 104000, 2)) > 300
  order by g.job_id, g.id
 loop
  perform 1 from public.local_jobs where id = item.job_id for update;
  perform location_private.write_location(item.job_id, 'upsert', jsonb_build_object('address', item.raw_address, 'work_location_id', item.id, 'lat', item.lat, 'lng', item.lng,
   'authority', 'auto_gate', 'evidence', jsonb_build_object('source', 'Google', 'checkedAt', item.checked_at)));
  if not exists (select 1 from public.job_work_locations w where w.id = item.id and w.lat = item.lat and w.lng = item.lng and w.point_kind = 'gate') then
   raise exception 'park pin not corrected: job %', item.job_id; end if;
  changed := changed + 1;
  raise notice 'park pin corrected: job %', item.job_id;
 end loop;
 if changed > 20 then raise exception 'too many park pins to correct: %', changed; end if;
 raise notice 'park pins corrected: %', changed;
end $fix$;
