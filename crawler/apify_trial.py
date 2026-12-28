"""Apify Facebook 그룹 읽기 시험 — 공개 그룹 1곳, 최대 20건, 저장 없음(#1925).

새 수집원 경로가 아니라 한 번 비교해 보는 수동 시험이다. 받는 곳(api/intake)·DB·AI로 보내지 않고, 판정은 지금 수집기 함수를 그대로 쓴다.
보내는 것은 공개 그룹 주소와 건수뿐(우리 Facebook 계정·쿠키는 쓰지 않음). 공개 저장소이므로 글·전화·이름·글 주소·열쇠는 찍지 않고 건수만 낸다.
받은 글은 화면·파일로 남기지 않고, 끝나면 Apify에 남은 결과도 지운다.
"""
import json
import os
from pathlib import Path
import subprocess
import sys
import time
import urllib.error
import urllib.parse
import urllib.request

API = "https://api.apify.com/v2"
ACTOR = "apify~facebook-groups-scraper"
GROUP = "https://www.facebook.com/groups/timvieclamthembacninh/"
LOCATION = "Bắc Ninh"
MAX_POSTS = 20
MAX_USD = 0.5      # 한 번 실행의 지출 상한(월 무료 금액 안에서 끝나게)
WAIT_SECONDS = 600
ROOT = Path(__file__).resolve().parents[1]
ENDED = ("SUCCEEDED", "FAILED", "ABORTED", "TIMED-OUT")
# 근무지: 받는 곳과 같은 규칙 판독기. 원문은 표준 입력으로만 주고 참/거짓만 받는다.
WORKPLACE_JS = """
import { readFileSync } from 'node:fs'
import { readWorkplaces } from './src/lib/addressReader.ts'
import { findableWithoutCompany } from './src/lib/locationPrecheck.ts'
const texts = JSON.parse(readFileSync(0, 'utf8'))
console.log(JSON.stringify(texts.map((t) => readWorkplaces(t).addresses.some((a) => findableWithoutCompany(a, true)))))
"""


def call(method: str, path: str, token: str, body=None, query=None):
    url = f"{API}{path}" + (f"?{urllib.parse.urlencode(query)}" if query else "")
    data = None if body is None else json.dumps(body).encode()
    req = urllib.request.Request(url, data=data, method=method, headers={"Authorization": f"Bearer {token}", "Content-Type": "application/json"})
    try:
        with urllib.request.urlopen(req, timeout=90) as res:
            raw = res.read()
    except urllib.error.HTTPError as err:
        raise RuntimeError(f"Apify HTTP {err.code}") from None  # 답 글은 찍지 않는다
    except urllib.error.URLError:
        raise RuntimeError("Apify 연결 실패") from None
    return json.loads(raw) if raw else None


