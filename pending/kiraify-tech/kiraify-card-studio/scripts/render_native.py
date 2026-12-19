#!/usr/bin/env python3
"""Render with an existing Kiraify checkout; never needed for ChatGPT portable mode."""
import argparse
import json
import os
import shutil
import subprocess
import tempfile
from pathlib import Path

from card_studio import ROOT, read_json, validate


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('json')
    parser.add_argument('--project', help='Kiraify checkout with pubspec.yaml')
    parser.add_argument('--out', required=True)
    parser.add_argument('--profile')
    parser.add_argument('--width', type=int, default=1360)
    args = parser.parse_args()
    if not 128 <= args.width <= 4096:
        parser.error('--width must be 128..4096')
    project = Path(args.project).resolve() if args.project else next(
        (p for p in ROOT.parents if (p / 'lib/models/kiracard/json_card_design.dart').is_file()), None)
    if project is None or not (project / 'pubspec.yaml').is_file():
        parser.error('Use --project /path/to/kiraify; portable render requires no checkout')
    flutter = shutil.which('flutter')
    if not flutter:
        parser.error('Flutter SDK not found on PATH')
    report = validate(read_json(args.json))
    if not report['ok']:
        parser.error(json.dumps(report, ensure_ascii=False))
    out = Path(args.out).resolve()
    out.mkdir(parents=True, exist_ok=True)
    # Flutter resolves package: imports only from a test inside the checkout.
    # Allocate a unique file and remove only that file, even on failure.
    test_dir = project / 'tool'
    with tempfile.NamedTemporaryFile(prefix='skill_card_', suffix='_test.dart', dir=test_dir, delete=False) as temp:
        harness = Path(temp.name)
    try:
        shutil.copyfile(ROOT / 'scripts/native_harness.dart', harness)
        env = dict(os.environ, KIRAIFY_SKILL_JSON=str(Path(args.json).resolve()),
                   KIRAIFY_SKILL_OUT=str(out), KIRAIFY_SKILL_WIDTH=str(args.width))
        if args.profile:
            env['KIRAIFY_SKILL_PROFILE'] = str(Path(args.profile).resolve())
        else:
            env.pop('KIRAIFY_SKILL_PROFILE', None)
        return subprocess.run([flutter, 'test', str(harness.relative_to(project)), '--no-pub', '--reporter', 'expanded'],
                              cwd=project, env=env, check=False).returncode
    finally:
        harness.unlink(missing_ok=True)


if __name__ == '__main__':
    raise SystemExit(main())
