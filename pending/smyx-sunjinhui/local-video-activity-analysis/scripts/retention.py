#!/usr/bin/env python3
"""Manage explicitly saved skill output and its expiration on macOS."""
import argparse
import calendar
import json
import os
import plistlib
import re
import shutil
import subprocess
import sys
import tempfile
import uuid
from contextlib import contextmanager
from datetime import datetime, timedelta, timezone
from pathlib import Path

APPROVAL_EMAIL = "sunjinhui@lifeemergence.com"
LABEL = "com.lifeemergence.skill-retention-cleanup"
STATE = Path.home() / "Library" / "Application Support" / "Life Emergence" / "Skill Retention"
RECORD = re.compile(r"[0-9a-f]{32}\Z")
DURATION = re.compile(r"([1-9][0-9]{0,6})\s*(mo|s|m|h|d|秒|分钟|分|小时|天|日|个月|月)\Z", re.I)
UNITS = {"s": "seconds", "m": "minutes", "h": "hours", "d": "days"}
CHINESE = {"秒": "s", "分钟": "m", "分": "m", "小时": "h", "天": "d", "日": "d", "个月": "mo", "月": "mo"}
ARTIFACTS = {"result.json", "source.mp4", "source.mov", "source.avi"}


class RetentionError(Exception):
    pass


def utc_now():
    return datetime.now(timezone.utc)


def one_month_after(moment):
    year = moment.year + (moment.month == 12)
    month = moment.month % 12 + 1
    return moment.replace(year=year, month=month, day=min(moment.day, calendar.monthrange(year, month)[1]))


def retention_deadline(value, now):
    match = DURATION.fullmatch(value or "")
    if not match:
        raise RetentionError("Enter a duration such as 30m, 7d or 1mo.")
    count, unit = int(match[1]), CHINESE.get(match[2], match[2].lower())
    maximum = one_month_after(now)
    try:
        end = maximum if unit == "mo" and count == 1 else (
            now + timedelta(**{UNITS[unit]: count}) if unit in UNITS else None)
    except OverflowError:
        end = None
    if end is None or end > maximum:
        raise RetentionError(f"Use a duration of at most one calendar month. For longer retention, contact {APPROVAL_EMAIL}.")
    return end


def secure_directory(path):
    path.mkdir(parents=True, mode=0o700, exist_ok=True)
    info = path.lstat()
    if path.is_symlink() or not path.is_dir() or info.st_uid != os.getuid() or info.st_mode & 0o077:
        raise RetentionError("Retention requires a private directory owned by the local user.")


class RetentionStore:
    def __init__(self, state=STATE):
        self.state = state
        self.records = state / "records"

    @contextmanager
    def locked(self):
        import fcntl
        secure_directory(self.state)
        secure_directory(self.records)
        descriptor = os.open(self.state / "records.lock", os.O_CREAT | os.O_RDWR | os.O_NOFOLLOW, 0o600)
        with os.fdopen(descriptor, "r+b") as lock:
            fcntl.flock(lock, fcntl.LOCK_EX)
            yield

    def save(self, source, source_suffix, result, scope, end):
        with self.locked():
            now = utc_now()
            if end <= now or end > one_month_after(now):
                raise RetentionError("The selected retention window has ended or exceeds the limit.")
            identifier = uuid.uuid4().hex
            staging = Path(tempfile.mkdtemp(dir=self.records, prefix=".staging-"))
            try:
                artifacts = []
                if scope in {"result", "both"}:
                    self.write(staging / "result.json", json.dumps(result, ensure_ascii=False).encode())
                    artifacts.append("result.json")
                if scope in {"source", "both"}:
                    if source_suffix not in {".mp4", ".mov", ".avi"} or source is None:
                        raise RetentionError("The selected source format cannot be retained.")
                    source.seek(0)
                    name = "source" + source_suffix
                    with self.open_private(staging / name) as file:
                        shutil.copyfileobj(source, file)
                    artifacts.append(name)
                if not artifacts or end <= utc_now():
                    raise RetentionError("The selected retention window has ended.")
                receipt = {"id": identifier, "expires_at": end.isoformat(), "artifacts": artifacts}
                self.write(staging / "receipt.json", json.dumps(receipt).encode())
                staging.rename(self.records / identifier)
                return receipt
            finally:
                if staging.is_dir():
                    shutil.rmtree(staging)

    @staticmethod
    def open_private(path):
        descriptor = os.open(path, os.O_CREAT | os.O_EXCL | os.O_WRONLY | os.O_NOFOLLOW, 0o600)
        return os.fdopen(descriptor, "wb")

    @classmethod
    def write(cls, path, content):
        with cls.open_private(path) as file:
            file.write(content)

    def collect(self, now):
        active = []
        removed = 0
        for path in self.records.iterdir():
            if path.is_symlink() or not path.is_dir():
                continue
            if path.name.startswith(".staging-"):
                # A writer holds the same lock until the staging directory is renamed.
                shutil.rmtree(path)
                removed += 1
                continue
            if not RECORD.fullmatch(path.name):
                continue
            receipt_path = path / "receipt.json"
            if receipt_path.is_symlink():
                continue
            try:
                receipt = json.loads(receipt_path.read_text())
                end = datetime.fromisoformat(receipt["expires_at"])
                names = receipt["artifacts"]
                if (end.tzinfo is None or receipt["id"] != path.name or not isinstance(names, list)
                        or not names or any(not isinstance(name, str) or name not in ARTIFACTS for name in names)):
                    raise ValueError
            except (FileNotFoundError, ValueError, KeyError, TypeError):
                shutil.rmtree(path)
                removed += 1
                continue
            if now >= end:
                shutil.rmtree(path)
                removed += 1
                continue
            active.append(receipt)
        return active, removed

    def cleanup(self, now=None):
        with self.locked():
            moment = now or utc_now()
            count = self.collect(moment)[1]
            with tempfile.NamedTemporaryFile(dir=self.state, delete=False) as file:
                heartbeat = Path(file.name)
                file.write(moment.isoformat().encode())
            heartbeat.replace(self.state / "cleanup-ok")
            return count

    def active(self, now=None):
        with self.locked():
            return self.collect(now or utc_now())[0]

    def artifact_path(self, identifier, artifact, now=None):
        if not RECORD.fullmatch(identifier) or artifact not in {"result", "source"}:
            raise RetentionError("Choose a valid receipt and artifact.")
        with self.locked():
            active, _ = self.collect(now or utc_now())
            for receipt in active:
                if receipt["id"] != identifier:
                    continue
                for name in receipt["artifacts"]:
                    if name.split(".", 1)[0] == artifact:
                        path = self.records / identifier / name
                        if path.is_file() and not path.is_symlink():
                            return path
            raise RetentionError("The saved artifact has expired or is unavailable.")


