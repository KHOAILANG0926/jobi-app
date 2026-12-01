#!/usr/bin/env bash
# 06 데이터 저장공간 무비용 격리 복구 드릴(#1171): 격리 스택(isolated-stack-e2e가 띄운 로컬 Supabase, 저장소 migration + 가짜 E2E 데이터)에서만 돈다.
# 운영 DB·운영 백업·개인정보는 쓰지 않는다. 절차: 덤프(pg_dump -Fc) → 같은 격리 서버의 새 DB로 복원(pg_restore) →
# 구조 지문(scripts/ops/jobs/schema-catalog-read.sql, 운영 대조와 같은 조회)과 표별 행 수가 원본과 같은지 확인. 다르면 실패.
# 서버와 같은 버전의 도구를 쓰려고 격리 DB 컨테이너 안에서 pg_dump·pg_restore를 부른다(실행기의 psql 버전과 무관).
set -euo pipefail
: "${LOCAL_DB_URL:?LOCAL_DB_URL(로컬 격리 스택 주소) 필요}"
[[ "$LOCAL_DB_URL" =~ @(127\.0\.0\.1|localhost)[:/] ]] || { echo "로컬 격리 DB가 아니면 중단(운영 주소 금지)"; exit 2; }
db=$(docker ps --format '{{.Names}}' | grep -E '^supabase_db_' | head -1)
[ -n "$db" ] || { echo "격리 DB 컨테이너(supabase_db_*)를 찾지 못함"; exit 2; }
q() { docker exec -i "$db" psql -U supabase_admin -X -v ON_ERROR_STOP=1 "$@"; }
SCHEMAS="'public','auth','storage','location_private','ingest_private','dedupe_private'"
COUNTS="select n.nspname||'.'||c.relname||'='||(xpath('/row/c/text()', query_to_xml(format('select count(*) as c from %I.%I', n.nspname, c.relname), false, true, '')))[1]::text from pg_class c join pg_namespace n on n.oid=c.relnamespace where c.relkind in ('r','p') and n.nspname in ($SCHEMAS) order by 1"

docker exec "$db" pg_dump -U supabase_admin -d postgres -Fc -f /tmp/restore-drill.dump
q -d postgres -qc "drop database if exists restore_drill" -c "create database restore_drill"
set +e
docker exec "$db" pg_restore -U supabase_admin -d restore_drill /tmp/restore-drill.dump > restore-drill.log 2>&1
rc=$?
set -e
echo "pg_restore 종료 코드 ${rc} · 경고/오류 줄 $(grep -ci 'error' restore-drill.log || true)개 (restore-drill.log)"
grep -iE 'error' restore-drill.log | head -25 || true

q -d postgres -At -c "$COUNTS" > drill-counts-src.txt
q -d restore_drill -At -c "$COUNTS" > drill-counts-restored.txt
q -d postgres < scripts/ops/jobs/schema-catalog-read.sql > drill-catalog-src.txt
q -d restore_drill < scripts/ops/jobs/schema-catalog-read.sql > drill-catalog-restored.txt

fail=0
if diff -u drill-counts-src.txt drill-counts-restored.txt > drill-counts.diff; then
  echo "행 수: 표 $(wc -l < drill-counts-src.txt)개 모두 같음 (행 합계 $(awk -F= '{s+=$2} END {print s+0}' drill-counts-src.txt))"
else
  echo "::error::복구 드릴 — 표별 행 수가 다름"; cat drill-counts.diff; fail=1
fi
if node scripts/ops/schema-catalog-compare.mjs drill-catalog-src.txt drill-catalog-restored.txt > drill-catalog.txt; then
  echo "구조 지문: 원본과 복원본 일치"; head -12 drill-catalog.txt
else
  echo "::error::복구 드릴 — 구조 지문이 다름"; cat drill-catalog.txt; fail=1
  # 차이 원인 확인용(판정에는 쓰지 않음): 확장·스키마 목록과 내용이 다른 제약의 정의를 원본·복원본 나란히
  for d in postgres restore_drill; do
    echo "--- [$d] 확장: $(q -d "$d" -At -c "select string_agg(extname||'@'||n.nspname||':'||extversion, ', ' order by extname) from pg_extension e join pg_namespace n on n.oid=e.extnamespace")"
    echo "--- [$d] 스키마: $(q -d "$d" -At -c "select string_agg(nspname, ', ' order by nspname) from pg_namespace where nspname not like 'pg_%' and nspname<>'information_schema'")"
    for c in $(grep -oE '\[constraints\] 내용 다름 \([0-9]+\): .*' drill-catalog.txt | sed -E 's/^[^:]+: //; s/, / /g'); do
      t=${c%%.*}; n=${c#*.}
      echo "--- [$d] 제약 $c: $(q -d "$d" -At -c "select convalidated||' '||pg_get_constraintdef(oid) from pg_constraint where conname='$n'")"
    done
  done
fi
q -d postgres -qc "drop database if exists restore_drill" || true
{ echo "## 무비용 격리 복구 드릴(#1171 06)"; echo "- pg_restore 종료 코드 ${rc}"; echo "- 표 $(wc -l < drill-counts-src.txt)개 행 수 $( [ $fail = 0 ] && echo 일치 || echo 불일치 )"; } >> "${GITHUB_STEP_SUMMARY:-/dev/null}"
exit $fail
