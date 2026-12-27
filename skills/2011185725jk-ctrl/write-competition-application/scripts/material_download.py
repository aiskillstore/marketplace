"""Bounded HTTPS retrieval and format checks for approved, public competition materials.

Checks are a first pass, not malware scanning or a determination of reuse rights.
No cookies, browser sessions, office automation or executable content.
"""
from __future__ import annotations

import hashlib
import http.client
import io
import ipaddress
from pathlib import Path
import re
import socket
import ssl
import time
from urllib.parse import parse_qsl, quote, unquote, urljoin, urlsplit, urlunsplit
from urllib.request import getproxies, proxy_bypass
from zipfile import ZipFile

from lxml import etree
from PIL import Image

AGENT = "CompetitionMaterialDownload/1.0 (https://github.com/2011185725jk-ctrl/write-competition-application)"
FAKE_DNS = ipaddress.ip_network("198.18.0.0/24")
PAIRED_FAKE_IPV6 = ipaddress.ip_network("2001:2::/48")
SECRET = re.compile(
    r"token|password|secret|credential|signature|session|api[-_]?key|authorization|"
    r"^([a-z0-9]+[-_])*?(sig|sign|auth|key|jwt|policy|key-pair-id|expires|accesskeyid)$", re.I
)


def _hostname(name):
    host = name.encode("idna").decode("ascii").lower()
    if (not re.fullmatch(r"(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z][a-z0-9-]*", host)
            or host.endswith((".local", ".localhost", ".internal", ".lan", ".home", ".arpa", ".localdomain"))):
        raise ValueError("Expected a public DNS hostname")
    return host


def _public_url(url, allowed):
    if not isinstance(url, str) or re.search(r"[\s\\\x00-\x1f\x7f]", url):
        raise ValueError("Invalid URL")
    parsed = urlsplit(url)
    if (parsed.scheme != "https" or not parsed.hostname or parsed.port not in (None, 443)
            or "@" in parsed.netloc):
        raise ValueError("Public HTTPS on port 443 without credentials required")
    host = _hostname(parsed.hostname)
    if host not in allowed:
        raise ValueError(f"Unapproved download host: {host}")
    if any(SECRET.search(unquote(key)) for key, _ in parse_qsl(
            parsed.query.replace(";", "&"), keep_blank_values=True, max_num_fields=100)):
        raise ValueError("Signed or credential-bearing links are not public download URLs")
    path = quote(parsed.path or "/", safe="/:!$&'()*+,;=@%")
    query = quote(parsed.query, safe="/?:!$&'()*+,;=@%")
    return urlunsplit(("https", host, path, query, ""))


def _route(host):
    proxy = None
    configured = getproxies().get("https")
    if configured and not proxy_bypass(host):
        proxy = urlsplit(configured)
        if proxy.scheme != "http" or not proxy.hostname or "@" in proxy.netloc:
            raise ValueError("Expected an unauthenticated HTTP CONNECT proxy for HTTPS")
    local_proxy = proxy is not None and proxy.hostname in ("127.0.0.1", "::1", "localhost")
    answers = socket.getaddrinfo(host, 443, type=socket.SOCK_STREAM)
    if not answers:
        raise ValueError("No DNS addresses for download host")
    addresses = [ipaddress.ip_address(answer[4][0]) for answer in answers]
    # Some loopback proxies return paired IPv4/IPv6 benchmarking addresses.
    # Never connect to either address directly or accept an unrelated private answer.
    synthetic = local_proxy and any(ip in FAKE_DNS for ip in addresses)
    for ip in addresses:
        if synthetic and (ip in FAKE_DNS or ip in PAIRED_FAKE_IPV6):
            continue
        if ip in PAIRED_FAKE_IPV6:
            raise ValueError("Unpaired benchmark address")
        if not ip.is_global or ip.is_multicast or ip.is_reserved or ip.is_loopback:
            raise ValueError("Non-public download address")
    return proxy, answers[0][4][0]


def _remaining(deadline):
    left = deadline - time.monotonic()
    if left <= 0:
        raise TimeoutError("Material download time limit exceeded")
    return min(15.0, left)


def _connection(host, deadline):
    proxy, address = _route(host)
    context = ssl.create_default_context()
    if proxy is not None:
        conn = http.client.HTTPSConnection(proxy.hostname, proxy.port or 80,
                                            timeout=_remaining(deadline), context=context)
        conn.set_tunnel(host, 443)
        return conn
    # Pin the validated address, retaining the original host for TLS and HTTP.
    conn = http.client.HTTPSConnection(host, timeout=_remaining(deadline), context=context)
    with socket.create_connection((address, 443), timeout=_remaining(deadline)) as raw:
        conn.sock = context.wrap_socket(raw, server_hostname=host)
    return conn


