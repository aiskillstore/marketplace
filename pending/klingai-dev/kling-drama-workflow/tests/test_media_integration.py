"""Optional real FFmpeg tests: skip explicitly if media dependencies are absent."""
import json
import shutil
import sys
import tempfile
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]/'scripts'))
import local_media

HAS_MEDIA = bool(shutil.which(local_media.ffmpeg()) and shutil.which(local_media.ffprobe()))


@unittest.skipUnless(HAS_MEDIA, 'FFmpeg/ffprobe unavailable; real media integration not executed')
class MediaIntegration(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory(); self.addCleanup(self.tmp.cleanup)
        self.root = Path(self.tmp.name)
        local_media.run(['-f','lavfi','-i','color=c=blue:s=320x240:r=24:d=2',
                         '-f','lavfi','-i','sine=frequency=440:sample_rate=48000:duration=2',
                         '-t',2,'-c:v','libx264','-pix_fmt','yuv420p','-c:a','aac',self.root/'source.mp4'])

    def test_single_clip_assemble(self):
        path=self.root/'timeline.json'
        path.write_text(json.dumps({'width':320,'height':240,'fps':24,
                                    'shots':[{'id':'S01','video':'source.mp4','duration':1}]}))
        result=local_media.assemble(path,self.root/'episode.mp4')
        self.assertTrue(result['validation']['full_decode'])
        self.assertEqual(result['validation']['status'],'passed')

    def test_two_clip_assemble(self):
        path=self.root/'timeline.json'
        path.write_text(json.dumps({'width':320,'height':240,'fps':24,
                                    'shots':[{'id':'S01','video':'source.mp4','duration':1},
                                             {'id':'S02','video':'source.mp4','start':0.5,'duration':1,'mute':True}]}))
        result=local_media.assemble(path,self.root/'episode.mp4')
        self.assertEqual(result['planned_seconds'],2)
        self.assertTrue(result['validation']['full_decode'])


if __name__=='__main__': unittest.main()
