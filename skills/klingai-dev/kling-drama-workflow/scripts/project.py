"""Offline project manifest, approved assets and fixed episode/shot task links."""
import argparse
import hashlib
import json
import re
import sys
from pathlib import Path

import jobs
from download import fetch_output


def digest_file(path):
    h = hashlib.sha256()
    with Path(path).open('rb') as stream:
        for block in iter(lambda: stream.read(1024 * 1024), b''):
            h.update(block)
    return h.hexdigest()


def identifier(value):
    if not re.fullmatch(r'[A-Za-z0-9][A-Za-z0-9._-]{0,79}', value):
        raise ValueError('ID 须为 1-80 位字母数字或 ._-，不能含路径分隔符')
    return value


def manifest_path(root):
    return Path(root).resolve() / 'project.json'


def load(root):
    path = manifest_path(root)
    data = json.loads(path.read_text(encoding='utf-8'))
    if data.get('schema_version') != 1:
        raise ValueError('不支持的项目清单版本')
    return path, data


def within(root, source, must_exist=False):
    root = Path(root).resolve()
    source = Path(source)
    path = source.resolve(strict=must_exist) if source.is_absolute() else (root / source).resolve(strict=must_exist)
    try:
        path.relative_to(root)
    except ValueError as exc:
        raise ValueError('项目记录只允许项目目录内的文件') from exc
    return path


def init(root, title, ratio):
    root = Path(root).resolve()
    root.mkdir(parents=True, exist_ok=True)
    path = manifest_path(root)
    data = {'schema_version': 1, 'title': title, 'aspect_ratio': ratio,
            'assets': {}, 'tasks': {}}
    with jobs.state_lock(path):
        jobs.save(path, data, create=True)
    return {'status': 'created', 'manifest': str(path)}


def add_asset(root, asset_id, source, role, state_id, approved):
    identifier(asset_id)
    identifier(state_id)
    path, _ = load(root)
    source = within(path.parent, source, True)
    if not source.is_file():
        raise ValueError('资产不是文件')
    item = {'file': str(source.relative_to(path.parent)), 'sha256': digest_file(source),
            'role': role, 'state_id': state_id, 'approved': bool(approved)}
    with jobs.state_lock(path):
        data = json.loads(path.read_text(encoding='utf-8'))
        if asset_id in data['assets']:
            raise ValueError('资产 ID 已存在；新版本请使用新 ID，不覆盖批准版本')
        data['assets'][asset_id] = item
        jobs.save(path, data)
    return {'status': 'registered', 'asset_id': asset_id, 'approved': bool(approved)}


def link_task(root, episode, shot, version, stage, state, assets):
    for value in (episode, shot, version, stage):
        identifier(value)
    path, _ = load(root)
    state = within(path.parent, state)
    if state == path:
        raise ValueError('任务记录不能使用项目清单路径')
    task_key = '/'.join((episode, shot, version, stage))
    with jobs.state_lock(path):
        data = json.loads(path.read_text(encoding='utf-8'))
        for asset_id in assets:
            item = data['assets'].get(asset_id)
            if not item or not item['approved']:
                raise ValueError('任务引用的资产不存在或未批准: ' + asset_id)
            if digest_file(within(path.parent, item['file'], True)) != item['sha256']:
                raise ValueError('批准资产内容已变化: ' + asset_id)
        relative = str(state.relative_to(path.parent))
        if task_key in data['tasks']:
            raise ValueError('该集镜版本阶段已登记；请复用原 state 或明确创建新版本')
        if any(t['state'] == relative for t in data['tasks'].values()):
            raise ValueError('该 state 已关联另一任务')
        data['tasks'][task_key] = {'state': relative, 'assets': list(assets)}
        jobs.save(path, data)
    return {'status': 'linked', 'task': task_key, 'state': str(state)}


