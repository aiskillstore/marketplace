"""List official font sources and explicitly install optional portable fonts."""
import hashlib
import json
import os
from functools import lru_cache
from pathlib import Path
from tempfile import NamedTemporaryFile
from urllib.request import Request, urlopen

FONTS = Path(__file__).resolve().parents[1] / 'assets/fonts'


@lru_cache(maxsize=1)
def sources():
    rows = json.loads((FONTS / 'font-sources.json').read_text(encoding='utf-8'))
    return {row['family']: row for row in rows}


def cache_dir():
    configured = os.environ.get('KIRAIFY_FONT_CACHE')
    return Path(configured).expanduser().resolve() if configured else Path.home() / '.cache/kiraify-card-studio/fonts'


def cached_font(family):
    download = sources().get(family, {}).get('install')
    if download:
        filename = cache_dir() / download['file']
        if filename.is_file() and filename.stat().st_size == download['size']:
            return filename
    return None


def source_metadata(family):
    record = sources().get(family)
    if record is None:
        return {}
    info = {key: record[key] for key in ('sourceUrl', 'downloadUrl', 'license', 'note')}
    if record.get('install'):
        info['licenseUrl'] = record['licenseUrl']
        info['downloadable'] = True
        info['downloaded'] = cached_font(family) is not None
    return info


def list_sources():
    return {'cacheDirectory': str(cache_dir()), 'fonts': [
        {'family': family, 'name': record['name'], **source_metadata(family)}
        for family, record in sources().items()
    ]}


def verified(data, expected):
    return len(data) == expected['size'] and hashlib.sha256(data).hexdigest() == expected['sha256']


def fetch_resource(expected, dest):
    if dest.is_file() and dest.stat().st_size == expected['size'] and verified(dest.read_bytes(), expected):
        return None
    request = Request(expected['url'], headers={'User-Agent': 'Kiraify-Card-Studio'})
    with urlopen(request, timeout=25) as response:
        data = response.read(expected['size'] + 1)
    if not verified(data, expected):
        raise ValueError(f"Upstream size or SHA-256 mismatch for {expected['file']}")
    return data


def write_atomic(dest, data):
    with NamedTemporaryFile(dir=dest.parent, prefix=f'.{dest.name}.', delete=False) as handle:
        staged = Path(handle.name)
        try:
            handle.write(data)
            handle.close()
            staged.replace(dest)
        finally:
            staged.unlink(missing_ok=True)


def fetch_fonts(families):
    records = sources()
    unknown = [family for family in families if not records.get(family, {}).get('install')]
    if unknown:
        raise ValueError(f"Not an optional portable family: {', '.join(unknown)}. Run font-sources to see the available families.")
    cache = cache_dir()
    cache.mkdir(parents=True, exist_ok=True)
    installed = []
    for family in dict.fromkeys(families):
        record = records[family]
        font = {**record['install'], 'url': record['downloadUrl']}
        font_path = cache / font['file']
        license_path = cache / font['licenseFile']
        license_data = (FONTS / font['licenseFile']).read_bytes()
        font_data = fetch_resource(font, font_path)
        if not license_path.is_file() or license_path.read_bytes() != license_data:
            write_atomic(license_path, license_data)
        if font_data is not None:
            write_atomic(font_path, font_data)
        installed.append({'family': family, 'path': str(font_path), 'licensePath': str(license_path),
                          'status': 'installed' if font_data is not None else 'cached'})
    return {'ok': True, 'fonts': installed}
