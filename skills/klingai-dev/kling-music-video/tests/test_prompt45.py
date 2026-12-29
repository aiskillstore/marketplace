"""Structure tests plus explicit normative fixtures, not model quality tests."""
import sys
sys.dont_write_bytecode = True
import copy
import hashlib
import json
import os
import subprocess
import tempfile
import unittest
from pathlib import Path
from types import SimpleNamespace
sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'scripts'))
import prompt45
import project
import studio


def checked():
    return dict.fromkeys(prompt45.REVIEW_KEYS, True)


def natural():
    return {'model': prompt45.MODEL, 'task': 'text-to-video', 'request': '白鹭起飞，翼尖划过水面。',
            'composition': 'continuous', 'shots': [{'body': '湖边，一只白鹭从低矮的木桩上起飞，翼尖擦过水面，划出一道涟漪。'}],
            'semantic_review': checked()}


def multi():
    return {'model': prompt45.MODEL, 'task': 'text-to-video', 'request': '8秒两镜，店员给骑手面包，说Saved you one.，无字幕。',
            'composition': 'multi', 'duration': 8, 'shot_count': 2,
            'shots': [{'label': '镜头一', 'start': 0, 'end': 3, 'body': '店员把最后一个面包装进纸袋，骑手推门进来。'},
                      {'label': '镜头二', 'start': 3, 'end': 8, 'body': '切至骑手肩后。店员用英语说：“Saved you one.” 骑手双手接稳纸袋，店员松手。'}],
            'required_literals': ['Saved you one.'], 'sound': {'mode': 'dialogue_no_subtitles'}, 'semantic_review': checked()}


