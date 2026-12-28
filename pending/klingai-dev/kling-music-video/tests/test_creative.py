"""Content/style/lyrics selection tests. No generation; local render fixtures."""
import sys
sys.dont_write_bytecode = True
import copy
import json
import os
import tempfile
import unittest
import wave
import zipfile
from pathlib import Path
from unittest.mock import patch
sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'scripts'))
import creative
import media
import project
import render
from PIL import Image


def brief(kind='people', visual='realistic', lyrics='none', **kwargs):
    return dict(content_type=kind, visual_style=visual, lyric_mode=lyrics, confirmed=True, **kwargs)


class CreativeTests(unittest.TestCase):
    def setUp(self):
        parent = os.getenv('KLING_TEST_ROOT')
        if parent: Path(parent).mkdir(parents=True, exist_ok=True)
        self.tmp=tempfile.TemporaryDirectory(dir=parent); self.root=Path(self.tmp.name)
        self.image=self.root/'visual.png'; Image.new('RGB',(640,360),'#6688aa').save(self.image)
    def tearDown(self):
        self.tmp.cleanup()
    def file(self, row, name='brief.json'):
        f=self.root/name; f.write_text(json.dumps(row,ensure_ascii=False)); return f
    def init(self, row, **kwargs):
        root=self.root/'p'
        project.init(root,duration=6,rights=True,width=640,height=360,brief=self.file(row),**kwargs)
        return root
    def test_catalog_four_types_seven_styles_three_lyrics(self):
        c=creative.catalog(); self.assertEqual(len(c['content_types']),4); self.assertEqual(len(c['visual_styles']),8)
        self.assertEqual(len(c['lyric_modes']),3); self.assertEqual(c['generation_tasks'],0)
    def test_people_realistic_selection(self):
        b=creative.selected(brief(),False); self.assertEqual(b['content_name'],'人物'); self.assertEqual(b['visual_name'],'写实')
    def test_animation_does_not_inject_kpop_people(self):
        b=creative.selected(brief('animation','illustration'),False)
        self.assertNotIn('Kpop',b['direction']); self.assertIn('动画',b['direction'])
    def test_landscape_cinematic_selection(self):
        b=creative.selected(brief('landscape','cinematic'),False)
        self.assertEqual(b['content_name'],'风景氛围'); self.assertIn('不自动加入人物',b['direction'])
    def test_text_line_requires_audio(self):
        with self.assertRaises(ValueError): creative.selected(brief('text','cinematic','line'),False)
    def test_visual_does_not_infer_content(self):
        with self.assertRaises(ValueError): creative.resolve({'visual_style':'y2k','confirmed':True})
    def test_unspecified_visual_not_default_y2k(self):
        b=creative.selected({'content_type':'landscape','confirmed':True},False)
        self.assertEqual(b['visual_style'],'unspecified'); self.assertNotIn('糖果',b['direction'])
    def test_custom_visual_requires_description(self):
        with self.assertRaises(ValueError): creative.resolve(brief(visual='custom'))
    def test_custom_visual_preserved(self):
        b=creative.selected(brief('landscape','custom',custom_visual='晨雾与冷色河岸'),False)
        self.assertIn('晨雾与冷色河岸',b['direction'])
    def test_unknown_content_rejected(self):
        with self.assertRaises(ValueError): creative.resolve(brief('singing'))
    def test_unknown_visual_rejected(self):
        with self.assertRaises(ValueError): creative.resolve(brief(visual='unknown'))
    def test_unknown_lyrics_rejected(self):
        with self.assertRaises(ValueError): creative.resolve(brief(lyrics='karaoke'))
    def test_custom_lyrics_pending_not_downgraded(self):
        b=creative.resolve(brief(lyrics='custom'))
        self.assertEqual(b['lyric_mode'],'custom'); self.assertTrue(b['pending'])
        with self.assertRaises(ValueError): creative.selected(b,True)
    def test_text_without_words_pending(self):
        b=creative.resolve(brief('text'))
        self.assertTrue(b['pending']); self.assertIn('真实文字',b['pending'][0])
    def test_text_only_existing_text_assets_confirmed(self):
        b=brief('text','illustration',text_source='风从海边来')
        with self.assertRaises(ValueError): creative.selected(b,False)
        b['text_in_assets_confirmed']=True
        self.assertFalse(creative.selected(b,False)['pending'])
    def test_unconfirmed_brief_no_init(self):
        b=brief(); b['confirmed']=False
        with self.assertRaises(ValueError): self.init(b)
        self.assertFalse((self.root/'p/project.json').exists())
    def test_lip_sync_rejected(self):
        with self.assertRaises(ValueError): creative.resolve(brief(lip_sync=True))
    def test_supporting_types_preserved(self):
        b=creative.selected(brief(supporting_content=['landscape']),False)
        self.assertEqual(b['supporting_content'],['landscape'])
    def test_duplicate_supporting_rejected(self):
        with self.assertRaises(ValueError): creative.resolve(brief(supporting_content=['landscape','landscape']))
    def test_resolve_does_not_modify_user_input(self):
        b=brief(); original=copy.deepcopy(b); creative.resolve(b); self.assertEqual(b,original)
    def test_resolve_idempotent(self):
        b=creative.resolve(brief()); self.assertEqual(creative.identity(b),creative.identity(creative.resolve(b)))
    def test_brief_file_no_overwrite(self):
        f=self.root/'out.json'; creative.write_brief(brief(),f)
        with self.assertRaises(FileExistsError): creative.write_brief(brief(),f)
    def test_new_project_not_old_default_c(self):
        root=self.init(brief('landscape','cinematic')); _,p=project.load(root)
        self.assertEqual(p['style'],'E'); self.assertEqual(p['workflow'],'content_style_lyrics')
        data=project.plan(root); self.assertEqual(data['shots'][0]['content_type'],'landscape')
        self.assertEqual(data['shots'][0]['visual_style'],'cinematic'); self.assertNotIn('糖果',data['shots'][0]['creative_direction'])
    def test_none_lyrics_blocks_plan_addition(self):
        root=self.init(brief())
        with self.assertRaises(ValueError): project.plan(root,lyrics=True)
    def test_line_mode_requires_confirmed_lrc(self):
        root=self.root/'p'
        with patch.object(project.music,'audio_samples',return_value=({'duration':6,'has_audio':True,'file':'mock','sha256':'mock'},[0]*132300)):
            project.init(root,audio='mock',rights=True,width=640,height=360,brief=self.file(brief('text','illustration','line')))
        result={'lyrics':[{'start':0,'end':6,'text':'原文','confirmed':False}],'beats':[],'beats_confirmed':False}
        analysis=self.file(result,'analysis.json'); _,p=project.load(root); p['analysis']=str(analysis); project.save(root,p)
        with self.assertRaises(ValueError): project.plan(root)
        result['lyrics'][0]['confirmed']=True; analysis.write_text(json.dumps(result))
        data=project.plan(root); self.assertEqual(data['lyrics'][0]['text'],'原文'); self.assertEqual(data['shots'][0]['lyric_mode'],'line')
    def test_supporting_landscape_does_not_get_people_direction(self):
        root=self.init(brief(supporting_content=['landscape']))
        shots=self.file([{'start':0,'end':3,'prompt':'人物转身。'},{'start':3,'end':6,'prompt':'海边空镜。','content_type':'landscape'}],'shots.json')
        data=project.plan(root,shots_file=shots)
        self.assertEqual(data['shots'][1]['content_type'],'landscape'); self.assertNotIn('人物镜头为主',data['shots'][1]['creative_direction'])
    def test_unconfirmed_supporting_type_rejected(self):
        root=self.init(brief('landscape'))
        shots=self.file([{'start':0,'end':6,'prompt':'人物走到海边。','content_type':'people'}],'shots.json')
        with self.assertRaises(ValueError): project.plan(root,shots_file=shots)
    def test_legacy_style_override_new_brief_rejected(self):
        root=self.init(brief('animation','3d'))
        shots=self.file([{'start':0,'end':6,'prompt':'动画角色转身。','style':'C'}],'shots.json')
        with self.assertRaises(ValueError): project.plan(root,shots_file=shots)
    def test_legacy_mixed_sample_rejected(self):
        root=self.root/'p'; project.init(root,duration=6,rights=True,width=640,height=360)
        shots=self.file([{'start':0,'end':3,'prompt':'A','style':'A'},{'start':3,'end':6,'prompt':'C','style':'C'}],'shots.json')
        with self.assertRaises(ValueError): project.plan(root,shots_file=shots)
    def test_brief_change_invalidates_render(self):
        root=self.init(brief('landscape')); data=project.plan(root)
        for s in data['shots']: project.attach(root,s['id'],file=self.image)
        _,p=project.load(root); p['creative_brief']['visual_style']='y2k'; project.save(root,p)
        with self.assertRaises(ValueError): render.render(root,self.root/'bad.mp4')
    def test_storyboard_records_selection(self):
        root=self.init(brief('animation','illustration')); project.plan(root)
        out=self.root/'story.md'; project.storyboard(root,out)
        self.assertIn('动画',out.read_text()); self.assertIn('插画',out.read_text()); self.assertIn('不加歌词',out.read_text())
    def test_local_render_each_content_uses_existing_assets(self):
        for i,kind in enumerate(creative.CONTENT):
            row=brief(kind,'cinematic')
            if kind=='text': row.update(text_source='已确认标题',text_in_assets_confirmed=True)
            f=self.file(row,f'brief-{i}.json'); root=self.root/f'p{i}'
            project.init(root,duration=3,rights=True,width=640,height=360,brief=f)
            data=project.plan(root,single_shot=True); project.attach(root,'S001',file=self.image)
            out=self.root/f'{kind}.mp4'; preview=render.render(root,out)
            self.assertFalse(out.exists()); result=render.render(root,out,preview['review_id'])
            self.assertEqual(result['qc']['technical'],'passed'); self.assertEqual(result['generation_tasks'],0)
            self.assertEqual(project.load(root)[1]['creative_brief']['content_type'],kind)
        # Test images are synthetic fixtures. This verifies routing/render plumbing,
        # not that real people/animation/landscape quality or exact text was reviewed.
    def test_supporting_text_requires_accurate_text_assets(self):
        row=brief('landscape',supporting_content=['text'])
        with self.assertRaises(ValueError): creative.selected(row,False)
        row['text_source']='海风';
        with self.assertRaises(ValueError): creative.selected(row,False)
        row['text_in_assets_confirmed']=True
        self.assertFalse(creative.selected(row,False)['pending'])
    def test_replan_normalizes_changed_visual_direction(self):
        root=self.init(brief('landscape','cinematic')); project.plan(root)
        _,p=project.load(root); p['creative_brief']['visual_style']='y2k'; project.save(root,p)
        data=project.plan(root); _,p=project.load(root)
        self.assertIn('糖果色',p['custom_style']); self.assertIn('糖果色',data['shots'][0]['creative_direction'])
        self.assertEqual(p['creative_brief']['visual_name'],'Y2K'); self.assertEqual(data['creative_brief_sha256'],creative.identity(p['creative_brief']))
    def test_render_checks_embedded_brief_not_just_hash(self):
        root=self.init(brief('landscape')); project.plan(root)
        _,p,data=project.timeline(root); data['creative_brief']['content_type']='people'
        Path(p['timeline']).write_text(json.dumps(data))
        with self.assertRaises(ValueError): render.render(root,self.root/'never.mp4')
    def test_render_checks_unconfirmed_shot_content(self):
        root=self.init(brief('landscape')); project.plan(root)
        _,p,data=project.timeline(root); data['shots'][0]['content_type']='people'; Path(p['timeline']).write_text(json.dumps(data))
        with self.assertRaises(ValueError): render.render(root,self.root/'never.mp4')
    def test_render_checks_lyrics_none_even_if_hash_retained(self):
        root=self.init(brief('landscape')); project.plan(root)
        _,p,data=project.timeline(root); data['lyrics']=[{'text':'偷偷加歌词','start':0,'end':3,'confirmed':True}]
        Path(p['timeline']).write_text(json.dumps(data))
        with self.assertRaises(ValueError): render.render(root,self.root/'never.mp4')
    def test_approve_sample_rechecks_visual_and_lyric_identity(self):
        root=self.init(brief('landscape')); project.plan(root)
        _,p,data=project.timeline(root); data['shots'][0]['visual_style']='kpop'; Path(p['timeline']).write_text(json.dumps(data))
        with self.assertRaises(ValueError): project.approve_sample(root,visual=True)
    def test_handoff_keeps_brief_and_types(self):
        root=self.init(brief('landscape','cinematic')); project.plan(root)
        out=self.root/'handoff.zip'; project.handoff(root,out)
        with zipfile.ZipFile(out) as z:
            row=json.loads(z.read('project.json')); data=json.loads(z.read('timeline.json'))
            self.assertEqual(row['creative_brief']['content_type'],'landscape'); self.assertEqual(data['shots'][0]['content_type'],'landscape')


if __name__=='__main__':
    unittest.main(verbosity=2)
