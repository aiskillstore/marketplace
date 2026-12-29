"""Фото товаров для страниц отчётов: строка data:, которую вшивают в страницу.

Качает только с адресов картинок Ozon и WB. Путь к файлу на диске тоже подходит.
"""
from __future__ import annotations

import base64
import urllib.request
from concurrent.futures import ThreadPoolExecutor
from http.client import HTTPException
from pathlib import Path
from urllib.parse import urlsplit

IMAGE_HOSTS = (".ozone.ru", ".wbbasket.ru", ".geobasket.ru")
TIMEOUT_SECONDS = 10
MAX_BYTES = 5_000_000


class _NoRedirect(urllib.request.HTTPRedirectHandler):
    """Переадресация могла бы увести с площадки на чужой адрес."""

    def redirect_request(self, *args):
        return None


def is_marketplace_image(url: str) -> bool:
    """Говорит, лежит ли картинка на адресах Ozon или WB."""
    parts = urlsplit(url)
    return parts.scheme == "https" and parts.netloc.endswith(IMAGE_HOSTS)


def _image_type(body: bytes) -> str | None:
    if body.startswith(b"\xff\xd8\xff"):
        return "jpeg"
    if body.startswith(b"\x89PNG\r\n\x1a\n"):
        return "png"
    return "webp" if body[:4] == b"RIFF" and body[8:12] == b"WEBP" else None


def _download(url: str) -> bytes | None:
    try:
        with urllib.request.build_opener(_NoRedirect).open(url, timeout=TIMEOUT_SECONDS) as response:
            body = response.read(MAX_BYTES + 1)
    except (OSError, HTTPException):
        return None
    return body if len(body) <= MAX_BYTES else None


def _read(source: str | None, folder: Path) -> bytes | None:
    if not source:
        return None
    if "://" in source:
        return _download(source) if is_marketplace_image(source) else None
    path = folder / source
    return path.read_bytes() if path.is_file() else None


def embed(sources: list[str | None], folder: Path) -> list[str | None]:
    """Превращает адреса и пути в data:-строки в том же порядке. Картинки нет или она не открылась: None.

    folder: папка, от которой считаются пути к файлам.
    """
    unique = list(dict.fromkeys(sources))
    with ThreadPoolExecutor() as pool:
        bodies = dict(zip(unique, pool.map(lambda source: _read(source, folder), unique)))
    embedded = {
        source: f"data:image/{kind};base64,{base64.b64encode(body).decode()}" if body and (kind := _image_type(body)) else None
        for source, body in bodies.items()
    }
    return [embedded[source] for source in sources]