class Prompt45Tests(unittest.TestCase):
    def setUp(self):
        parent = os.getenv('KLING_TEST_ROOT')
        if parent: Path(parent).mkdir(parents=True, exist_ok=True)
        self.tmp = tempfile.TemporaryDirectory(dir=parent); self.root = Path(self.tmp.name)
    def tearDown(self):
        self.tmp.cleanup()
    def reject(self, spec):
        with self.assertRaises(prompt45.Clarification): prompt45.assemble(spec)
    def test_natural_text_no_invented_seconds(self):
        body, report = prompt45.assemble(natural())
        self.assertEqual(body,natural()['shots'][0]['body']); self.assertNotIn('秒',body); self.assertEqual(report['generation_tasks'],0)
    def test_process_and_visible_result_fixture(self):
        body,_=prompt45.assemble(natural())
        self.assertIn('起飞',body); self.assertIn('翼尖擦过水面',body); self.assertIn('涟漪',body)
    def test_no_unrequested_style_or_music(self):
        body,_=prompt45.assemble(natural())
        self.assertNotIn('Y2K',body); self.assertNotIn('音乐',body); self.assertNotIn('人物设计',body)
    def test_first_frame_continuation_fixture(self):
        s=natural(); s.update(task='image-to-video',first_frame={'role':'first_frame','observed':'白鹭站在木桩上'},shots=[{'body':'白鹭蹬腿起飞，翼尖擦过水面，划出一道涟漪。'}])
        body,_=prompt45.assemble(s); self.assertEqual(body,s['shots'][0]['body']); self.assertNotIn('站在木桩上',body)
    def test_first_frame_reveal_fixture(self):
        s=natural(); s.update(task='image-to-video',duration=12,one_take=True,first_frame={'role':'first_frame','observed':'女子捏着照片，背面朝镜头；窗台有空相框'},shots=[{'body':'女子把相框翻到背面，取下背板，将照片正面朝下放入框中，扣好背板。镜头缓缓靠近。直到最后她把相框转向镜头，照片里的蓝色大海才第一次出现。'}],sound={'mode':'onsite_only','onsite':'雨声、纸张摩擦声和卡扣声'})
        body,_=prompt45.assemble(s); self.assertIn('12 秒，一镜到底',body); self.assertIn('直到最后',body); self.assertIn('无背景音乐',body)
    def test_first_frame_missing_observation(self):
        s=natural(); s.update(task='image-to-video',first_frame={'role':'first_frame'}); self.reject(s)
    def test_reference_not_first_frame(self):
        s=natural(); s.update(task='image-to-video',first_frame={'role':'reference','observed':'人物坐着'}); self.reject(s)
    def test_single_first_frame_only(self):
        s=natural(); s.update(task='image-to-video',first_frame={'role':'first_frame','observed':'空椅子','count':2}); self.reject(s)
    def test_frame_requires_image_route(self):
        s=natural(); s['first_frame']={'role':'first_frame','observed':'人物坐着'}; self.reject(s)
    def test_tail_frame_scope(self):
        s=natural(); s['last_frame']='tail.png'; self.reject(s)
    def test_multiple_references_scope(self):
        s=natural(); s['reference_images']=['ref.png']; self.reject(s)
    def test_edit_and_extension_scope(self):
        for key in ('editing','extension','reference_videos'):
            s=natural(); s[key]=True; self.reject(s)
    def test_wrong_model_scope(self):
        s=natural(); s['model']='kling-4.0'; self.reject(s)
    def test_pending_question_no_guess(self):
        s=natural(); s['questions']=['连续推近还是切镜？']; self.reject(s)
    def test_one_take_cut_conflict(self):
        s=natural(); s['shots'][0]['body']='一镜到底，切至水面特写。'; self.reject(s)
    def test_one_take_multi_conflict(self):
        s=multi(); s['one_take']=True; self.reject(s)
    def test_one_take_long_duration_does_not_split(self):
        s=natural(); s.update(duration=24,one_take=True)
        body,_=prompt45.assemble(s); self.assertIn('24 秒，一镜到底',body); self.assertNotIn('镜头二',body); self.assertEqual(len(s['shots']),1)
    def test_multiple_actions_not_multiple_shots(self):
        s=natural(); s['shots']=[{'body':'她站起，走到窗边，回头微笑。'}]
        body,_=prompt45.assemble(s); self.assertNotIn('镜头',body)
    def test_fixed_camera_not_replaced_by_cutting(self):
        s=natural(); s['shots']=[{'body':'固定机位、固定构图，猫从左侧跳上椅子，坐垫下陷。'}]
        body,_=prompt45.assemble(s); self.assertEqual(body,s['shots'][0]['body'])
    def test_two_shots_and_original_english(self):
        body,_=prompt45.assemble(multi()); self.assertIn('镜头一（0–3 秒）',body); self.assertIn('镜头二（3–8 秒）',body); self.assertIn('“Saved you one.”',body)
    def test_untimed_multi_no_invented_time(self):
        s=multi(); del s['duration']
        for shot in s['shots']: del shot['start']; del shot['end']
        body,_=prompt45.assemble(s); self.assertNotIn('秒',body); self.assertIn('镜头二：',body)
    def test_timed_script_needs_total(self):
        s=multi(); del s['duration']; self.reject(s)
    def test_time_gap_overlap_or_wrong_end(self):
        for begin,end in ((4,8),(2,8),(3,9)):
            s=multi(); s['shots'][1].update(start=begin,end=end); self.reject(s)
    def test_shot_count_preserved(self):
        s=multi(); s['shot_count']=3; self.reject(s)
    def test_literals_not_translated_or_deleted(self):
        s=multi(); s['shots'][1]['body']='店员说：“给你留了一个。”'; self.reject(s)
    def test_dialogue_scene_text_subtitles_separate_fixture(self):
        s=natural(); s['shots']=[{'body':'店员指着木牌，用英语念出：“OPEN”。玻璃门木牌写着“OPEN”，正面朝镜头。'}]
        s.update(required_literals=['OPEN'],sound={'mode':'dialogue_no_subtitles'})
        body,_=prompt45.assemble(s); self.assertIn('木牌写着',body); self.assertIn('不加对白字幕',body); self.assertNotIn('叠加白色字幕',body)
    def test_silent_not_same_as_onsite(self):
        s=natural(); s['sound']={'mode':'silent'}; a,_=prompt45.assemble(s)
        s['sound']={'mode':'onsite_only','onsite':'振翅声和水声'}; b,_=prompt45.assemble(s)
        self.assertIn('全片静音',a); self.assertNotIn('全片静音',b); self.assertIn('无背景音乐',b)
    def test_silent_music_conflict(self):
        s=natural(); s.update(music='木吉他伴奏',sound={'mode':'silent'}); self.reject(s)
    def test_onsite_music_conflict(self):
        s=natural(); s.update(music='木吉他伴奏',sound={'mode':'onsite_only','onsite':'雨声'}); self.reject(s)
    def test_scene_only_requires_named_sounds(self):
        s=natural(); s['sound']={'mode':'onsite_only'}; self.reject(s)
    def test_metadata_and_fences_not_in_body(self):
        for value in ('```视频```','分析：合格','评分：90','<<<image>>>'):
            s=natural(); s['shots']=[{'body':value}]; self.reject(s)
    def test_unreviewed_semantics_not_passed_automatically(self):
        s=natural(); s['semantic_review']['frame_continuation_checked']=False; self.reject(s)
    def test_scoped_rewrite_keeps_other_shot_and_time(self):
        s=multi(); before=copy.deepcopy(s)
        local,updated,report=prompt45.rewrite(s,'镜头二',{'body':'从店员递袋一侧近拍。店员用英语说：“Saved you one.” 骑手双手接稳后，店员松手。','semantic_review':checked()})
        self.assertEqual(s,before); self.assertEqual(updated['shots'][0],before['shots'][0]); self.assertEqual(updated['shots'][1]['end'],8)
        self.assertTrue(local.startswith('镜头二（3–8 秒）：')); self.assertNotIn('镜头一',local); self.assertTrue(report['unchanged_shots_verified'])
    def test_rewrite_cannot_change_time_or_omit_literal(self):
        for change in ({'body':'Saved you one.','end':9,'semantic_review':checked()},{'body':'店员挥手。','semantic_review':checked()}):
            with self.assertRaises(prompt45.Clarification): prompt45.rewrite(multi(),'镜头二',change)
    def test_rewrite_requires_new_semantic_review(self):
        with self.assertRaises(prompt45.Clarification): prompt45.rewrite(multi(),'镜头二',{'body':'Saved you one.'})
    def test_save_body_only_and_sidecar_hash(self):
        body,report=prompt45.assemble(natural()); path=self.root/'prompt.txt'; prompt45.save_output(path,body,report)
        self.assertEqual(path.read_text(),body); note=json.loads(Path(str(path)+'.prompt45.json').read_text())
        self.assertEqual(note['prompt_sha256'],hashlib.sha256(body.encode()).hexdigest()); self.assertEqual(note['model'],prompt45.MODEL)
        with self.assertRaises(FileExistsError): prompt45.save_output(path,body,report)
    def test_cli_success_only_prompt_body(self):
        s=self.root/'spec.json'; s.write_text(json.dumps(natural(),ensure_ascii=False))
        p=subprocess.run([sys.executable,str(Path(prompt45.__file__)),'compose','--spec',str(s)],capture_output=True,text=True)
        self.assertEqual(p.returncode,0,p.stderr); self.assertEqual(p.stdout.strip(),natural()['shots'][0]['body'])
    def test_legacy_generation_blocks_profile(self):
        body,report=prompt45.assemble(natural()); path=self.root/'p.txt'; prompt45.save_output(path,body,report)
        with self.assertRaises(ValueError): studio.build(SimpleNamespace(prompt_file=str(path),action='text-video'))
    def test_legacy_generation_blocks_explicit_target(self):
        with self.assertRaises(ValueError): studio.build(SimpleNamespace(prompt_file=str(self.root/'unused.txt'),action='text-video',target_model=prompt45.MODEL))
    def test_plan_single_shot_has_no_auto_cuts(self):
        root=self.root/'p'; project.init(root,duration=6,rights=True,width=640,height=360)
        data=project.plan(root,single_shot=True); self.assertEqual(len(data['shots']),1); self.assertEqual(data['shots'][0]['end_frame'],180)
        self.assertEqual(data['composition'],'continuous'); self.assertEqual(data['shots'][0]['prompt'],''); self.assertEqual(data['shots'][0]['prompt_state'],'needs_authoring')
    def test_plan_explicit_preserves_count_time_and_body(self):
        root=self.root/'p'; project.init(root,duration=6,rights=True,width=640,height=360)
        file=self.root/'shots.json'; rows=[{'start':0,'end':2,'prompt':'她走到门口。'},{'start':2,'end':6,'prompt':'切至门牌特写。'}]; file.write_text(json.dumps(rows,ensure_ascii=False))
        data=project.plan(root,shots_file=file); self.assertEqual(len(data['shots']),2); self.assertEqual(data['shots'][1]['start_frame'],60); self.assertEqual(data['shots'][1]['prompt'],rows[1]['prompt'])
    def test_explicit_does_not_truncate_for_sample(self):
        root=self.root/'p'; project.init(root,duration=12,rights=True,width=640,height=360)
        f=self.root/'shots.json'; f.write_text(json.dumps([{'start':0,'end':12,'prompt':'连续动作直到结尾。'}]))
        with self.assertRaises(ValueError): project.plan(root,single_shot=True,shots_file=f)
    def test_explicit_one_take_multi_conflict(self):
        root=self.root/'p'; project.init(root,duration=6,rights=True,width=640,height=360)
        f=self.root/'shots.json'; f.write_text(json.dumps([{'start':0,'end':3,'prompt':'A'},{'start':3,'end':6,'prompt':'B'}]))
        with self.assertRaises(ValueError): project.plan(root,single_shot=True,shots_file=f)
    def test_known_duration_does_not_add_one_take(self):
        s=natural(); s['duration']=8
        body,_=prompt45.assemble(s); self.assertIn('8 秒。',body); self.assertNotIn('一镜到底',body)
    def test_duplicate_bodies_have_unique_default_labels(self):
        s=multi(); s['shots']=[{'body':'人物走到门口。'},{'body':'人物走到门口。'}]; s.pop('required_literals')
        body,_=prompt45.assemble(s); self.assertIn('镜头1：',body); self.assertIn('镜头2：',body)
    def test_local_rewrite_hash_matches_local_body(self):
        body,_,report=prompt45.rewrite(multi(),'镜头二',{'body':'店员用英语说：“Saved you one.” 骑手接稳。','semantic_review':checked()})
        self.assertEqual(report['prompt_sha256'],hashlib.sha256(body.encode()).hexdigest())
        self.assertNotEqual(report['full_prompt_sha256'],report['prompt_sha256'])
    def test_rewrite_continuous_keeps_explicit_label(self):
        s=natural(); s['shots'][0]['label']='镜头一'
        local,_,_=prompt45.rewrite(s,'镜头一',{'body':'白鹭蹬腿起飞，翼尖触水，涟漪散开。','semantic_review':checked()})
        self.assertTrue(local.startswith('镜头一：')); self.assertNotIn('镜头二',local)
    def test_rewrite_accepts_effective_default_label(self):
        s=multi()
        for shot in s['shots']: shot.pop('label')
        local,_,_=prompt45.rewrite(s,'镜头2',{'label':'镜头2','body':'店员说：“Saved you one.” 骑手接稳。','semantic_review':checked()})
        self.assertTrue(local.startswith('镜头2（3–8 秒）：'))
    def test_precise_duration_not_rounded_in_body(self):
        s=natural(); s['duration']=12.3456789
        body,_=prompt45.assemble(s); self.assertIn('12.3456789 秒',body); self.assertNotIn('12.3457 秒',body)
    def test_precise_multi_and_local_timestamps_preserved(self):
        s=multi(); s['duration']=12.3456789; s['shots'][0]['end']=3.123456789; s['shots'][1].update(start=3.123456789,end=12.3456789)
        body,_=prompt45.assemble(s); self.assertIn('3.123456789–12.3456789',body)
        local,_,_=prompt45.rewrite(s,'镜头二',{'body':'店员说：“Saved you one.” 骑手接稳。','semantic_review':checked()})
        self.assertIn('3.123456789–12.3456789',local)
    def test_attachment_preserved_and_required(self):
        self.assertIn('仅适用于 kling-v4-5-preview',prompt45.GUIDE.read_text()); self.assertIn('默认只返回一份可提交的提示词正文',prompt45.GUIDE.read_text())


if __name__ == '__main__':
    unittest.main(verbosity=2)
