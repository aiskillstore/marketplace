import copy
import json
from pathlib import Path
import shutil
import subprocess
import sys
import tempfile
import unittest

SCRIPTS = Path(__file__).resolve().parents[1] / 'scripts'
sys.path.insert(0, str(SCRIPTS))
from analysis_cache import capture, digest, fingerprint, load_cache, materialize, validate_review, write_json
from media_io import FileScope
from preview_edit import geometry, remap_cards, reused_proxy, select_clips


class PreviewReuseTests(unittest.TestCase):
    def setUp(self):
        self.folder = tempfile.TemporaryDirectory()
        self.root = Path(self.folder.name).resolve()
        self.work, self.media = self.root / 'work', self.root / 'media'
        self.work.mkdir(); self.media.mkdir()
        self.source = self.media / 'tee.mov'; self.source.write_bytes(b'original source')
        self.scope = FileScope(self.work, [self.media])
        self.points = [dict(frame=i, x=100-i, y=80, state='manual_observed', evidence='reviewed source ROI') for i in range(4, 9)]
        self.cache = dict(version=1, fps=30, sources=[dict(source_path=str(self.source), canvas=[160, 240],
            segments=[self.points], sha256=fingerprint(self.source), pts=[i/30 for i in range(30)],
            probe={'streams':[dict(codec_type='video', width=160, height=240, pix_fmt='yuv420p10le',
                color_primaries='bt2020', color_transfer='arib-std-b67', color_space='bt2020nc')]} )])
        self.cache['analysis_id'] = digest(self.cache)
        self.edit = dict(fps=30, clips=[dict(source_path=str(self.source), start_frame=2, end_frame_exclusive=12, impact_frame=4)])

    def tearDown(self):
        self.folder.cleanup()

    def write_cache(self):
        path = self.work / 'analysis.json'
        path.write_text(json.dumps(self.cache))
        return path

    def test_retime_preserves_observed_coordinates_and_states(self):
        first = materialize(self.cache, self.edit, self.scope)
        changed = copy.deepcopy(self.edit); changed['clips'][0]['start_frame'] = 3
        second = materialize(self.cache, changed, self.scope)
        self.assertEqual(first[1][0]['points'], second[1][0]['points'])
        self.assertAlmostEqual(first[1][0]['start'] - second[1][0]['start'], 1/30)
        self.assertEqual([p['state'] for p in second[2]['points']], ['manual_observed'] * 5)
        self.assertEqual(second[2]['analysis_id'], self.cache['analysis_id'])

    def test_reuse_checks_content_not_just_size_or_path(self):
        path = self.write_cache()
        self.assertEqual(load_cache(path, self.scope)['analysis_id'], self.cache['analysis_id'])
        self.source.write_bytes(b'changed! source')
        with self.assertRaisesRegex(ValueError, 'content changed'):
            load_cache(path, self.scope)

    def test_foreground_masks_follow_source_frames_when_cuts_change(self):
        polygon = [[10, 20], [30, 20], [30, 40], [10, 40]]
        self.points[1]['occlusion_polygons'] = [polygon]
        self.points[3]['occlusion_polygons'] = [polygon]
        first = materialize(self.cache, self.edit, self.scope)[1][0]
        changed = copy.deepcopy(self.edit)
        changed['clips'][0].update(start_frame=6, impact_frame=6)
        second = materialize(self.cache, changed, self.scope)[1][0]
        self.assertEqual(first['occlusions'], [dict(time=1/30, polygons=[polygon]), dict(time=3/30, polygons=[polygon])])
        self.assertEqual(second['occlusions'], [dict(time=1/30, polygons=[polygon])])
        self.assertEqual(second['points'], first['points'][2:])
        unmasked = copy.deepcopy(self.cache)
        for point in unmasked['sources'][0]['segments'][0]:
            point.pop('occlusion_polygons', None)
        self.assertNotIn('occlusions', materialize(unmasked, self.edit, self.scope)[1][0])

    def test_foreground_masks_reject_invalid_geometry(self):
        for polygons in (None, 'polygon', [[[1, 2], [3, 4]]], [[[1, 2], [3, 4], [160.1, 5]]],
                         [[[1, 2], [3, 4], [5, float('nan')]]], [[[1, 2], [3, 4], [True, 5]]]):
            data = copy.deepcopy(self.cache)
            data['sources'][0]['segments'][0][0]['occlusion_polygons'] = polygons
            with self.subTest(polygons=polygons), self.assertRaisesRegex(ValueError, 'Occlusion'):
                validate_review(data, self.scope)

    def test_cache_cannot_self_authorize_source_roots_or_tamper_records(self):
        path = self.write_cache()
        with self.assertRaises(ValueError):
            load_cache(path, FileScope(self.work))
        self.cache['sources'][0]['segments'][0][0]['x'] = 99
        path.write_text(json.dumps(self.cache))
        with self.assertRaisesRegex(ValueError, 'damaged'):
            load_cache(path, self.scope)

    def test_symlink_source_escape_is_rejected(self):
        outside = self.root / 'outside.mov'; outside.write_bytes(b'outside')
        self.source.unlink(); self.source.symlink_to(outside)
        with self.assertRaises(ValueError):
            validate_review(self.cache, self.scope)

    def test_prediction_requires_authorization_and_never_becomes_observed(self):
        self.cache['sources'][0]['segments'][0][-1]['state'] = 'predicted'
        with self.assertRaisesRegex(ValueError, 'authorization'):
            materialize(self.cache, self.edit, self.scope)
        _, _, tracking = materialize(self.cache, self.edit, self.scope, True)
        self.assertEqual(tracking['points'][-1]['state'], 'predicted')

    def test_cut_does_not_bridge_tracking_gaps_or_cross_camera_cuts(self):
        self.cache['sources'][0]['segments'] = [self.points[:2], self.points[3:]]
        edit = dict(fps=30, clips=[dict(source_path=str(self.source), start_frame=0, end_frame_exclusive=6),
                                   dict(source_path=str(self.source), start_frame=6, end_frame_exclusive=12)])
        _, traces, _ = materialize(self.cache, edit, self.scope)
        self.assertEqual(len(traces), 2)
        self.assertEqual([len(t['points']) for t in traces], [2, 2])
        self.assertAlmostEqual(traces[1]['start'], 7/30)
        self.assertEqual([t['clip_end'] for t in traces], [6/30, 12/30])

    def test_club_and_ball_reuse_independent_observations_and_masks(self):
        self.edit['clips'][0]['kind'] = 'tee'
        club = copy.deepcopy(self.points)
        for p in club:
            p['x'] += 30
        club[1]['occlusion_polygons'] = [[[10, 20], [30, 20], [30, 40]]]
        self.cache['sources'][0]['club_segments'] = [club]
        validate_review(self.cache, self.scope)
        _, traces, tracking = materialize(self.cache, self.edit, self.scope)
        self.assertEqual({t.get('kind', 'ball') for t in traces}, {'ball', 'club'})
        by_kind = {t.get('kind', 'ball'): t for t in traces}
        self.assertEqual(by_kind['club']['start'], by_kind['ball']['start'])
        self.assertEqual(by_kind['club']['points'][0][0] - by_kind['ball']['points'][0][0], 30)
        self.assertEqual(by_kind['club']['occlusions'][0]['time'], 1/30)
        self.assertEqual(len(tracking['club_points']), 5)
        self.assertEqual(len(tracking['points']), 5)

    def test_foreground_masks_remap_through_hold_without_adding_tracking_points(self):
        polygon = [[10,20],[30,20],[30,40]]
        self.points[1]['occlusion_polygons'] = [polygon]
        masks = [dict(frame=f, polygons=[polygon], evidence='reviewed source foreground') for f in [5,10,12]]
        self.cache['sources'][0]['foreground_masks'] = masks
        validate_review(self.cache, self.scope)
        _, traces, tracking = materialize(self.cache, self.edit, self.scope)
        self.assertEqual([p['frame'] for p in tracking['points']], list(range(4,9)))
        self.assertEqual([m['time'] for m in traces[0]['occlusions']], [1/30,6/30])
        self.assertEqual(len(traces[0]['occlusions'][0]['polygons']), 2)
        self.assertEqual(traces[0]['points'], [[p['x'],p['y']] for p in self.points])
        for bad in [None, masks[:1]*2, [dict(masks[0], frame=-1)],
                    [dict(masks[0], evidence='')], [dict(masks[0], polygons=[[[161,0],[1,1],[2,1]]])]]:
            changed = copy.deepcopy(self.cache); changed['sources'][0]['foreground_masks'] = bad
            with self.subTest(masks=bad), self.assertRaises(ValueError):
                validate_review(changed, self.scope)

    def test_putts_skip_both_trails_and_club_requires_reviewed_shot_kind(self):
        self.cache['sources'][0]['club_segments'] = [copy.deepcopy(self.points)]
        with self.assertRaisesRegex(ValueError, 'kind'):
            materialize(self.cache, self.edit, self.scope)
        self.edit['clips'][0]['kind'] = 'putt'
        _, traces, tracking = materialize(self.cache, self.edit, self.scope)
        self.assertEqual(traces, [])
        self.assertEqual(tracking['points'], [])
        self.assertEqual(tracking['club_points'], [])
        self.edit['clips'][0]['kind'] = 'chip'
        self.assertEqual(len(materialize(self.cache, self.edit, self.scope)[1]), 2)

    def test_club_gaps_and_predictions_cannot_be_silently_filled(self):
        self.edit['clips'][0]['kind'] = 'recovery'
        self.cache['sources'][0]['club_segments'] = [copy.deepcopy(self.points)]
        self.cache['sources'][0]['club_segments'][0][0]['x'] = 160
        with self.assertRaisesRegex(ValueError, 'coordinates'):
            validate_review(self.cache, self.scope)
        self.cache['sources'][0]['club_segments'] = [copy.deepcopy(self.points[:2] + self.points[3:])]
        with self.assertRaisesRegex(ValueError, 'split gaps'):
            validate_review(self.cache, self.scope)
        self.cache['sources'][0]['club_segments'] = [copy.deepcopy(self.points[:2]), copy.deepcopy(self.points[3:])]
        self.cache['sources'][0]['club_segments'][1][0]['state'] = 'predicted'
        with self.assertRaisesRegex(ValueError, 'authorization'):
            materialize(self.cache, self.edit, self.scope)
        with self.assertRaisesRegex(ValueError, 'authorization'):
            materialize(self.cache, self.edit, self.scope, True)
        _, traces, tracking = materialize(self.cache, self.edit, self.scope, True, True)
        self.assertEqual(len([t for t in traces if t.get('kind') == 'club']), 2)
        self.assertEqual(tracking['club_points'][2]['state'], 'predicted')

    def test_missing_club_coverage_is_reported_and_unknown_kinds_fail(self):
        self.edit['clips'][0]['kind'] = 'chip'
        self.assertEqual(materialize(self.cache, self.edit, self.scope)[2]['missing_club_clips'], [1])
        self.cache['sources'][0]['club_segments'] = [copy.deepcopy(self.points[:2])]
        self.edit['clips'][0].update(start_frame=5, impact_frame=5)
        _, traces, tracking = materialize(self.cache, self.edit, self.scope)
        self.assertEqual(tracking['missing_club_clips'], [1])
        self.assertFalse(any(t.get('kind') == 'club' for t in traces))
        self.edit['clips'][0]['kind'] = 'unreviewed'
        with self.assertRaisesRegex(ValueError, 'kind'):
            materialize(self.cache, self.edit, self.scope)

    def test_invalid_review_and_cut_inputs(self):
        for field, value in [('frame', -1), ('frame', True), ('x', float('nan')), ('y', 240),
                             ('state', 'guessed'), ('evidence', '')]:
            data = copy.deepcopy(self.cache); data['sources'][0]['segments'][0][0][field] = value
            with self.subTest(field=field, value=value), self.assertRaises(ValueError):
                validate_review(data, self.scope)
        for changes in [dict(start_frame=-1), dict(end_frame_exclusive=40), dict(start_frame=6), dict(end_frame_exclusive=2)]:
            edit = copy.deepcopy(self.edit); edit['clips'][0].update(changes)
            with self.subTest(changes=changes), self.assertRaises(ValueError):
                materialize(self.cache, edit, self.scope)
        self.cache['sources'][0]['pts'][5] += .005
        with self.assertRaisesRegex(ValueError, 'CFR'):
            materialize(self.cache, self.edit, self.scope)

    def test_duplicate_source_ranges_require_review(self):
        edit = copy.deepcopy(self.edit); edit['clips'] *= 2
        with self.assertRaisesRegex(ValueError, 'Overlapping'):
            materialize(self.cache, edit, self.scope)

    def test_cut_retains_completion_and_selected_reaction_without_retracking(self):
        self.edit['clips'][0].update(completion_frame=9, reaction_end_frame=11)
        _, _, tracking = materialize(self.cache, self.edit, self.scope)
        self.assertEqual(tracking['analysis_id'], self.cache['analysis_id'])
        for changes in (dict(end_frame_exclusive=9), dict(end_frame_exclusive=11),
                        dict(completion_frame=3), dict(reaction_end_frame=8),
                        dict(completion_frame=True), dict(reaction_end_frame=11.5)):
            edit = copy.deepcopy(self.edit); edit['clips'][0].update(changes)
            with self.subTest(changes=changes), self.assertRaises(ValueError):
                materialize(self.cache, edit, self.scope)

    def test_changed_ending_is_added_to_representative_preview_in_playing_order(self):
        edit = dict(fps=30, clips=[dict(start_frame=i*10, end_frame_exclusive=i*10+10) for i in range(4)])
        selected, spans, total, numbers = select_clips(edit, '1,3', '3,4')
        self.assertEqual(numbers, [1, 3, 4])
        self.assertEqual([c['start_frame'] for c in selected['clips']], [0, 20, 30])
        cards = [dict(start_frame=37, end_frame_exclusive=40, gross_score=5, result_after_frame=37)]
        self.assertEqual(remap_cards(cards, spans, total)[0]['result_after_frame'], 27)
        for required in ('0', '5', '2,1', '1,1', '-1', '', 'ending'):
            with self.subTest(required=required), self.assertRaises(ValueError):
                select_clips(edit, '1', required)

    def test_representative_selection_and_score_timing(self):
        edit = dict(fps=30, clips=[dict(source_path=str(self.source), start_frame=0, end_frame_exclusive=10) for _ in range(3)])
        selected, spans, total, numbers = select_clips(edit, '1,3')
        self.assertEqual(len(selected['clips']), 2)
        cards = [dict(start_frame=0, end_frame_exclusive=10, stroke=1),
                 dict(start_frame=20, end_frame_exclusive=25, stroke=3),
                 dict(start_frame=25, end_frame_exclusive=30, gross_score=3, result_after_frame=25)]
        result = remap_cards(cards, spans, total)
        self.assertEqual(result[-1]['start_frame'], 15)
        self.assertEqual(result[-1]['result_after_frame'], 15)
        cards[-1]['result_after_frame'] = 26
        with self.assertRaisesRegex(ValueError, 'before'):
            remap_cards(cards, spans, total)
        for selection in ('0', '4', '2,1', '1,1', '-1', ''):
            with self.subTest(selection=selection), self.assertRaises(ValueError):
                select_clips(edit, selection)

    def test_proxy_cache_uses_key_and_checks_artifact_integrity(self):
        assets = {}
        for name in ('video', 'pcm', 'audio_video'):
            path = self.work / name; path.write_bytes(name.encode())
            assets[name] = dict(path=str(path), sha256=fingerprint(path))
        report = dict(proxy=dict(key='same-cut-and-source', **assets))
        self.assertIsNotNone(reused_proxy(report, 'same-cut-and-source', self.scope))
        self.assertIsNone(reused_proxy(report, 'changed-cut-or-source', self.scope))
        Path(assets['pcm']['path']).write_bytes(b'corrupt')
        with self.assertRaisesRegex(ValueError, 'changed'):
            reused_proxy(report, 'same-cut-and-source', self.scope)

    def test_geometry_rejects_sdr_wrong_rotation_canvas_and_upscaling(self):
        self.assertEqual(geometry(self.cache, self.edit, [160, 240], 160), (160, 240))
        for patch_values in [dict(color_transfer='bt709'), dict(pix_fmt='yuv420p'),
                             dict(side_data_list=[dict(rotation=45)]), dict(width=240)]:
            cache = copy.deepcopy(self.cache); cache['sources'][0]['probe']['streams'][0].update(patch_values)
            with self.subTest(values=patch_values), self.assertRaises(ValueError):
                geometry(cache, self.edit, [160, 240], 160)
        with self.assertRaises(ValueError):
            geometry(self.cache, self.edit, [160, 240], 720)


