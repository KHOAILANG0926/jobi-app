"""Muaban 로그인 화면 읽기 시험(muaban_login_probe)의 입력칸·낱말 읽기 시험 — 네트워크 없음."""
import unittest

import muaban_login_probe as p

HTML = (
    '<a href="/dang-nhap?next=/">Đăng nhập</a>'
    '<form><input type="tel" name="phone" placeholder="Số điện thoại" autocomplete="username">'
    '<input type="password" name="password" placeholder="Mật khẩu"></form>'
)


class LoginProbe(unittest.TestCase):
    def test_inputs_and_words(self):
        s = p.summarize(HTML)
        self.assertEqual([i["type"] for i in s["inputs"]], ["tel", "password"])
        self.assertEqual(s["words"].get("mật khẩu"), 1)
        self.assertIn("/dang-nhap?next=/", s["login_links"])

    def test_no_values_are_printed(self):
        s = p.summarize('<input type="text" name="q" value="0912345678">')
        self.assertNotIn("value", s["inputs"][0])
        self.assertNotIn("0912345678", str(s))


if __name__ == "__main__":
    unittest.main()
