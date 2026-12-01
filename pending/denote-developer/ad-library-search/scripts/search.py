#!/usr/bin/env python3
"""Search the Denote Ad Library using the key from the agent host's secret environment."""

import argparse
import json
import os
import sys
from urllib.error import HTTPError, URLError
from urllib.parse import urlencode
from urllib.request import HTTPRedirectHandler, Request, build_opener

KEY_ENV = 'DENOTE_API_KEY'


class NoRedirect(HTTPRedirectHandler):
    """Keep the credential on the explicitly selected Denote HTTPS origin."""

    def redirect_request(self, req, fp, code, msg, headers, newurl):
        return None


def main(argv=None) -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('keyword', help='Search words or phrase')
    parser.add_argument('--page', type=int, default=1)
    parser.add_argument('--category', choices=('all', 'game', 'tools', 'ecommerce'), default='all')
    args = parser.parse_args(argv)
    if not args.keyword.strip() or len(args.keyword.strip()) > 200 or not 1 <= args.page <= 500:
        parser.error('Provide a keyword of 1–200 characters and a page from 1 to 500.')

    key = os.environ.get(KEY_ENV, '').strip()
    if not key:
        print(f'Configure {KEY_ENV} in your agent host’s secret settings.', file=sys.stderr)
        return 1

    query = {'category': args.category, 'keyword': args.keyword.strip(), 'page': args.page}
    url = 'https://denote.net/api/open/v1/skills/ad-library/search?' + urlencode(query)
    request = Request(url, headers={'Authorization': f'Bearer {key}', 'Accept': 'application/json'})
    try:
        with build_opener(NoRedirect()).open(request, timeout=90) as response:
            data = json.load(response)
    except HTTPError as exc:
        # Decode user-facing structured errors from the service. Avoid printing a proxy error page.
        with exc:
            try:
                data = json.load(exc)
            except (ValueError, OSError):
                data = {'error': {'reason_code': 'HTTP_ERROR', 'http_status': exc.code}}
        print(json.dumps(data, ensure_ascii=False), file=sys.stderr)
        return 1
    except (URLError, OSError, ValueError):
        print('Could not read the Denote Ad Library API.', file=sys.stderr)
        return 1
    print(json.dumps(data, ensure_ascii=False))
    return 0


if __name__ == '__main__':
    sys.exit(main())
