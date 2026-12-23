"""한국 페북 조사(korea_fb_survey) 오프라인 시험 — 네트워크·브라우저·열쇠 없이 판정만 본다.

- 중복 열쇠: 실제로 겹쳤던 글 2쌍(접힌 글 / 펼친 글)이 같은 열쇠, 다른 글은 다른 열쇠
- AI 답 거르기: 목록 밖 갈래·없는 번호는 버리고, 열쇠가 없으면 '분류 안 됨'
- 보고: 예전 낱말 갈래로 저장된 글은 'legacy'로 모여 표에서 사라지지 않음
- 검색 화면이 멈추거나 죽으면 그 단계만 실패로 세고 새 화면으로 잇는다(계정 잠금은 멈춤)
"""
from __future__ import annotations

import sys
import tempfile
import types
from pathlib import Path


class _Any(types.ModuleType):  # 브라우저·수집기 모듈 자리 채우기(이 시험은 그 기능을 쓰지 않음)
    def __getattr__(self, name):
        return "" if name.isupper() else (lambda *a, **k: None)  # 대문자 이름은 화면 읽기 JS 문자열


for _m in ("playwright", "playwright.async_api", "playwright_stealth", "crawl_facebook", "supabase"):
    sys.modules[_m] = _Any(_m)
sys.path.insert(0, str(Path(__file__).resolve().parent))

import korea_fb_survey as k  # noqa: E402

fails = []


def check(name, ok):
    print(("ok  " if ok else "FAIL") + " " + name)
    if not ok:
        fails.append(name)


# 1. 중복 열쇠 — 2026-11-11 조사에서 실제로 두 번 잡힌 글
a = "𝐒𝐚̂𝐦 𝐓𝐮̛𝐨̛𝐢 𝐧𝐚̀𝐨 𝐜𝐚̉ 𝐧𝐡𝐚̀ 𝐨̛𝐢𝐢𝐢Bên em sẵn đầy đủ các size sâm tươi từ 2 củ đến 10 củ/kg.Đủ tất cả các dòng:… 더 보기"
b = "𝐒𝐚̂𝐦 𝐓𝐮̛𝐨̛𝐢 𝐧𝐚̀𝐨 𝐜𝐚̉ 𝐧𝐡𝐚̀ 𝐨̛𝐢𝐢𝐢 Bên em sẵn đầy đủ các size sâm tươi từ 2 củ đến 10 củ/kg. Đủ tất cả các dòng: * Sâm thân dài"
c = "Ăn vặt không thể thiếu chân gà bà Tuyết nha cả nhàNay em về nhiều"
d = "Ăn vặt không thể thiếu chân gà bà Tuyết nha cả nhà Nay em về nhiều"
check("겹친 글 1쌍 같은 열쇠", k.dedupe_key(a) == k.dedupe_key(b))
check("겹친 글 2쌍 같은 열쇠", k.dedupe_key(c) == k.dedupe_key(d))
check("다른 글 다른 열쇠", k.dedupe_key("Cho em hỏi công ty này ổn không") != k.dedupe_key(c))

# 1-2. 글 끝 화면 단추 글자(2026-11-12 시험에서 본문 끝에 남음) — 잘림 표시 '더 보기'는 남김
check("댓글 단추 글자 지움", k.TAIL_RE.sub("", "e xin vi 댓글 더 보기 답글 3개 보기 답글 2개 보기") == "e xin vi")
check("잘림 표시 더 보기는 남김", k.TAIL_RE.sub("", "Bánh tráng… 더 보기") == "Bánh tráng… 더 보기")

