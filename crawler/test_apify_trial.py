"""Apify 읽기 시험의 안전 확인(가짜 답, 외부 접속 없음): 건수·지출 상한, 결과 지우기, 기록에 원문·번호·열쇠가 안 남음."""
import contextlib
import io
from datetime import datetime, timezone
import unittest
from unittest.mock import patch

import apify_trial as t

GROUP = "https://www.facebook.com/groups/x"
PHONE = "0912000111"
FULL = f"Công ty ABC tuyển dụng công nhân, lương 9 triệu/tháng. Địa điểm làm việc: Lô C1, KCN Quế Võ 1, Bắc Ninh. LH {PHONE}"
NOW = datetime(2026, 12, 28, 12, tzinfo=timezone.utc)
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
    def setUp(self):
        env = patch.dict("os.environ", {"TRIAL_SCOPE":"one", "TRIAL_COMPARE":"true", "APIFY_API_TOKEN":"k"})
        env.start()
        self.addCleanup(env.stop)
        usage = patch.object(t, "monthly_usage", return_value=0)
        self.usage = usage.start()
        self.addCleanup(usage.stop)

    def test_budget_and_scope(self):
        with patch.object(t, "collect") as got:
            self.usage.return_value = 4.51
            self.assertEqual(t.main(), 1)
            self.usage.side_effect = KeyError()
            self.assertEqual(t.main(), 1)
            with patch.dict("os.environ", {"TRIAL_COMPARE":"false"}):
                self.assertEqual(t.main(), 1)
            got.assert_not_called()

    def test_overlap(self):
        import crawl_facebook as fb
        with patch.dict("os.environ", {"TRIAL_SCOPE":"new"}), patch.object(t, "CANDIDATES", [{"url":fb.TARGETS[0]["url"].rstrip("/") + "/?ref=group"}]), patch.object(t, "collect") as got:
            self.assertEqual(t.main(), 1)
            got.assert_not_called()

    def test_limits_and_cleanup(self):
        request, log = api()
        posts, _ = t.collect("k", GROUP, request, lambda s: None)
        self.assertEqual(len(posts), 3)
        _, _, body, query = log[0]
        self.assertEqual((body["resultsLimit"], query["maxItems"], query["maxTotalChargeUsd"]), (20, 20, 0.5))
        self.assertEqual(body["startUrls"], [{"url": GROUP}])
        self.assertEqual(log[-1][:2], ("DELETE", "/datasets/d1"))

    def test_stops_a_run_that_never_ends(self):
        request, log = api("RUNNING")
        t.collect("k", GROUP, request, lambda s: None)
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
            t.collect("k", GROUP, flaky, lambda s: None)
        self.assertEqual(log[-1][:2], ("DELETE", "/datasets/d1"))

    def test_email_only_is_not_a_contact(self):
        n = t.summarize([{"text": FULL.replace(PHONE, "tuyendung@example.com")}], "Bắc Ninh", set())
        self.assertEqual((n["구인 글"], n["연락처"], n["연락처+근무지(본문)"]), (1, 0, 0))

    def test_comment_avatar_is_not_a_post_photo(self):
        post = {"text": FULL, "topComments": [{"text": "ok", "profilePicture": "https://scontent.xx.fbcdn.net/me.jpg"}]}
        self.assertEqual(t.images(post), [])
        self.assertEqual(t.summarize([post], "Bắc Ninh", set(), now=NOW)["사진 있음"], 0)
        self.assertEqual(len(t.images(POSTS[0])), 1)

    def test_comment_poster_text_is_not_the_posts(self):
        self.assertEqual(t.poster_text({"text": "x", "topComments": [{"ocrText": "KCN Quế Võ 1"}]}), "")

    def test_repost_and_old_post_are_not_new(self):
        seen = set()
        key = "그중 3일 안·처음 보는 글"
        self.assertEqual(t.summarize([POSTS[0], POSTS[0]], "Bắc Ninh", seen, now=NOW)[key], 1)
        self.assertEqual(t.summarize([POSTS[0]], "Hà Nội", seen, now=NOW)[key], 0)
        self.assertEqual(t.summarize([{**POSTS[0], "time": "2026-12-20T00:00:00Z"}], "Bắc Ninh", set(), now=NOW)[key], 0)

    def test_all_groups_stop_before_the_total_limit(self):
        def fake(token, group):
            return [], {"status": "SUCCEEDED", "usageTotalUsd": 0.4}
        out = io.StringIO()
        with patch.dict("os.environ", {"APIFY_API_TOKEN": "k", "TRIAL_SCOPE": "all"}), patch.object(t, "collect", side_effect=fake) as got, contextlib.redirect_stdout(out):
            self.assertEqual(t.main(), 1)
        self.assertEqual(got.call_count, 6)
        self.assertIn("전체 지출 상한", out.getvalue())

    def test_splits_hiring_from_sales_and_job_seekers(self):
        posts = [POSTS[0], {"text": "Thanh lý tủ lạnh giá rẻ, ship tận nơi"}, {"text": "Em đang tìm việc làm ở Bắc Ninh ạ"}, {"attachments": []}]
        n = t.summarize(posts, "Bắc Ninh", set(), now=NOW)
        self.assertEqual((n["구인 글"], n["판매·광고·잡담"] + n["구직 글"], n["글자 없음"]), (1, 2, 1))
        self.assertIn("구인 글 비율 25%", t.ratios(n))

    def test_candidates_are_new_groups(self):
        import crawl_facebook as fb
        known = {x["url"].rstrip("/").rsplit("/", 1)[-1] for x in fb.TARGETS}
        ids = [x["url"].rsplit("/", 1)[-1] for x in t.CANDIDATES]
        self.assertEqual((len(set(ids)), known & set(ids)), (10, set()))
        with patch.dict("os.environ", {"APIFY_API_TOKEN": "k", "TRIAL_SCOPE": "new"}), patch.object(t, "collect", return_value=([], {"status": "SUCCEEDED", "usageTotalUsd": 0})) as got, contextlib.redirect_stdout(io.StringIO()):
            t.main()
        self.assertEqual([c.args[1] for c in got.call_args_list], [x["url"] for x in t.CANDIDATES])

    def test_counts_use_the_real_readers(self):
        n = t.summarize(POSTS, "Bắc Ninh", set(), now=NOW)
        self.assertEqual((n["글"], n["본문 완결"], n["작성 시각 있음"], n["사진 있음"], n["사진 글자 있음"]), (3, 2, 1, 1, 2))
        self.assertEqual((n["연락처+근무지(본문)"], n["연락처+근무지(사진 글자 포함)"]), (1, 2))

    def test_log_has_no_post_text_or_key(self):
        request, _ = api()
        real, out = t.collect, io.StringIO()
        with patch.dict("os.environ", {"APIFY_API_TOKEN": "secret-key"}), patch.object(t, "collect", lambda k, g: real(k, g, request, lambda s: None)), contextlib.redirect_stdout(out):
            self.assertEqual(t.main(), 0)
        for hidden in (PHONE, "ABC", "Quế Võ", "fbcdn", "secret-key"):
            self.assertNotIn(hidden, out.getvalue())

    def test_error_text_is_not_printed(self):
        def boom(token, group):
            raise ValueError(FULL)
        out = io.StringIO()
        with patch.dict("os.environ", {"APIFY_API_TOKEN": "k"}), patch.object(t, "collect", boom), contextlib.redirect_stdout(out):
            self.assertEqual(t.main(), 1)
        self.assertEqual(out.getvalue().strip(), "[Bắc Ninh timvieclamthembacninh] 실패: ValueError")


if __name__ == "__main__":
    unittest.main()
