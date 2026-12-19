"""CPU checks for the safe-capacity policy. Execute directly or with unittest."""
import json
from pathlib import Path
import subprocess
import sys
import unittest

from next_concurrency import decide


def facts(n=6, **kwargs):
    config = dict(levels=[dict(level=i, status='PASS') for i in range(1, n+1)],
                  authorized=16, supported=16, live_capacity=14, ready=17,
                  trial_jobs_left=15, seconds_left=120, trial_s=60)
    return {**config, **kwargs}


class CapacityTests(unittest.TestCase):
    def test_slower_batch_and_decline_do_not_cap_or_recheck(self):
        data = facts(saving_s=-80, decline_confirmed=True)
        for i, row in enumerate(data['levels'], 1):
            row.update(rate=100/i, eta_s=100*i)
        result = decide(**data)
        self.assertEqual((result['preferred_measured'], result['action'], result['candidate']),
                         (6, 'TRIAL', 7))
        self.assertLess(result['latest_rate_gain'], 0)

    def test_no_payback_or_timing_needed(self):
        for n in (0, 1, 4, 6, 9, 12):
            for saving in (None, 0, 10):
                result = decide(**facts(n, saving_s=saving))
                self.assertEqual((result['action'], result['candidate']), ('TRIAL', n+1))
                self.assertEqual(result['preferred_measured'], n)

    def test_fewer_safe_slots_then_release(self):
        data = facts(live_capacity=3)
        self.assertEqual(decide(**data)['preferred_measured'], 3)
        self.assertEqual(decide(**data)['action'], 'HOLD')
        data['live_capacity'] = 8
        self.assertEqual(decide(**data)['action'], 'TRIAL')
        self.assertEqual(decide(**data)['preferred_measured'], 6)

    def test_safety_and_ownership(self):
        for status, action in [('UNKNOWN', 'RECHECK'), ('UNSAFE', 'STOP')]:
            data = facts()
            data['levels'].append(dict(level=7, status=status))
            result = decide(**data)
            self.assertEqual((result['action'], result['preferred_measured']), (action, 6))

    def test_caps_and_budgets(self):
        for changes, expected, action in [
                (dict(authorized=4), 4, 'STOP'), (dict(supported=5), 5, 'REVIEW'),
                (dict(ready=0), 0, 'HOLD'), (dict(live_capacity=0), 0, 'HOLD'),
                (dict(seconds_left=59), 6, 'STOP'), (dict(trial_jobs_left=6), 6, 'STOP')]:
            result = decide(**facts(**changes))
            self.assertEqual((result['preferred_measured'], result['action']), (expected, action))

    def test_incremental_uses_one_additional_worker_and_exact_peers(self):
        for n in (1, 5, 6, 10):
            args = facts(n, trial_jobs_left=1, incremental_peers=n)
            result = decide(**args)
            self.assertEqual((result['candidate'], result['reason']), (n+1, 'add_one_probe'))
            for peers in (n-1, n+1):
                self.assertEqual(decide(**dict(args, incremental_peers=peers))['action'], 'HOLD')
            self.assertEqual(decide(**dict(args, trial_jobs_left=0))['action'], 'STOP')
            self.assertEqual(decide(**dict(args, live_capacity=n))['action'], 'HOLD')
        with self.assertRaises(ValueError):
            decide(**facts(incremental_peers=True))

    def test_baseline_requires_no_live_peers(self):
        args = facts(0, incremental_peers=1, free_slots=0, queued=0)
        del args['ready'], args['live_capacity']
        self.assertEqual(decide(**args)['action'], 'HOLD')
        args.update(free_slots=1, queued=1)
        self.assertEqual(decide(**args)['action'], 'HOLD')
        result = decide(**dict(args, incremental_peers=0))
        self.assertEqual((result['action'], result['reason']), ('TRIAL', 'baseline'))

    def test_one_free_slot_is_additional_to_five_peers(self):
        args = facts(5, incremental_peers=5, trial_jobs_left=1, free_slots=1, queued=1)
        del args['ready'], args['live_capacity']
        self.assertEqual(decide(**args)['action'], 'TRIAL')
        for field in ('free_slots', 'queued'):
            self.assertEqual(decide(**dict(args, **{field:0}))['action'], 'HOLD')
        for changes in [dict(incremental_peers=None), dict(ready=6), dict(queued=None),
                        dict(live_capacity=6), dict(free_slots=-1), dict(queued=True)]:
            with self.assertRaises(ValueError):
                decide(**dict(args, **changes))

    def test_bad_evidence(self):
        for bad in [dict(level=2, status='PASS'), dict(level=1, status='SKIP'),
                    dict(level=1, status='PASS', rate=0)]:
            with self.assertRaises(ValueError):
                decide(**facts(levels=[bad]))

    def test_stdin(self):
        result = subprocess.run([sys.executable, '-B', str(Path(__file__).with_name('next_concurrency.py'))],
                                input=json.dumps(facts()), check=True, capture_output=True, text=True)
        self.assertEqual(json.loads(result.stdout)['candidate'], 7)


if __name__ == '__main__':
    unittest.main()
