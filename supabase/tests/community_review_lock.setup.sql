-- 시험 DB 준비(폐기용): 익명 게시판까지 실제 migration으로 올리고, 이미 있던 평가 1개와 운영자 글 1개를 둔다.
-- 빈 시험 DB와 migration 전체를 올린 격리 스택(실제 표가 이미 있음) 양쪽에서 쓴다(community_admin_name_gan_toi.setup.sql과 같은 방식).
select to_regclass('public.community_company_reviews') is not null as stacked \gset
\if :stacked
insert into auth.users(id) select ('00000000-0000-0000-0000-00000000000' || n)::uuid from generate_series(1, 7) n on conflict do nothing;
delete from public.community_posts where author_name = 'Ban quản trị Việc gần tôi';
\else
\i supabase/tests/community_blind_board.setup.sql
\i supabase/migrations/20261226210000_community_blind_board.sql
\endif
insert into public.community_posts(author_id, author_name, category, title, body) values ('00000000-0000-0000-0000-000000000007', 'Ban quản trị Việc gần tôi', 'tip', 'Bài quản trị cũ', 'b');
insert into public.community_company_reviews(author_id, company, recommend, pay, hours, boss, food, mood, headline, created_at) values ('00000000-0000-0000-0000-000000000006', 'Công ty Z', true, 5, 5, 5, 5, 5, 'cũ', now() - interval '1 day');
