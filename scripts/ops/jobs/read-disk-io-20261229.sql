-- 2026-12-29 디스크 읽기량 실측(Disk IO Budget 경고 원인 확인) — 읽기 전용, 데이터 변경 없음.
-- 개인정보: 쿼리 원문·조건 값은 찍지 않는다. 쿼리는 번호(queryid)와 그 안에 나온 우리 표·함수·칸 이름만 찍는다.
-- 단위: 블록 1개 = 8KB. 모든 수치는 통계 시작 시각부터의 누적이며 하루치가 아니다. 두 번 실행한 차이가 그 사이의 양이다.
set transaction read only;
\pset format unaligned
\pset footer off
select '1 기준' as part, now() as measured_at, version() as server;
select '1 설정' as part, name, setting, unit from pg_catalog.pg_settings where name in ('shared_buffers', 'effective_cache_size', 'work_mem', 'track_io_timing', 'pg_stat_statements.max', 'pg_stat_statements.track') order by name;
select '1 쿼리통계 시작' as part, i.stats_reset, i.dealloc from extensions.pg_stat_statements_info i;
select '1 DB 누적' as part, d.stats_reset, d.blks_read, d.blks_hit, d.temp_files, d.temp_bytes, d.tup_returned, d.tup_fetched, d.blk_read_time, d.blk_write_time from pg_catalog.pg_stat_database d where d.datname = current_database();
select '1 WAL 누적' as part, w.stats_reset, w.wal_records, w.wal_fpi, w.wal_bytes from pg_catalog.pg_stat_wal w;
select '2 쿼리 합계' as part, count(*) as shapes, sum(s.calls) as calls, sum(s.shared_blks_read) as blks_read, sum(s.shared_blks_hit) as blks_hit, sum(s.shared_blks_dirtied) as blks_dirtied, sum(s.shared_blks_written) as blks_written, sum(s.temp_blks_read) as temp_read, sum(s.temp_blks_written) as temp_written, sum(s.wal_bytes) as wal_bytes, count(*) filter (where s.query like '<insufficient%') as hidden_text
  from extensions.pg_stat_statements s join pg_catalog.pg_database d on d.oid = s.dbid where d.datname = current_database();
with s as (
  select s.*, r.rolname, to_jsonb(s) as j,
         row_number() over (order by s.shared_blks_read desc) as by_read,
         row_number() over (order by s.temp_blks_read + s.temp_blks_written desc) as by_temp,
         row_number() over (order by s.wal_bytes desc) as by_wal,
         row_number() over (order by s.total_exec_time desc) as by_time,
         sum(s.shared_blks_read) over () as all_read
    from extensions.pg_stat_statements s
    join pg_catalog.pg_database d on d.oid = s.dbid and d.datname = current_database()
    left join pg_catalog.pg_roles r on r.oid = s.userid
), picked as (
  select * from s where by_read <= 45 or by_temp <= 10 or by_wal <= 12 or by_time <= 20
)
select '3 쿼리' as part, p.by_read, p.queryid, p.rolname, p.j->>'toplevel' as top, p.j->>'stats_since' as since, p.calls,
       p.shared_blks_read as blks_read, round(100.0 * p.shared_blks_read / nullif(p.all_read, 0), 2) as read_pct, round(p.shared_blks_read::numeric / nullif(p.calls, 0), 1) as read_per_call,
       p.shared_blks_hit as blks_hit, round(p.shared_blks_hit::numeric / nullif(p.calls, 0), 0) as hit_per_call,
       p.temp_blks_read + p.temp_blks_written as temp_blks, p.shared_blks_dirtied as dirtied, p.wal_bytes, p.rows, round(p.mean_exec_time::numeric, 1) as mean_ms, round(p.total_exec_time::numeric / 1000, 0) as total_s,
       lower(substring(ltrim(p.query) from '^[A-Za-z]+')) as first_word,
       case when p.query ilike '%insert into%' then 'insert ' else '' end || case when p.query ilike '%update %set%' then 'update ' else '' end || case when p.query ilike '%delete from%' then 'delete ' else '' end || case when p.query ilike '%select%' then 'select' else '' end as kind,
       (select string_agg(distinct c.relname, ',') from (select distinct m[1] as word from regexp_matches(p.query, '[a-z_][a-z0-9_]+', 'g') m) t join pg_catalog.pg_class c on c.relname = t.word and c.relkind in ('r', 'v', 'm', 'p')) as tables,
       (select string_agg(distinct f.proname, ',') from (select distinct m[1] as word from regexp_matches(p.query, '([a-z_][a-z0-9_]+)[^a-z0-9_ ]?[(]', 'g') m) t join pg_catalog.pg_proc f on f.proname = t.word join pg_catalog.pg_namespace n on n.oid = f.pronamespace and (n.nspname in ('public', 'cron', 'net') or n.nspname like '%private%')) as functions,
       (select string_agg(distinct a.attname, ',') from (select distinct m[1] as word from regexp_matches(substr(p.query, nullif(strpos(upper(p.query), ' WHERE '), 0)), '[a-z_][a-z0-9_]+', 'g') m) t join pg_catalog.pg_attribute a on a.attname = t.word and a.attnum > 0 join pg_catalog.pg_class c on c.oid = a.attrelid and c.relkind = 'r' join pg_catalog.pg_namespace n on n.oid = c.relnamespace and n.nspname = 'public') as after_where,
       (length(p.query) - length(replace(p.query, '->', ''))) / 2 as json_steps, p.query ilike '%any%' as uses_any, p.query ilike '%order by%' as ordered, p.query ilike '%limit%' as limited
  from picked p order by p.by_read;
