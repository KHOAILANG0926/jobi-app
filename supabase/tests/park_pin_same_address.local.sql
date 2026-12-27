do $t$ declare p record; begin
 select * into p from public.job_work_locations where job_id=993001;
 if p.lat <> 21.0770504 or p.lng <> 105.976229 or p.point_kind <> 'gate' or p.location_verified or p.raw_address <> 'VSIP – Bắc Ninh' or p.point_evidence->>'source' <> 'Google' then raise exception 'road pin not moved to the park: %', to_jsonb(p); end if;
 if (select lat from public.job_work_locations where job_id=993002) <> 21.0770504 then raise exception 'google park pin changed'; end if;
 if (select lat from public.job_work_locations where job_id=993003) <> 21.15 then raise exception 'park without a google pin changed'; end if;
 if (select lat from public.job_work_locations where job_id=993004) <> 21.0850 or not (select location_verified from public.job_work_locations where job_id=993004) then raise exception 'confirmed company point changed'; end if;
 if (select lat from public.job_work_locations where job_id=993007) <> 21.16 then raise exception 'disagreeing google pins must not be used'; end if;
end $t$;
