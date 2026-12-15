-- 관리자 페이지(/admin) 접속 실패 조사(대표 2026-12-16 "우선 조회만") 읽기 전용 조회: 관리자 권한(app_metadata.role = admin, 화면 RequireAdmin·DB is_admin 기준) 계정과 대표 계정(이름·메일은 md5로만 대조)의 권한·상태.
-- 개인정보: 메일은 앞 2자와 도메인만, 이름은 싣지 않는다. 계정 번호는 앞 8자.
set transaction read only;
\pset tuples_only on
\pset format unaligned
select '계정 ' || left(u.id::text, 8)
       || ' · 메일 ' || left(split_part(coalesce(u.email, ''), '@', 1), 2) || '***@' || split_part(coalesce(u.email, ''), '@', 2)
       || ' · 관리자 ' || (coalesce(u.raw_app_meta_data->>'role', '') = 'admin')
       || ' · 앱 역할 ' || coalesce(u.raw_app_meta_data->>'role', '-')
       || ' · 대표 이름 일치 ' || (md5(lower(trim(coalesce(u.raw_user_meta_data->>'full_name', u.raw_user_meta_data->>'name', '')))) = '8d937086ee115533ad3392efc221f3f2')
       || ' · 대표 메일 일치 ' || (md5(lower(coalesce(u.email, ''))) = 'aa052467379d64448a3cbc1768e2a542')
       || ' · 로그인 방식 ' || coalesce(u.raw_app_meta_data->>'provider', '-') || ' ' || coalesce((u.raw_app_meta_data->'providers')::text, '-')
       || ' · 사용자 칸 역할 ' || coalesce(u.raw_user_meta_data->>'role', '-')
       || ' · 계정 역할 ' || coalesce((select string_agg(to_jsonb(r)->>'role', ',') from public.account_roles r where r.user_id = u.id), '-')
       || ' · 정지 ' || coalesce(u.banned_until::text, '-') || ' · 삭제 ' || coalesce(u.deleted_at::text, '-')
       || ' · 만든 ' || u.created_at || ' · 마지막 로그인 ' || coalesce(u.last_sign_in_at::text, '-')
  from auth.users u
 where coalesce(u.raw_app_meta_data->>'role', '') = 'admin'
    or md5(lower(trim(coalesce(u.raw_user_meta_data->>'full_name', u.raw_user_meta_data->>'name', '')))) = '8d937086ee115533ad3392efc221f3f2'
    or md5(lower(coalesce(u.email, ''))) = 'aa052467379d64448a3cbc1768e2a542'
 order by u.created_at;
select '계정 상태 ' || left(s.user_id::text, 8) || ' · ' || left((to_jsonb(s) - 'user_id')::text, 300)
  from public.account_statuses s join auth.users u on u.id = s.user_id
 where coalesce(u.raw_app_meta_data->>'role', '') = 'admin'
    or md5(lower(trim(coalesce(u.raw_user_meta_data->>'full_name', u.raw_user_meta_data->>'name', '')))) = '8d937086ee115533ad3392efc221f3f2'
    or md5(lower(coalesce(u.email, ''))) = 'aa052467379d64448a3cbc1768e2a542';
