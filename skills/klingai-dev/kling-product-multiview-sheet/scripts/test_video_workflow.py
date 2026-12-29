"""Offline regression tests. Never calls the production API."""
import argparse
import base64
import copy
import json
import os
import struct
import subprocess
import sys
import tempfile
import unittest
import zlib
from pathlib import Path
from unittest.mock import patch

import handoff
import review
import studio


def png(width=360, height=640):
    def chunk(kind, data):
        return struct.pack('>I', len(data)) + kind + data + struct.pack('>I', zlib.crc32(kind + data) & 0xffffffff)
    return b'\x89PNG\r\n\x1a\n' + chunk(b'IHDR', struct.pack('>IIBBBBB', width, height, 8, 2, 0, 0, 0)) + chunk(b'IDAT', zlib.compress((b'\x00' + b'\xff' * width * 3) * height)) + chunk(b'IEND', b'')


class WorkflowTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.addCleanup(self.temp.cleanup)
        self.root = Path(self.temp.name)
        self.config = self.root / 'config.json'
        self.obj = {'schema': handoff.SCHEMA, 'sku': '测试商品', 'action': 'animate',
            'prompt': '保持商品颜色，缓慢转动镜头', 'first': 'data:image/png;base64,' + base64.b64encode(png()).decode(),
            'settings': {'duration': 15, 'resolution': '1080p', 'aspect_ratio': '9:16', 'dynamic_range': 'sdr'}}
        self.env = patch.dict(os.environ, {'KLING_API_KEY': 'offline-test-only', 'KLING_REGION': 'cn', 'KLING_API_BASE': ''})
        self.env.start()
        self.addCleanup(self.env.stop)

    def args(self, **changes):
        self.config.write_text(json.dumps(self.obj), encoding='utf-8')
        cli = argparse.Namespace(config=str(self.config), state=str(self.root / 'task.json'),
            estimate='离线测试报价 CNY 1 / 段，来源：模拟', dry_run=False, submit_approved=None)
        for key, value in changes.items():
            setattr(cli, key, value)
        return handoff.load_config(cli)

    def test_routes(self):
        self.assertEqual(studio.ROUTES['animate'], '/image-to-video/kling-4.0')
        self.assertEqual(studio.ROUTES['text-video'], '/text-to-video/kling-4.0')
        self.assertEqual(studio.ROUTES['remix'], '/omni-video/kling-4.0')

    def test_config_payload(self):
        body = studio.build(self.args())
        self.assertEqual(body['contents'][1]['type'], 'first_frame')
        self.assertEqual(body['settings']['duration'], 15)
        self.assertNotIn('aspect_ratio', body['settings'])
        self.assertNotIn('audio', body['settings'])

    def test_text_video(self):
        self.obj['action'] = 'text-video'
        del self.obj['first']
        body = studio.build(self.args())
        self.assertEqual(body['settings']['aspect_ratio'], '9:16')
        self.assertIn('prompt', body)

    def test_forbidden_fields(self):
        for key in ['api_key', 'submit_approved', 'state', 'command']:
            obj = copy.deepcopy(self.obj)
            self.obj[key] = 'not-allowed'
            with self.assertRaises(ValueError):
                self.args()
            self.obj = obj

    def test_unknown_setting(self):
        self.obj['settings']['generate_audio'] = True
        with self.assertRaises(ValueError):
            self.args()

    def test_bad_duration(self):
        for duration in [True, 2, 31, 15.5, '15']:
            self.obj['settings']['duration'] = duration
            with self.assertRaises(ValueError):
                self.args()

    def test_missing_first(self):
        del self.obj['first']
        with self.assertRaises(ValueError):
            self.args()

    def test_wrong_ratio(self):
        self.obj['settings']['aspect_ratio'] = '16:9'
        with self.assertRaises(ValueError):
            self.args()

    def test_hdr_720(self):
        self.obj['settings'].update(resolution='720p', dynamic_range='hdr')
        with self.assertRaises(ValueError):
            self.args()

    def test_invalid_base64(self):
        self.obj['first'] = 'data:image/png;base64,!!!'
        with self.assertRaises(ValueError):
            self.args()

    def test_prompt_limit(self):
        self.obj['prompt'] = '中' * 11001
        with self.assertRaises(ValueError):
            self.args()

    def test_dry_run_never_submits(self):
        args = self.args(dry_run=True)
        with patch.object(studio, 'api', side_effect=AssertionError('must not call API')):
            result = studio.submit(args)
        self.assertEqual(result['generation_tasks'], 0)
        self.assertFalse(Path(args.state).exists())
        self.assertFalse(review.preview_path(Path(args.state)).exists())

    def test_preview_never_submits(self):
        args = self.args()
        with patch.object(studio, 'api', side_effect=AssertionError('must not call API')):
            result = studio.submit(args)
        self.assertEqual(result['status'], 'awaiting_confirmation')
        self.assertIn('review_id', result)
        self.assertNotIn('offline-test-only', json.dumps(result))

    def test_submit_once(self):
        args = self.args()
        result = studio.submit(args)
        args.submit_approved = result['review_id']
        with patch.object(studio, 'api', return_value={'id': 'mock-task', 'status': 'submitted'}) as api:
            studio.submit(args)
            self.assertEqual(api.call_count, 1)
            with self.assertRaises(FileExistsError):
                studio.submit(args)
            self.assertEqual(api.call_count, 1)
        state = json.loads(Path(args.state).read_text())
        self.assertEqual(state['route'], studio.ROUTES['animate'])
        self.assertIn('estimate', state)

    def test_changed_prompt_invalidates(self):
        args = self.args()
        rid = studio.submit(args)['review_id']
        args.submit_approved = rid
        args.prompt_text += '新镜头'
        with patch.object(studio, 'api', side_effect=AssertionError('must not call API')):
            with self.assertRaises(ValueError):
                studio.submit(args)

    def test_missing_quote_blocks_submit(self):
        args = self.args(estimate=None)
        args.submit_approved = studio.submit(args)['review_id']
        with patch.object(studio, 'api', side_effect=AssertionError('must not call API')):
            with self.assertRaises(ValueError):
                studio.submit(args)

    def test_changed_account_invalidates(self):
        args = self.args()
        args.submit_approved = studio.submit(args)['review_id']
        with patch.dict(os.environ, {'KLING_API_KEY': 'different-account'}):
            with self.assertRaises(ValueError):
                studio.submit(args)

    def test_collect_and_download(self):
        args = self.args()
        args.submit_approved = studio.submit(args)['review_id']
        with patch.object(studio, 'api', return_value={'id': 'mock-task', 'status': 'submitted'}):
            studio.submit(args)
        collect = argparse.Namespace(state=args.state, task_id=None, wait=0, output=str(self.root / 'video.mp4'))
        row = {'id': 'mock-task', 'status': 'succeeded', 'outputs': [{'type': 'video', 'url': 'https://example.org/video.mp4'}], 'usage': {'output_duration': 15}}
        with patch.object(studio, 'api', return_value=[row]) as api, patch.object(studio, 'fetch_output') as download:
            result = studio.collect(collect)
            self.assertEqual(result['status'], 'succeeded')
            self.assertEqual(result['usage']['output_duration'], 15)
            download.assert_called_once()
            self.assertTrue(api.call_args[0][1].startswith('/tasks?'))
        self.assertEqual(json.loads(Path(args.state).read_text())['status'], 'succeeded')

    def test_keyframe_order(self):
        args = self.args()
        args.middle = [args.first]
        args.last = args.first
        types = [x['type'] for x in studio.build(args)['contents']]
        self.assertEqual(types, ['prompt', 'first_frame', 'middle_frame', 'last_frame'])

    def test_image_regression(self):
        image = self.root / 'product.png'
        image.write_bytes(png())
        prompt = self.root / 'prompt.txt'
        prompt.write_text('商品四区图', encoding='utf-8')
        args = argparse.Namespace(action='image', prompt_file=str(prompt), reference=[str(image)], aspect_ratio='16:9')
        body = studio.build(args)
        self.assertEqual(body['settings']['resolution'], '2k')
        self.assertEqual(body['settings']['n'], 1)

    def test_cli_import_dry_run(self):
        args = self.args()
        cmd = [sys.executable, str(Path(studio.__file__)), 'from-config', '--config', str(self.config), '--state', args.state, '--dry-run']
        result = subprocess.run(cmd, capture_output=True, text=True, check=True)
        self.assertEqual(json.loads(result.stdout)['status'], 'dry_run')


if __name__ == '__main__':
    unittest.main(verbosity=2)
