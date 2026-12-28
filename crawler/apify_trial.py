"""Apify Facebook 그룹 읽기 시험 — 그룹마다 최대 20건, 저장 없음(#1925). TRIAL_SCOPE=one이면 박닌 1곳, all이면 수집 대상 그룹 전부, new면 새 후보 그룹(CANDIDATES) 한 번씩.

새 수집원 경로가 아니라 한 번 비교해 보는 수동 시험이다. 받는 곳(api/intake)·DB·AI로 보내지 않고, 판정은 지금 수집기 함수를 그대로 쓴다.
보내는 것은 공개 그룹 주소와 건수뿐(우리 Facebook 계정·쿠키는 쓰지 않음). 공개 저장소이므로 글·전화·이름·글 주소·열쇠는 찍지 않고 건수만 낸다.
받은 글은 화면·파일로 남기지 않고, 끝나면 Apify에 남은 결과도 지운다.
"""
from datetime import datetime, timedelta, timezone
import json
import math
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
MAX_POSTS = 20
MAX_USD = 0.5      # 그룹 하나의 지출 상한
TOTAL_USD = 2.5    # 한 번 실행 전체의 지출 상한 — 넘기 전에 남은 그룹을 읽지 않는다(월 무료 금액 안에서 끝나게)
WAIT_SECONDS = 600
MAX_AGE_DAYS = 3
MONTH_USD = 5.0
# 아직 수집하지 않는 후보(#1925, 2026-12-28) — 이 시험으로만 읽고, 쓸 만하면 crawl_facebook.TARGETS로 옮긴다
CANDIDATES = [{"url": f"https://www.facebook.com/groups/{g}", "location": place} for g, place in (
    ("618434384239519", "Hải Phòng"),
    ("469383163393248", "Hà Nội"),
    ("1143959033325053", "Hà Nội"),
    ("2299255660285107", "Bắc Ninh"),   # VSIP 공단
    ("963020182072578", "Hải Phòng"),
    ("600862782120900", "Toàn quốc"),   # 중국어 채용
    ("2450210102036091", "Hà Nội"),     # 학생
    ("1139504100627543", "Hà Nội"),     # 한국어 채용
    ("1570544850739226", "Toàn quốc"),  # 일본어 채용
    ("838587177542755", "Toàn quốc"),   # QA/QC
)]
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


