import functools
import http.server
import json
from pathlib import Path
import shutil
import subprocess
import sys
import tempfile
import threading
import unittest
from unittest.mock import patch

SCRIPTS = Path(__file__).resolve().parents[1] / 'scripts'
sys.path.insert(0, str(SCRIPTS))
from media_io import FileScope
import verify_export


@unittest.skipUnless(shutil.which('ffmpeg') and shutil.which('ffprobe'), 'FFmpeg required')
class MediaSafetyTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.folder = tempfile.TemporaryDirectory()
        cls.root = Path(cls.folder.name).resolve()
        cls.media, cls.work, cls.outside = [cls.root / n for n in ('media', 'work', 'outside')]
        for directory in (cls.media, cls.work, cls.outside):
            directory.mkdir()
        cls.source = cls.media / 'source.mov'
        subprocess.run(['ffmpeg', '-v', 'error', '-f', 'lavfi', '-i', 'testsrc2=s=160x240:r=30:d=1',
                        '-f', 'lavfi', '-i', 'sine=frequency=440:sample_rate=48000:duration=1',
                        '-vf', 'format=yuv420p10le,setparams=color_primaries=bt2020:color_trc=arib-std-b67:colorspace=bt2020nc',
                        '-c:v', 'libx265', '-x265-params', 'log-level=error:colorprim=9:transfer=18:colormatrix=9:bframes=0',
                        '-tag:v', 'hvc1', '-color_primaries', 'bt2020', '-color_trc', 'arib-std-b67',
                        '-colorspace', 'bt2020nc', '-c:a', 'pcm_s16le', '-movflags', '+write_colr',
                        '-metadata', 'creation_time=2026-12-10T00:00:00Z',
                        str(cls.source)], check=True, capture_output=True)
        subprocess.run(['ffmpeg', '-v', 'error', '-i', str(cls.source), '-map', '0:v:0', '-c', 'copy',
                        str(cls.work / 'master.mov')], check=True, capture_output=True)
        (cls.outside / 'source.mov').write_bytes(cls.source.read_bytes())
        (cls.work / 'edit.json').write_text(json.dumps({'fps':30, 'clips':[
            {'source_path':str(cls.source), 'start_frame':0, 'end_frame_exclusive':30}]}))
        cls.flags = ['--work-dir', str(cls.work), '--media-root', str(cls.media)]
        result = cls.command('finish_audio.py', cls.work/'edit.json', cls.work/'master.mov',
                             cls.work/'audio.f32', cls.work/'export.mov')
        if result.returncode:
            raise RuntimeError(result.stderr)

    @classmethod
    def tearDownClass(cls):
        cls.folder.cleanup()

    @classmethod
    def command(cls, name, *args):
        return subprocess.run([sys.executable, str(SCRIPTS/name), *map(str,args), *cls.flags],
                              capture_output=True, text=True)

    def verify_args(self, report):
        return [self.work/'edit.json', self.work/'master.mov', self.work/'audio.f32', self.work/'export.mov', report]

    def test_authorized_audio_and_verification_still_work(self):
        inspected = self.command('media_io.py', self.source)
        self.assertEqual(inspected.returncode, 0, inspected.stderr)
        self.assertTrue(json.loads(inspected.stdout)['streams'])
        result = self.command('verify_export.py', *self.verify_args(self.work/'valid-report.json'))
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertEqual(json.loads((self.work/'valid-report.json').read_text())['frames'], 30)

    def test_roots_are_not_taken_from_json_or_bypassed_by_timestamps(self):
        (self.media/'alias.mov').symlink_to(self.outside/'source.mov')
        sibling = self.root/'media-extra'; sibling.mkdir(); (sibling/'source.mov').write_bytes(self.source.read_bytes())
        for source in (self.outside/'source.mov', self.media/'alias.mov', self.media/'../outside/source.mov',
                       sibling/'source.mov', 'http://127.0.0.1:9/source.mov', self.media):
            self.assertNotEqual(self.command('media_io.py', source).returncode, 0)
            for supplied_time in (False, True):
                with self.subTest(source=source, supplied_time=supplied_time):
                    event = {'id':'s1','kind':'tee','clips':[{'source_path':str(source),'start_frame':0}]}
                    if supplied_time: event['capture_time']='2026-12-10T00:00:00Z'
                    data = {'fps':30,'events':[event], 'media_roots':[str(self.outside)]}
                    path = self.work/'bad-events.json'; path.write_text(json.dumps(data))
                    result = self.command('auto_group_holes.py', path, self.work/'bad-groups.json')
                    self.assertNotEqual(result.returncode, 0)
                    self.assertFalse((self.work/'bad-groups.json').exists())

    def test_reports_refuse_existing_symlink_dangling_and_outside_paths(self):
        victim = self.outside/'keep.txt'; victim.write_text('KEEP')
        existing = self.work/'existing.txt'; existing.write_text('KEEP')
        alias = self.work/'report-alias'; alias.symlink_to(victim)
        dangling = self.work/'dangling'; dangling.symlink_to(self.outside/'not-created')
        parent = self.work/'linked-parent'; parent.symlink_to(self.outside, target_is_directory=True)
        for target in (existing, alias, dangling, victim, self.outside/'new.json', parent/'new.json', self.work/'edit.json'):
            with self.subTest(target=target):
                result = self.command('verify_export.py', *self.verify_args(target))
                self.assertNotEqual(result.returncode, 0)
                self.assertIn('Output', result.stderr)
        self.assertEqual(victim.read_text(), 'KEEP')
        self.assertEqual(existing.read_text(), 'KEEP')
        self.assertFalse((self.outside/'not-created').exists())
        self.assertFalse((self.outside/'new.json').exists())

    def test_report_created_after_preflight_is_not_overwritten(self):
        target = self.work/'racing-report.json'
        original_probe = verify_export.probe
        def probe(path):
            target.write_text('CREATED AFTER PREFLIGHT')
            return original_probe(path)
        with patch.object(sys, 'argv', ['verify_export', *map(str, self.verify_args(target)), *self.flags]), \
                patch.object(verify_export, 'probe', probe), self.assertRaises(FileExistsError):
            verify_export.main()
        self.assertEqual(target.read_text(), 'CREATED AFTER PREFLIGHT')

    def test_media_parser_blocks_network_and_disguised_playlists(self):
        requests = []
        class Handler(http.server.SimpleHTTPRequestHandler):
            def log_message(self, *args): pass
            def do_GET(self):
                requests.append(self.path)
                super().do_GET()
        server = http.server.ThreadingHTTPServer(('127.0.0.1', 0), functools.partial(Handler, directory=str(self.media)))
        thread = threading.Thread(target=server.serve_forever, daemon=True); thread.start()
        try:
            url = f'http://127.0.0.1:{server.server_port}/source.mov'
            with self.assertRaises(subprocess.CalledProcessError):
                verify_export.probe(url)
            for name in ('playlist.m3u8', 'disguised.mov'):
                playlist = self.work/name
                playlist.write_text('#EXTM3U\n#EXT-X-TARGETDURATION:1\n#EXTINF:1,\n'+url+'\n#EXT-X-ENDLIST\n')
                with self.assertRaises(subprocess.CalledProcessError):
                    verify_export.probe(playlist)
            self.assertEqual(requests, [])
        finally:
            server.shutdown(); server.server_close(); thread.join()

    def test_missing_scope_and_special_files_are_rejected(self):
        result = subprocess.run([sys.executable, str(SCRIPTS/'verify_export.py'),
                                 *map(str, self.verify_args(self.work/'unscoped.json'))], capture_output=True, text=True)
        self.assertNotEqual(result.returncode, 0)
        scope = FileScope(self.work, [self.media])
        with self.assertRaises(ValueError): scope.input(self.media, media=True)
        with self.assertRaises(ValueError): scope.input('/dev/null', media=True)

    @unittest.skipUnless(sys.platform == 'darwin' and shutil.which('swiftc'), 'macOS Swift required')
    def test_native_readers_enforce_scope_and_keep_hlg_pipeline(self):
        for name in ('native_cut', 'render_c'):
            subprocess.run(['swiftc', '-O', '-parse-as-library', str(SCRIPTS/'media_scope.swift'),
                            *([str(SCRIPTS/'overlay_styles.swift')] if name == 'render_c' else []),
                            str(SCRIPTS/(name+'.swift')), '-o', str(self.work/name)],
                           check=True, capture_output=True)
        def native(name, *args):
            return subprocess.run([str(self.work/name), *map(str,args), *self.flags], capture_output=True, text=True)
        ledger = self.work/'native-edit.json'
        data = json.loads((self.work/'edit.json').read_text())
        # Exercise a real interior cut, not the container's edit-list boundary packets.
        data['clips'][0].update(start_frame=3, end_frame_exclusive=27)
        ledger.write_text(json.dumps(data))
        clean, traced = self.work/'native.mov', self.work/'native-traced.mov'
        result = native('native_cut', ledger, clean)
        self.assertEqual(result.returncode, 0, result.stderr)
        traces = self.work/'traces.json'; traces.write_text('[]')
        result = native('render_c', clean, traces, traced, 30, 160, 240)
        self.assertEqual(result.returncode, 0, result.stderr)
        for source in (self.outside/'source.mov', 'http://127.0.0.1:9/source.mov'):
            data = json.loads(ledger.read_text()); data['clips'][0]['source_path'] = str(source)
            bad_ledger = self.work/'native-bad.json'; bad_ledger.write_text(json.dumps(data))
            result = native('native_cut', bad_ledger, self.work/'native-bad.mov')
            self.assertNotEqual(result.returncode, 0)
            self.assertFalse((self.work/'native-bad.mov').exists())
        result = native('render_c', self.outside/'source.mov', traces, self.work/'render-bad.mov', 30, 160, 240)
        self.assertNotEqual(result.returncode, 0)
        link = self.work/'native-dangling.mov'; link.symlink_to(self.outside/'native-missing.mov')
        result = native('native_cut', ledger, link)
        self.assertNotEqual(result.returncode, 0)
        self.assertFalse((self.outside/'native-missing.mov').exists())
        pcm, exported = self.work/'native.f32', self.work/'native-final.mov'
        result = self.command('finish_audio.py', ledger, traced, pcm, exported)
        self.assertEqual(result.returncode, 0, result.stderr)
        result = self.command('verify_export.py', ledger, clean, pcm, exported, self.work/'native-report.json')
        self.assertEqual(result.returncode, 0, result.stderr)


if __name__ == '__main__':
    unittest.main()
