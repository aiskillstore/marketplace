import copy
import importlib.util
import json
from pathlib import Path
import subprocess
import sys
import tempfile
import unittest

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'scripts'))


SCRIPT = Path(__file__).resolve().parents[1] / 'scripts' / 'plan_holes.py'
SPEC = importlib.util.spec_from_file_location('plan_holes', SCRIPT)
PLANNER = importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(PLANNER)


def sample(root=Path('/fixture')):
    return {'fps': 30, 'holes': [{
        'id': 'H7', 'par': 4, 'gross_score': 5, 'score_source': 'Confirmed scorecard; includes one penalty',
        'coverage': 'partial', 'completion': 'holed', 'shots': [
            {'id': 'H7-tee', 'kind': 'tee', 'result_status': 'unknown', 'clips': [
                {'source_path': str(root / 'tee.mov'), 'start_frame': 30, 'end_frame_exclusive': 150,
                 'impact_frame': 70, 'finish_frame': 130}]},
            {'id': 'H7-approach', 'kind': 'approach', 'missing_reason': 'camera stopped'},
            {'id': 'H7-putt1', 'kind': 'putt', 'result_status': 'observed', 'clips': [
                {'source_path': str(root / 'putt.mov'), 'start_frame': 0, 'end_frame_exclusive': 180,
                 'impact_frame': 25, 'result_frame': 160}]},
            {'id': 'H7-putt2', 'kind': 'putt', 'result_status': 'observed', 'clips': [
                {'source_path': str(root / 'putt.mov'), 'start_frame': 240, 'end_frame_exclusive': 300,
                 'impact_frame': 260, 'result_frame': 280}]}
        ]
    }]}


