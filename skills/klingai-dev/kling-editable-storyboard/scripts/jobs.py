"""Private storage and cross-process locks for purchase markers."""
import os, tempfile, json, stat
from pathlib import Path
from contextlib import contextmanager
@contextmanager
def state_lock(path):
    # Keep one stable inode per receipt. The OS releases the lock if the process exits.
    f = path.with_name(path.name + '.lock')
    if f.is_symlink():
        raise ValueError('拒绝链接锁文件。')
    fd = os.open(f, os.O_CREAT | os.O_RDWR | getattr(os,'O_NOFOLLOW',0),0o600)
    with os.fdopen(fd,'r+b') as lock:
        meta=os.fstat(fd)
        if not stat.S_ISREG(meta.st_mode) or meta.st_nlink!=1 or (os.name!='nt' and meta.st_uid!=os.getuid()):
            raise ValueError('拒绝异常锁文件。')
        lock.seek(0,2)
        if not lock.tell():
            lock.write(b"1")
            lock.flush()
        lock.seek(0)
        try:
            if os.name == "nt":
                import msvcrt
                msvcrt.locking(lock.fileno(), msvcrt.LK_NBLCK, 1)
            else:
                import fcntl
                fcntl.flock(lock, fcntl.LOCK_EX | fcntl.LOCK_NB)
        except (BlockingIOError, PermissionError) as exc:
            raise ValueError("原 state 正在处理，请稍后用原记录查询") from exc
        yield


def save(path, state, *, create=False):
    with tempfile.NamedTemporaryFile(dir=path.parent, prefix=".kling-state-", delete=False) as out:
        tmp = Path(out.name)
        try:
            out.write(json.dumps(state, ensure_ascii=False).encode("utf-8"))
            out.flush()
            os.fsync(out.fileno())
            out.close()
            if create:
                os.link(tmp, path)
            else:
                os.replace(tmp, path)
        finally:
            tmp.unlink(missing_ok=True)
    if os.name!='nt':
        d=os.open(path.parent,os.O_RDONLY)
        try:
            os.fsync(d)
        finally:
            os.close(d)
