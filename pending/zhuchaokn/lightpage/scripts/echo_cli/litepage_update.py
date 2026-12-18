"""Update a standalone LightPage Skill from the official verified release."""

import ast
import ctypes
import fcntl
import hashlib
import io
import json
import os
import re
import shutil
import stat
import subprocess
import sys
import tempfile
import time
from pathlib import Path
from urllib.error import HTTPError, URLError
from urllib.parse import urlsplit
from urllib.request import HTTPRedirectHandler, Request, build_opener
from zipfile import BadZipFile, ZipFile

MANIFEST = "https://lightpage.hqdx.store/v1/hosting/skill-release"
DOWNLOAD = "https://api.skillhub.cn/api/v1/download?slug=lightpage&namespace=user_063afd65&version="
ENTRY = Path("scripts/litepage.py")
VERSION = Path("scripts/echo_cli/skill_version.py")


class ReleaseRedirect(HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        target = urlsplit(newurl)
        if (
            req.full_url.startswith(DOWNLOAD)
            and target.scheme == "https"
            and target.netloc == "skillhub-1388575217.cos.accelerate.myqcloud.com"
        ):
            return super().redirect_request(req, fp, code, msg, headers, newurl)
        raise RuntimeError("Unexpected redirect for the LightPage release")


def fetch(url, limit, headers=None):
    try:
        request = Request(url, headers=headers or {})
        with build_opener(ReleaseRedirect()).open(request, timeout=15) as response:
            deadline = time.monotonic() + 45
            content = bytearray()
            while True:
                chunk = response.read1(65536)
                if not chunk:
                    return bytes(content)
                content.extend(chunk)
                if len(content) > limit or time.monotonic() > deadline:
                    raise RuntimeError("LightPage release download exceeded its limits")
    except HTTPError as exc:
        raise RuntimeError("LightPage release request failed (HTTP {})".format(exc.code)) from None
    except URLError:
        raise RuntimeError("Could not connect to the official LightPage release service") from None


def version(value):
    if (
        not isinstance(value, str)
        or len(value) > 32
        or not re.fullmatch(r"[0-9]+\.[0-9]+\.[0-9]+", value)
    ):
        raise RuntimeError("Invalid LightPage Skill version")
    return tuple(int(part) for part in value.split("."))


def installed_version(root):
    path = root / VERSION
    if path.is_symlink() or not path.is_file() or path.stat().st_size > 4096:
        raise RuntimeError("Missing LightPage Skill version file")
    try:
        for statement in ast.parse(path.read_text(encoding="utf-8")).body:
            if isinstance(statement, ast.Assign) and any(
                isinstance(name, ast.Name) and name.id == "LITEPAGE_SKILL_VERSION"
                for name in statement.targets
            ):
                value = ast.literal_eval(statement.value)
                version(value)
                return value
    except (SyntaxError, ValueError):
        pass
    raise RuntimeError("Invalid LightPage Skill version file")


def unpack(data, destination):
    try:
        with ZipFile(io.BytesIO(data)) as archive:
            entries = archive.infolist()
            if len(entries) > 128 or sum(entry.file_size for entry in entries) > 16 * 1024**2:
                raise RuntimeError("LightPage ZIP exceeds installation limits")
            seen = set()
            for entry in entries:
                name = entry.filename.rstrip("/")
                parts = name.split("/")
                kind = stat.S_IFMT(entry.external_attr >> 16)
                if (
                    any(part in ("", ".", "..") for part in parts)
                    or "\\" in name
                    or ":" in name
                    or len(name) > 256
                    or kind not in (0, stat.S_IFDIR if entry.is_dir() else stat.S_IFREG)
                    or name.casefold() in seen
                ):
                    raise RuntimeError("Invalid file in LightPage ZIP")
                seen.add(name.casefold())
                path = destination.joinpath(*parts)
                if entry.is_dir():
                    path.mkdir(parents=True, exist_ok=True)
                else:
                    path.parent.mkdir(parents=True, exist_ok=True)
                    with archive.open(entry) as source, path.open("xb") as output:
                        shutil.copyfileobj(source, output)
    except BadZipFile:
        raise RuntimeError("Invalid LightPage ZIP") from None


def exchange(first, second):
    """Swap directories atomically so readers always see an installed package."""
    libc = ctypes.CDLL(None, use_errno=True)
    first, second = os.fsencode(first), os.fsencode(second)
    if sys.platform == "darwin":
        swap = getattr(libc, "renamex_np", None)
        args = (first, second, 2)  # RENAME_SWAP
    else:
        swap = getattr(libc, "renameat2", None)
        args = (-100, first, -100, second, 2)  # AT_FDCWD, RENAME_EXCHANGE
    if swap is None:
        raise RuntimeError("This system does not support atomic Skill replacement")
    if swap(*args):
        raise OSError(ctypes.get_errno(), "Could not replace the Skill atomically")


def update():
    module = Path(__file__).resolve()
    root = module.parent.parent.parent
    if (
        not (root / "SKILL.md").is_file()
        or (root / ".git").exists()
        or Path(sys.argv[0]).resolve() != (root / ENTRY).resolve()
    ):
        raise RuntimeError("Run update-version from an installed LightPage Skill")
    config = Path(os.getenv("LITEPAGE_CONFIG_DIR", "~/.config/litepage")).expanduser().resolve()
    if config == root or root in config.parents:
        raise RuntimeError(
            "Move the LightPage credentials directory outside the Skill before updating"
        )
    state = root.parent / (".{}-updates".format(root.name))
    state.mkdir(mode=0o700, exist_ok=True)
    if state.is_symlink() or state.stat().st_uid != os.getuid() or state.stat().st_mode & 0o077:
        raise RuntimeError("LightPage update state must be a private directory")
    with os.fdopen(os.open(state / "lock", os.O_CREAT | os.O_RDWR | os.O_NOFOLLOW, 0o600)) as lock:
        try:
            fcntl.flock(lock, fcntl.LOCK_EX | fcntl.LOCK_NB)
        except BlockingIOError:
            raise RuntimeError("A LightPage Skill update is already running; retry later") from None
        current = installed_version(root)
        manifest = json.loads(
            fetch(MANIFEST, 8192, {"Echo-Skill-Name": "lightpage", "Echo-Skill-Version": current})
        )
        if not isinstance(manifest, dict):
            raise RuntimeError("Invalid LightPage release manifest")
        target = manifest.get("version")
        if version(target) <= version(current):
            return {"status": "up_to_date", "version": current}
        digest = manifest.get("sha256")
        url = DOWNLOAD + target
        if (
            manifest.get("download_url") != url
            or not isinstance(digest, str)
            or not re.fullmatch(r"[0-9a-f]{64}", digest)
        ):
            raise RuntimeError("Invalid LightPage release manifest")
        data = fetch(url, 8 * 1024**2)
        if hashlib.sha256(data).hexdigest() != digest:
            raise RuntimeError("LightPage ZIP did not match the official SHA-256")
        backup = Path(tempfile.mkdtemp(prefix="backup-{}-".format(current), dir=state))
        try:
            unpack(data, backup)
            if not (backup / "SKILL.md").is_file() or installed_version(backup) != target:
                raise RuntimeError("LightPage ZIP does not contain the recommended version")
            check = subprocess.run(
                [sys.executable, "-E", "-S", "-B", str(backup / ENTRY), "--help"],
                cwd=backup,
                stdout=subprocess.DEVNULL,
                stderr=subprocess.DEVNULL,
                timeout=15,
            )
            if check.returncode:
                raise RuntimeError("The downloaded LightPage CLI did not start")
            backup.chmod(stat.S_IMODE(root.stat().st_mode))
        except (Exception, KeyboardInterrupt) as exc:
            shutil.rmtree(backup)
            if isinstance(exc, subprocess.TimeoutExpired):
                raise RuntimeError("The downloaded LightPage CLI did not start in time") from None
            raise
        try:
            exchange(root, backup)
        except (OSError, RuntimeError):
            shutil.rmtree(backup)
            raise
        return {
            "status": "updated",
            "previous_version": current,
            "version": target,
            "backup_path": str(backup),
            "reload_skill": True,
        }
