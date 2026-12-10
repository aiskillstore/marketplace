import importlib.util
from pathlib import Path
import unittest
import sys

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'scripts'))

SPEC = importlib.util.spec_from_file_location('auto_group_holes', Path(__file__).resolve().parents[1] / 'scripts/auto_group_holes.py')
MODULE = importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(MODULE)


def event(name, kind, minute, **fields):
    return dict(id=name, kind=kind, capture_time=f'2026-12-01T14:{minute:02d}:00+08:00',
                clips=[dict(source_path='/fixture.mov', start_frame=0, end_frame_exclusive=60)], **fields)


class GroupTests(unittest.TestCase):
    def test_apple_compact_timezone_and_utc_sort_consistently(self):
        self.assertEqual(MODULE.timestamp('2026-12-01T14:00:41+0800'), MODULE.timestamp('2026-12-01T06:00:41Z'))

    def test_unsorted_events_split_at_putting_to_next_tee(self):
        result = MODULE.group_events(dict(fps=30, events=[event('c', 'tee', 12), event('b', 'putt', 9, completion='holed'), event('a', 'tee', 0)]))
        self.assertEqual([[s['id'] for s in h['shots']] for h in result['holes']], [['a', 'b'], ['c']])
        self.assertEqual(result['grouping']['boundaries'][1]['reason'], 'tee_after_hole_end_or_putting')
        self.assertIsNone(result['holes'][0]['gross_score'])

    def test_long_walk_does_not_create_a_hole(self):
        result = MODULE.group_events(dict(fps=30, events=[event('a', 'tee', 0), event('b', 'approach', 25)]))
        self.assertEqual(len(result['holes']), 1)
        self.assertTrue(any('long capture gap' in x for x in result['grouping']['review']))

    def test_retee_is_reviewed_not_silently_new_hole(self):
        result = MODULE.group_events(dict(fps=30, events=[event('a', 'tee', 0), event('b', 'tee', 2)]))
        self.assertEqual(len(result['holes']), 1)
        self.assertTrue(result['grouping']['needs_review'])

    def test_confirmed_one_hole_and_concession_preserve_reported_score(self):
        data = dict(fps=30, confirmed_holes={'sample':dict(par=4, gross_score=5, score_source='user', coverage='complete', completion='conceded')},
                    events=[event('a', 'tee', 0, hole_hint='sample'), event('b', 'approach', 5, hole_hint='sample'),
                            event('c', 'approach', 7, hole_hint='sample'), event('d', 'putt', 9, hole_hint='sample', completion='conceded')])
        result = MODULE.group_events(data)
        self.assertEqual(len(result['holes']), 1)
        self.assertEqual(result['holes'][0]['gross_score'], 5)
        self.assertEqual(len(result['holes'][0]['shots']), 4)
        self.assertFalse(result['grouping']['needs_review'])

    def test_invalid_or_conflicting_evidence(self):
        for data in [dict(fps=29.97, events=[event('a','tee',0)]),
                     dict(fps=30, events=[event('a','tee',0),event('a','putt',5)]),
                     dict(fps=30, events=[dict(event('a','tee',0),capture_time='2026-12-01T14:00:00')]),
                     dict(fps=30, confirmed_holes={'h':{'completion':'conceded'}},events=[event('a','putt',0,hole_hint='h',completion='holed')])]:
            with self.subTest(data=data), self.assertRaises(ValueError):
                MODULE.group_events(data)


if __name__ == '__main__':
    unittest.main()
