"""Read-only environment checks. No account reads, network or installation."""
import argparse
import json
import os
import shutil
import subprocess
import sys


def examine(require_media=False, require_bind=False):
    rows = [{'name': 'python', 'required': True, 'ok': sys.version_info >= (3, 9),
             'version': sys.version.split()[0]}]
    for name, override, required in (('node', None, require_bind), ('ffmpeg', 'FFMPEG_BIN', require_media), ('ffprobe', 'FFPROBE_BIN', require_media)):
        executable = os.getenv(override) if override else None
        executable = executable or shutil.which(name)
        row = {'name': name, 'required': required, 'ok': False}
        if executable:
            try:
                p = subprocess.run([executable, '--version' if name == 'node' else '-version'], capture_output=True, timeout=10)
                text = p.stdout.decode(errors='replace').splitlines()
                row['version'] = text[0] if text else ''
                row['ok'] = p.returncode == 0
                if name == 'node':
                    row['ok'] = row['ok'] and int(row['version'].lstrip('v').split('.')[0]) >= 18
                if name == 'ffmpeg' and row['ok']:
                    p = subprocess.run([executable, '-hide_banner', '-encoders'], capture_output=True, timeout=10)
                    encoders = p.stdout.decode(errors='replace')
                    row['ok'] = p.returncode == 0 and 'libx264' in encoders and 'aac' in encoders
            except (OSError, ValueError, subprocess.TimeoutExpired):
                row['ok'] = False
        rows.append(row)
    return {'status': 'ready' if all(r['ok'] for r in rows if r['required']) else 'missing_required',
            'checks': rows, 'network_requests': 0, 'generation_tasks': 0}


def main():
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument('--require-media', action='store_true')
    p.add_argument('--require-bind', action='store_true')
    args = p.parse_args()
    result = examine(args.require_media, args.require_bind)
    print(json.dumps(result, ensure_ascii=False, indent=2))
    if result['status'] != 'ready':
        raise SystemExit(2)


if __name__ == '__main__':
    main()
