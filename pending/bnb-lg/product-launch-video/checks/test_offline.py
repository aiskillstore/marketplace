"""Small installed-skill checks using only Python's standard library and synthetic inputs."""

import io
import json
import os
from pathlib import Path
import sys
import tempfile
import time
import unittest
from unittest.mock import patch, Mock
from contextlib import redirect_stdout, redirect_stderr

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "scripts"))
import leaplark as ll


class StandaloneTests(unittest.TestCase):
    def setUp(self):
        self.root = Path(self.enterContext(tempfile.TemporaryDirectory()))
        self.prompt = self.root / "shot.txt"
        self.prompt.write_text("A green desk lamp.")
        self.enterContext(patch.dict(os.environ, {}, clear=True))
        self.http = self.enterContext(patch.object(ll.http.client, "HTTPSConnection"))
        self.key = self.enterContext(
            patch.object(ll, "credential", side_effect=AssertionError("Unexpected key access"))
        )

    def invoke(self, args, code=0, tty=False):
        stream = io.StringIO()
        with (
            redirect_stdout(stream),
            redirect_stderr(stream),
            patch.object(stream, "isatty", return_value=tty),
        ):
            result = ll.main(["--prompt-file", str(self.prompt), *args])
        self.assertEqual(result, code, stream.getvalue())
        return stream.getvalue()

    def test_unverified_spending_stops_in_all_modes(self):
        brief = self.root / "brief.json"
        board = self.root / "board.png"
        brief.write_text('{"shots":[{"type":"reveal"}]}')
        board.write_bytes(b"\x89PNG\r\n\x1a\n")
        price = dict(
            checked_utc="fixture",
            refresh_at=int(time.time()) + 600,
            currency="USD",
            unit="million_output_tokens",
            usd_per_million="1.50",
            example_tokens=40000,
            estimate_usd="0.060000",
        )
        with (
            patch.object(ll, "quote", return_value=price),
            patch.object(ll.shutil, "which", return_value="fixture"),
        ):
            for mode, flags in (
                ("reviewed", ["--budget-usd", "0.10"]),
                ("inline-budget", ["--budget-usd", "0.10"]),
                ("inline-model", ["--requested-model", ll.MODEL]),
            ):
                folder = self.root / mode
                args = [
                    "--out",
                    str(folder),
                    "--brief",
                    str(brief),
                    "--storyboard",
                    str(board),
                    "--authorization-source",
                    mode,
                    *flags,
                ]
                scope = json.loads(self.invoke(["--check-price", *args]))
                self.assertEqual(
                    scope["mode"], "awaiting_human_approval" if mode == "reviewed" else "inline_scope"
                )
                self.assertEqual(
                    scope["budget_usd"], price["estimate_usd"] if mode == "inline-model" else "0.10"
                )
                self.assertNotIn(self.prompt.read_text(), (folder / "quote.json").read_text())
                error = self.invoke(
                    [
                        "--execute",
                        *args,
                        "--approve-sha256",
                        scope["approval_sha256"],
                        "--available-usd",
                        "1",
                        "--confirm-authorized",
                    ],
                    1,
                )
                self.assertIn("No independent authorization", error)
                self.assertFalse((folder / "intent.json").exists())
        self.key.assert_not_called()
        self.http.assert_not_called()

    def test_explicit_preview_only_in_terminal(self):
        self.assertNotIn(self.prompt.read_text(), self.invoke([]))
        self.assertNotIn(self.prompt.read_text(), self.invoke(["--inspect-prompt"], 1))
        result = json.loads(self.invoke(["--inspect-prompt"], tty=True))
        self.assertEqual(result["destination"], "https://api.leaplark.ai/v1/video/generations")
        self.assertEqual(result["outbound_body"]["content"][0]["text"], self.prompt.read_text())
        self.assertEqual(result["request_sha256"], json.loads(self.invoke([]))["request_sha256"])
        self.assertFalse(result["submitted"])
        self.key.assert_not_called()
        self.http.assert_not_called()

    def test_reject_inherited_proxy_and_trust(self):
        for name in (
            "hTTps_PrOxY",
            "ALL_PROXY",
            "SSL_CERT_FILE",
            "SSL_CERT_DIR",
            "CURL_CA_BUNDLE",
            "REQUESTS_CA_BUNDLE",
            "SSLKEYLOGFILE",
            "OPENSSL_CONF",
        ):
            with patch.dict(os.environ, {name: "fixture"}), self.assertRaises(ll.Stop):
                ll.public(ll.PUBLIC[0])
        self.http.assert_not_called()

    def test_anonymous_fixed_origin_no_redirects(self):
        session = self.http.return_value
        reply = Mock(status=200)
        reply.read.return_value = b'{"fixture":true}'
        session.getresponse.return_value = reply
        with (
            patch.object(ll.ssl.SSLContext, "load_verify_locations"),
            patch.object(Path, "is_file", return_value=True),
        ):
            self.assertTrue(ll.public(ll.PUBLIC[0])["fixture"])
            self.assertEqual(self.http.call_args.args[0], "leaplark.ai")
            session.request.assert_called_once_with("GET", "/docs/ai.json")
            self.assertTrue(self.http.call_args.kwargs["context"].check_hostname)
            reply.status = 302
            with self.assertRaises(ll.Stop):
                ll.public(ll.PUBLIC[0])
            self.assertEqual(session.request.call_count, 2)
            self.assertEqual(session.close.call_count, 2)
        self.key.assert_not_called()


if __name__ == "__main__":
    unittest.main()
