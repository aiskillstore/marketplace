import copy
import json
from pathlib import Path
import subprocess
import tempfile
import unittest


ROOT = Path(__file__).resolve().parents[1]


def hole(label='H01', par=4, score=5, frame=10):
    return dict(hole_label=label, par=par, gross_score=score, completion='holed',
                score_source='confirmed scorecard', result_after_frame=frame)


class OverlayTemplateTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.temp = tempfile.TemporaryDirectory()
        folder = Path(cls.temp.name)
        source = folder / 'main.swift'
        source.write_text('''import Foundation
import CoreGraphics
struct ToolError: Error, CustomStringConvertible { let description: String }
func require(_ ok: Bool, _ message: String) throws { if !ok { throw ToolError(description: message) } }
do {
    let data = FileHandle.standardInput.readDataToEndOfFile()
    let card = try JSONDecoder().decode(Scorecard.self, from: data)
    let (style, _) = try templateArguments(CommandLine.arguments)
    try validateScorecard(card)
    let rasters = try cardRasters(card, 1080, 1920, 1080, 1920, style)
    let totals = scoreTotals(card.completed_holes ?? [])
    let fast = trailVertices([CGPoint(x: 0, y: 0), CGPoint(x: 0, y: 800), CGPoint(x: 0, y: 1600)], [0, 0.1, 0.2], 0.2, 120)
    let slow = trailVertices([CGPoint(x: 0, y: 0), CGPoint(x: 1, y: 0), CGPoint(x: 2, y: 0)], [0, 1, 2], 2, 120)
    let result: [String: Any] = ["template": style.rawValue, "fast_tail": [fast.first!.point.y, fast.last!.point.y, fast.first!.strength, fast.last!.strength], "slow_tail": [slow.first!.point.x, slow.last!.point.x], "gross": totals.gross as Any? ?? NSNull(),
        "relative": totals.relative as Any? ?? NSNull(),
        "graphics": rasters.map { ["x": $0.x, "y": $0.y, "w": $0.w, "h": $0.h,
            "pixels": $0.layers.reduce(0) { $0 + $1.mask.reduce(0) { $0 + Int($1) } }] }]
    print(String(data: try JSONSerialization.data(withJSONObject: result), encoding: .utf8)!)
} catch { fputs("Error: \\(error)\\n", stderr); exit(1) }
''')
        cls.binary = folder / 'overlay-test'
        subprocess.run(['swiftc', str(ROOT / 'scripts/overlay_styles.swift'), str(source),
                        '-o', str(cls.binary)], check=True, capture_output=True)

    @classmethod
    def tearDownClass(cls):
        cls.temp.cleanup()

    def render(self, card, *args, valid=True):
        result = subprocess.run([str(self.binary), *args], input=json.dumps(card),
                                text=True, capture_output=True)
        self.assertEqual(result.returncode == 0, valid, result.stderr)
        return json.loads(result.stdout) if valid else result.stderr

    def playing(self):
        return dict(start_frame=30, end_frame_exclusive=60, par=3, hole_label='H02',
                    stroke=1, completed_holes=[hole()], upcoming_holes=['H03'])

    def test_default_is_a_and_three_templates_render_distinctly(self):
        card = self.playing()
        self.assertEqual(self.render(card), self.render(card, '--template', 'A'))
        outputs = [self.render(card, '--template', style) for style in 'ABD']
        self.assertEqual(len({json.dumps(o['graphics']) for o in outputs}), 3)

    def test_trail_is_spatially_short_and_fades_without_head_lag(self):
        result = self.render(self.playing())
        self.assertEqual(result['fast_tail'], [1480, 1600, 0, 1])
        self.assertEqual(result['slow_tail'], [1.55, 2])

    def test_current_stroke_does_not_enter_completed_total(self):
        card = self.playing()
        first = self.render(card)
        card['stroke'] = 3
        later = self.render(card)
        self.assertEqual((first['gross'], later['gross'], later['relative']), (5, 5, 1))
        card.update(stroke=None, gross_score=3, completion='holed', score_source='confirmed', result_after_frame=30)
        card['completed_holes'].append(hole('H02', 3, 3, 30))
        result = self.render(card)
        self.assertEqual((result['gross'], result['relative']), (8, 1))

    def test_unknown_scores_remain_unknown(self):
        card = self.playing()
        card['completed_holes'][0].update(gross_score=None, completion='unknown', score_source=None)
        result = self.render(card)
        self.assertIsNone(result['gross'])
        self.assertIsNone(result['relative'])

    def test_summary_arithmetic_and_round_completeness(self):
        card = dict(start_frame=30, end_frame_exclusive=60, summary=True,
                    completed_holes=[hole(), hole('H02', 3, 3), hole('H03', 5, 4)])
        result = self.render(card)
        self.assertEqual((result['gross'], result['relative']), (12, 0))
        self.assertEqual(len(result['graphics']), 1)
        card.update(scope='round', total_holes=9)
        self.render(card, valid=False)
        card['completed_holes'] = [hole(f'H{i:02d}', 4, 4) for i in range(1, 19)]
        card['total_holes'] = 18
        result = self.render(card)
        self.assertEqual((result['gross'], result['relative']), (72, 0))

    def test_reject_invalid_template_early_results_and_bad_geometry(self):
        self.render(self.playing(), '--template', 'X', valid=False)
        self.render(self.playing(), '--template', 'C', valid=False)
        self.render(self.playing(), '--template', valid=False)
        for field, value in [('x', -1), ('width', 2000), ('y', 1800), ('scope', 'fake')]:
            card = self.playing(); card[field] = value
            with self.subTest(field=field): self.render(card, valid=False)
        for field, value in [('gross_score', 0), ('par', -1), ('score_source', ''), ('result_after_frame', 31)]:
            card = self.playing(); card['completed_holes'][0][field] = value
            with self.subTest(field=field): self.render(card, valid=False)
        card = self.playing(); card['completed_holes'].append(copy.deepcopy(card['completed_holes'][0]))
        self.render(card, valid=False)

    def test_reject_future_or_mismatched_current_hole_results(self):
        card = self.playing()
        card.update(stroke=None, gross_score=3, completion='holed', score_source='confirmed', result_after_frame=31)
        self.render(card, valid=False)
        card['result_after_frame'] = 30
        self.render(card, valid=False)  # cumulative ledger still omits the finished H02
        card['completed_holes'].append(hole('H02', 3, 4, 30))
        self.render(card, valid=False)

    def map_card(self):
        return dict(start_frame=0, end_frame_exclusive=30, hole_map=dict(
            course='Test Club', hole_label='C5', par=4, attribution='© OpenStreetMap',
            tee=[.5, .9], green=[.5, .1], features=[dict(kind='fairway',
                points=[[.3, .8], [.7, .8], [.6, .2], [.4, .2]])]))

    def test_map_only_and_map_with_scorecard_render_in_both_corners(self):
        card = self.map_card()
        right = self.render(card)['graphics']
        self.assertEqual(len(right), 1)
        self.assertGreater(right[0]['x'], 540)
        card['hole_map']['corner'] = 'left'
        left = self.render(card)['graphics']
        self.assertLess(left[0]['x'], 540)
        self.assertEqual(left[0]['pixels'], right[0]['pixels'])
        card.update(par=4, stroke=1, hole_label='C5')
        self.render(card, valid=False)  # map and scorecard collide on the left
        card['hole_map']['corner'] = 'right'
        self.assertEqual(len(self.render(card)['graphics']), 2)

    def test_map_rejects_invalid_geometry_and_conflicting_hole_identity(self):
        for key, value in [('corner', 'middle'), ('tee', [1.2, .8]), ('features', []), ('attribution', '')]:
            card = self.map_card(); card['hole_map'][key] = value
            with self.subTest(key=key): self.render(card, valid=False)
        card = self.map_card(); card.update(par=4, stroke=1, hole_label='C6')
        self.render(card, valid=False)

    def test_hidden_map_keeps_scorecard_and_can_hide_map_only_interval(self):
        card = self.map_card()
        card['show_hole_map'] = False
        self.assertEqual(self.render(card)['graphics'], [])
        card.update(par=4, stroke=2, hole_label='C5')
        hidden = self.render(card)['graphics']
        self.assertEqual(len(hidden), 1)
        card['show_hole_map'] = True
        self.assertEqual(self.render(card)['graphics'][1:], hidden)
        card['show_hole_map'] = 'false'
        self.render(card, valid=False)

    def test_live_and_result_cards_keep_same_bounds_across_templates(self):
        card = dict(start_frame=30, end_frame_exclusive=60, par=4, hole_label='2',
                    stroke=1, shot_label='开球', width=600)
        bounds = []
        for style in 'ABD':
            for current in [card, dict(card, stroke=None, gross_score=7, completion='conceded',
                                      score_source='user_confirmed', result_after_frame=30)]:
                graphic = self.render(current, '--template', style)['graphics'][0]
                bounds.append({k: graphic[k] for k in ('x', 'y', 'w', 'h')})
        self.assertTrue(all(b == bounds[0] for b in bounds))
        self.assertEqual(bounds[0]['h'], 132)

    def test_phase_labels_are_not_rendered(self):
        card = dict(start_frame=0, end_frame_exclusive=30, par=4, stroke=1, hole_label='2')
        for style in 'ABD':
            plain = self.render(card, '--template', style)
            for label in ('开球', '攻果岭', '果岭边推杆'):
                self.assertEqual(self.render(dict(card, shot_label=label), '--template', style), plain)


if __name__ == '__main__':
    unittest.main()
