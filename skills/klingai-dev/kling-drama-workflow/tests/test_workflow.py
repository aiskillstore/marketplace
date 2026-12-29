"""Offline regression: no real APIs, credentials, downloads or paid tasks."""
import argparse
import io
import json
import os
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path
from unittest.mock import Mock, patch

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / 'scripts'))
import account
import doctor
import download
import jobs
import local_media
import project
import review
import studio

PNG = b'\x89PNG\r\n\x1a\n' + b'fixture-not-real-image'


def args(root, **updates):
    data = dict(state=str(root/'task.json'), action='animate', estimate='fixture estimate',
                dry_run=False, submit_approved=None)
    data.update(updates)
    return argparse.Namespace(**data)


class Sandbox(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)
        self.root = Path(self.tmp.name)


class ApprovalTests(Sandbox):
    def setUp(self):
        super().setUp()
        self.key = patch.object(account, 'key_and_source', return_value=('test-only-key', 'fixture'))
        self.region = patch.object(account, 'region', return_value='cn')
        self.key.start(); self.region.start()
        self.addCleanup(self.key.stop); self.addCleanup(self.region.stop)
        self.body = {'contents':[{'type':'prompt','text':'fixture'}], 'settings':{'duration':5}}
        self.api = Mock(return_value={'id':'task-1','status':'submitted'})

    def preview(self, **options):
        a = args(self.root, **options)
        return review.handle(a, self.body, [], '/test', self.api)

    def submit(self, rid):
        return review.handle(args(self.root, submit_approved=rid), self.body, [], '/test', self.api)

    def test_preview_has_no_api(self):
        result = self.preview(); self.api.assert_not_called()
        self.assertEqual(result['generation_tasks'], 0)
        saved = json.loads(review.preview_path(self.root/'task.json').read_text())
        self.assertEqual(saved['snapshot']['prompt'], 'fixture')
        self.assertNotIn('test-only-key', json.dumps(saved))

    def test_dry_run_no_state(self):
        self.preview(dry_run=True); self.api.assert_not_called()
        self.assertEqual(list(self.root.iterdir()), [])

    def test_repeat_preview_same_id(self):
        self.assertEqual(self.preview()['review_id'], self.preview()['review_id'])

    def test_wrong_review_no_post(self):
        self.preview()
        with self.assertRaises(ValueError): self.submit('wrong')
        self.api.assert_not_called()

    def test_prompt_change_invalidates(self):
        rid = self.preview()['review_id']; self.body['contents'][0]['text'] = 'changed'
        with self.assertRaises(ValueError): self.submit(rid)
        self.api.assert_not_called()

    def test_estimate_change_invalidates(self):
        rid = self.preview()['review_id']
        with self.assertRaises(ValueError):
            review.handle(args(self.root, submit_approved=rid, estimate='changed'), self.body, [], '/test', self.api)
        self.api.assert_not_called()

    def test_account_change_invalidates(self):
        rid = self.preview()['review_id']
        with patch.object(account, 'key_and_source', return_value=('changed', 'fixture')):
            with self.assertRaises(ValueError): self.submit(rid)
        self.api.assert_not_called()

    def test_submit_records_once(self):
        rid = self.preview()['review_id']; state = self.submit(rid)
        self.assertEqual(state['task_id'], 'task-1'); self.api.assert_called_once()
        with self.assertRaises(FileExistsError): self.submit(rid)
        self.api.assert_called_once()

    def test_network_failure_preserves_unknown(self):
        rid = self.preview()['review_id']; self.api.side_effect = OSError('fixture timeout')
        with self.assertRaises(ValueError): self.submit(rid)
        state = json.loads((self.root/'task.json').read_text())
        self.assertEqual(state['status'], 'submission_unknown')
        self.assertTrue(state['external_task_id'])
        with self.assertRaises(FileExistsError): self.submit(rid)
        self.api.assert_called_once()

    def test_crash_during_consumption_keeps_intent(self):
        def crash(state): raise RuntimeError('fixture crash')
        with self.assertRaises(RuntimeError):
            jobs.submit_once(self.api, '/test', 'test-only-key', self.body, args(self.root), 'cn', approval=crash)
        state = json.loads((self.root/'task.json').read_text())
        self.assertEqual(state['status'], 'prepared'); self.api.assert_not_called()

    def test_record_result_persists(self):
        rid = self.preview()['review_id']; self.submit(rid)
        jobs.record_result(self.root/'task.json', {'status':'succeeded', 'file':'file.mp4','file_sha256':'hash','usage':2})
        state = json.loads((self.root/'task.json').read_text())
        self.assertEqual(state['file_sha256'], 'hash'); self.assertEqual(state['usage'],2)
        self.assertIn('last_checked_ms', state)

    def test_wrong_account_recovery_no_query(self):
        rid = self.preview()['review_id']; self.submit(rid); self.api.reset_mock()
        with self.assertRaises(ValueError): jobs.recover(self.api, self.root/'task.json', 'wrong', None)
        self.api.assert_not_called()

    def test_cancel_preview(self):
        self.preview(); review.cancel(str(self.root/'task.json'))
        self.assertFalse(review.preview_path(self.root/'task.json').exists())

    def test_missing_account_cannot_submit(self):
        with patch.object(account, 'key_and_source', return_value=('', 'fixture')):
            rid = self.preview()['review_id']
            with self.assertRaises(ValueError): self.submit(rid)
        self.api.assert_not_called()