select '4 표' as part, io.schemaname, io.relname, c.relpages as heap_pages, tc.relpages as toast_pages, st.n_live_tup, st.n_dead_tup, st.seq_scan, st.seq_tup_read, st.idx_scan, st.idx_tup_fetch, st.n_tup_ins, st.n_tup_upd, st.n_tup_del,
       io.heap_blks_read, io.heap_blks_hit, io.idx_blks_read, io.idx_blks_hit, io.toast_blks_read, io.toast_blks_hit, st.autovacuum_count, st.last_autovacuum
  from pg_catalog.pg_statio_all_tables io
  join pg_catalog.pg_stat_all_tables st on st.relid = io.relid
  join pg_catalog.pg_class c on c.oid = io.relid
  left join pg_catalog.pg_class tc on tc.oid = c.reltoastrelid
 where io.schemaname <> 'pg_toast'
 order by coalesce(io.heap_blks_read, 0) + coalesce(io.idx_blks_read, 0) + coalesce(io.toast_blks_read, 0) + coalesce(io.tidx_blks_read, 0) desc limit 30;
select '5 인덱스' as part, x.tablename, x.indexname, c.relpages as pages, st.idx_scan, st.last_idx_scan, st.idx_tup_read, io.idx_blks_read, io.idx_blks_hit, x.indexdef
  from pg_catalog.pg_indexes x
  join pg_catalog.pg_stat_all_indexes st on st.schemaname = x.schemaname and st.indexrelname = x.indexname
  join pg_catalog.pg_statio_all_indexes io on io.indexrelid = st.indexrelid
  join pg_catalog.pg_class c on c.oid = st.indexrelid
 where x.schemaname = 'public' and x.tablename in ('local_jobs', 'research_artifacts', 'job_work_locations') order by x.tablename, x.indexname;
select '6 공개 목록 크기' as part, count(*) as rows, count(*) filter (where active and not admin_hidden) as public_rows from public.local_jobs;
select '7 읽고 쓴 주체' as part, o.backend_type, o.object, o.context, o.reads, o.writes, o.extends, o.hits, o.evictions, o.fsyncs, o.stats_reset
  from pg_catalog.pg_stat_io o where coalesce(o.reads, 0) + coalesce(o.writes, 0) + coalesce(o.extends, 0) > 0 order by coalesce(o.reads, 0) + coalesce(o.writes, 0) desc;
