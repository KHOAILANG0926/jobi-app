"""Apify 읽기 시험의 안전 확인(가짜 답, 외부 접속 없음): 건수·지출 상한, 결과 지우기, 기록에 원문·번호·열쇠가 안 남음."""
import contextlib
import io
import unittest
from unittest.mock import patch

import apify_trial as t

PHONE = "0912000111"
FULL = f"Công ty ABC tuyển dụng công nhân, lương 9 triệu/tháng. Địa điểm làm việc: Lô C1, KCN Quế Võ 1, Bắc Ninh. LH {PHONE}"
POSTS = [
    {"text": FULL, "time": "2026-12-28T00:00:00Z", "attachments": [{"image": {"uri": "https://scontent.xx.fbcdn.net/a.jpg"}, "ocrText": "chữ trong ảnh"}]},
    {"text": f"Cần tuyển gấp nhân viên bán hàng lương 8 triệu, LH {PHONE}", "attachments": [{"ocrText": "Địa điểm làm việc: Lô C1, KCN Quế Võ 1, Bắc Ninh"}]},
    {"text": "Tuyển công nhân lương cao …"},
]


def api(status="SUCCEEDED"):
    log = []

    def request(method, path, token, body=None, query=None):
        log.append((method, path, body, query))
        if path.endswith("/items"):
            return POSTS
        return {"data": {"id": "r1", "status": status, "defaultDatasetId": "d1", "usageTotalUsd": 0.1}}
    return request, log


class ApifyTrial(unittest.TestCase):
    def test_limits_and_cleanup(self):
        request, log = api()
        posts, _ = t.collect("k", request, lambda s: None)
        self.assertEqual(len(posts), 3)
        _, _, body, query = log[0]
        self.assertEqual((body["resultsLimit"], query["maxItems"], query["maxTotalChargeUsd"]), (20, 20, 0.5))
        self.assertEqual(body["startUrls"], [{"url": t.GROUP}])
        self.assertEqual(log[-1][:2], ("DELETE", "/datasets/d1"))

    def test_stops_a_run_that_never_ends(self):
        request, log = api("RUNNING")
        t.collect("k", request, lambda s: None)
        self.assertIn(("POST", "/actor-runs/r1/abort"), [x[:2] for x in log])
        self.assertEqual(log[-1][0], "DELETE")

    def test_deletes_even_when_abort_fails(self):
        request, log = api("RUNNING")

        def flaky(method, path, *rest):
            got = request(method, path, *rest)
            if path.endswith("/abort"):
                raise RuntimeError("Apify HTTP 503")
            return got
        with contextlib.redirect_stdout(io.StringIO()):
            t.collect("k", flaky, lambda s: None)
        self.assertEqual(log[-1][:2], ("DELETE", "/datasets/d1"))

    def test_email_only_is_not_a_contact(self):
        n = t.summarize([{"text": FULL.replace(PHONE, "tuyendung@example.com")}])
        self.assertEqual((n["구인 글"], n["연락처"], n["연락처+근무지(본문)"]), (1, 0, 0))

    def test_comment_avatar_is_not_a_post_photo(self):
        post = {"text": FULL, "topComments": [{"text": "ok", "profilePicture": "https://scontent.xx.fbcdn.net/me.jpg"}]}
        self.assertEqual(t.images(post), [])
        self.assertEqual(t.summarize([post])["사진 있음"], 0)
        self.assertEqual(len(t.images(POSTS[0])), 1)

    def test_counts_use_the_real_readers(self):
        n = t.summarize(POSTS)
        self.assertEqual((n["글"], n["본문 완결"], n["작성 시각 있음"], n["사진 있음"], n["사진 글자 있음"]), (3, 2, 1, 1, 2))
        self.assertEqual((n["연락처+근무지(본문)"], n["연락처+근무지(사진 글자 포함)"]), (1, 2))

    def test_log_has_no_post_text_or_key(self):
        request, _ = api()
        real, out = t.collect, io.StringIO()
        with patch.dict("os.environ", {"APIFY_API_TOKEN": "secret-key"}), patch.object(t, "collect", lambda k: real(k, request, lambda s: None)), contextlib.redirect_stdout(out):
            self.assertEqual(t.main(), 0)
        for hidden in (PHONE, "ABC", "Quế Võ", "fbcdn", "secret-key"):
            self.assertNotIn(hidden, out.getvalue())

    def test_error_text_is_not_printed(self):
        def boom(token):
            raise ValueError(FULL)
        out = io.StringIO()
        with patch.dict("os.environ", {"APIFY_API_TOKEN": "k"}), patch.object(t, "collect", boom), contextlib.redirect_stdout(out):
            self.assertEqual(t.main(), 1)
        self.assertEqual(out.getvalue().strip(), "시험 실패: ValueError")


if __name__ == "__main__":
    unittest.main()
