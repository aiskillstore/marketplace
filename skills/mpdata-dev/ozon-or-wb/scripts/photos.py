"""Фото товаров: скачать только с адресов картинок Ozon и WB и вернуть строкой, которую вшивают в страницу."""

import base64
import urllib.request
from concurrent.futures import ThreadPoolExecutor
from http.client import HTTPException
from urllib.parse import urlsplit

IMAGE_HOSTS = (".ozone.ru", ".wbbasket.ru", ".geobasket.ru")
TIMEOUT_SECONDS = 10
MAX_BYTES = 5_000_000


class _NoRedirect(urllib.request.HTTPRedirectHandler):
    """Переадресация могла бы увести с площадки на чужой адрес."""

    def redirect_request(self, *args):
        return None


def is_marketplace_image(url):
    """Говорит, лежит ли картинка на адресах Ozon или WB."""
    parts = urlsplit(url)
    return parts.scheme == "https" and parts.netloc.endswith(IMAGE_HOSTS)


def _image_type(body):
    if body.startswith(b"\xff\xd8\xff"):
        return "jpeg"
    if body.startswith(b"\x89PNG\r\n\x1a\n"):
        return "png"
    return "webp" if body[:4] == b"RIFF" and body[8:12] == b"WEBP" else None


def download(url):
    """Возвращает байты картинки или None, если сеть или площадка не ответила."""
    try:
        with urllib.request.build_opener(_NoRedirect).open(url, timeout=TIMEOUT_SECONDS) as response:
            body = response.read(MAX_BYTES + 1)
    except (OSError, HTTPException):
        return None
    return body if len(body) <= MAX_BYTES else None


def embed(urls):
    """Превращает адреса в data:-строки в том же порядке. Нет адреса или картинки — None."""
    with ThreadPoolExecutor() as pool:
        bodies = pool.map(lambda url: download(url) if url and is_marketplace_image(url) else None, urls)
        return [f"data:image/{kind};base64,{base64.b64encode(body).decode()}" if body and (kind := _image_type(body)) else None
                for body in bodies]