def collect(token: str, group: str, request=call, sleep=time.sleep) -> tuple[list[dict], dict]:
    """그룹 하나 → (글 목록, 실행 정보). 기다리는 상한을 넘으면 실행을 멈추고, 어떤 경우든 남은 결과를 지운다."""
    run = request("POST", f"/acts/{ACTOR}/runs", token,
                  {"startUrls": [{"url": group}], "resultsLimit": MAX_POSTS, "viewOption": "CHRONOLOGICAL"},
                  {"maxItems": MAX_POSTS, "maxTotalChargeUsd": MAX_USD, "timeout": WAIT_SECONDS})["data"]
    path = f"/actor-runs/{run['id']}"
    try:
        for _ in range(WAIT_SECONDS // 10 + 6):
            if run["status"] in ENDED:
                break
            sleep(10)
            run = request("GET", path, token)["data"]
        items = request("GET", f"/datasets/{run['defaultDatasetId']}/items", token, None, {"limit": MAX_POSTS})
        return [p for p in items or [] if isinstance(p, dict) and not p.get("error")][:MAX_POSTS], run
    finally:
        steps = [("DELETE", f"/datasets/{run['defaultDatasetId']}", "남은 결과를 지우지")]
        if run["status"] not in ENDED:
            steps.insert(0, ("POST", f"{path}/abort", "실행을 멈추지"))
        for method, target, what in steps:  # 멈추기가 실패해도 지우기는 꼭 시도한다
            try:
                request(method, target, token)
            except RuntimeError as err:
                print(f"Apify {what} 못함: {err}")


NOT_POST = ("comment", "profile", "author", "user", "avatar")  # 댓글·작성자 칸의 사진과 글자는 글의 것이 아니다


def walk(value, key=""):
    """중첩된 값을 (칸 이름, 값)으로, 댓글·프로필 칸은 빼고 — 사진·사진 글자가 어느 칸에 오는지 문서로 확인하지 못해 이름으로 찾는다."""
    if isinstance(value, dict):
        for k, v in value.items():
            if not any(w in str(k).lower() for w in NOT_POST):
                yield from walk(v, str(k))
    elif isinstance(value, list):
        for v in value:
            yield from walk(v, key)
    else:
        yield key, value


def images(post: dict) -> list[str]:
    return list(dict.fromkeys(v for _, v in walk(post) if isinstance(v, str) and v.startswith("https://") and "fbcdn" in v.split("/")[2]))


def poster_text(post: dict) -> str:
    return "\n".join(v.strip() for k, v in walk(post) if "ocr" in k.lower() and isinstance(v, str) and v.strip())


def recent(post: dict, now: datetime) -> bool:
    try:
        at = datetime.fromisoformat(str(post.get("time")).replace("Z", "+00:00"))
    except ValueError:
        return False
    return now - (at if at.tzinfo else at.replace(tzinfo=timezone.utc)) <= timedelta(days=MAX_AGE_DAYS)


def workplaces(texts: list[str]) -> list[bool]:
    out = subprocess.run(["node", "--no-warnings", "--experimental-strip-types", "--import", "./scripts/ts-extensionless-register.mjs", "--input-type=module", "-e", WORKPLACE_JS],
                         input=json.dumps(texts), capture_output=True, text=True, cwd=ROOT, timeout=60)
    if out.returncode:
        raise RuntimeError("근무지 판독 실패")
    return json.loads(out.stdout)


def summarize(posts: list[dict], location: str, seen: set, find=workplaces, now: datetime | None = None) -> dict:
    """그룹 하나의 건수. seen = 이번 실행에서 앞서 센 글의 지문(여러 그룹에 올린 같은 글을 새 글로 두 번 세지 않게)."""
    import crawl_facebook as fb
    from job_criteria import has_enough_contact

    n = {k: 0 for k in ("글", "본문 있음", "본문 완결", "작성 시각 있음", "사진 있음", "사진 글자 있음", "구인 글", "구직 글", "판매·광고·잡담", "글자 없음", "연락처", "근무지", "연락처+근무지(본문)", "연락처+근무지(사진 글자 포함)", "그중 3일 안·처음 보는 글")}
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
        verdict = fb.early_verdict(full, True) if full else ("글자 없음",)
        if not verdict:
            hiring.append((text, full, post))
        else:
            n[{"self_promo": "구직 글", "글자 없음": "글자 없음"}.get(verdict[0], "판매·광고·잡담")] += 1
    n["구인 글"] = len(hiring)

    def contact(text: str) -> bool:  # 수집처 시험의 연락처 = 전화·Zalo(이메일만 있는 글은 세지 않음, Lee 2026-11-30)
        job = fb.parse_post({"text": text, "location": location}) if text else {}
        return has_enough_contact(job.get("employer_phone"), job.get("contact_zalo"))

    places = find([t for pair in hiring for t in pair[:2]]) if hiring else []
    for i, (text, full, post) in enumerate(hiring):
        n["연락처"] += contact(full)
        n["근무지"] += places[2 * i + 1]
        n["연락처+근무지(본문)"] += contact(text) and places[2 * i]
        if contact(full) and places[2 * i + 1]:
            n["연락처+근무지(사진 글자 포함)"] += 1
            mark = fb.text_fingerprint(full)
            n["그중 3일 안·처음 보는 글"] += recent(post, now or datetime.now(timezone.utc)) and mark not in seen
            seen.add(mark)
    return n


def ratios(n: dict) -> str:
    """받은 글 가운데 구인·비구인 비율(대표 2026-12-28 — 일자리가 주인 그룹인지)."""
    return " / ".join(f"{k} 비율 {round(100 * n[k] / n['글'])}%" for k in ("구인 글", "판매·광고·잡담", "구직 글", "글자 없음")) if n.get("글") else "글 없음"


def amount(value):
    if type(value) not in (float, int) or not math.isfinite(value) or value < 0:
        raise ValueError("비용 미확인")
    return value


def monthly_usage(token):
    return amount(call("GET", "/users/me/limits", token)["data"]["current"]["monthlyUsageUsd"])


def group_id(target):
    url = urllib.parse.urlsplit(target["url"])
    parts = urllib.parse.unquote(url.path).strip("/").split("/")
    if url.hostname not in ("facebook.com", "www.facebook.com", "m.facebook.com") or len(parts) < 2 or parts[0] != "groups" or not parts[1]:
        raise ValueError("그룹 주소 확인 필요")
    return parts[1].casefold()


def main() -> int:
    token = os.environ.get("APIFY_API_TOKEN", "").strip()
    if not token:
        print("APIFY_API_TOKEN 없음 — 시험하지 않음")
        return 1
    import crawl_facebook as fb

    scope = os.getenv("TRIAL_SCOPE", "new")
    if scope == "new":
        ids = [group_id(t) for t in CANDIDATES]
        if len(ids) != len(set(ids)) or set(ids).intersection(map(group_id, fb.TARGETS)):
            print("무료 수집처 또는 후보와 중복 — 실행 중지")
            return 1
        targets = CANDIDATES
    elif scope in ("one", "all") and os.getenv("TRIAL_COMPARE") == "true":
        targets = fb.TARGETS if scope == "all" else fb.TARGETS[:1]
    else:
        print("대조 시험은 compare 확인 필요")
        return 1
    baseline = None
    total, spent, seen, read = {}, 0.0, set(), 0
    for target in targets:
        name = f"{target['location']} {target['url'].rstrip('/').rsplit('/', 1)[-1]}"
        if spent + MAX_USD > TOTAL_USD:
            print(f"[{name}] 읽지 않음 — 전체 지출 상한 {TOTAL_USD}")
            break
        try:
            used = monthly_usage(token)
            if baseline is None:
                baseline = used
            # 사용량 반영 지연 중에도 이번 실행 비용을 빠뜨리지 않는다.
            if max(used, baseline + spent) + MAX_USD > MONTH_USD:
                print("월 무료 잔여액 부족 — 추가 호출 중지")
                return 1
            posts, run = collect(token, target["url"])
            cost = amount(run.get("usageTotalUsd"))
            spent += cost
            if cost > MAX_USD or run["status"] != "SUCCEEDED":
                raise ValueError("비용 또는 종료 상태 확인 필요")
            counts = summarize(posts, target["location"], seen)
        except Exception as err:
            print(f"[{name}] 실패: {type(err).__name__}")
            return 1
        read += bool(posts)
        print(f"[{name}] {run['status']} " + " / ".join(f"{k} {v}" for k, v in counts.items()) + f" / {ratios(counts)} / 비용 {cost}")
        for k, v in counts.items():
            total[k] = total.get(k, 0) + v
    print(f"합계({read}/{len(targets)}곳 읽음): " + " / ".join(f"{k} {v}" for k, v in total.items()) + f" / {ratios(total)} / 비용(USD) {spent:.3f}")
    return 0 if read else 1


if __name__ == "__main__":
    sys.exit(main())
