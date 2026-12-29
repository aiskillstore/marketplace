"""Restrict files to this project and download only from a verified task response."""
import base64
import http.client
import ipaddress
import json
import os
from pathlib import Path
import re
import socket
import stat
import secrets
from contextlib import contextmanager
from urllib.parse import urlsplit
from auth import require, Stop

MIB = 1024 * 1024


def unique(pairs):
    require(len(dict(pairs)) == len(pairs), "Duplicate JSON field.")
    return dict(pairs)


OUTPUT = "kling_outputs"


def label(value):
    require(isinstance(value, str) and re.fullmatch(r"[A-Za-z0-9][A-Za-z0-9_-]{0,62}", value)
            and not re.fullmatch(r"(?i:con|prn|aux|nul|com[0-9]|lpt[0-9])", value),
            "Use a simple non-reserved job or file name with letters, digits, dash or underscore.")
    return value


def linked(p):
    return p.is_symlink() or (os.name == "nt" and p.exists() and
                              getattr(p.lstat(), "st_file_attributes", 0) & stat.FILE_ATTRIBUTE_REPARSE_POINT)


def project_input(name, suffixes, limit):
    require(isinstance(name, str) and name and not Path(name).anchor and ":" not in name
            and ".." not in Path(name).parts, "Select a file within this project.")
    p = Path(name)
    require(not any(linked(x) for x in [p, *p.parents]) and p.is_file()
            and p.resolve(strict=True).is_relative_to(Path.cwd().resolve())
            and p.suffix.lower() in suffixes and p.stat().st_nlink == 1,
            "Use a regular, unlinked project file of a supported type.")
    require(0 < p.stat().st_size <= limit, "Input size out of range.")
    return p


def local(name, suffixes, limit):
    p = project_input(name, suffixes, limit)
    with p.open("rb") as f:
        data = f.read(limit + 1)
    require(0 < len(data) <= limit, "Input too large.")
    return data


def plan(name):
    obj = json.loads(local(name, (".json",), 256 * 1024), object_pairs_hook=unique)
    require(isinstance(obj, dict), "Use one JSON object per shot.")
    return obj


def remote(url):
    require(isinstance(url, str) and url.isascii() and url.isprintable()
            and not re.search(r"[\s\\#]", url), "Use a direct HTTPS media URL.")
    u = urlsplit(url)
    require(u.scheme == "https" and u.hostname and u.username is None and u.password is None
            and u.port in (443, None) and "." in u.hostname and not u.hostname.endswith((".local", ".internal")),
            "Use a public HTTPS media URL without embedded credentials.")
    try:
        address = ipaddress.ip_address(u.hostname)
    except ValueError:
        require(re.fullmatch(r"[a-z0-9.-]+\.[a-z]{2,}", u.hostname), "Invalid media domain.")
    else:
        require(address.is_global and not address.is_multicast, "Invalid media host.")
    return u


def dimensions(b):
    if b.startswith(b"\x89PNG\r\n\x1a\n") and b[12:16] == b"IHDR":
        return int.from_bytes(b[16:20], "big"), int.from_bytes(b[20:24], "big")
    if b[:2] == b"\xff\xd8":
        i = 2
        while i+9 <= len(b) and b[i] == 255:
            i += 1
            while i < len(b) and b[i] == 255:
                i += 1
            if i+8 >= len(b):
                break
            if b[i] in (192, 193, 194):
                return int.from_bytes(b[i+6:i+8], "big"), int.from_bytes(b[i+4:i+6], "big")
            step = int.from_bytes(b[i+1:i+3], "big")
            if step < 2 or b[i] in (217, 218):
                break
            i += 1 + step
    return 0, 0


def picture(name):
    b = local(name, (".png", ".jpg", ".jpeg"), 30*MIB)
    w,h = dimensions(b)
    require(w > 0 and h > 0, "Choose a valid local PNG or JPEG.")
    require(300<=min(w,h) and w*h<=24000000 and max(w,h)*2<=min(w,h)*5,
            "Choose a 300px or larger frame within the stated size and aspect limits.")
    import io
    from PIL import Image
    kind="PNG" if name.lower().endswith(".png") else "JPEG"
    try:
        with Image.open(io.BytesIO(b), formats=[kind]) as im:
            require(im.size==(w,h) and getattr(im,"n_frames",1)==1,"Invalid frame.")
            im.verify()
        with Image.open(io.BytesIO(b), formats=[kind]) as im:
            im.load()
    except Exception:
        raise Stop("Use a complete single PNG or JPEG matching its extension.") from None
    return b


def output_name(name, suffix):
    require(isinstance(name, str) and suffix in (".png", ".jpg", ".mp4") and name.endswith(suffix),
            "Use a simple .png or .mp4 output name.")
    return label(name[:-len(suffix)]) + suffix