class HolePlanTests(unittest.TestCase):
    def setUp(self):
        self.folder = tempfile.TemporaryDirectory()
        self.addCleanup(self.folder.cleanup)
        self.root = Path(self.folder.name).resolve()
        self.media, self.media2 = self.root / 'media', self.root / 'media2'
        for directory in (self.media, self.media2):
            directory.mkdir()
            for name in ('tee.mov', 'putt.mov', 'landing.mov'):
                (directory / name).touch()
        self.scope = PLANNER.FileScope(self.root)

    def test_complete_par_three_from_tee_to_holed_putt(self):
        data = sample(self.media)
        hole = data['holes'][0]
        hole.update(coverage='complete', par=3, gross_score=2, score_source='Confirmed scorecard')
        hole['shots'] = [hole['shots'][0], hole['shots'][2]]
        hole['shots'][0]['result_status'] = 'observed'
        hole['shots'][0]['clips'][0]['result_frame'] = 145
        edit, report = PLANNER.build_plan(data, self.scope)
        self.assertEqual([c['kind'] for c in edit['clips']], ['tee', 'putt'])
        self.assertEqual(report['duration_seconds'], 10)
        self.assertEqual(report['chapters'][0]['completion'], 'holed')
        self.assertEqual(report['score_summary']['relative_to_par'], -1)
        self.assertEqual(report['warnings'], [])

    def test_cut_offsets_and_reported_score_with_missing_stroke(self):
        edit, report = PLANNER.build_plan(sample(self.media), self.scope)
        self.assertEqual([c['master_start_frame'] for c in edit['clips']], [0, 120, 300])
        self.assertEqual(report['total_frames'], 360)
        self.assertEqual(report['duration_seconds'], 12)
        self.assertEqual(report['chapters'][0]['filmed_shots'], 3)
        self.assertEqual(report['score_summary'], {
            'scope': 'selected_holes_only', 'gross_score': 5, 'relative_to_par': 1})
        self.assertTrue(any('camera stopped' in w for w in report['warnings']))

    def test_nonconsecutive_holes_keep_playing_order_and_unknown_total(self):
        data = sample(self.media)
        second = copy.deepcopy(data['holes'][0])
        second.update(id='H2', gross_score=None, score_source=None)
        for shot in second['shots']:
            shot['id'] = shot['id'].replace('H7', 'H2')
            for clip in shot.get('clips', []):
                clip['source_path'] = clip['source_path'].replace(str(self.media), str(self.media2))
        data['holes'].append(second)
        _, report = PLANNER.build_plan(data, self.scope)
        self.assertEqual([c['hole_id'] for c in report['chapters']], ['H7', 'H2'])
        self.assertEqual(report['chapters'][1]['start_frame'], 360)
        self.assertIsNone(report['score_summary']['gross_score'])
        self.assertIsNone(report['score_summary']['relative_to_par'])

    def test_result_angle_is_same_stroke(self):
        data = sample(self.media)
        shot = data['holes'][0]['shots'][0]
        shot['result_status'] = 'observed'
        shot['clips'].append({'source_path': str(self.media / 'landing.mov'), 'start_frame': 300,
                              'end_frame_exclusive': 390, 'result_frame': 375})
        edit, report = PLANNER.build_plan(data, self.scope)
        self.assertEqual(len(edit['clips']), 4)
        self.assertEqual(report['chapters'][0]['filmed_shots'], 3)
        self.assertEqual(report['score_summary']['gross_score'], 5)

    def test_rejects_cut_that_removes_putt_result(self):
        data = sample(self.media)
        data['holes'][0]['shots'][2]['clips'][0]['end_frame_exclusive'] = 160
        with self.assertRaisesRegex(ValueError, 'result_frame lies outside'):
            PLANNER.build_plan(data, self.scope)

    def test_does_not_assume_ball_result_occurs_after_finish(self):
        data = sample(self.media)
        clip = data['holes'][0]['shots'][-1]['clips'][0]
        clip['finish_frame'] = 285
        PLANNER.build_plan(data, self.scope)

    def test_retains_reviewed_completion_and_optional_reaction(self):
        data = sample(self.media)
        data['holes'][0]['completion'] = 'conceded'
        clip = data['holes'][0]['shots'][-1]['clips'][0]
        clip.update(completion_frame=286, reaction_end_frame=295)
        edit, report = PLANNER.build_plan(data, self.scope)
        self.assertEqual(edit['clips'][-1]['reaction_end_frame'], 295)
        self.assertEqual(report['chapters'][0]['completion'], 'conceded')
        self.assertEqual(report['score_summary']['gross_score'], 5)
        for changes in (dict(end_frame_exclusive=286), dict(end_frame_exclusive=295),
                        dict(completion_frame=250), dict(reaction_end_frame=279),
                        dict(completion_frame=True), dict(reaction_end_frame=295.5)):
            changed = copy.deepcopy(data)
            changed['holes'][0]['shots'][-1]['clips'][0].update(changes)
            with self.subTest(changes=changes), self.assertRaises(ValueError):
                PLANNER.build_plan(changed, self.scope)

    def test_invalid_inputs(self):
        mutations = [
            lambda d: d.update(fps=29.97),
            lambda d: d.update(fps=True),
            lambda d: d.update(holes=[]),
            lambda d: d['holes'][0].update(score_source=''),
            lambda d: d['holes'][0].update(gross_score=True),
            lambda d: d['holes'][0].update(coverage='complete'),
            lambda d: d['holes'][0]['shots'][1].update(missing_reason=True),
            lambda d: d['holes'][0]['shots'][0]['clips'][0].update(start_frame=-1),
            lambda d: d['holes'][0]['shots'][0]['clips'][0].update(source_path='relative.mov'),
            lambda d: d['holes'][0]['shots'][0]['clips'][0].update(finish_frame=60),
            lambda d: d['holes'][0]['shots'][-1].update(id='H7-tee'),
            lambda d: d['holes'][0]['shots'][2]['clips'].append(
                copy.deepcopy(d['holes'][0]['shots'][2]['clips'][0])),
            lambda d: d['holes'][0]['shots'][2]['clips'][0].pop('result_frame'),
        ]
        for index, mutate in enumerate(mutations):
            with self.subTest(case=index):
                data = sample(self.media)
                mutate(data)
                with self.assertRaises(ValueError):
                    PLANNER.build_plan(data, self.scope)

    def test_cli_creates_compatible_files_and_refuses_overwrite(self):
        with tempfile.TemporaryDirectory() as folder:
            ledger, output = Path(folder) / 'holes.json', Path(folder) / 'planned'
            data = sample(self.media)
            alias = self.media / 'tee-alias.mov'
            alias.symlink_to(self.media / 'tee.mov')
            data['holes'][0]['shots'][0]['clips'][0]['source_path'] = str(alias)
            ledger.write_text(json.dumps(data))
            command = [sys.executable, str(SCRIPT), str(ledger), str(output), '--work-dir', folder, '--media-root', str(self.media)]
            result = subprocess.run(command, capture_output=True, text=True)
            self.assertEqual(result.returncode, 0, result.stderr)
            edit = json.loads((output / 'edit.json').read_text())
            self.assertEqual(edit['fps'], 30)
            self.assertEqual(edit['clips'][0]['source_path'], str(self.media / 'tee.mov'))
            self.assertTrue(all(Path(c['source_path']).is_file() for c in edit['clips']))
            self.assertTrue(all({'source_path', 'start_frame', 'end_frame_exclusive'} <= c.keys()
                                for c in edit['clips']))
            original = (output / 'edit.json').read_bytes()
            result = subprocess.run(command, capture_output=True, text=True)
            self.assertNotEqual(result.returncode, 0)
            self.assertEqual((output / 'edit.json').read_bytes(), original)

    def test_cli_rejects_unauthorized_sources_before_creating_plan(self):
        with tempfile.TemporaryDirectory() as folder:
            root = Path(folder).resolve()
            work, media, outside = root / 'work', root / 'media', root / 'outside.mov'
            work.mkdir()
            media.mkdir()
            outside.touch()
            for name in ('tee.mov', 'putt.mov'):
                (media / name).touch()
            (media / 'escape.mov').symlink_to(outside)
            ledger = work / 'holes.json'
            for index, source in enumerate((outside, media / '../outside.mov',
                                            media / 'escape.mov', media / 'missing.mov', media)):
                with self.subTest(source=source):
                    data = sample(self.media)
                    data['media_roots'] = [str(root)]
                    for shot in data['holes'][0]['shots']:
                        for clip in shot.get('clips', []):
                            clip['source_path'] = str(media / Path(clip['source_path']).name)
                    data['holes'][0]['shots'][0]['clips'][0]['source_path'] = str(source)
                    ledger.write_text(json.dumps(data))
                    output = work / f'planned-{index}'
                    result = subprocess.run([sys.executable, str(SCRIPT), str(ledger), str(output),
                                             '--work-dir', str(work), '--media-root', str(media)],
                                            capture_output=True, text=True)
                    self.assertNotEqual(result.returncode, 0, result.stdout)
                    self.assertFalse(output.exists())


if __name__ == '__main__':
    unittest.main()
