"""Kling 4.0 generation: verified inputs, explicit specs, one approved submit."""
import argparse
import base64
import hashlib
import json
import shutil
import subprocess
import sys
import tempfile
import time
from pathlib import Path
from urllib import error, parse, request
import account
import jobs
import review
import media
from download import fetch_output

ROUTES = {'image': '/image-generation/kling-4.0', 'text-video': '/text-to-video/kling-4.0',
          'animate': '/image-to-video/kling-4.0', 'remix': '/omni-video/kling-4.0'}
VIDEO_RATIOS = ('16:9', '9:16', '1:1', '3:4', '4:3', '21:9')
IMAGE_RATIOS = (*VIDEO_RATIOS, '3:2', '2:3')
https_url = media.https_url


def image_value(raw, verify_remote=False):
    if '://' in raw:
        if not verify_remote:
            raise ValueError('远程参考图须先以--verify-remote完成实际媒体预检')
        with tempfile.TemporaryDirectory(prefix='kling-image-input-') as tmp:
            path = Path(tmp) / 'input.png'
            media.bounded_remote(raw, path, 30 * 1024**2)
            info = media.image_info(path, True)
            return base64.b64encode(path.read_bytes()).decode('ascii'), {k: v for k, v in info.items() if k != 'file'}
    path = Path(raw)
    info = media.image_info(path, True)
    return base64.b64encode(path.read_bytes()).decode('ascii'), info


def build(args, assets=None):
    origin = Path(str(args.prompt_file) + '.prompt45.json')
    target = getattr(args, 'target_model', 'kling-4.0')
    if target == 'kling-v4-5-preview' or origin.exists():
        raise ValueError('本入口仍是4.0契约；4.5提示词不得静默交给4.0生成。请在已核实的4.5入口重新预览确认，本次不提交')
    refs = getattr(args, 'reference', [])
    if len(refs) > (10 if args.action == 'image' else 1):
        raise ValueError('当前入口参考数量超限')
    prompt = media.prompt_check(Path(args.prompt_file).read_text(encoding='utf-8-sig').strip(), args.action, len(refs))
    if args.action == 'image':
        if args.aspect_ratio not in IMAGE_RATIOS or args.resolution not in ('2k', '4k', '8k'):
            raise ValueError('图片规格不合法')
        settings = {'result_type': 'single', 'n': 1, 'resolution': args.resolution, 'aspect_ratio': args.aspect_ratio}
    else:
        if args.duration is not None and (type(args.duration) is not int or not 3 <= args.duration <= 30):
            raise ValueError('视频目标时长须为3–30整数秒')
        if args.resolution not in ('720p', '1080p', '4k'):
            raise ValueError('视频清晰度须为720p/1080p/4k')
        settings = {'resolution': args.resolution}
        if args.duration is not None:
            settings['duration'] = args.duration
    if args.action == 'text-video':
        if args.aspect_ratio not in VIDEO_RATIOS:
            raise ValueError('视频画幅不合法')
        settings['aspect_ratio'] = args.aspect_ratio
        return {'prompt': prompt, 'settings': settings}
    inputs = []
    if args.action == 'animate':
        inputs.append(('first_frame', 'start', args.first))
        if args.last:
            inputs.append(('last_frame', 'end', args.last))
    elif args.action == 'remix':
        if args.role not in ('base_video', 'feature_video') or args.audio not in ('native', 'original'):
            raise ValueError('参考片角色或声音策略不合法')
        if args.aspect_ratio not in (*VIDEO_RATIOS, 'adaptive'):
            raise ValueError('改编画幅不合法')
        settings.update(audio=args.audio, aspect_ratio=args.aspect_ratio)
        info = media.source_video(args.source_url, args.verify_remote)
        inputs.append((args.role, 'source', args.source_url))
        if assets is not None:
            label = review.asset_label(args.role, 'source', args.source_url)
            label.update(info)
            assets.append(label)
    inputs.extend(('refer_image', f'ref{i}', raw) for i, raw in enumerate(refs, 1))
    contents = [{'type': 'prompt', 'text': prompt}]
    for role, label, raw in inputs:
        if role in ('base_video', 'feature_video'):
            value = https_url(raw)
        else:
            value, info = image_value(raw, getattr(args, 'verify_remote', False))
            if assets is not None:
                entry = review.asset_label(role, label, raw)
                entry.update(info)
                assets.append(entry)
        contents.append({'type': role, 'id': label, 'url': value})
    return {'contents': contents, 'settings': settings}