def _read(response, max_bytes, deadline):
    length = response.getheader("Content-Length")
    if length is not None and (not length.isdigit() or int(length) > max_bytes):
        raise ValueError("Invalid or excessive declared file size")
    if response.getheader("Content-Encoding", "identity").lower() != "identity":
        raise ValueError("Unexpected HTTP content encoding")
    buf = bytearray()
    while len(buf) <= max_bytes:
        _remaining(deadline)
        chunk = response.read1(min(65536, max_bytes + 1 - len(buf)))
        if not chunk:
            break
        buf.extend(chunk)
    if not buf or len(buf) > max_bytes or (length is not None and len(buf) != int(length)):
        raise ValueError("Empty, truncated or oversized material")
    return bytes(buf)


def fetch_bytes(url: str, allowed_hosts: set[str], max_bytes: int = 25_000_000) -> tuple[bytes, str]:
    """Fetch a public URL, approving each redirect target independently before connecting."""
    if type(max_bytes) is not int or max_bytes < 1:
        raise ValueError("Supply a positive maximum file size")
    hosts = {_hostname(host) for host in allowed_hosts}
    deadline = time.monotonic() + 45
    for _ in range(4):
        url = _public_url(url, hosts)
        parsed = urlsplit(url)
        conn = _connection(parsed.hostname, deadline)
        try:
            path = parsed.path + ("?" + parsed.query if parsed.query else "")
            conn.request("GET", path, headers={"User-Agent": AGENT, "Connection": "close"})
            with conn.getresponse() as response:
                if response.status in {301, 302, 303, 307, 308}:
                    new = response.getheader("Location")
                    if not new:
                        raise ValueError("Missing redirect location")
                    url = urljoin(url, new)
                    continue
                if response.status != 200:
                    raise OSError(f"Download failed with HTTP {response.status}")
                return _read(response, max_bytes, deadline), url
        except http.client.HTTPException as exc:
            raise OSError("Invalid download response") from exc
        finally:
            conn.close()
    raise ValueError("Too many redirects")


def _image(data, min_width, min_height):
    formats = {"JPEG": "jpg", "PNG": "png", "WEBP": "webp"}
    with Image.open(io.BytesIO(data), formats=list(formats)) as im:
        if im.width * im.height > 60_000_000 or getattr(im, "n_frames", 1) != 1:
            raise ValueError("Image exceeds 60 megapixels or is animated")
        im.verify()
    with Image.open(io.BytesIO(data), formats=list(formats)) as im:
        im.load()
        w, h = im.size
        if im.getexif().get(274) in (5, 6, 7, 8):
            w, h = h, w
        if w < min_width or h < min_height:
            raise ValueError(f"Image {w} × {h} is below the requested resolution")
        return {"format": formats[im.format], "width": w, "height": h}


def _pdf(data):
    import pymupdf
    forbidden = re.compile(r"/(JavaScript|JS|Launch|EmbeddedFile[s]?|RichMedia|SubmitForm|ImportData|GoTo[RE]|XFA)\b")
    if b"%%EOF" not in data[-1024:]:
        raise ValueError("Missing PDF end marker")
    with pymupdf.open(stream=data, filetype="pdf") as doc:
        if (not doc.is_pdf or doc.needs_pass or doc.is_encrypted or doc.is_repaired or not doc.page_count
                or doc.page_count > 2500 or doc.xref_length() > 75_000 or doc.embfile_count()):
            raise ValueError("Locked, damaged, oversized or embedded-file PDF")
        for i in range(1, doc.xref_length()):
            if forbidden.search(doc.xref_object(i, compressed=True)):
                raise ValueError("Active content in PDF")
        return {"format": "pdf", "pages": doc.page_count}


# OOXML content types and part names must agree, independent of file extension.
PARTS = {
    "word/document.xml": ("docx", "wordprocessingml.document", "document", "body"),
    "xl/workbook.xml": ("xlsx", "spreadsheetml.sheet", "workbook", "sheets"),
    "ppt/presentation.xml": ("pptx", "presentationml.presentation", "presentation", "sldIdLst"),
}
BLOCKED_PART = re.compile(
    r"vbaproject|macroenabled|macrosheet|activex|oleobject|attachedtemplate|"
    r"externallinks?|embeddings/|connections\.xml|querytables/|"
    r"\.(exe|dll|com|bat|cmd|ps1|js|vbs|hta|lnk|bin|msi|scr|jar|xll|zip)$", re.I,
)


