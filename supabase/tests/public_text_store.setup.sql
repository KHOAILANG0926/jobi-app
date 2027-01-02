-- 시험 DB 준비(폐기용, 운영 접근 없음): 공개 연락처 차단까지 적용된 상태를 만들고 시험 공고를 넣는다.
\set ON_ERROR_STOP 1
\ir public_contact_hide.setup.sql
\ir ../migrations/20261221160000_public_contact_hide.sql
