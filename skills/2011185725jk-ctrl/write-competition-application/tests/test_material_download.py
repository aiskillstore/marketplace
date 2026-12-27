"""No network. Validate synthetic downloads and simulated public HTTPS redirects."""
import hashlib
import io
from pathlib import Path
import sys
import tempfile
import unittest
from unittest.mock import MagicMock, patch
from zipfile import ZipFile

from docx import Document
from PIL import Image
import pymupdf

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "scripts"))
import material_download as dl


def connection(body, status=200, **headers):
    conn = MagicMock()
    resp = conn.getresponse.return_value.__enter__.return_value
    resp.status = status
    resp.getheader.side_effect = headers.get
    resp.read1.side_effect = io.BytesIO(body).read1
    return conn


class PublicRetrieval(unittest.TestCase):
    def test_unsafe_destinations_rejected_before_connecting(self):
        urls = ["http://event.org/x", "https://event.org:8443/x", "https://user@event.org/x",
                "https://event.org.evil.org/x", "https://event.org/x?X-Amz-Signature=abc",
                "https://event.org/x?one=1&%74oken=abc", "https://event.org/x?api_key=a"]
        with patch.object(dl, "_connection") as connect:
            for url in urls:
                with self.subTest(url=url), self.assertRaises(ValueError):
                    dl.fetch_bytes(url, {"event.org"})
            for host in ["localhost", "host.internal", "127.0.0.1", "198.18.0.1"]:
                with self.assertRaises(ValueError):
                    dl.fetch_bytes(f"https://{host}", {host})
            connect.assert_not_called()

    def test_proxy_exception_requires_local_connect_and_allowlisted_name(self):
        with patch.object(dl.socket, "getaddrinfo") as dns, patch.object(dl, "getproxies") as proxies, \
                patch.object(dl, "proxy_bypass", return_value=False) as bypass:
            dns.return_value = [(0, 0, 0, "", ("198.18.0.20", 443))]
            for proxy in ({}, {"https": "http://proxy.network.org:8888"}):
                proxies.return_value = proxy
                with self.assertRaises(ValueError):
                    dl._route("event.org")
            proxies.return_value = {"https": "http://127.0.0.1:7897"}
            self.assertEqual(dl._route("event.org")[0].port, 7897)
            ipv6 = (0, 0, 0, "", ("2001:2::44", 443, 0, 0))
            with patch.object(dl.socket, "getaddrinfo", return_value=[ipv6]), self.assertRaises(ValueError):
                dl._route("event.org")
            dns.return_value += [ipv6]
            self.assertEqual(dl._route("event.org")[0].port, 7897)
            bypass.return_value = True
            with self.assertRaises(ValueError):
                dl._route("event.org")
            bypass.return_value = False
            dns.return_value += [(0, 0, 0, "", ("192.168.0.1", 443))]
            with self.assertRaises(ValueError):
                dl._route("event.org")

    def test_redirects_require_explicit_host(self):
        first = connection(b"", 302, Location="https://cdn.org/图.png#fragment")
        with patch.object(dl, "_connection", return_value=first) as connect:
            with self.assertRaises(ValueError):
                dl.fetch_bytes("https://event.org", {"event.org"})
            self.assertEqual(connect.call_count, 1)
        second = connection(b"content")
        with patch.object(dl, "_connection", side_effect=[first, second]):
            data, url = dl.fetch_bytes("https://event.org", {"event.org", "cdn.org"})
        self.assertEqual(data, b"content")
        self.assertEqual(url, "https://cdn.org/%E5%9B%BE.png")
        self.assertNotIn("Cookie", second.request.call_args.kwargs["headers"])

    def test_size_checked_even_without_content_length(self):
        for body, headers in [(b"abcd", {}), (b"ab", {"Content-Length": "3"}),
                              (b"", {}), (b"a", {"Content-Length": "10"})]:
            with patch.object(dl, "_connection", return_value=connection(body, **headers)):
                with self.assertRaises(ValueError):
                    dl.fetch_bytes("https://event.org", {"event.org"}, max_bytes=3)


class MaterialFiles(unittest.TestCase):
    def setUp(self):
        temp = tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.folder = Path(temp.name)

    def test_image_orientation_and_exact_source_bytes(self):
        img = Image.new("RGB", (100, 60))
        exif = Image.Exif()
        exif[274] = 6
        stream = io.BytesIO()
        img.save(stream, format="JPEG", exif=exif)
        data = stream.getvalue()
        with self.assertRaises(ValueError):
            dl.store_file(data, self.folder, "image", min_width=61)
        info = dl.store_file(data, self.folder, "image", min_width=60, min_height=100)
        self.assertEqual((info["width"], info["height"]), (60, 100))
        digest = hashlib.sha256(data).hexdigest()
        target = self.folder / f"{digest}.jpg"
        self.assertEqual(Path(info["path"]), target.resolve())
        self.assertEqual(info["bytes"], len(data))
        self.assertEqual(target.read_bytes(), data)
        self.assertEqual(info, dl.store_file(data, self.folder, "image"))
        target.write_bytes(b"unrelated")
        with self.assertRaises(ValueError):
            dl.store_file(data, self.folder, "image")
        self.assertEqual(target.read_bytes(), b"unrelated")

    def test_animated_or_disguised_files_create_no_output(self):
        stream = io.BytesIO()
        frame = Image.new("RGB", (40, 20))
        frame.save(stream, format="PNG", append_images=[Image.new("RGB", frame.size, "white")], save_all=True)
        for data, role in [(stream.getvalue(), "image"), (b"<html>login</html>", "template"),
                           (b"PK\x03\x04bad", "template"), (b"%PDF-1.7\n", "winner"),
                           (b"MZ", "image"), (b"<svg/>", "image")]:
            with self.subTest(role=role), self.assertRaises(ValueError):
                dl.store_file(data, self.folder, role)
        self.assertEqual(list(self.folder.iterdir()), [])

    def test_pdf_pages_and_embedded_files(self):
        with pymupdf.open() as pdf:
            pdf.new_page()
            pdf.new_page()
            data = pdf.tobytes()
            self.assertEqual(dl.store_file(data, self.folder, "winner")["pages"], 2)
            pdf.embfile_add("note", b"not accepted")
            with self.assertRaises(ValueError):
                dl.store_file(pdf.tobytes(), self.folder, "winner")

    def test_office_structure_and_active_parts(self):
        buf = io.BytesIO()
        doc = Document()
        doc.add_paragraph("Entry")
        doc.save(buf)
        self.assertEqual(dl.store_file(buf.getvalue(), self.folder, "template")["format"], "docx")
        with ZipFile(buf, "a") as package:
            package.writestr("word/vbaProject.bin", b"placeholder")
        with self.assertRaises(ValueError):
            dl.store_file(buf.getvalue(), self.folder, "template")
        buf = io.BytesIO()
        with ZipFile(buf, "w") as package:
            package.writestr("word/document.xml", b"<document><body/></document>")
        with self.assertRaises(ValueError):
            dl.store_file(buf.getvalue(), self.folder, "template")


if __name__ == "__main__":
    unittest.main()