def collect(token: str, request=call, sleep=time.sleep) -> tuple[list[dict], dict]:
    """시험 한 번 → (글 목록, 실행 정보). 기다리는 상한을 넘으면 실행을 멈추고, 어떤 경우든 남은 결과를 지운다."""
    run = request("POST", f"/acts/{ACTOR}/runs", token,
                  {"startUrls": [{"url": GROUP}], "resultsLimit": MAX_POSTS, "viewOption": "CHRONOLOGICAL"},
                  {"maxItems": MAX_POSTS, "maxTotalChargeUsd": MAX_USD, "timeout": WAIT_SECONDS})["data"]
    path = f"/actor-runs/{run['id']}"
    try:
        for _ in range(WAIT_SECONDS // 10 + 6):
            if run["status"] in ENDED:
                break
            sleep(10)
            run = request("GET", path, token)["data"]
        items = request("GET", f"/datasets/{run['defaultDatasetId']}/items", token, None, {"limit": MAX_POSTS})
        return [p for p in items or [] if isinstance(p, dict)][:MAX_POSTS], run
    finally:
        steps = [("DELETE", f"/datasets/{run['defaultDatasetId']}", "남은 결과를 지우지")]
        if run["status"] not in ENDED:
            steps.insert(0, ("POST", f"{path}/abort", "실행을 멈추지"))
        for method, target, what in steps:  # 멈추기가 실패해도 지우기는 꼭 시도한다
            try:
                request(method, target, token)
            except RuntimeError as err:
                print(f"Apify {what} 못함: {err}")


def walk(value, key=""):
    """중첩된 값을 (칸 이름, 값)으로 — 사진·사진 글자가 어느 칸에 오는지 문서로 확인하지 못해 이름으로 찾는다."""
    if isinstance(value, dict):
        for k, v in value.items():
            yield from walk(v, str(k))
    elif isinstance(value, list):
        for v in value:
            yield from walk(v, key)
    else:
        yield key, value


NOT_POST_PHOTO = ("comment", "profile", "author", "user", "avatar")  # 댓글·작성자 얼굴 사진은 글 사진이 아니다


def images(post: dict) -> list[str]:
    def own(value):  # 댓글·프로필 칸 아래는 건너뛴다
        if isinstance(value, dict):
            for k, v in value.items():
                if not any(w in str(k).lower() for w in NOT_POST_PHOTO):
                    yield from own(v)
        elif isinstance(value, list):
            for v in value:
                yield from own(v)
        else:
            yield value
    return list(dict.fromkeys(v for v in own(post) if isinstance(v, str) and v.startswith("https://") and "fbcdn" in v.split("/")[2]))


def poster_text(post: dict) -> str:
    return "\n".join(v.strip() for k, v in walk(post) if "ocr" in k.lower() and isinstance(v, str) and v.strip())


def workplaces(texts: list[str]) -> list[bool]:
    out = subprocess.run(["node", "--no-warnings", "--experimental-strip-types", "--import", "./scripts/ts-extensionless-register.mjs", "--input-type=module", "-e", WORKPLACE_JS],
                         input=json.dumps(texts), capture_output=True, text=True, cwd=ROOT, timeout=60)
    if out.returncode:
        raise RuntimeError("근무지 판독 실패")
    return json.loads(out.stdout)


def summarize(posts: list[dict], find=workplaces) -> dict:
    import crawl_facebook as fb
    from job_criteria import has_enough_contact

    n = {k: 0 for k in ("글", "본문 있음", "본문 완결", "작성 시각 있음", "사진 있음", "사진 글자 있음", "구인 글", "연락처", "근무지", "연락처+근무지(본문)", "연락처+근무지(사진 글자 포함)")}
    n["글"] = len(posts)
    hiring = []
    for post in posts:
        text, pics, ocr = str(post.get("text") or ""), images(post), poster_text(post)
        whole = bool(text) and not fb.is_truncated_post(text)
        n["본문 있음"] += bool(text)
        n["본문 완결"] += whole
        n["작성 시각 있음"] += bool(post.get("time"))
        n["사진 있음"] += bool(pics)
        n["사진 글자 있음"] += bool(ocr)
        full = "\n".join(x for x in (text, ocr) if x)
        if full and not fb.early_verdict(full, True):
            hiring.append((text, full))
    n["구인 글"] = len(hiring)

    def contact(text: str) -> bool:  # 수집처 시험의 연락처 = 전화·Zalo(이메일만 있는 글은 세지 않음, Lee 2026-11-30)
        job = fb.parse_post({"text": text, "location": LOCATION}) if text else {}
        return has_enough_contact(job.get("employer_phone"), job.get("contact_zalo"))

    places = find([t for pair in hiring for t in pair]) if hiring else []
    for i, (text, full) in enumerate(hiring):
        n["연락처"] += contact(full)
        n["근무지"] += places[2 * i + 1]
        n["연락처+근무지(본문)"] += contact(text) and places[2 * i]
        n["연락처+근무지(사진 글자 포함)"] += contact(full) and places[2 * i + 1]
    return n


def main() -> int:
    token = os.environ.get("APIFY_API_TOKEN", "").strip()
    if not token:
        print("APIFY_API_TOKEN 없음 — 시험하지 않음")
        return 1
    try:
        posts, run = collect(token)
        counts = summarize(posts)
    except Exception as err:  # 오류 글에 받은 내용이 섞이지 않게 종류만 찍는다
        print(f"시험 실패: {err if type(err) is RuntimeError else type(err).__name__}")
        return 1
    print(f"실행 상태: {run['status']}")
    for name, value in counts.items():
        print(f"{name}: {value}")
    print(f"비용(USD): {run.get('usageTotalUsd', '알 수 없음')} (상한 {MAX_USD})")
    return 0 if run["status"] == "SUCCEEDED" and posts else 1


if __name__ == "__main__":
    sys.exit(main())