def _office(data):
    parser = etree.XMLParser(no_network=True, resolve_entities=False, load_dtd=False)
    with ZipFile(io.BytesIO(data)) as package:
        entries = package.infolist()
        if (len(entries) > 5000 or sum(e.file_size for e in entries) > 150_000_000
                or len({e.filename.casefold() for e in entries}) != len(entries)):
            raise ValueError("Oversized or ambiguous Office package")
        mains = PARTS.keys() & set(package.namelist())
        if len(mains) != 1:
            raise ValueError("Expected one Office main document")
        main = mains.pop()
        kind, mime, root_name, container = PARTS[main]
        expected = f"application/vnd.openxmlformats-officedocument.{mime}.main+xml"
        declared = linked = False
        for entry in entries:
            name = entry.filename
            # Standard Office templates can include a binary printer settings record.
            printer = re.fullmatch(r"(?:ppt|word|xl)/printerSettings/printerSettings\d+\.bin", name)
            if (entry.flag_bits & 1 or entry.file_size > 32_000_000 or name.startswith("/")
                    or ".." in name.split("/") or "\\" in name
                    or (not printer and BLOCKED_PART.search(unquote(name)))):
                raise ValueError("Unsafe Office package member")
            raw = package.read(entry)  # CRC check, never extract member paths.
            if raw.startswith((b"MZ", b"\xd0\xcf\x11\xe0")):
                raise ValueError("Embedded executable or OLE object")
            if not name.lower().endswith((".xml", ".rels", ".vml")):
                continue
            node = etree.fromstring(raw, parser)
            if node.getroottree().docinfo.doctype:
                raise ValueError("Document type declarations in Office XML are unsupported")
            if name == main:
                if (etree.QName(node).localname != root_name
                        or node.find("{*}" + container) is None):
                    raise ValueError("Invalid Office document root")
            elif name == "[Content_Types].xml":
                for part in node:
                    mime_type = part.get("ContentType", "")
                    if BLOCKED_PART.search(mime_type):
                        raise ValueError("Active Office content type")
                    if part.get("PartName") == "/" + main and mime_type == expected:
                        declared = True
            elif name.lower().endswith(".rels"):
                for rel in node:
                    target, rel_type = rel.get("Target", ""), rel.get("Type", "")
                    if name == "_rels/.rels" and rel_type.endswith("/officeDocument") and target.lstrip("/") == main:
                        linked = True
                    if BLOCKED_PART.search(rel_type):
                        raise ValueError("Active Office relationship")
                    if rel.get("TargetMode", "").lower() == "external":
                        if not (rel_type.endswith("/hyperlink") and urlsplit(target).scheme in ("https", "http", "mailto")):
                            raise ValueError("External Office resource")
            field_text = "".join(node.xpath('//*[local-name()="instrText" or local-name()="f"]/text()'
                                             ' | //@*[local-name()="instr"]'))
            if re.search(r"\b(DDE(?:AUTO)?|INCLUDETEXT|INCLUDEPICTURE|WEBSERVICE|REGISTER\.ID|EXEC|CALL)\b", field_text, re.I):
                raise ValueError("Active Office field")
        if not (declared and linked):
            raise ValueError("Missing Office package metadata")
        return {"format": kind}


def store_file(data: bytes, folder: Path, role: str, min_width: int = 0, min_height: int = 0) -> dict:
    """Validate bytes first, then keep the unmodified source in a content-addressed file."""
    if not data or role not in ("image", "template", "winner"):
        raise ValueError("Missing content or invalid role")
    try:
        if role == "image":
            info = _image(data, min_width, min_height)
        elif data.startswith(b"%PDF-"):
            info = _pdf(data)
        elif data.startswith(b"PK\x03\x04"):
            info = _office(data)
        else:
            raise ValueError("Expected PDF or Office document, not HTML or other content")
    except ValueError:
        raise
    except Exception as exc:
        raise ValueError(f"Could not validate {role} data") from exc
    digest = hashlib.sha256(data).hexdigest()
    path = Path(folder).resolve() / f"{digest}.{info['format']}"
    path.parent.mkdir(parents=True, exist_ok=True)
    try:
        stream = path.open("xb")
    except FileExistsError:
        if path.is_symlink() or not path.is_file() or path.stat().st_size != len(data) or path.read_bytes() != data:
            raise ValueError("Existing destination differs from source")
    else:
        with stream:
            stream.write(data)
    return {**info, "path": str(path), "sha256": digest, "bytes": len(data)}
