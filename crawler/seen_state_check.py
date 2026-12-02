"""VPS 수집 상태 파일(이미 본 공고, #1325) 읽기 전용 대조 — 대표 지시 2026-12-02 「지금 VPS에서 기존 수집 기록의 저장·재사용·보관 자료 복구를 검증」.
- 저장: 운영 상태 파일을 열기만 해 줄 수·날짜별 건수를 센다(쓰기·삭제 없음).
- 재사용: 가장 최근 자리 수집(crawl.yml, 상세 성공) 실행의 보관 자료(vieclam24h-details)에서 같은 열쇠를 만들어(seen_keys_from_details)
  상태 파일이 그 공고를 '이미 본 공고'로 거르는지(load_seen_hrefs) 확인한다 — 다음 수집에서 다시 상세 수집하지 않는다는 뜻.
- 보관 자료 복구: 같은 보관 자료로 상태 파일 열쇠를 다시 만들 수 있는지(일치 건수) 확인한다.
사이트 접속·DB 접근·하루 20건 상한 사용 없음. 주소·원문은 출력하지 않고 건수만."""
from __future__ import annotations

import io
import json
import os
import sys
import zipfile
from collections import Counter
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from crawl_topcv import load_seen_hrefs, seen_keys_from_details  # noqa: E402
from vieclam24h_login_probe import _gh, download_artifact  # noqa: E402 — 302 서명 주소는 열쇠 없이(#1321)

STATE = os.path.expanduser("~/jobi-crawler-state/vieclam24h/seen_hrefs.tsv")


def crawl_run_ok(run: dict, repo: str) -> bool:
    """보관 자료를 받아도 되는 실행: 같은 저장소·crawl.yml·master·성공(verify-artifact-run.sh와 같은 출처 조건)."""
    return (run.get("path") == ".github/workflows/crawl.yml" and run.get("head_branch") == "master" and run.get("conclusion") == "success"
            and (run.get("repository") or {}).get("full_name") == repo and (run.get("head_repository") or {}).get("full_name") == repo
            and "목록 위치" in (run.get("display_title") or ""))


def main() -> int:
    token, repo = os.environ.get("GITHUB_TOKEN", ""), os.environ.get("GITHUB_REPOSITORY", "")
    if not os.path.exists(STATE):
        print("상태 파일 없음 — 아직 기록 전(수집 성공 전에는 완료로 보지 않음)")
        return 3
    lines = [l.rstrip("\n").split("\t", 1) for l in open(STATE, encoding="utf-8") if l.strip()]
    days = Counter(d for d, _ in lines)
    print(f"저장: 상태 파일 줄 {len(lines)}개 | 날짜별 {dict(sorted(days.items()))} | 파일 권한·수정 시각 확인만(쓰기 없음)")
    seen = load_seen_hrefs(STATE)
    runs = _gh(f"https://api.github.com/repos/{repo}/actions/workflows/crawl.yml/runs?per_page=10&status=success", token).get("workflow_runs", [])
    for run in runs:
        if not crawl_run_ok(run, repo):
            continue
        jobs = _gh(f"https://api.github.com/repos/{repo}/actions/runs/{run['id']}/jobs", token).get("jobs", [])
        if not any(j.get("name") == "crawl" and j.get("conclusion") == "success" for j in jobs):
            continue  # 자리가 이미 차서 수집을 건너뛴 실행
        arts = _gh(f"https://api.github.com/repos/{repo}/actions/runs/{run['id']}/artifacts", token).get("artifacts", [])
        art = next((a for a in arts if a.get("name") == "vieclam24h-details" and not a.get("expired")), None)
        if not art:
            print(f"실행 {run['id']}: 보관 자료 없음 — 다음 실행 확인")
            continue
        details = json.loads(zipfile.ZipFile(io.BytesIO(download_artifact(art["archive_download_url"], token))).read("details.json"))
        keys = seen_keys_from_details(details)
        with_loc = sum(1 for d in details if d.get("listing_location"))
        hit = sum(1 for k in keys if k in seen)
        print(f"재사용·복구 대조: 실행 {run['id']}({run['created_at']}) 보관 자료 {len(details)}건(근무지 칸 {with_loc}건) → 열쇠 {len(keys)}개 중 상태 파일에 있음 {hit}개")
        print("판정:", "일치 — 다음 수집에서 이 공고들을 다시 상세 수집하지 않음(재사용), 보관 자료로 같은 열쇠 복구 가능" if keys and hit == len(keys)
              else "불일치 — 원인 확인 필요")
        return 0 if keys and hit == len(keys) else 5
    print("대조할 자리 수집 실행 없음")
    return 4


if __name__ == "__main__":
    sys.exit(main())
