# 2026-12-15: P0 security update.
"""Bounded retries for result GETs. A partial transfer belongs to this invocation only."""
import errno
import safe_log
import account
from email.utils import parsedate_to_datetime
import http.client
import os
import re
import socket
import ssl
import sys
import tempfile
import time
from pathlib import Path
from urllib import error, request


class ShortTransfer(OSError):
    pass


def transient(exc):
    if isinstance(exc, error.HTTPError):
        return exc.code in (408, 429, 500, 502, 503, 504)
    if isinstance(exc, error.URLError):
        return transient(exc.reason) if isinstance(exc.reason, BaseException) else False
    if isinstance(exc, ssl.SSLCertVerificationError):
        return False
    return (isinstance(exc, (ShortTransfer, TimeoutError, ConnectionError, socket.gaierror,
                             ssl.SSLEOFError, http.client.IncompleteRead))
            or getattr(exc, "errno", None) in (errno.EHOSTUNREACH, errno.ENETUNREACH, errno.ETIMEDOUT))


def validator(headers):
    etag = headers.get("ETag", "")
    if etag.startswith('"') and etag.endswith('"'):
        return etag
    modified = headers.get("Last-Modified")
    if modified and headers.get("Date") and not etag:
        try:
            age = parsedate_to_datetime(headers["Date"]) - parsedate_to_datetime(modified)
            if age.total_seconds() >= 60:
                return modified
        except (ValueError, TypeError, OverflowError):
            pass
    return None


def fetch_output(url, path, retries=5):
    from urllib.parse import urlsplit
    loc=urlsplit(url)
    if loc.scheme!='https' or not loc.hostname or loc.username or loc.password or loc.port not in (443,None):
        raise ValueError('下载地址不是受支持的安全地址。')
    path = Path(path)
    path.parent.mkdir(parents=True, exist_ok=True)
    token = None
    total = None
    with tempfile.TemporaryDirectory(prefix=".kling-download-", dir=path.parent) as workspace:
        partial = Path(workspace) / "part"
        for attempt in range(retries + 1):
            offset = partial.stat().st_size if partial.exists() and token else 0
            headers = {"Accept-Encoding": "identity"}
            if offset:
                headers.update({"Range": f"bytes={offset}-", "If-Range": token})
            try:
                req = request.Request(url, headers=headers)
                with request.build_opener(account.NoRedirect()).open(req,timeout=120) as src:
                    length = src.headers.get("Content-Length")
                    length = int(length) if length is not None else None
                    if src.status == 200:
                        # Includes an origin ignoring Range or returning a changed representation.
                        previous, token = token, None
                        current = validator(src.headers)
                        if current and current == previous and total is not None:
                            if length is not None and length != total:
                                raise ValueError("同一文件版本的长度不一致")
                        else:
                            total = length
                        offset = 0
                        if total is None and not src.chunked:
                            raise ShortTransfer("下载响应没有可验证的长度或完整分块边界")
                    elif src.status == 206 and offset:
                        match = re.fullmatch(r"bytes (\d+)-(\d+)/(\d+)", src.headers.get("Content-Range", ""))
                        kind = "ETag" if token.startswith('"') else "Last-Modified"
                        observed = src.headers.get(kind)
                        if not match:
                            token = None
                            raise ShortTransfer("续传区间无效")
                        start, end, size = map(int, match.groups())
                        if (start != offset or not start <= end < size or
                            (total is not None and size != total) or (observed and token != observed)
                            or (length is not None and length != end - start + 1)):
                            token = None
                            raise ShortTransfer("续传区间或文件版本发生变化")
                        total, length = size, end - start + 1
                    else:
                        raise ValueError(f"下载响应异常 HTTP {src.status}")
                    if src.headers.get("Content-Type", "").lower().startswith("text/html"):
                        raise ValueError("下载地址返回了网页")
                    with partial.open("ab" if offset else "wb") as out:
                        if src.status == 200:
                            token = current
                        limit = offset + length if length is not None else total

                        while True:
                            truncated = False
                            try:
                                block = src.read1(128 * 1024)
                            except http.client.IncompleteRead as exc:
                                block, truncated = exc.partial, True
                            if limit is not None and out.tell() + len(block) > limit:
                                token = None
                                raise ShortTransfer("响应数据超过声明区间")
                            out.write(block)
                            if truncated:
                                raise ShortTransfer("媒体连接中断")
                            if not block:
                                break
                        received = out.tell()
                        if not received or (length is not None and received != offset + length) or (total is not None and received != total):
                            raise ShortTransfer("媒体尚未收齐")
                        out.flush()
                        os.fsync(out.fileno())
                if os.name!='nt':
                    os.chmod(partial,0o600)
                os.link(partial,path)
                return
            except (OSError, http.client.HTTPException) as exc:
                reset_range = isinstance(exc, error.HTTPError) and exc.code == 416 and offset
                reason = f"HTTP {exc.code}" if isinstance(exc, error.HTTPError) else type(exc).__name__
                if isinstance(exc, error.HTTPError):
                    exc.close()
                if reset_range:
                    token = None
                if not (transient(exc) or reset_range) or attempt == retries:
                    raise ValueError(f"下载失败（{reason}，共 {attempt + 1} 次 GET）；可用原 state 再次 collect") from exc
                kept = partial.stat().st_size if token and partial.exists() else 0
                delay = min(2 ** attempt, 8)
                safe_log.warn(f"下载告警：{reason}，{delay}s 后进行第 {attempt + 1}/{retries} 次重试，可续传 {kept} 字节")
                time.sleep(delay)