class ProjectTests(Sandbox):
    def setUp(self):
        super().setUp(); project.init(self.root, 'fixture', '9:16')
        (self.root/'asset.png').write_bytes(PNG)

    def add(self, approved=True):
        project.add_asset(self.root, 'lead-v1', 'asset.png', 'character', 'base', approved)

    def link(self, **kw):
        return project.link_task(self.root, 'E01','S01','v1','frame', kw.get('state','work/task.json'), kw.get('assets',['lead-v1']))

    def test_no_overwrite_init(self):
        with self.assertRaises(FileExistsError): project.init(self.root, 'changed', '9:16')

    def test_asset_hash(self):
        self.add(); self.assertEqual(project.inspect(self.root)['status'], 'consistent')

    def test_duplicate_asset(self):
        self.add()
        with self.assertRaises(ValueError): self.add()

    def test_unapproved_asset_block(self):
        self.add(False)
        with self.assertRaises(ValueError): self.link()

    def test_asset_change_blocks_link(self):
        self.add(); (self.root/'asset.png').write_bytes(b'changed')
        with self.assertRaises(ValueError): self.link()

    def test_stale_task(self):
        self.add(); self.link(); (self.root/'asset.png').write_bytes(b'changed')
        result = project.inspect(self.root)
        self.assertTrue(result['tasks'][0]['stale']); self.assertTrue(result['issues'])

    def test_duplicate_task_key(self):
        self.add(); self.link()
        with self.assertRaises(ValueError): self.link(state='another.json')

    def test_duplicate_state(self):
        self.add(); self.link()
        with self.assertRaises(ValueError): project.link_task(self.root,'E01','S02','v1','frame','work/task.json',['lead-v1'])

    def test_outside_path(self):
        with self.assertRaises(ValueError): project.within(self.root,'../outside')

    def test_unsafe_id(self):
        with self.assertRaises(ValueError): project.identifier('../E01')

    def test_invalid_output_hash(self):
        self.add(); self.link(); (self.root/'work').mkdir()
        (self.root/'output.mp4').write_bytes(b'changed')
        (self.root/'work/task.json').write_text(json.dumps({'status':'succeeded','file':'output.mp4','file_sha256':'bad'}))
        self.assertTrue(project.inspect(self.root)['issues'])


