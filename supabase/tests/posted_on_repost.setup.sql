-- 시험 DB 준비(폐기용, 운영 접근 없음): 게시일 칸이 생긴 migration까지 불러 온 뒤 이번 migration을 적용한다.
\i supabase/tests/dedupe_partial_posted.setup.sql
\i supabase/migrations/20261220120000_dedupe_partial_posted.sql
