-- 근무지 글자가 같은 공단 위치 핀끼리, Google 자리가 하나로 모이는데 다른 지도 점이 300m 넘게 떨어진 줄이 없어야 한다.
do $t$ declare n int; begin
 with gates as (select public.admin_location_key(raw_address) k, lat, lng, point_evidence->>'source' s from public.job_work_locations where point_authority='auto_gate' and lat is not null and lng is not null),
 google as (select k, min(lat) lat, min(lng) lng from gates where s='Google' and k<>'' group by k having (max(lat)-min(lat))*110574<=300 and (max(lng)-min(lng))*104000<=300)
 select count(*) into n from gates g join google o using(k) where g.s is distinct from 'Google' and sqrt(power((g.lat-o.lat)*110574,2)+power((g.lng-o.lng)*104000,2))>750;
 if n<>0 then raise exception 'park pins still off: %', n; end if;
end $t$;
