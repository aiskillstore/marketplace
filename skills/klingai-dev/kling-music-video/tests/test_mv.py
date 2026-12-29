import sys
sys.dont_write_bytecode = True
import json
import os
import shutil
import tempfile
import unittest
import wave
import zipfile
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import patch
sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'scripts'))
import numpy as np
from PIL import Image
import account
import studio
import review
import jobs
import media
import music
import project
import render
import tts
from download import fetch_output


class WorkflowTests(unittest.TestCase):
    def setUp(self):
        parent = os.getenv('KLING_TEST_ROOT')
        if parent:
            Path(parent).mkdir(parents=True, exist_ok=True)
        self.tmp = tempfile.TemporaryDirectory(dir=parent)
        self.root = Path(self.tmp.name)
        self.image = self.root / 'source.png'
        Image.new('RGB', (640, 360), '#5588AA').save(self.image)
        self.prompt = self.root / 'prompt.txt'; self.prompt.write_text('镜头缓慢推进。', encoding='utf-8')
        self.auth = patch.object(account, 'key_and_source', return_value=('MOCK-NOT-A-REAL-KEY', 'test'))
        self.area = patch.object(account, 'region', return_value='cn')
        self.auth.start(); self.area.start()
    def tearDown(self):
        self.auth.stop(); self.area.stop(); self.tmp.cleanup()
    def args(self, **changes):
        row = dict(action='image', prompt_file=str(self.prompt), state=str(self.root/'job.json'), reference=[],
                   resolution='2k', aspect_ratio='16:9', duration=5, dry_run=False, submit_approved=None,
                   verify_remote=False, estimated_cost=None, budget_limit=None, currency='CNY', project=None,
                   first=str(self.image), last=None, role='feature_video', source_url='https://example.com/source.mp4', audio='original')
        row.update(changes); return SimpleNamespace(**row)
    def test_image_valid(self):
        self.assertEqual(media.image_info(self.image, True)['width'], 640)
    def test_forged_png(self):
        p=self.root/'fake.png'; p.write_bytes(b'\x89PNG\r\n\x1a\nFAKE')
        with self.assertRaises(ValueError): media.image_info(p, True)
    def test_tiny_png(self):
        p=self.root/'tiny.png'; Image.new('RGB',(1,1)).save(p)
        with self.assertRaises(ValueError): media.image_info(p, True)
    def test_image_ratio(self):
        p=self.root/'wide.png'; Image.new('RGB',(1500,300)).save(p)
        with self.assertRaises(ValueError): media.image_info(p, True)
    def test_http_rejected(self):
        with self.assertRaises(ValueError): media.https_url('http://example.com/a.png')
    def test_url_credential_rejected(self):
        with self.assertRaises(ValueError): media.https_url('https://x:y@example.com/a.png')
    def test_private_ip_rejected(self):
        with self.assertRaises(ValueError): media.https_url('https://127.0.0.1/a.png')
    def test_remote_needs_verify(self):
        with self.assertRaises(ValueError): studio.image_value('https://example.com/a.png')
    def test_empty_prompt(self):
        with self.assertRaises(ValueError): media.prompt_check(' ', 'image')
    def test_video_chinese_limit(self):
        with self.assertRaises(ValueError): media.prompt_check('中'*11001, 'text-video')
    def test_video_english_limit(self):
        with self.assertRaises(ValueError): media.prompt_check('a'*26001, 'text-video')
    def test_image_many_refs_limit(self):
        with self.assertRaises(ValueError): media.prompt_check('中'*4201, 'image', 9)
    def test_image_few_refs_limit(self):
        self.assertEqual(len(media.prompt_check('中'*20000, 'image', 1)),20000)
    def test_prompt_mixed_limit(self):
        self.assertEqual(len(media.prompt_check('a'*13000+'中'*5500, 'text-video')),18500)
    def test_duration_rejected(self):
        with self.assertRaises(ValueError): studio.build(self.args(action='text-video',resolution='1080p',duration=31))
    def test_resolution_rejected(self):
        with self.assertRaises(ValueError): studio.build(self.args(resolution='768p'))
    def test_ref_count(self):
        with self.assertRaises(ValueError): studio.build(self.args(reference=[str(self.image)]*11))
    def test_frames_body(self):
        b=studio.build(self.args(action='animate',resolution='1080p',last=str(self.image)))
        self.assertEqual([m['type'] for m in b['contents']],['prompt','first_frame','last_frame'])
        self.assertEqual(b['settings']['resolution'],'1080p')
    def test_audio_original(self):
        with patch.object(media,'source_video',return_value={'sha256':'verified'}):
            b=studio.build(self.args(action='remix',resolution='1080p',aspect_ratio='adaptive'))
        self.assertEqual(b['settings']['audio'],'original')
    def test_audio_off_rejected(self):
        with self.assertRaises(ValueError): studio.build(self.args(action='remix',resolution='1080p',audio='off'))
    def test_preview_zero_generation(self):
        a=self.args(); fn=unittest.mock.Mock(); result=review.handle(a,studio.build(a),[],studio.ROUTES['image'],fn)
        fn.assert_not_called(); self.assertEqual(result['generation_tasks'],0)
    def test_changed_confirmation(self):
        a=self.args(); b=studio.build(a); fn=unittest.mock.Mock()
        r=review.handle(a,b,[],studio.ROUTES['image'],fn); a.submit_approved=r['review_id']
        b['settings']['resolution']='4k'
        with self.assertRaises(ValueError): review.handle(a,b,[],studio.ROUTES['image'],fn)
        fn.assert_not_called()
    def test_changed_account(self):
        a=self.args(); b=studio.build(a); fn=unittest.mock.Mock()
        r=review.handle(a,b,[],studio.ROUTES['image'],fn); a.submit_approved=r['review_id']
        with patch.object(account,'key_and_source',return_value=('ANOTHER-MOCK','test')):
            with self.assertRaises(ValueError): review.handle(a,b,[],studio.ROUTES['image'],fn)
    def test_once_and_collect_saved(self):
        a=self.args(); b=studio.build(a); fn=unittest.mock.Mock(return_value={'id':'mock1','status':'submitted'})
        r=review.handle(a,b,[],studio.ROUTES['image'],fn); a.submit_approved=r['review_id']
        review.handle(a,b,[],studio.ROUTES['image'],fn)
        with self.assertRaises(FileExistsError): review.handle(a,b,[],studio.ROUTES['image'],fn)
        self.assertEqual(fn.call_count,1)
        out=self.root/'download.png'; q=SimpleNamespace(state=a.state,wait=0,task_id=None,output=str(out))
        response=[{'id':'mock1','status':'succeeded','outputs':[{'type':'image','url':'https://example.com/file.png'}],
                   'usage':{'output_duration':'5'},'billing':[{'charge_type':'cash','currency':'CNY','amount':'0.4'}]}]
        with patch.object(studio,'api',return_value=response), patch.object(studio,'fetch_output',side_effect=lambda url,target:shutil.copy2(self.image,target)):
            studio.collect(q); studio.collect(q)
        saved=json.loads(Path(a.state).read_text())
        self.assertEqual(saved['status'],'succeeded'); self.assertEqual(saved['delivery_status'],'local_saved')
        self.assertEqual(saved['usage']['output_duration'],'5'); self.assertEqual(saved['file_sha256'],media.sha(out))
    def test_unknown_submission_recovery(self):
        a=self.args()
        with self.assertRaises(ValueError): jobs.submit_once(unittest.mock.Mock(side_effect=TimeoutError()),studio.ROUTES['image'],'mock',studio.build(a),a,'cn')
        state=json.loads(Path(a.state).read_text()); external=state['external_task_id']
        row={'id':'recovered','status':'submitted','external_id':external}
        result=jobs.recover(unittest.mock.Mock(return_value=[row]),Path(a.state),'mock',None)
        self.assertEqual(result['task_id'],'recovered')
    def test_download_no_overwrite(self):
        before=media.sha(self.image)
        with self.assertRaises(FileExistsError): fetch_output('https://example.com/no-network',self.image)
        self.assertEqual(before,media.sha(self.image))
    def test_budget_guard(self):
        a=self.args(estimated_cost=2,budget_limit=1)
        with self.assertRaises(ValueError): review.handle(a,studio.build(a),[],studio.ROUTES['image'],unittest.mock.Mock())
    def test_unknown_budget(self):
        a=self.args(budget_limit=1)
        with self.assertRaises(ValueError): review.handle(a,studio.build(a),[],studio.ROUTES['image'],unittest.mock.Mock())
    def test_tts_text_limit(self):
        self.prompt.write_text('中'*1001)
        with self.assertRaises(ValueError): tts.payload(SimpleNamespace(text_file=str(self.prompt),voice_id='mock',language='zh',speed=1))
    def test_tts_pending_not_resubmit(self):
        s=self.root/'tts.json'; s.write_text(json.dumps({'action':'tts','region':'cn','status':'unknown','audios':[]}))
        with self.assertRaises(ValueError): tts.collect(SimpleNamespace(state=str(s),output=None))
    def test_rights_gate(self):
        with self.assertRaises(ValueError): project.init(self.root/'p',duration=8)
    def test_sample_gate(self):
        r=self.root/'p'; project.init(r,duration=8,rights=True,width=640,height=360)
        with self.assertRaises(ValueError): project.plan(r,full=True)
        with self.assertRaises(ValueError): project.plan(r,sample_seconds=999)
    def test_custom_style_gate(self):
        with self.assertRaises(ValueError): project.init(self.root/'p',duration=8,rights=True,style='E')
    def test_lrc_offset(self):
        path=self.root/'lrc.txt'; path.write_text('[offset:100]\n[00:01.00][00:02.00]A\n[00:04.00]B\n')
        rows=music.lrc(path,6); self.assertEqual([r['start'] for r in rows],[1.1,2.1,4.1])
    def test_lyrics_without_timecode(self):
        with self.assertRaises(ValueError): music.lrc(self.prompt,6)
    def test_project_budget_reservation(self):
        root=self.root/'p'; project.init(root,duration=6,rights=True,width=640,height=360,budget=2)
        project.plan(root)
        a=self.args(project=str(root),shot_id='S001',estimated_cost=1.5)
        project.guard_generation(a,True)
        b=self.args(project=str(root),shot_id='S002',estimated_cost=.75,state=str(self.root/'other.json'))
        with self.assertRaises(ValueError): project.guard_generation(b,True)
    def test_project_unknown_cost_blocks(self):
        root=self.root/'p'; project.init(root,duration=6,rights=True,width=640,height=360,budget=2); project.plan(root)
        r,row=project.load(root); project.register_job(row,{'region':'cn','task_id':'mock','status':'succeeded'},self.root/'state.json'); project.save(r,row)
        with self.assertRaises(ValueError): project.guard_generation(self.args(project=str(root),shot_id='S001',estimated_cost=.1))
    def test_character_check_gate(self):
        root=self.root/'p'; project.init(root,duration=6,rights=True,width=640,height=360); project.plan(root)
        check=self.root/'character.json'; check.write_text(json.dumps({'identity':True,'wardrobe':False,'props':True,'count':True}))
        with self.assertRaises(ValueError): project.attach(root,'S001',file=str(self.image),character_check=check)
    def test_asset_change_invalidates_render(self):
        root=self.root/'p'; project.init(root,duration=3,rights=True,width=640,height=360); project.plan(root)
        project.attach(root,'S001',file=str(self.image))
        Image.new('RGB',(640,360),'red').save(self.image)
        with self.assertRaises(ValueError): render.render(root,self.root/'never.mp4')
    def test_storyboard_no_overwrite(self):
        root=self.root/'p'; project.init(root,duration=3,rights=True,width=640,height=360); project.plan(root)
        out=self.root/'story.md'; project.storyboard(root,out)
        with self.assertRaises(FileExistsError): project.storyboard(root,out)
    def test_lrc_duplicate_rejected(self):
        p=self.root/'dup.lrc'; p.write_text('[00:01]A\n[00:01]B\n')
        with self.assertRaises(ValueError): music.lrc(p,3)
    def test_sample_attachment_invalidates_approval(self):
        root=self.root/'p'; project.init(root,duration=8,rights=True,width=640,height=360); project.plan(root)
        r,row=project.load(root); row['sample_approved']={'fixture':True}; project.save(r,row)
        project.attach(root,'S001',file=str(self.image))
        self.assertIsNone(project.load(root)[1]['sample_approved'])
        with self.assertRaises(ValueError): project.plan(root,full=True)
    def test_sample_replan_invalidates_approval(self):
        root=self.root/'p'; project.init(root,duration=8,rights=True,width=640,height=360); project.plan(root)
        r,row=project.load(root); row['sample_approved']={'fixture':True}; project.save(r,row)
        project.plan(root)
        self.assertIsNone(project.load(root)[1]['sample_approved'])
    def test_collect_reconciles_before_attachment(self):
        root=self.root/'p'; project.init(root,duration=6,rights=True,width=640,height=360,budget=2); project.plan(root)
        a=self.args(project=str(root),shot_id='S001',estimated_cost=1)
        b=studio.build(a); fn=unittest.mock.Mock(return_value={'id':'budget-task','status':'submitted'})
        preview=review.handle(a,b,[],studio.ROUTES['image'],fn); a.submit_approved=preview['review_id']
        review.handle(a,b,[],studio.ROUTES['image'],fn)
        response=[{'id':'budget-task','status':'succeeded','outputs':[{'type':'image','url':'https://example.com/output.png'}],
                   'billing':[{'charge_type':'cash','currency':'CNY','amount':'1.8'}]}]
        q=SimpleNamespace(state=a.state,wait=0,task_id=None,output=None)
        with patch.object(studio,'api',return_value=response): studio.collect(q)
        self.assertEqual(project.load(root)[1]['budget']['actual'],'1.8')
        with self.assertRaises(ValueError): project.guard_generation(self.args(project=str(root),shot_id='S002',estimated_cost=.3,state=str(self.root/'new.json')))
    def test_failed_job_independent_reconcile(self):
        root=self.root/'p'; project.init(root,duration=3,rights=True,width=640,height=360,budget=2); project.plan(root)
        state=self.root/'failed.json'; state.write_text(json.dumps({'project':str(root),'region':'cn','task_id':'failed1','status':'failed','billing':[{'charge_type':'cash','currency':'CNY','amount':'.2'}]}))
        self.assertEqual(project.reconcile(root,state)['actual'],'0.2')
    def test_video_audio_duration_does_not_hide_short_video(self):
        path=self.root/'short-video.mp4'
        media.run([media.ffmpeg(),'-nostdin','-v','error','-f','lavfi','-i','color=c=blue:s=640x360:r=30:d=1','-f','lavfi','-i','sine=frequency=440:duration=3','-c:v','libx264','-c:a','aac',str(path)])
        info=media.probe(path); self.assertGreater(info['duration'],2.5); self.assertLess(info['video_duration'],1.1)
        root=self.root/'p'; project.init(root,duration=3,rights=True,width=640,height=360); project.plan(root)
        with self.assertRaises(ValueError): project.attach(root,'S001',file=str(path))
    def test_qc_checks_real_frame_count(self):
        data={'fps':'30','spec':{'width':640,'height':360},'duration':3,'total_frames':90,'audio':None}
        info={'has_video':True,'width':640,'height':360,'fps':30,'duration':3,'has_audio':False,'decoded_frames':30}
        with patch.object(media,'probe',return_value=info):
            with self.assertRaises(ValueError): render.technical_qc(self.image,data)
    def test_real_local_pipeline(self):
        sr=22050; duration=8; t=np.arange(sr*duration)/sr
        signal=np.sin(2*np.pi*440*t)*0.04
        for beat in np.arange(0,duration,.5):
            index=int(beat*sr); n=min(2200,len(signal)-index)
            signal[index:index+n]+=.4*np.exp(-np.arange(n)/300)*np.sin(2*np.pi*180*np.arange(n)/sr)
        audio=self.root/'authorized-fixture.wav'
        with wave.open(str(audio),'wb') as w:
            w.setnchannels(1); w.setsampwidth(2); w.setframerate(sr); w.writeframes((signal*32767).astype('<i2').tobytes())
        manual=self.root/'beats.json'; manual.write_text(json.dumps({'beats':list(np.arange(0,duration,.5)),'confirmed':True,'lyrics_confirmed':True}))
        lyrics=self.root/'lyrics.lrc'; lyrics.write_text('[00:00.50]Music test\n[00:03.00]Second line\n[00:05.50]Final line\n')
        root=self.root/'project'; project.init(root,audio=str(audio),rights=True,width=640,height=360,budget=2)
        analysis=project.analyze(root,str(lyrics),str(manual))
        self.assertTrue(analysis['beats_confirmed']); self.assertEqual(len(analysis['beats']),16)
        sample=project.plan(root)
        for s in sample['shots']: project.attach(root,s['id'],file=str(self.image),visual=True)
        out=self.root/'sample.mp4'; r=render.render(root,out); self.assertFalse(out.exists())
        result=render.render(root,out,r['review_id']); self.assertEqual(result['qc']['technical'],'passed')
        project.approve_sample(root,visual=True)
        full=project.plan(root,full=True,lyrics=True)
        for s in full['shots']:
            if not s['asset']: project.attach(root,s['id'],file=str(self.image),visual=True)
        _,_,before=project.timeline(root); fingerprints=[s['asset']['sha256'] for s in before['shots']]
        project.revise(root,'S001')
        _,_,after=project.timeline(root)
        self.assertIsNone(after['shots'][0]['asset']); self.assertEqual([s['asset']['sha256'] for s in after['shots'][1:]],fingerprints[1:])
        project.attach(root,'S001',file=str(self.image),visual=True)
        fonts=[Path('/System/Library/Fonts/Supplemental/Arial.ttf'),Path('/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf')]
        font=next((f for f in fonts if f.is_file()),None)
        self.assertIsNotNone(font,'本地歌词集成测试需要真实字体')
        final=self.root/'full.mp4'; preview=render.render(root,final,font=font)
        result=render.render(root,final,preview['review_id'],font=font)
        self.assertTrue(result['qc']['media']['has_audio']); self.assertEqual(result['qc']['technical'],'passed')
        self.assertEqual(result['qc']['lyrics'],'confirmed_line_level_flat_fade')
        for cut in result['qc']['cut_errors']: self.assertLessEqual(cut['error_seconds'],1/30)
        export=self.root/'handoff.zip'; project.handoff(root,export)
        with zipfile.ZipFile(export) as z:
            self.assertIsNone(z.testzip()); manifest=json.loads(z.read('manifest.json'))
            self.assertEqual(manifest['format'],'mv-handoff-v2')
            self.assertNotIn('credential_sha256',z.read('manifest.json').decode())
        Path(os.environ.get('KLING_TEST_REPORT',self.root/'summary.json')).write_text(json.dumps({'local_pipeline':'passed','sample_seconds':6,'full_seconds':8,'audio':True,'lyrics':True,'cut_errors':result['qc']['cut_errors'],'audio_metrics':result['qc']['audio_metrics'],'paid_tasks':0},ensure_ascii=False,indent=2))


if __name__ == '__main__':
    suite=unittest.defaultTestLoader.loadTestsFromTestCase(WorkflowTests)
    result=unittest.TextTestRunner(verbosity=2).run(suite)
    print(json.dumps({'tests':result.testsRun,'failures':len(result.failures),'errors':len(result.errors),'paid_tasks':0}))
    sys.exit(not result.wasSuccessful())