@unittest.skipUnless(sys.platform == 'darwin' and all(shutil.which(x) for x in ('ffmpeg', 'ffprobe', 'swiftc')), 'macOS media tools required')
class PreviewPipelineTests(unittest.TestCase):
    def test_real_media_pipeline_reuses_style_inputs_and_invalidates_changed_cuts(self):
        with tempfile.TemporaryDirectory() as folder:
            root = Path(folder).resolve(); source = root / 'source.mov'
            subprocess.run(['ffmpeg', '-v', 'error', '-f', 'lavfi', '-i', 'testsrc2=s=160x240:r=30:d=1',
                '-f', 'lavfi', '-i', 'sine=frequency=440:sample_rate=48000:duration=1', '-c:v', 'libx265',
                '-pix_fmt', 'yuv420p10le', '-x265-params', 'log-level=error:bframes=0:colorprim=9:transfer=18:colormatrix=9', '-tag:v', 'hvc1',
                '-color_primaries', 'bt2020', '-color_trc', 'arib-std-b67', '-colorspace', 'bt2020nc',
                '-c:a', 'pcm_s16le', str(source)], check=True, capture_output=True)
            binary = root / 'render_c'
            subprocess.run(['swiftc', '-O', '-parse-as-library', str(SCRIPTS / 'media_scope.swift'),
                str(SCRIPTS / 'overlay_styles.swift'), str(SCRIPTS / 'render_c.swift'), '-o', str(binary)], check=True, capture_output=True)
            ball = [dict(frame=f, x=100+f, y=160-f*5, state='manual_observed', evidence='synthetic test fixture') for f in range(3, 11)]
            club = [dict(frame=f, x=20+f*4, y=90-f*3, state='manual_observed', evidence='synthetic test fixture') for f in range(3, 11)]
            review = dict(fps=30, sources=[dict(source_path=str(source), canvas=[160,240], segments=[ball], club_segments=[club])])
            write_json(root / 'analysis.json', capture(review, FileScope(root)))
            edit = dict(fps=30, clips=[dict(source_path=str(source), start_frame=3, end_frame_exclusive=12, kind='tee'),
                                      dict(source_path=str(source), start_frame=15, end_frame_exclusive=27, kind='putt')])
            write_json(root / 'edit.json', edit)
            def run(name, style, previous=None, trajectory=None):
                command = [sys.executable, str(SCRIPTS / 'preview_edit.py'), str(root / 'edit.json'),
                    str(root / 'analysis.json'), str(root / name), '--renderer', str(binary),
                    '--template', style, '--short-edge', '160', '--clips', '1', '--review-clips', '2', '--work-dir', str(root)]
                if previous:
                    command += ['--reuse', str(root / previous / 'preview.json')]
                if trajectory:
                    command += ['--trajectory-style', str(trajectory)]
                result = subprocess.run(command, capture_output=True, text=True)
                self.assertEqual(result.returncode, 0, result.stderr)
                report = json.loads((root / name / 'preview.json').read_text())
                self.assertEqual(report['style_confirmation'], 'pending')
                self.assertEqual(report['selected_clip_numbers'], [1, 2])
                self.assertEqual(json.loads((root / name / 'verification.json').read_text())['decode'], 'passed')
                return report
            first = run('first', 'A')
            changed_style = run('style', 'D', 'first')
            self.assertFalse(first['proxy_reused'])
            self.assertTrue(changed_style['proxy_reused'])
            self.assertEqual(first['proxy'], changed_style['proxy'])
            self.assertNotEqual(first['style_id'], changed_style['style_id'])
            custom = json.loads((root / 'style' / 'trajectory-style.json').read_text())
            custom['ball'].update(tail_color='#FF5500', width_px=18)
            write_json(root / 'custom.json', custom)
            changed_trace = run('trajectory', 'D', 'style', root / 'custom.json')
            self.assertTrue(changed_trace['proxy_reused'])
            self.assertEqual(first['analysis_id'], changed_trace['analysis_id'])
            self.assertEqual(changed_trace['club_points_reused'], 8)
            self.assertEqual(changed_trace['missing_club_clips'], [])
            self.assertNotEqual(changed_style['style_id'], changed_trace['style_id'])
            self.assertNotEqual(fingerprint(root / 'style' / 'styled.mov'), fingerprint(root / 'trajectory' / 'styled.mov'))
            edit['clips'][0]['start_frame'] = 0
            (root / 'edit.json').write_text(json.dumps(edit))
            changed_cut = run('cut', 'D', 'style')
            self.assertFalse(changed_cut['proxy_reused'])
            self.assertEqual(changed_cut['frames'], 24)
            self.assertEqual(changed_cut['analysis_id'], first['analysis_id'])


if __name__ == '__main__':
    unittest.main()