def inspect(root):
    path, data = load(root)
    issues, assets, tasks = [], [], []
    for aid, item in data['assets'].items():
        try:
            file = within(path.parent, item['file'], True)
            status = 'ok' if digest_file(file) == item['sha256'] else 'changed'
        except (OSError, ValueError):
            status = 'missing_or_outside'
        assets.append({'id': aid, 'status': status, 'approved': item['approved']})
        if status != 'ok':
            issues.append('资产异常: ' + aid + ': ' + status)
    bad_assets = {a['id'] for a in assets if a['status'] != 'ok'}
    for tid, item in data['tasks'].items():
        row = {'id': tid, 'status': 'not_started', 'stale': bool(bad_assets.intersection(item['assets']))}
        try:
            file = within(path.parent, item['state'])
            if file.exists():
                state = json.loads(file.read_text(encoding='utf-8'))
                row.update({k: state[k] for k in ('status', 'task_id', 'last_checked_ms') if k in state})
                if state.get('file'):
                    output = within(path.parent, state['file'], True)
                    if not state.get('file_sha256') or digest_file(output) != state['file_sha256']:
                        raise ValueError('成果哈希不符')
                    row['downloaded'] = True
                    row['file'] = str(output.relative_to(path.parent))
                else:
                    row['downloaded'] = False
        except (OSError, ValueError, KeyError):
            row['status'] = 'invalid_record_or_output'
            issues.append('任务记录或成果异常: ' + tid)
        if row['stale']:
            issues.append('上游资产变化: ' + tid)
        tasks.append(row)
    return {'status': 'issues' if issues else 'consistent', 'title': data['title'],
            'issues': issues, 'assets': assets, 'tasks': tasks,
            'note': '一致性不等于成片验收；本命令不联网、不生成、不自动重做。'}


def snapshot(url, output):
    # Explicit download operation; never invoked implicitly during dry-run.
    if Path(output).suffix.lower() not in ('.png', '.jpg', '.jpeg'):
        raise ValueError('图片快照输出须为 PNG/JPEG 文件名')
    fetch_output(url, output, max_bytes=30 * 1024 * 1024)
    path = Path(output)
    with path.open('rb') as stream:
        head = stream.read(8)
    if not (head.startswith(b'\x89PNG\r\n\x1a\n') or head.startswith(b'\xff\xd8\xff')):
        raise ValueError('快照不是 PNG/JPEG；保留下载文件供核查，请换新文件名')
    return {'status': 'snapshotted', 'file': str(path.resolve()), 'sha256': digest_file(path)}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    sub = parser.add_subparsers(dest='action', required=True)
    p = sub.add_parser('init'); p.add_argument('root'); p.add_argument('--title', required=True); p.add_argument('--aspect-ratio', choices=('9:16','16:9','1:1','3:4','4:3','21:9'), default='9:16')
    p = sub.add_parser('add-asset'); p.add_argument('root'); p.add_argument('id'); p.add_argument('file'); p.add_argument('--role', choices=('character','scene','prop','frame','audio'), required=True); p.add_argument('--state-id', required=True); p.add_argument('--approved', action='store_true')
    p = sub.add_parser('link-task'); p.add_argument('root'); p.add_argument('--episode', required=True); p.add_argument('--shot', required=True); p.add_argument('--version', default='v1'); p.add_argument('--stage', required=True); p.add_argument('--state', required=True); p.add_argument('--asset', action='append', default=[])
    for name in ('status','verify'):
        p = sub.add_parser(name); p.add_argument('root')
    p = sub.add_parser('snapshot'); p.add_argument('url'); p.add_argument('output')
    args = parser.parse_args()
    if args.action == 'init': result = init(args.root, args.title, args.aspect_ratio)
    elif args.action == 'add-asset': result = add_asset(args.root, args.id, args.file, args.role, args.state_id, args.approved)
    elif args.action == 'link-task': result = link_task(args.root, args.episode, args.shot, args.version, args.stage, args.state, args.asset)
    elif args.action == 'snapshot': result = snapshot(args.url, args.output)
    else: result = inspect(args.root)
    print(json.dumps(result, ensure_ascii=False, indent=2))
    if args.action == 'verify' and result['issues']:
        raise SystemExit(2)


if __name__ == '__main__':
    try:
        main()
    except (OSError, ValueError, KeyError) as exc:
        sys.exit(str(exc))
