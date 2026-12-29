"""Kling TTS: local review, one approved POST, and receipt-only collection."""
import argparse
import hashlib
import json
import secrets
import sys
from pathlib import Path

import account
import jobs
import review
from studio import api
from download import fetch_output
import media

ROUTE = '/v1/audio/tts'


def payload(args):
    text = Path(args.text_file).read_text(encoding='utf-8-sig').strip()
    if not text or len(text) > 1000:
        raise ValueError('可灵TTS每次须有1–1000字符正文；长文按句界分段，不删改原文。')
    if not 0.8 <= args.speed <= 2.0:
        raise ValueError('语速须为0.8–2.0。')
    voice = args.voice_id.strip()
    if not voice:
        raise ValueError('须提供当前语种有效的可灵TTS音色ID，不沿用其他供应商ID。')
    return {'text': text, 'voice_language': args.language, 'voice_id': voice, 'voice_speed': args.speed}


def generate(args):
    body = payload(args)
    state = Path(args.state).resolve()
    area = account.region()
    preview = {'status': 'dry_run' if args.dry_run else 'awaiting_confirmation',
               'action': 'tts', 'route': ROUTE, 'region': area, 'text': body['text'],
               'settings': {k:v for k,v in body.items() if k != 'text'},
               'planned_tasks': 1, 'generation_tasks': 0,
               'billing_type': '可灵TTS配音，1条；仅配音，不含音乐、声线克隆或口型'}
    if args.dry_run:
        return preview
    key, _ = account.key_and_source()
    credential = hashlib.sha256(key.encode()).hexdigest() if key else None
    fingerprint = review.digest([account.USER_AGENT, str(state), area, ROUTE, body])
    pending = review.preview_path(state)
    state.parent.mkdir(parents=True, exist_ok=True)
    with jobs.state_lock(pending):
        if state.exists():
            raise FileExistsError('已有配音记录；只用collect取回，不重复POST。')
        saved = json.loads(pending.read_text()) if pending.exists() else {}
        same = saved.get('fingerprint') == fingerprint
        if args.submit_approved is None:
            if not same or saved.get('credential') != credential or saved.get('used'):
                saved = {'id':secrets.token_hex(16), 'fingerprint':fingerprint,
                         'credential':credential, 'used':False}
                jobs.save(pending, saved)
            preview['review_id'] = saved['id']
            return preview
        if not same or saved.get('id') != args.submit_approved or saved.get('used'):
            raise ValueError('确认编号已失效、已用或内容发生变化；重新预览并等用户确认。')
        if saved.get('credential') != credential:
            raise ValueError('账号已变更；请重新预览并确认。')
        if not key:
            raise ValueError('先用studio.py bind绑定可灵账号，不在聊天中提供密钥。')
        saved['used'] = True
        jobs.save(pending, saved)
        with jobs.state_lock(state):
            receipt = {'action':'tts', 'region':area, 'status':'submission_unknown',
                       'text_sha256':hashlib.sha256(body['text'].encode()).hexdigest(),
                       'payload_sha256':review.digest(body), 'voice_id':body['voice_id']}
            jobs.save(state, receipt, create=True)
            try:
                row = api(area, ROUTE, key, body)
                receipt.update(task_id=row.get('task_id'), request_status=row.get('task_status'),
                               audios=(row.get('task_result') or {}).get('audios',[]))
                receipt['status'] = row.get('task_status') or 'unknown'
                jobs.save(state, receipt)
            except Exception as exc:
                raise ValueError('提交结果不明，保留原记录并在原区域控制台核对；不要重提。'+str(exc)) from exc
        return {k:receipt.get(k) for k in ('action','task_id','status')}


def collect(args):
    path = Path(args.state).resolve()
    row = json.loads(path.read_text())
    if row.get('action') != 'tts' or row.get('region') not in account.HOSTS:
        raise ValueError('非可灵TTS记录。')
    result = {k:row.get(k) for k in ('action','task_id','status')}
    audios = row.get('audios') or []
    if row.get('status') not in ('succeed','succeeded') or not audios or not audios[0].get('url'):
        raise ValueError('原记录没有成功音频地址；先在原账号区域核对原单，不自动重提。')
    audio = audios[0]
    result.update(audio_id=audio.get('id'), reported_seconds=audio.get('duration'))
    if args.output:
        target = Path(args.output).resolve()
        if target == path or target == review.preview_path(path):
            raise ValueError('输出不能覆盖任务记录。')
        if target.suffix.lower() not in ('.mp3', '.wav'):
            raise ValueError('配音输出须为mp3或wav，不能覆盖JSON记录')
        media.https_url(audio['url'])
        if target.exists():
            if row.get('file') != str(target) or row.get('file_sha256') != media.sha(target):
                raise FileExistsError('已有文件不覆盖')
        else:
            fetch_output(audio['url'], target)
        info = media.probe(target)
        if not info['has_audio']:
            raise ValueError('下载文件没有音频轨')
        row.update(file=str(target), file_sha256=info['sha256'], media=info, delivery_status='local_saved', cost_status='unknown')
        with jobs.state_lock(path):
            jobs.save(path, row)
        result.update(file=str(target), media=info, delivery_status='local_saved')
    else:
        result['url'] = audio['url']
    return result


def main():
    parser=argparse.ArgumentParser(description=__doc__)
    cmds=parser.add_subparsers(dest='action',required=True)
    sub=cmds.add_parser('tts')
    sub.add_argument('--text-file',required=True)
    sub.add_argument('--voice-id',required=True)
    sub.add_argument('--language',choices=('zh','en'),default='zh')
    sub.add_argument('--speed',type=float,default=1.0)
    sub.add_argument('--state',required=True)
    mode=sub.add_mutually_exclusive_group()
    mode.add_argument('--dry-run',action='store_true')
    mode.add_argument('--submit-approved',metavar='REVIEW_ID')
    sub=cmds.add_parser('collect')
    sub.add_argument('--state',required=True)
    sub.add_argument('--output')
    sub=cmds.add_parser('cancel-review')
    sub.add_argument('--state',required=True)
    cmds.add_parser('music',help='明确不支持独立作曲；不会发出网络请求')
    args=parser.parse_args()
    if args.action=='music':
        raise ValueError('当前接入不支持独立音乐/作曲/歌曲生成；仅交音乐方案或复用合法用户音轨，不替换供应商。')
    result=generate(args) if args.action=='tts' else collect(args) if args.action=='collect' else review.cancel(args.state)
    print(json.dumps(result,ensure_ascii=False))


if __name__=='__main__':
    try:
        main()
    except (ValueError,OSError,KeyError,TypeError) as exc:
        sys.exit(str(exc))