@contextmanager
def stage_output(name, suffix):
    """Accept a basename only. Publish complete files without replacing existing entries."""
    name = output_name(name, suffix)
    project = Path.cwd().resolve(strict=True)
    base = project / OUTPUT
    problem = "Use a private, unlinked kling_outputs directory in this project."
    require(not linked(base), problem)
    base.mkdir(mode=0o700, exist_ok=True)
    initial = base.lstat()
    require(stat.S_ISDIR(initial.st_mode) and not linked(base) and base.resolve(strict=True) == base
            and (os.name == "nt" or (initial.st_uid == os.getuid() and not initial.st_mode & 0o022)), problem)
    final = base / name
    require(not final.exists() and not linked(final), "Output exists. Keep the existing file.")
    temp = base / (".working-" + secrets.token_hex(16) + suffix)
    directory = None
    created = False

    def check_parent():
        require(not linked(base) and base.resolve(strict=True) == base
                and Path.cwd().resolve() == project and os.path.samestat(initial, base.lstat()), problem)

    try:
        flags = os.O_RDWR | os.O_CREAT | os.O_EXCL | getattr(os, "O_BINARY", 0)
        check_parent()
        if os.name == "posix":
            directory = os.open(OUTPUT, os.O_RDONLY | os.O_DIRECTORY | os.O_NOFOLLOW)
            require(os.path.samestat(initial, os.fstat(directory)), problem)
            fd = os.open(temp.name, flags | os.O_NOFOLLOW, 0o600, dir_fd=directory)
        else:
            fd = os.open(temp, flags, 0o600)
        created = True
        with os.fdopen(fd, "w+b") as stream:
            original = os.fstat(stream.fileno())
            check_parent()
            yield temp, stream
            stream.flush()
            os.fsync(stream.fileno())
        check_parent()
        info = temp.lstat()
        require(stat.S_ISREG(info.st_mode) and not linked(temp) and info.st_nlink == 1 and info.st_size
                and os.path.samestat(info, original), "Output was changed or empty.")
        if directory is not None:
            os.link(temp.name, name, src_dir_fd=directory, dst_dir_fd=directory, follow_symlinks=False)
        else:
            # On Windows rename refuses an existing destination.
            os.rename(temp, final)
            created = False
    except FileExistsError:
        raise Stop("Output exists. Keep the existing file.") from None
    finally:
        if directory is not None:
            try:
                if created:
                    os.unlink(temp.name, dir_fd=directory)
            finally:
                os.close(directory)
        elif created:
            check_parent()
            temp.unlink(missing_ok=True)


def save_result(row, receipt, job):
    """Accept only the authenticated, matching task. No URL parameter or redirects."""
    kind = receipt["kind"]
    echo = row.get("external_task_id") or row.get("external_id")
    require(kind in ("image","video") and row.get("status") == "succeeded" and
            receipt.get("task") and str(row.get("id")) == receipt["task"] and
            (not echo or echo == receipt["tracking"]), "Wrong task.")
    items = [x for x in row.get("outputs",[]) if x.get("type") == kind]
    require(len(items) == 1, "Expected a single matching result.")
    u = remote(items[0].get("url"))
    ips = [ipaddress.ip_address(x[4][0]) for x in socket.getaddrinfo(u.hostname, 443, type=socket.SOCK_STREAM)]
    require(ips and all(a.is_global and not a.is_multicast for a in ips), "Unsafe result address.")

    class MediaTLS(http.client.HTTPSConnection):
        def connect(self):
            raw = socket.create_connection((str(ips[0]), 443), timeout=90)
            self.sock = self._context.wrap_socket(raw, server_hostname=u.hostname)

    link = MediaTLS(u.hostname)
    try:
        link.request("GET", (u.path or "/") + ("?" + u.query if u.query else ""))
        response = link.getresponse()
        require(response.status == 200 and (response.length or response.chunked), "Cannot verify download.")
        size = response.length
        maximum = (1024 if kind == "video" else 30)*MIB
        require(size is None or 0 < size <= maximum, "Result size out of range.")
        header = response.read(32)
        if kind == "video":
            require(header[4:8] == b"ftyp", "Expected MP4.")
            ext = ".mp4"
        else:
            require(header.startswith((b"\x89PNG\r\n\x1a\n",b"\xff\xd8\xff")), "Expected PNG or JPEG.")
            ext = ".png" if header[0] == 137 else ".jpg"
        name = label(job)+ext
        with stage_output(name,ext) as (_,out):
            out.write(header)
            while True:
                block = response.read(131072)
                if not block:
                    break
                require(out.tell()+len(block) <= maximum, "Result too large.")
                out.write(block)
            require(out.tell()>32 and (size is None or size==out.tell()), "Incomplete result.")
        return OUTPUT+"/"+name
    finally:
        link.close()
