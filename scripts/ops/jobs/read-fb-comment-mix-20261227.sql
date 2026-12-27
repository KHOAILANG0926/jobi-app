-- 읽기 전용: Facebook 공고 원문에 다른 사람 댓글이 섞였는지 센다(#1920). 원문·이름·전화번호·글 주소는 찍지 않고 공고 번호와 연락처가 댓글 쪽에만 있는지만 본다.
set transaction read only;
\pset tuples_only on
\pset format unaligned
select 'A Facebook 공고 · 공개 ' || coalesce(j.active, false) || ' · 댓글 섞임 ' || ((coalesce(j.source_text, '') || chr(10)) ~ '(^|[[:cntrl:]])[^[:alnum:][:cntrl:]]*(댓글|답변|Bình luận)[^[:alnum:][:cntrl:]]*[[:cntrl:]]') || ' · ' || count(*) || '건'
from public.local_jobs j where j.source_url ilike '%facebook.com%' group by coalesce(j.active, false), (coalesce(j.source_text, '') || chr(10)) ~ '(^|[[:cntrl:]])[^[:alnum:][:cntrl:]]*(댓글|답변|Bình luận)[^[:alnum:][:cntrl:]]*[[:cntrl:]]';
with fb as (
  select j.id, coalesce(j.active, false) as active, coalesce(j.source_text, '') as t, regexp_replace(coalesce(j.employer_phone, ''), '[^0-9]', '', 'g') as phone, regexp_replace(coalesce(j.contact_zalo, ''), '[^0-9]', '', 'g') as zalo,
    regexp_instr(coalesce(j.source_text, '') || chr(10), '(^|[[:cntrl:]])[^[:alnum:][:cntrl:]]*(댓글|답변|Bình luận)[^[:alnum:][:cntrl:]]*[[:cntrl:]]') as cut
  from public.local_jobs j where j.source_url ilike '%facebook.com%'
), own as (
  select *, regexp_replace(left(t, greatest(cut - 1, 0)), '[^0-9]', '', 'g') as digits from fb where cut > 0
)
select 'B 공고 #' || id || ' · 공개 ' || active || ' · 본문 글자 ' || (cut - 1) || ' / 전체 ' || length(t) || ' · 전화가 댓글에만 ' || (length(phone) >= 8 and position(phone in digits) = 0) || ' · Zalo가 댓글에만 ' || (length(zalo) >= 8 and position(zalo in digits) = 0)
from own order by active desc, id desc limit 100;