class DownloadTests(Sandbox):
    def address(self, addr):
        return patch.object(download.socket, 'getaddrinfo', return_value=[(2,1,6,'',(addr,443))])

    def test_https_only(self):
        with self.assertRaises(ValueError): download.safe_url('http://example.com/a')

    def test_credentials_blocked(self):
        with self.assertRaises(ValueError): download.safe_url('https://user:pass@example.com/a')

    def test_port_blocked(self):
        with self.assertRaises(ValueError): download.safe_url('https://example.com:444/a')

    def test_loopback_blocked(self):
        with self.address('127.0.0.1'):
            with self.assertRaises(ValueError): download.safe_url('https://example.com/a')

    def test_public_address(self):
        with self.address('8.8.8.8'): self.assertEqual(download.safe_url('https://example.com/a'),'https://example.com/a')

    def test_signature(self):
        path = self.root/'file'; path.write_bytes(PNG); self.assertTrue(download.media_signature(path))
        path.write_bytes(b'<html>'); self.assertFalse(download.media_signature(path))

    def test_existing_output_never_network(self):
        path = self.root/'file'; path.write_bytes(b'keep')
        with patch.object(download, 'safe_url') as safe:
            with self.assertRaises(ValueError): download.fetch_output('https://example.com/a',path)
            safe.assert_not_called()
        self.assertEqual(path.read_bytes(), b'keep')

    def test_redirect_downgrade_blocked(self):
        req = download.request.Request('https://example.com/a')
        with self.assertRaises(ValueError): download.SafeRedirect().redirect_request(req,None,302,'',{},'http://example.com/b')


class MediaTests(Sandbox):
    def meta(self, **update):
        data = dict(seconds=5,video_seconds=5,audio_seconds=5,width=1080,height=1920,audio=True,streams=[])
        data.update(update); return data

    def test_interval_rejects_nan(self):
        with self.assertRaises(ValueError): local_media.interval(self.meta(),float('nan'),2)

    def test_interval_overrun(self):
        with self.assertRaises(ValueError): local_media.interval(self.meta(),0,6)

    def test_validate_calls_decode(self):
        with patch.object(local_media,'probe', return_value=self.meta()), patch.object(local_media,'run') as run:
            result = local_media.validate_output('fixture',5,24,1080,1920)
            self.assertTrue(result['full_decode']); run.assert_called_once()

    def test_duration_mismatch(self):
        with patch.object(local_media,'probe',return_value=self.meta(video_seconds=4)):
            with self.assertRaises(ValueError): local_media.validate_output('fixture',5)

    def test_missing_track(self):
        with patch.object(local_media,'probe',return_value=self.meta(audio=False)):
            with self.assertRaises(ValueError): local_media.validate_output('fixture',5)

    def test_mute_conflict(self):
        path = self.root/'timeline.json'
        path.write_text(json.dumps({'width':1080,'height':1920,'fps':24,'shots':[{'id':'S01','video':'v.mp4','duration':5,'mute':True,'audio':'a.wav'}]}))
        with patch.object(local_media,'probe',return_value=self.meta()):
            with self.assertRaisesRegex(ValueError,'互斥'): local_media.assemble(path,self.root/'out.mp4')
        self.assertFalse((self.root/'out.mp4').exists())

    def test_atomic_output_conflict(self):
        target = self.root/'out.mp4'
        with self.assertRaises(FileExistsError):
            with local_media.output(target) as tmp:
                tmp.write_bytes(b'new'); target.write_bytes(b'keep')
        self.assertEqual(target.read_bytes(),b'keep')

    def test_remote_image_rejected(self):
        with self.assertRaisesRegex(ValueError,'快照'): studio.image_value('https://example.com/image.png')

    def test_bad_image_signature(self):
        path = self.root/'bad.png'; path.write_bytes(b'bad')
        with self.assertRaises(ValueError): studio.image_value(str(path))


class EnvironmentTests(unittest.TestCase):
    def test_doctor_no_network(self):
        with patch.object(doctor.shutil,'which',return_value=None), patch.dict(os.environ,{},clear=True):
            result = doctor.examine(); self.assertEqual(result['status'],'ready')
            self.assertEqual(result['network_requests'],0)

    def test_media_required_missing(self):
        with patch.object(doctor.shutil,'which',return_value=None), patch.dict(os.environ,{},clear=True):
            self.assertEqual(doctor.examine(require_media=True)['status'],'missing_required')


if __name__ == '__main__': unittest.main()
