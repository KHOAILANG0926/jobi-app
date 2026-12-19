"""Zalo Web에서 직접 선택한 채용 그룹의 현재 로드된 글 최대 20건을 한 번만 읽는다.

python crawler/crawl_zalo.py --group "그룹명"
기본은 로컬 확인. --check는 기존 받는 곳에 dry_run으로만 보낸다.
로그인 정보·대화 원문을 파일에 저장하지 않는다.
"""
import argparse
import hashlib
import re
import shutil
from datetime import date
from urllib.parse import urlsplit

from playwright.sync_api import sync_playwright, Error
import crawl_facebook as social
import intake_manual
import intake_send


def read_group(page, group):
    if urlsplit(page.url).netloc != "chat.zalo.me" or not page.url.startswith("https://"):
        raise ValueError("wrong_origin")
    # 한 번에 제목과 메시지를 읽어 대화 전환 중 다른 창의 글이 섞이지 않게 한다.
    rows = page.evaluate(r"""group => {
      const visible = e => e.getClientRects().length && getComputedStyle(e).visibility !== 'hidden'
      const titles = [...document.querySelectorAll('#header-title, #chatViewContainer .header-title, .header-title .truncate, #chatView .title-name')].filter(visible)
      const normalize = text => text.replace(/\u00a0/g, ' ').trim()
      const panes = [...document.querySelectorAll('#messageView')].filter(visible)
      if (!titles.length || titles.some(t => normalize(t.innerText) !== normalize(group)) || panes.length !== 1) return null
      return [...panes[0].querySelectorAll('.chat-item')].filter(visible).slice(-100).map(row => {
        const text = [...row.querySelectorAll('.text-message, .text-message__content')]
          .filter(t => visible(t) && !t.closest('.quote, .reply-message') && !t.parentElement.closest('.text-message'))
          .map(t => t.innerText.trim()).join('\n')
        return {id: row.dataset.messageId || row.id, text,
          day: row.querySelector('time[datetime]')?.getAttribute('datetime') || '',
          images: [...row.querySelectorAll('.image-message img, img.message-image')]
            .filter(t => visible(t) && !t.closest('.quote, .reply-message')).map(i => i.src)}
      })
    }""", group)
    if rows is None:
        raise ValueError("group_or_layout_mismatch")
    if not rows or not any(row["text"] for row in rows):
        raise ValueError("no_readable_messages")
    return rows


def jobs(rows, group):
    seen = set()
    for row in reversed(rows):
        text = row["text"]
        if social.early_verdict(text, not social.is_truncated_post(text)):
            continue
        key = row["id"]
        if not key or key in seen:
            continue
        seen.add(key)
        images = []
        for src in row["images"]:
            url = urlsplit(src)
            if url.scheme == "https" and url.netloc.endswith(".zadn.vn") and not url.username:
                images.append(src)
        try:
            posted = date.fromisoformat(row["day"]).isoformat()
        except ValueError:
            posted = ""
        job = intake_manual.build_job(text, images="\n".join(images), source="zalo", posted=posted)
        job["source_id"] = hashlib.sha256(f"{group}\0{key}".encode()).hexdigest()
        yield job
        if len(seen) == 20:
            break


def invite_url(value):
    if not re.fullmatch(r"https://zalo[.]me/g/[A-Za-z0-9_-]+/?", value):
        raise argparse.ArgumentTypeError("https://zalo.me/g/ 형식의 그룹 초대 링크가 필요합니다")
    return value


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--group", help="Zalo에 표시된 정확한 그룹 이름")
    parser.add_argument("--invite", type=invite_url, help="그룹 초대 링크를 별도 탭에 열기 (자동 가입 없음)")
    parser.add_argument("--check", action="store_true", help="접수 서버에 저장 없는 판정 요청")
    args = parser.parse_args()
    group = (args.group or "").strip()
    if (not group and not args.invite) or (args.check and not intake_send.has_key()):
        parser.error("그룹 이름과 --check 사용 시 INTAKE_RECEIVE_KEY가 필요합니다")
    with sync_playwright() as pw:
        browser = pw.chromium.launch(headless=False, executable_path=shutil.which("chromium"))
        if args.invite:
            preview = browser.new_page()
            reply = preview.goto(args.invite, wait_until="domcontentloaded")
            if not reply or not reply.ok:
                raise ValueError("invite_unavailable")
            if not group:
                group = input("초대 화면에 표시된 그룹 이름을 정확히 입력하세요: ").strip()
                if not group:
                    raise ValueError("missing_group")
        page = browser.new_page()
        page.goto("https://chat.zalo.me/", wait_until="domcontentloaded")
        input("Zalo에 로그인하고 지정한 채용 그룹을 열어 글이 표시되면 Enter를 누르세요. ")
        rows = read_group(page, group)
        browser.close()
    count = 0
    for job in jobs(rows, group):
        count += 1
        if args.check:
            status, result = intake_send.ask(job, dry_run=True)
            if status != 200 or result.get("status") != "dry_run":
                raise ValueError("dry_run_failed")
    print(f"읽은 메시지 {len(rows)}건 · 채용 후보 {count}건 · 서버 시험 {count if args.check else 0}건 · 저장 0건")


if __name__ == "__main__":
    try:
        main()
    except (Error, ValueError, EOFError) as exc:
        raise SystemExit(f"Zalo 수집 중단: {type(exc).__name__} (연결·그룹명·메시지 화면·접수 설정 확인)") from None