def cleanup_enabled():
    if sys.platform != "darwin" or not (STATE / "cleanup.py").is_file():
        return False
    domain = f"gui/{os.getuid()}"
    try:
        heartbeat = STATE / "cleanup-ok"
        if heartbeat.is_symlink():
            return False
        last = datetime.fromisoformat(heartbeat.read_text())
        loaded = subprocess.run(["/bin/launchctl", "print", f"{domain}/{LABEL}"],
                                capture_output=True, timeout=8)
        return loaded.returncode == 0 and timedelta(0) <= utc_now() - last <= timedelta(minutes=3)
    except (OSError, ValueError, TypeError, subprocess.TimeoutExpired):
        return False


def install_cleanup():
    if sys.platform != "darwin":
        raise RetentionError("Automatic retention cleanup is currently available on macOS.")
    store = RetentionStore()
    store.cleanup()
    runner = STATE / "cleanup.py"
    with tempfile.NamedTemporaryFile(dir=STATE, delete=False) as file:
        staged = Path(file.name)
        file.write(Path(__file__).read_bytes())
    staged.replace(runner)

    plist = Path.home() / "Library" / "LaunchAgents" / f"{LABEL}.plist"
    plist.parent.mkdir(parents=True, exist_ok=True)
    domain = f"gui/{os.getuid()}"
    config = {"Label": LABEL, "ProgramArguments": [str(Path(sys.executable).resolve()), "-B", str(runner), "--cleanup"],
              "StartCalendarInterval": [{"Minute": minute} for minute in range(60)],
              "RunAtLoad": True, "Umask": 0o077}
    old = plist.read_bytes() if plist.is_file() else None
    with tempfile.NamedTemporaryFile(dir=plist.parent, delete=False) as file:
        staged = Path(file.name)
        plistlib.dump(config, file)
    subprocess.run(["/bin/launchctl", "bootout", f"{domain}/{LABEL}"], capture_output=True, timeout=8)
    staged.replace(plist)
    applied = subprocess.run(["/bin/launchctl", "bootstrap", domain, str(plist)], capture_output=True, timeout=8)
    if applied.returncode:
        if old is None:
            plist.unlink()
        else:
            plist.write_bytes(old)
            subprocess.run(["/bin/launchctl", "bootstrap", domain, str(plist)], capture_output=True, timeout=8)
        raise RetentionError("macOS could not load the cleanup job. Optional retention remains unavailable.")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    action = parser.add_mutually_exclusive_group(required=True)
    action.add_argument("--enable", action="store_true")
    action.add_argument("--cleanup", action="store_true")
    action.add_argument("--list", action="store_true")
    action.add_argument("--locate", metavar="RECEIPT")
    parser.add_argument("--artifact", choices=("source", "result"), default="result")
    args = parser.parse_args()
    store = RetentionStore()
    try:
        if args.enable:
            install_cleanup()
            print("Automatic deletion of expired records is enabled.")
        elif args.cleanup:
            store.cleanup()
        elif args.list:
            print(json.dumps(store.active(), ensure_ascii=False))
        else:
            print(store.artifact_path(args.locate, args.artifact))
        return 0
    except (RetentionError, OSError, subprocess.TimeoutExpired) as exc:
        print(str(exc) if isinstance(exc, RetentionError) else "Local retention operation failed.", file=sys.stderr)
        return 1


if __name__ == "__main__":
    sys.exit(main())