def api(region, route, key, body=None):
    data = json.dumps(body).encode('utf-8') if body is not None else None
    req = request.Request(account.HOSTS[region] + route, data=data, headers={
        'Authorization': 'Bearer ' + key, 'User-Agent': account.user_agent(), 'Content-Type': 'application/json'})
    try:
        with request.build_opener(account.NoRedirect()).open(req, timeout=60) as response:
            obj = json.load(response)
    except error.HTTPError as exc:
        raise ValueError(f'可灵接口HTTP {exc.code}；不自动重提') from exc
    if not isinstance(obj, dict) or str(obj.get('code')) != '0' or 'data' not in obj:
        raise ValueError(f'API响应异常 code={obj.get("code") if isinstance(obj, dict) else "invalid"}')
    return obj['data']


def get_key():
    key, _ = account.key_and_source()
    if not key:
        raise ValueError('缺少可灵凭证；浏览器绑定或由宿主环境提供，不在聊天收取')
    return key


def submit(args):
    assets = []
    body = build(args, assets)
    args._assets = assets
    return review.handle(args, body, assets, ROUTES[args.action], api)


def reconcile_state(path, state):
    if state.get('project') and state.get('task_id'):
        import project
        project.reconcile(state['project'], path)


def collect(args):
    path = Path(args.state).resolve()
    state = json.loads(path.read_text(encoding='utf-8'))
    if state['region'] not in account.HOSTS or state['action'] not in ROUTES:
        raise ValueError('任务区域或类型无效')
    key = get_key()
    if state.get('credential_sha256') and state['credential_sha256'] != hashlib.sha256(key.encode()).hexdigest():
        raise ValueError('账号已变更，无法续查原任务')
    if args.wait < 0:
        raise ValueError('等待须为非负秒数')
    if args.task_id and state.get('task_id') and str(state['task_id']) != args.task_id:
        raise ValueError('任务号与原记录不符')
    deadline = time.monotonic() + args.wait
    kind = 'image' if state['action'] == 'image' else 'video'
    while True:
        if not state.get('task_id'):
            state = jobs.recover(api, path, key, args.task_id)
        task_id = state.get('task_id')
        result = {'status': 'submission_unknown', 'state': str(path)}
        if task_id:
            rows = api(state['region'], '/tasks?' + parse.urlencode({'task_ids': task_id}), key)
            if not isinstance(rows, list):
                raise ValueError('查单data须为数组')
            row = next((r for r in rows if str(r.get('id')) == str(task_id)), None)
            if row is not None:
                with jobs.state_lock(path):
                    current = json.loads(path.read_text())
                    for name in ('status', 'outputs', 'usage', 'billing', 'message', 'update_time', 'external_id'):
                        if name in row:
                            current[name] = row[name]
                    current['cost_status'] = 'reported' if row.get('billing') else 'unknown'
                    jobs.save(path, current)
                    state = current
                reconcile_state(path, state)
                status = row.get('status', 'unknown')
                result = {'task_id': task_id, 'status': status, 'usage': row.get('usage'),
                          'billing': row.get('billing'), 'cost_status': state['cost_status']}
                if status == 'failed':
                    raise ValueError(f'原任务生成失败 {task_id}：{row.get("message") or "原因未提供"}')
                if status == 'succeeded':
                    url = next((m.get('url') for m in row.get('outputs', []) if m.get('type') == kind and m.get('url')), None)
                    if not url:
                        raise ValueError('成功任务缺少媒体输出；保留原单，不重提')
                    https_url(url)
                    result['url'] = url
                    if args.output:
                        target = Path(args.output).resolve()
                        if target.suffix.lower() not in (('.png', '.jpg', '.jpeg') if kind == 'image' else ('.mp4', '.mov')):
                            raise ValueError('成品扩展名不匹配媒体类型；不能覆盖JSON任务记录')
                        with jobs.state_lock(path):
                            state = json.loads(path.read_text())
                            if target.exists():
                                if state.get('file') != str(target) or state.get('file_sha256') != media.sha(target):
                                    raise FileExistsError('已有文件不覆盖，使用新版本路径')
                            else:
                                try:
                                    fetch_output(url, target)
                                except Exception:
                                    state['delivery_status'] = 'download_failed'
                                    jobs.save(path, state)
                                    raise
                            try:
                                info = media.image_info(target) if kind == 'image' else media.probe(target)
                            except Exception:
                                state['delivery_status'] = 'validation_failed'
                                jobs.save(path, state)
                                raise
                            state.update(file=str(target), file_sha256=info['sha256'], media=info,
                                         delivery_status='local_saved', qc={'technical': 'decoded', 'visual': 'needs_review'})
                            jobs.save(path, state)
                            result.update(file=str(target), media=info, delivery_status='local_saved')
                    reconcile_state(path, state)
                    return result
                if status not in ('submitted', 'processing'):
                    return result
            else:
                result = {'task_id': task_id, 'status': 'not_yet_visible'}
        remaining = deadline - time.monotonic()
        if remaining <= 0:
            return result
        time.sleep(min(10, remaining))


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    commands = parser.add_subparsers(dest='action', required=True)
    commands.add_parser('auth')
    commands.add_parser('bind')
    for name in ROUTES:
        sub = commands.add_parser(name)
        sub.add_argument('--prompt-file', required=True)
        sub.add_argument('--target-model', choices=('kling-4.0','kling-v4-5-preview'), default='kling-4.0')
        sub.add_argument('--state', required=True)
        mode = sub.add_mutually_exclusive_group()
        mode.add_argument('--dry-run', action='store_true')
        mode.add_argument('--submit-approved', metavar='REVIEW_ID')
        sub.add_argument('--project'); sub.add_argument('--shot-id')
        sub.add_argument('--verify-remote', action='store_true')
        sub.add_argument('--budget-limit', type=float)
        sub.add_argument('--estimated-cost', type=float)
        sub.add_argument('--currency', choices=('CNY', 'USD'), default='CNY')
        if name in ('image', 'remix'):
            sub.add_argument('--reference', action='append', default=[])
        sub.add_argument('--resolution', choices=('2k', '4k', '8k') if name == 'image' else ('720p', '1080p', '4k'),
                         default='2k' if name == 'image' else '1080p')
        if name in ('image', 'text-video', 'remix'):
            sub.add_argument('--aspect-ratio', choices=IMAGE_RATIOS if name == 'image' else (*VIDEO_RATIOS, 'adaptive') if name == 'remix' else VIDEO_RATIOS,
                             default='1:1' if name == 'image' else 'adaptive' if name == 'remix' else '16:9')
        if name != 'image':
            sub.add_argument('--duration', type=int, choices=range(3, 31), default=None if name == 'remix' else 5)
        if name == 'animate':
            sub.add_argument('--first', required=True)
            sub.add_argument('--last')
        if name == 'remix':
            sub.add_argument('--role', choices=('base_video', 'feature_video'), required=True)
            sub.add_argument('--source-url', required=True)
            sub.add_argument('--audio', choices=('native', 'original'), required=True)
    sub = commands.add_parser('cancel-review'); sub.add_argument('--state', required=True)
    sub = commands.add_parser('collect')
    sub.add_argument('--state', required=True); sub.add_argument('--output'); sub.add_argument('--task-id')
    sub.add_argument('--wait', type=int, default=0)
    args = parser.parse_args()
    if args.action == 'bind':
        node = shutil.which('node')
        if not node:
            raise ValueError('浏览器绑定需要Node.js 18+')
        raise SystemExit(subprocess.call([node, str(Path(__file__).with_name('bind.mjs')), account.region()]))
    elif args.action == 'auth':
        region = account.region(); key, source = account.key_and_source()
        result = {'region': region, 'credentials': account.credential_status(region, key), 'source': source}
    elif args.action == 'cancel-review':
        result = review.cancel(args.state)
    else:
        result = collect(args) if args.action == 'collect' else submit(args)
    print(json.dumps(result, ensure_ascii=False, allow_nan=False))


if __name__ == '__main__':
    try:
        main()
    except (ValueError, KeyError, OSError) as exc:
        sys.exit(str(exc))
