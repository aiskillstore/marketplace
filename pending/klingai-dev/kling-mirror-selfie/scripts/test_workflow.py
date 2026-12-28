"""Offline regression tests: no credentials, network generation, or billing."""
import base64
import json
import struct
import tempfile
import threading
import unittest
import zlib
from pathlib import Path
from unittest.mock import patch
from urllib import error, request

import studio
from web_app import Bridge, Handler, ThreadingHTTPServer, quote


def png(width=360, height=640):
    def chunk(kind, data):
        return struct.pack(">I", len(data)) + kind + data + struct.pack(">I", zlib.crc32(kind + data) & 0xffffffff)
    return (b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", struct.pack(">IIBBBBB", width, height, 8, 2, 0, 0, 0))
            + chunk(b"IDAT", zlib.compress((b"\0" + b"\xff\xff\xff" * width) * height)) + chunk(b"IEND", b""))


class WorkflowTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.addCleanup(self.temp.cleanup)
        self.bridge = Bridge(self.temp.name)
        self.key = patch("studio.account.key_and_source", return_value=("offline-test-key", "test"))
        self.key.start()
        self.addCleanup(self.key.stop)
        self.region = patch("studio.account.region", return_value="cn")
        self.region.start()
        self.addCleanup(self.region.stop)
        result = self.bridge.dispatch("/api/upload", {"role": "garment", "data": base64.b64encode(png()).decode()})
        self.sid = result["session"]

    def payload(self, action="image"):
        return {"session": self.sid, "action": action, "prompt": "保持服装版型和颜色",
                "settings": {"resolution": "2k"} if action == "image" else {"duration": 15, "resolution": "1080p", "dynamic_range": "sdr"},
                "quote": {"rate": "0.1234", "currency": "CNY", "source": "离线测试报价"}, "first_confirmed": True}

    def preview(self, action="image"):
        with patch("studio.api", side_effect=AssertionError("preview must not call API")):
            return self.bridge.dispatch("/api/preview", self.payload(action))

    def submit(self, preview):
        return self.bridge.dispatch("/api/submit", {"session": self.sid, "action": preview["action"],
                   "review_id": preview["review_id"], "confirmed": True})

    def test_default_routes_and_specs(self):
        p = self.preview()
        self.assertEqual(p["route"], "/image-generation/kling-4.0")
        self.assertEqual(p["settings"]["aspect_ratio"], "9:16")
        self.assertEqual(p["generation_tasks"], 0)
        self.assertEqual(p["cost"]["amount"], "0.1234")
        self.bridge.dispatch("/api/upload", {"session": self.sid, "role": "first", "data": base64.b64encode(png()).decode()})
        v = self.preview("animate")
        self.assertEqual(v["route"], "/image-to-video/kling-4.0")
        self.assertEqual(v["settings"]["duration"], 15)
        self.assertNotIn("aspect_ratio", v["settings"])
        self.assertEqual(v["cost"]["amount"], "1.8510")

    def test_confirm_once_and_collect(self):
        p = self.preview()
        with patch("studio.api", return_value={"id": "test-image", "status": "submitted"}) as api:
            self.submit(p)
            with self.assertRaises(FileExistsError):
                self.submit(p)
            self.assertEqual(api.call_count, 1)
            body = api.call_args.args[3]
            self.assertTrue(body["options"]["external_task_id"])
        with self.assertRaises(ValueError):
            self.preview()
        with patch("studio.api", return_value=[{"id": "test-image", "status": "succeeded", "outputs": [{"type": "image", "url": "https://example.org/test.png"}], "usage": {"output_images": 1}}]), patch("studio.fetch_output", side_effect=lambda url, target: target.write_bytes(png())):
            result = self.bridge.dispatch("/api/collect", {"session": self.sid, "action": "image"})
            self.assertTrue(Path(result["file"]).exists())
            self.assertEqual(result["usage"]["output_images"], 1)
        self.assertIn("first", self.bridge.record(self.sid)["assets"])
        self.preview("animate")

    def test_video_download_and_cached_result(self):
        self.bridge.dispatch("/api/upload", {"session": self.sid, "role": "first", "data": base64.b64encode(png()).decode()})
        p = self.preview("animate")
        with patch("studio.api", return_value={"id": "test-video", "status": "submitted"}):
            self.submit(p)
        with patch("studio.api", return_value=[{"id": "test-video", "status": "succeeded", "outputs": [{"type": "video", "url": "https://example.org/test.mp4"}]}]), patch("studio.fetch_output", side_effect=lambda url, target: target.write_bytes(b"mock-mp4")):
            r = self.bridge.dispatch("/api/collect", {"session": self.sid, "action": "animate"})
            self.assertTrue(r["download_url"].endswith("/video?download=1"))
            self.assertIn("billing_note", r)
        with patch("studio.api", side_effect=AssertionError("cached result must not call API")):
            self.assertEqual(r, self.bridge.dispatch("/api/collect", {"session": self.sid, "action": "animate"}))

    def test_unknown_submission_recover_not_resubmit(self):
        p = self.preview()
        with patch("studio.api", side_effect=OSError("offline disconnect")):
            with self.assertRaisesRegex(ValueError, "提交结果待核对"):
                self.submit(p)
        with self.assertRaises(ValueError):
            self.preview()
        with self.assertRaises(ValueError):
            self.bridge.dispatch("/api/upload", {"session": self.sid, "role": "first", "data": base64.b64encode(png()).decode()})
        state = json.loads(Path(self.bridge.record(self.sid)["previews"]["image"].state).read_text())
        self.assertEqual(state["status"], "submission_unknown")
        self.assertTrue(state["external_task_id"])
        row = {"id": "recovered-image", "status": "processing", "external_id": state["external_task_id"]}
        with patch("studio.api", return_value=[row]) as api:
            result = self.bridge.dispatch("/api/collect", {"session": self.sid, "action": "image"})
            self.assertEqual(result["task_id"], "recovered-image")
            self.assertEqual(result["status"], "processing")
            self.assertEqual(api.call_count, 2)
            self.assertTrue(all(call.args[1].startswith("/tasks?") for call in api.call_args_list))

    def test_invalid_consent_and_stale_id(self):
        p = self.preview()
        with patch("studio.api", side_effect=AssertionError("must not submit")):
            with self.assertRaises(ValueError):
                self.bridge.dispatch("/api/submit", {"session": self.sid, "action": "image", "review_id": p["review_id"], "confirmed": False})
            newer = self.payload()
            newer["prompt"] += "自然光"
            self.bridge.dispatch("/api/preview", newer)
            with self.assertRaises(ValueError):
                self.submit(p)

    def test_invalid_specs_prices_and_first(self):
        for settings in ({"duration": 15, "resolution": "720p", "dynamic_range": "hdr"}, {"duration": 2}, {"duration": 15.5}, {"aspect_ratio": "9:16"}):
            self.bridge.dispatch("/api/upload", {"session": self.sid, "role": "first", "data": base64.b64encode(png()).decode()})
            p = self.payload("animate")
            p["settings"] = settings
            with self.assertRaises(ValueError):
                self.bridge.dispatch("/api/preview", p)
        for rate in ("NaN", "Infinity", "0", "-1", "bad"):
            with self.assertRaises(ValueError):
                quote({"rate": rate, "source": "test", "currency": "CNY"}, "image", {})
        with self.assertRaises(ValueError):
            self.bridge.dispatch("/api/upload", {"session": self.sid, "role": "first", "data": base64.b64encode(png(400, 400)).decode()})
        p = self.payload("animate")
        p["first_confirmed"] = False
        with self.assertRaises(ValueError):
            self.bridge.dispatch("/api/preview", p)

    def test_http_bridge_rejects_cross_origin(self):
        server = ThreadingHTTPServer(("127.0.0.1", 0), Handler)
        server.bridge = self.bridge
        server.token = "offline-csrf-token"
        server.expected_host = "127.0.0.1:" + str(server.server_port)
        server.origin = "http://" + server.expected_host
        thread = threading.Thread(target=server.serve_forever, daemon=True)
        thread.start()
        try:
            with request.urlopen(server.origin, timeout=2) as response:
                self.assertIn(server.token.encode(), response.read())
            req = request.Request(server.origin + "/api/preview", data=json.dumps(self.payload()).encode(), headers={"Content-Type": "application/json", "Origin": "https://untrusted.example", "X-Mirror-Token": server.token})
            with self.assertRaises(error.HTTPError) as caught:
                request.urlopen(req, timeout=2)
            self.assertEqual(caught.exception.code, 403)
            req.headers["Origin"] = server.origin
            with request.urlopen(req, timeout=2) as response:
                self.assertEqual(json.load(response)["status"], "awaiting_confirmation")
        finally:
            server.shutdown()
            server.server_close()
            thread.join()


if __name__ == "__main__":
    unittest.main(verbosity=2)
