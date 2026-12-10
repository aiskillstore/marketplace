import json
from pathlib import Path
import subprocess
import sys
import tempfile
import unittest
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'scripts'))
from tee_hole_map import inspect_tee, match_tee, read_map


def feature(kind, points, identifier, **tags):
    return dict(id=identifier, tags=dict(golf=kind, **tags), points=points)


def course_map():
    return [
        dict(id='course', tags=dict(leisure='golf_course', name='Test Club'),
             points=[[-.01, -.01], [.01, -.01], [.01, .01], [-.01, .01], [-.01, -.01]]),
        feature('hole', [[0, 0], [0, .003]], 'one', ref='C5', par='4'),
        feature('hole', [[.002, 0], [.002, .003]], 'two', ref='C6', par='4'),
        feature('fairway', [[-.0002, .0004], [.0002, .0004], [.0002, .0026], [-.0002, .0026]], 'fairway'),
        feature('green', [[-.0002, .0028], [.0002, .0028], [.0002, .0032], [-.0002, .0032]], 'green'),
        feature('tee', [[-.00005, -.00005], [.00005, -.00005], [.00005, .00005], [-.00005, .00005]], 'tee'),
    ]


class TeeHoleMapTests(unittest.TestCase):
    def test_unique_tee_produces_real_geometry_with_green_above_tee(self):
        result = match_tee(dict(lat=0, lon=0, accuracy_m=5), course_map())
        self.assertEqual(result['status'], 'identified')
        self.assertEqual(result['hole_map']['hole_label'], 'C5')
        self.assertLess(result['hole_map']['green'][1], result['hole_map']['tee'][1])
        self.assertEqual({f['kind'] for f in result['hole_map']['features']}, {'fairway', 'green', 'tee'})
        for item in result['hole_map']['features']:
            self.assertTrue(all(0 <= v <= 1 for p in item['points'] for v in p))

    def test_previous_green_does_not_compete_with_current_tee(self):
        features = course_map()
        features.append(feature('hole', [[.003, .003], [0, 0]], 'previous', ref='C4', par='5'))
        self.assertEqual(match_tee(dict(lat=0, lon=0), features)['hole_map']['hole_label'], 'C5')

    def test_close_tees_missing_labels_and_incomplete_maps_need_confirmation(self):
        for mode in ('close_tees', 'missing_label', 'missing_green', 'missing_course', 'duplicate_label'):
            features = course_map()
            if mode == 'close_tees': features[2]['points'][0] = [.0001, 0]
            if mode == 'missing_label': del features[1]['tags']['ref']
            if mode == 'missing_green': features = [f for f in features if f['tags'].get('golf') != 'green']
            if mode == 'missing_course': features = features[1:]
            if mode == 'duplicate_label': features[2]['tags']['ref'] = 'C5'
            with self.subTest(mode=mode):
                result = match_tee(dict(lat=0, lon=0), features)
                self.assertEqual(result['status'], 'needs_confirmation')
                self.assertNotIn('hole_map', result)

    def test_far_from_tee_or_inaccurate_gps_needs_confirmation(self):
        for location in (dict(lat=0, lon=.003), dict(lat=0, lon=0, accuracy_m=80)):
            result = match_tee(location, course_map())
            self.assertEqual(result['status'], 'needs_confirmation')

    def test_only_given_tee_source_is_probed_without_non_tee_fallback(self):
        data = dict(format=dict(tags={'com.apple.quicktime.location.ISO6709': '+22.9876+112.6487+014.409/',
                                     'com.apple.quicktime.location.accuracy.horizontal': '4.061584'}))
        with patch('tee_hole_map.subprocess.check_output', return_value=json.dumps(data)) as probe:
            location = inspect_tee(Path('/authorized/tee.mov'))
        self.assertEqual(probe.call_count, 1)
        self.assertEqual(probe.call_args.args[0][-1], '/authorized/tee.mov')
        self.assertEqual((location['lat'], location['lon']), (22.9876, 112.6487))
        with patch('tee_hole_map.subprocess.check_output', return_value='{"format":{"tags":{}}}') as probe:
            self.assertIsNone(inspect_tee(Path('/authorized/tee.mov')))
            self.assertEqual(probe.call_count, 1)

    def test_invalid_gps_is_not_a_location(self):
        for value in ('', '+99.0+112.0/', '+22.0+181.0/', '22.0,112.0', '+NaN+112.0/'):
            data = dict(format=dict(tags={'com.apple.quicktime.location.ISO6709': value}))
            with self.subTest(value=value), patch('tee_hole_map.subprocess.check_output', return_value=json.dumps(data)):
                self.assertIsNone(inspect_tee(Path('/authorized/tee.mov')))

    def test_osm_coordinates_and_partial_geometry(self):
        with tempfile.TemporaryDirectory() as folder:
            path = Path(folder) / 'map.osm'
            path.write_text('<osm><node id="1" lat="22" lon="112"/><node id="2" lat="22.01" lon="112.01"/>'
                            '<way id="3"><nd ref="1"/><nd ref="2"/><tag k="golf" v="hole"/></way>'
                            '<way id="4"><nd ref="1"/><nd ref="missing"/><tag k="golf" v="hole"/></way></osm>')
            features = read_map(path)
        self.assertEqual(len(features), 1)
        self.assertEqual(features[0]['points'], [[112, 22], [112.01, 22.01]])

    def test_cli_rejects_outside_sources_and_existing_reports(self):
        script = Path(__file__).resolve().parents[1] / 'scripts/tee_hole_map.py'
        with tempfile.TemporaryDirectory() as folder:
            work = Path(folder) / 'work'; work.mkdir()
            source = Path(folder) / 'outside.mov'; source.write_text('outside')
            osm = work / 'map.osm'; osm.write_text('<osm/>')
            report = work / 'result.json'; report.write_text('KEEP')
            for output in (report, work / 'new.json'):
                result = subprocess.run([sys.executable, str(script), str(source), str(osm), str(output),
                                         '--work-dir', str(work)], capture_output=True, text=True)
                self.assertNotEqual(result.returncode, 0)
            self.assertEqual(report.read_text(), 'KEEP')
            self.assertFalse((work / 'new.json').exists())


if __name__ == '__main__':
    unittest.main()
