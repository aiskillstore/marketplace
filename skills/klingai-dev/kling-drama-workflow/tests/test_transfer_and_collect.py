"""Mock HTTP transfer and task collection; never contacts a remote service."""
import argparse
import io
import json
import sys
import tempfile
import unittest
from pathlib import Path
from unittest.mock import Mock, patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'scripts'))
import download
import jobs
import studio

PNG = b'\x89PNG\r\n\x1a\n' + b'fixture'


class Response:
    def __init__(self, payload, on_read=None, declared=None):
        self.data = io.BytesIO(payload)
        self.status = 200
        self.chunked = False
        self.headers = {'Content-Length':str(len(payload) if declared is None else declared), 'Content-Type':'image/png'}
        self.on_read = on_read
    def __enter__(self): return self
    def __exit__(self, *a): pass
    def read1(self, size):
        if self.on_read:
            action, self.on_read = self.on_read, None
            action()
        return self.data.read(size)


class TransferTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory(); self.addCleanup(self.temp.cleanup)
        self.root = Path(self.temp.name)

    def transfer(self, response, **kw):
        opener = Mock(); opener.open.return_value = response
        with patch.object(download,'safe_url',side_effect=lambda u:u), patch.object(download.request,'build_opener',return_value=opener):
            download.fetch_output('https://fixture.example/a',self.root/'out.png',retries=0,**kw)
        return opener

    def test_success(self):
        self.transfer(Response(PNG)); self.assertEqual((self.root/'out.png').read_bytes(),PNG)

    def test_competing_output_not_overwritten(self):
        def create(): (self.root/'out.png').write_bytes(b'keep')
        with self.assertRaisesRegex(ValueError,'拒绝覆盖'): self.transfer(Response(PNG,create))
        self.assertEqual((self.root/'out.png').read_bytes(),b'keep')

    def test_declared_too_large(self):
        with self.assertRaisesRegex(ValueError,'大小超限'): self.transfer(Response(PNG),max_bytes=1)
        self.assertFalse((self.root/'out.png').exists())

    def test_short_transfer(self):
        with self.assertRaises(ValueError): self.transfer(Response(PNG,declared=99))
        self.assertFalse((self.root/'out.png').exists())

    def test_non_media_blocked(self):
        with self.assertRaisesRegex(ValueError,'不是支持'): self.transfer(Response(b'not-media'))
        self.assertFalse((self.root/'out.png').exists())

    def test_total_time_exceeded(self):
        with patch.object(download.time,'monotonic',side_effect=[0,301]):
            with self.assertRaisesRegex(ValueError,'总时限'): self.transfer(Response(PNG))
        self.assertFalse((self.root/'out.png').exists())


class CollectionTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory(); self.addCleanup(self.temp.cleanup)
        self.root = Path(self.temp.name); self.path = self.root/'state.json'
        self.state = {'region':'cn','action':'image','status':'submitted','task_id':'T1',
                      'credential_sha256':studio.hashlib.sha256(b'fixture').hexdigest()}
        self.args = argparse.Namespace(state=str(self.path),wait=0,task_id=None,output=None)

    def call(self, api):
        self.path.write_text(json.dumps(self.state))
        with patch.object(studio,'get_key',return_value='fixture'),patch.object(studio,'api',api):
            return studio.collect(self.args)

    def test_terminal_saved_without_download(self):
        api = Mock(return_value=[{'id':'T1','status':'succeeded','outputs':[{'type':'image','url':'https://fixture.example/a.png'}],'usage':2}])
        result = self.call(api)
        self.assertEqual(result['status'],'succeeded')
        state = json.loads(self.path.read_text()); self.assertEqual(state['usage'],2)
        self.assertIn('last_checked_ms',state)

    def test_prepared_never_queries(self):
        self.state['status'] = 'prepared'; self.state.pop('task_id')
        api = Mock(); result = self.call(api)
        self.assertEqual(result['status'],'not_submitted'); api.assert_not_called()

    def test_failed_saved(self):
        api = Mock(return_value=[{'id':'T1','status':'failed','usage':3}])
        with self.assertRaises(ValueError): self.call(api)
        self.assertEqual(json.loads(self.path.read_text())['status'],'failed')

    def test_wrong_key_no_query(self):
        self.state['credential_sha256'] = 'wrong'; api=Mock()
        with self.assertRaises(ValueError): self.call(api)
        api.assert_not_called()

    def test_download_hash_persisted(self):
        def fake_download(url,target): target.write_bytes(PNG)
        self.args.output = str(self.root/'out.png')
        api = Mock(return_value=[{'id':'T1','status':'succeeded','outputs':[{'type':'image','url':'https://fixture.example/a.png'}]}])
        with patch.object(studio,'fetch_output',side_effect=fake_download): self.call(api)
        state = json.loads(self.path.read_text())
        self.assertEqual(state['file_sha256'],studio.file_digest(self.root/'out.png'))
        self.assertIn('downloaded_ms',state)


if __name__ == '__main__': unittest.main()