# 2. AI 답 거르기
posts = [{"text": "Gà dai 7k/1 con"}, {"text": "Đi diện E9 đơn xây dựng thì có đợi lâu không"}, {"text": "x"}]
k._ai_call = lambda p: 'Đây: [{"i":0,"c":"sell","w":"kr"},{"i":1,"c":"di_han","w":"vn"},{"i":2,"c":"bogus","w":"kr"},{"i":9,"c":"sell"}]'
k.ai_classify(posts)
check("맞는 답은 반영", (posts[0]["class"], posts[0]["writer"]) == ("sell", "kr") and (posts[1]["class"], posts[1]["writer"]) == ("di_han", "vn"))
check("목록 밖 갈래는 분류 안 됨", posts[2]["class"] == "unclassified")
k._ai_call = lambda p: 'Kết quả [0] là bán hàng:\n```json\n[{"i":0,"c":"sell","w":"kr"},{"i":1,"c":"di_han","w":"vn"},{"i":2,"c":"li'
k.ai_classify(posts)
check("말이 붙고 중간에 끊긴 답도 읽은 만큼 반영", (posts[0]["class"], posts[1]["class"], posts[2]["class"]) == ("sell", "di_han", "unclassified"))
k._ai_call = lambda p: None
k.ai_classify(posts)
check("열쇠 없음 → 모두 분류 안 됨", all(p["class"] == "unclassified" and p["writer"] == "unk" for p in posts))

# 3. 보고 — 예전 낱말 갈래 글
rows = {
    k.KIND_POST: [{"payload": {"class": "company_q", "gid": "g1", "group": "G", "text": "cũ"}},
                  {"payload": {"class": "other", "gid": "g1", "group": "G", "text": "cũ regex"}},  # 이름은 같아도 writer 없음 = 예전 저장분
                  {"payload": {"class": "life", "writer": "kr", "gid": "g1", "group": "G", "text": "mới"}}],
    k.KIND_GROUP: [{"name": "g1", "meta": {"visits": 1}, "payload": {"members": 1000}}],
}
k._rows = lambda kind: rows.get(kind, [])
with tempfile.TemporaryDirectory() as tmp:
    res = k.report(str(Path(tmp) / "r.json"))
check("예전 갈래는 legacy로 모임", res["by_class"] == {"legacy": 2, "life": 1})

check("구인 글만 연락처·급여를 센다", k.job_stats([
    {"class": "job_offer", "text": "Tuyển nhà hàng 11.000w/1h, LH 010-0000-0000"},
    {"class": "job_offer", "text": "Cần người làm công ty Ansan, ib"},
    {"class": "sell", "text": "Bán gà 20.000w 010-0000-0000"}]) == {"posts": 2, "contact": 1, "pay": 1, "both": 1})

seen = {}
k.note_slots(seen, [{"pos": 1, "len": 80, "link": True}, {"pos": 2, "len": 0, "link": False}, {"pos": 3, "len": 5, "link": True}])
k.note_slots(seen, [{"pos": 1, "len": 0, "link": False}, {"pos": 5, "len": 90, "link": True}, {"pos": 6, "len": 0, "link": False}])
check("못 읽고 지나간 글을 센다", k.slot_summary(seen) == "글 칸 5개 중 읽음 2 · 짧거나 사진뿐 1 · 못 읽고 지나감 2")

# 4. 검색 화면 시간 한도 — 2026-11-12 첫 검색에서 215분 멈춘 사고
import asyncio  # noqa: E402


class _Page:
    url = "https://www.facebook.com/search/groups/?q=x"

    async def title(self):
        return "Facebook"

    async def close(self):
        pass


class _Ctx:
    async def new_page(self):
        return _Page()


async def _hang(page, query, scrolls):
    await asyncio.sleep(3600)


async def _noop(page):
    pass


k.search_groups, k.stealth_async, k.SEARCH_LIMIT_S = _hang, _noop, 0.2
old_page = _Page()
new_page, got = asyncio.run(k.search_limited(old_page, _Ctx(), "x"))
check("멈춘 검색은 한도에서 끊고 새 화면", got is None and new_page is not old_page)


async def _crash(page, query, scrolls):
    raise Exception("Locator.count: Target crashed")


async def _locked(page, query, scrolls):
    raise RuntimeError("checkpoint")


k.search_groups = _crash
new_page, got = asyncio.run(k.search_limited(old_page, _Ctx(), "x"))
check("화면이 죽으면 그 단계만 실패, 새 화면", got is None and new_page is not old_page)
k.search_groups = _locked
try:
    asyncio.run(k.search_limited(old_page, _Ctx(), "x"))
    check("계정 잠금은 멈춤(위로 전달)", False)
except RuntimeError:
    check("계정 잠금은 멈춤(위로 전달)", True)

if fails:
    sys.exit(f"{len(fails)}개 실패: {fails}")
print("모두 통과")
