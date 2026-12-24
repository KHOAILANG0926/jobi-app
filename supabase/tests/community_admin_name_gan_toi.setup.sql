-- 시험 DB 준비(폐기용): 운영자 글 5개(제목·본문에 이름이 든 글 포함)와 바뀌면 안 되는 일반 사용자 글.
create table if not exists public.community_posts (
  id uuid primary key default gen_random_uuid(), author_name text not null, title text not null, body text not null,
  created_at timestamptz not null default now());
insert into public.community_posts(author_name, title, body, created_at) values
  ('Ban quản trị Việc gần Bạn', 'Tìm nhanh hơn trên Việc gần Bạn', 'Tìm việc gần bạn', '2026-09-29'),
  ('Ban quản trị Việc gần Bạn', 'a', 'Việc gần Bạn không thu phí', '2026-09-29'),
  ('Ban quản trị Việc gần Bạn', 'b', 'x', '2026-09-29'),
  ('Ban quản trị Việc gần Bạn', 'c', 'x', '2026-09-29'),
  ('Ban quản trị Việc gần Bạn', 'd', 'x', '2026-09-29'),
  ('Lan', 'Hỏi về Việc gần Bạn', 'Việc gần Bạn tốt không?', '2026-09-29');
