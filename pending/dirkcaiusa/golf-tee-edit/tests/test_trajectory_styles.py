import copy
import json
import math
from pathlib import Path
import subprocess
import tempfile
import unittest

ROOT = Path(__file__).resolve().parents[1]


class TrajectoryStyleTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.temp = tempfile.TemporaryDirectory()
        root = Path(cls.temp.name)
        source = root / 'main.swift'
        source.write_text(r'''import Foundation
import CoreGraphics
struct ToolError: Error, CustomStringConvertible { let description: String }
func require(_ ok: Bool, _ message: String) throws { if !ok { throw ToolError(description: message) } }
struct Input: Decodable { let traces: [Trace]; let elapsed: Double; let style: TrajectoryStyles? }
do {
    let input = try JSONDecoder().decode(Input.self, from: FileHandle.standardInput.readDataToEndOfFile())
    try validateTraces(input.traces, 10, 30, 1080, 1920)
    let style = input.style ?? .standard
    try style.validate()
    let trace = input.traces[0], points = trace.points.map { CGPoint(x: $0[0], y: $0[1]) }
    let look = trace.kind == "club" ? style.club : style.ball
    let tolerance = min(5,look.width_px*0.3)
    let vertices = trailVertices(points, trace.times, input.elapsed, 1920*look.max_length_ratio, look.tail_seconds, 1, tolerance: tolerance)
    let samples = smoothTraceSamples(points, trace.times, 1, tolerance: tolerance)
    let tapered = trailVertices(samples, input.elapsed, 1920*look.max_length_ratio, look.tail_seconds, 1, startTaper: look.width_px*2)
    let cached = trailVertices(samples, input.elapsed, 1920*look.max_length_ratio, look.tail_seconds, 1)
    let groupEnds = traceGroupEnds(input.traces)
    let presentations: [Any] = input.traces.enumerated().map { index, tr in
        let look = tr.kind == "club" ? style.club : style.ball
        guard let state = tracePresentation(tr, groupEnds[index], look, input.elapsed) else { return NSNull() }
        let pts = tr.points.map { CGPoint(x: $0[0], y: $0[1]) }
        let shown = trailVertices(pts, tr.times, state.elapsed, 1920*look.max_length_ratio, look.tail_seconds, 1, tolerance: min(5,look.width_px*0.3))
        return ["elapsed": state.elapsed, "opacity": state.opacity,
                "vertices": shown.map { [$0.point.x, $0.point.y, $0.strength] }] as [String: Any]
    }
    let result: [String: Any] = ["presentations": presentations, "group_ends": groupEnds, "vertices": vertices.map { [$0.point.x, $0.point.y, $0.strength] },
        "samples": samples.map { [$0.0.x, $0.0.y, $0.1] }, "colors": try style.ball.colors(),
        "tapered": tapered.map { [$0.point.x,$0.point.y,$0.strength] },
        "cached": cached.map { [$0.point.x,$0.point.y,$0.strength] },
        "style": try JSONSerialization.jsonObject(with: JSONEncoder().encode(style))]
    print(String(data: try JSONSerialization.data(withJSONObject: result), encoding: .utf8)!)
} catch { fputs("Error: \(error)\n", stderr); exit(1) }
''')
        cls.binary = root / 'test-trajectory'
        subprocess.run(['swiftc', str(ROOT / 'scripts/overlay_styles.swift'), str(source), '-o', str(cls.binary)],
                       check=True, capture_output=True)

    @classmethod
    def tearDownClass(cls):
        cls.temp.cleanup()

    def trace(self, kind=None):
        trace = dict(start=0, end=4/30, points=[[100, 250], [150, 120], [220, 200], [300, 210]], times=[i/30 for i in range(4)])
        if kind:
            trace['kind'] = kind
        return trace

    def render(self, traces=None, elapsed=3/30, style=None, valid=True):
        data = dict(traces=traces or [self.trace()], elapsed=elapsed, style=style)
        result = subprocess.run([str(self.binary)], input=json.dumps(data), text=True, capture_output=True)
        self.assertEqual(result.returncode == 0, valid, result.stderr)
        return json.loads(result.stdout) if valid else result.stderr

    def test_simultaneous_trails_are_valid_but_same_kind_overlaps_are_rejected(self):
        self.render([self.trace(), self.trace('club')])
        for traces in ([self.trace(), self.trace('ball')], [self.trace('club')]*2, [self.trace('putt')]):
            self.render(traces, valid=False)

    def test_short_curve_keeps_anchors_and_endpoint_timing(self):
        trace = self.trace()
        samples = self.render()['samples']
        for i, (point, time) in enumerate(zip(trace['points'], trace['times'])):
            matches = [s for s in samples if abs(s[2]-time) < 1e-8]
            self.assertEqual(matches[0][:2], point)
            if i:
                head = self.render(elapsed=time)['vertices'][-1]
                self.assertEqual(head, point + [1])
        middle = min(samples, key=lambda s: abs(s[2]-0.5/30))
        self.assertGreater(abs(middle[1]-185), 5)  # Curved, not the old straight chord.

    def test_default_is_thicker_with_fading_gradient_and_exact_colors(self):
        result = self.render()
        self.assertGreater(result['style']['ball']['width_px'], 5)
        self.assertGreater(result['style']['ball']['tail_seconds'], .45)
        self.assertLess(result['style']['club']['opacity'], result['style']['ball']['opacity'])
        self.assertNotEqual(result['colors'][0], result['colors'][-1])
        strengths = [v[2] for v in result['vertices']]
        self.assertEqual(strengths, sorted(strengths))
        custom = copy.deepcopy(result['style'])
        custom['ball'].update(head_color='#FFFFFF', tail_color='#FF5500')
        colors = self.render(style=custom)['colors']
        self.assertEqual(colors[-1], [852, 512, 512])
        self.assertGreater(colors[0][2], 512)
        self.assertLess(colors[0][1], 512)

    def test_curve_shape_is_independent_of_coordinate_axis_orientation(self):
        points = [[100,1000],[80,930],[85,900],[120,880],[170,890],[220,920]]
        trace = dict(start=0, end=len(points)/30, points=points, times=[i/30 for i in range(len(points))], kind='club')
        angle = .61
        def rotate(p, a):
            x,y=p[0]-540,p[1]-960
            return [540+x*math.cos(a)-y*math.sin(a),960+x*math.sin(a)+y*math.cos(a)]
        rotated = dict(trace, points=[rotate(p,angle) for p in points])
        for i in range(len(points)-1):
            elapsed=(i+.5)/30
            original=self.render([trace],elapsed)['vertices'][-1][:2]
            transformed=self.render([rotated],elapsed)['vertices'][-1][:2]
            self.assertLess(math.dist(original,rotate(transformed,-angle)),.001)

    def test_small_tracking_jitter_is_reduced_with_bounded_anchor_adjustments(self):
        points=[[400+i*3+(0 if i in (0,24) else (-1)**i*1.8),1600-i*20] for i in range(25)]
        trace=dict(start=0,end=25/30,points=points,times=[i/30 for i in range(25)])
        samples=self.render([trace],elapsed=24/30)['samples']
        heads=[]
        for i,(point,time) in enumerate(zip(points,trace['times'])):
            sample=next(s for s in samples if abs(s[2]-time)<1e-8)
            self.assertLessEqual(math.dist(sample[:2],point),2.55+1e-7)
            heads.append(sample[:2])
        self.assertEqual(heads[0],points[0]);self.assertEqual(heads[-1],points[-1])
        rms=math.sqrt(sum((heads[i][0]-(400+i*3))**2 for i in range(3,22))/19)
        self.assertLess(rms,.7)

    def test_tail_tapers_to_zero_without_moving_the_head_or_revealing_future_geometry(self):
        trace=self.trace('club')
        for time in [.5/30,2/30,3/30]:
            result=self.render([trace],elapsed=time)
            self.assertEqual(result['tapered'][0][2],0)
            self.assertEqual(result['tapered'][-1],result['vertices'][-1])
            self.assertEqual(result['tapered'][-1][2],1)
            self.assertLess(math.dist(result['cached'][-1][:2],result['vertices'][-1][:2]),.02)
        self.assertEqual(self.render([trace],elapsed=-.01)['vertices'],[])

    def test_stationary_samples_and_true_reversal_remain_finite(self):
        for points in ([[500,900]]*5,[[500,900],[500,900],[510,880],[500,900],[500,900]]):
            trace=dict(start=0,end=5/30,points=points,times=[i/30 for i in range(5)],kind='club')
            result=self.render([trace],elapsed=4/30)
            self.assertTrue(all(math.isfinite(v) for s in result['samples'] for v in s))
            self.assertEqual(result['samples'][0][:2],points[0])
            self.assertEqual(result['samples'][-1][:2],points[-1])

    def test_default_retains_the_whole_reviewed_swing(self):
        points = [[100 + (i if i <= 15 else 30-i)*50, 1200-i*10] for i in range(31)]
        trace = dict(start=0, end=31/30, points=points, times=[i/30 for i in range(31)], kind='club')
        vertices = self.render([trace], elapsed=1)['vertices']
        self.assertEqual(vertices[0][:2], points[0])
        self.assertGreater(vertices[0][2], .1)
        self.assertEqual(vertices[-1][:2], points[-1])

    def test_retained_segments_hold_and_fade_without_predicting_or_crossing_cuts(self):
        first = dict(self.trace('club'), clip_end=3)
        second = dict(self.trace('club'), start=.4, end=.4+4/30, clip_end=3)
        early = self.render([first, second], elapsed=.3)['presentations']
        self.assertEqual(early[0]['vertices'][-1][:2], first['points'][-1])
        self.assertIsNone(early[1])
        held = self.render([first, second], elapsed=1)['presentations']
        self.assertEqual([p['opacity'] for p in held], [.85, .85])
        fading = self.render([first, second], elapsed=second['end']+.8+.35)['presentations']
        self.assertAlmostEqual(fading[0]['opacity'], .85/2)
        self.assertEqual(fading[0]['opacity'], fading[1]['opacity'])
        self.assertEqual(self.render([first, second], elapsed=second['end']+1.5)['presentations'], [None, None])
        first['clip_end'] = .7
        self.assertIsNone(self.render([first], elapsed=.7)['presentations'][0])

    def test_legacy_styles_keep_their_original_end_behavior(self):
        trace = dict(self.trace(), clip_end=3)
        legacy = self.render()['style']
        for look in legacy.values():
            look.pop('hold_seconds'); look.pop('fade_seconds')
        self.assertIsNone(self.render([trace], elapsed=.3, style=legacy)['presentations'][0])
        self.assertIsNone(self.render([self.trace()], elapsed=.3)['presentations'][0])

    def test_hold_masks_accept_only_current_video_frames_within_the_clip(self):
        trace = dict(self.trace(), clip_end=2,
                     occlusions=[dict(time=.5, polygons=[[[10,10],[20,10],[20,20]]])])
        self.render([trace], elapsed=.5)
        for time in [.501, 2, 2.1]:
            changed = copy.deepcopy(trace); changed['occlusions'][0]['time'] = time
            self.render([changed], valid=False)
        for cut in [0, 11]:
            changed = copy.deepcopy(trace); changed['clip_end'] = cut
            self.render([changed], valid=False)

    def test_invalid_color_and_numeric_ranges_fail_before_rendering(self):
        style = self.render()['style']
        for key, value in [('head_color', 'red'), ('tail_color', '#12345Z'), ('width_px', 0),
                           ('opacity', 1.1), ('tail_seconds', 0), ('max_length_ratio', 4), ('hold_seconds', -1), ('fade_seconds', 4)]:
            custom = copy.deepcopy(style)
            custom['club'][key] = value
            with self.subTest(key=key):
                self.render(style=custom, valid=False)


if __name__ == '__main__':
    unittest.main()
