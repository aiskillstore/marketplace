#!/usr/bin/env python3
"""Read one Journal123 public-tool request from stdin. No file or URL inputs."""
import argparse
import http.client
import json
import os
import sys
import urllib.error
import urllib.request

TOOLS = {
    'resolve_journals': {'queries'},
    'get_journals': {'queries'},
    'compare_journals': {'queries'},
    'search_journals': {'q', 'subject', 'publisher', 'country', 'oa', 'freeApc',
                        'maxUsd', 'sinceYear', 'limit', 'summarize'},
    'verify_journal': {'query', 'url'},
    'match_manuscript': {'title', 'abstract', 'consent'},
}


class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        return None


def call_api(tool, args):
    if tool not in TOOLS or not isinstance(args, dict) or args.keys() - TOOLS[tool] - {'lang'}:
        raise ValueError('Unsupported request fields.')
    if args.get('lang', 'en') not in ('en', 'zh', 'es', 'pt'):
        raise ValueError('Unsupported language.')
    if tool == 'match_manuscript':
        if args.get('consent') is not True:
            raise ValueError('Explicit consent required.')
        title, abstract = args.get('title'), args.get('abstract', '')
        if (not isinstance(title, str) or not title.strip() or len(title) > 500
                or not isinstance(abstract, str) or len(abstract) > 10000):
            raise ValueError('Provide a title and optional abstract as text.')
    headers = {'Content-Type': 'application/json', 'Accept': 'application/json',
               'User-Agent': 'Journal123-Skill/1.0 (+https://journal123.com/en/ai)'}
    token = os.environ.get('JOURNAL123_TOKEN')
    if tool == 'match_manuscript' and not token:
        raise ValueError('Member token required.')
    if token:
        if not token.isascii() or not token.isprintable() or ' ' in token:
            raise ValueError('Invalid token format.')
        headers['Authorization'] = 'Bearer ' + token
    payload = json.dumps(args, ensure_ascii=False, allow_nan=False).encode()
    if len(payload) > 65536:
        raise ValueError('Request too large.')
    req = urllib.request.Request('https://journal123.com/api/v1/' + tool, payload, headers)
    try:
        with urllib.request.build_opener(NoRedirect()).open(req, timeout=30) as response:
            result = json.load(response)
    except urllib.error.HTTPError as error:
        error.close()
        raise RuntimeError(f'Journal123 HTTP {error.code}. Check input, access or quota.') from None
    except (OSError, http.client.HTTPException, ValueError):
        raise RuntimeError('Journal123 unavailable or invalid response.') from None
    if not isinstance(result, dict) or not isinstance(result.get('data'), dict):
        raise RuntimeError('Invalid Journal123 response.')
    return result['data']


class Parser(argparse.ArgumentParser):
    def error(self, message):
        super().error('Use a supported tool and pass JSON via standard input only.')


def main():
    parser = Parser(description=__doc__, allow_abbrev=False)
    parser.add_argument('tool', choices=TOOLS)
    parser.add_argument('--consent', action='store_true', help='user approved sending this title/abstract')
    options = parser.parse_args()
    if options.consent != (options.tool == 'match_manuscript'):
        parser.exit(2, 'Use --consent only for explicitly approved manuscript matching.\n')
    if options.consent and not os.environ.get('JOURNAL123_TOKEN'):
        parser.exit(2, 'Matching requires a member token in JOURNAL123_TOKEN.\n')
    try:
        args = json.load(sys.stdin)
        if not isinstance(args, dict) or 'consent' in args:
            raise ValueError
        if options.consent:
            args['consent'] = True
        result = call_api(options.tool, args)
    except (ValueError, RecursionError):
        parser.error('Invalid JSON or arguments.')
    except RuntimeError as error:
        parser.exit(1, str(error) + '\n')
    print(json.dumps(result, ensure_ascii=False))


if __name__ == '__main__':
    main()
