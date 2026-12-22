"""Recommend a per-GPU trial for ONE comparable workload. No GPU or queue writes.

Read a JSON object from stdin, or call decide(**facts) locally. Each item in
levels is one consecutive trial from 1 onward. Supply status PASS only for
verified, overlapping, numerically equivalent, safe trials. Optional rate is
aggregate work/s. eta_s and rate are diagnostics only.
One trailing UNKNOWN or UNSAFE item is allowed. Give all counts per candidate
card. For an increment supply incremental_peers plus free_slots and queued,
both EXCLUDING those peers. Use available slots after host and campaign
limits. Alternatively supply live_capacity and ready INCLUDING existing
workers. Never mix totals and additional counts. trial_jobs_left counts
worker runs available for THIS family, including repeats. incremental_peers
is the authenticated count of comparable running peers on this card. Omit
it for full-group measurements. trial_s is the next trial cost.
Legacy saving_s, tie_fraction and decline_confirmed are accepted
for compatibility. Speed cannot veto safe capacity. This grants no permission.
RECHECK requires reconciliation first. Never retry an unknown execution.
"""
import json
import math
import sys


def _number(value, field, *, integer=False, positive=False):
    if (type(value) not in (int, float) or (integer and type(value) is not int)
            or not math.isfinite(value) or value < 0 or (positive and value == 0)):
        raise ValueError(f'invalid {field}')
    return value


def decide(*, levels, authorized, supported, live_capacity=None, ready=None, trial_jobs_left,
           seconds_left, trial_s, incremental_peers=None, saving_s=None,
           tie_fraction=0.0, decline_confirmed=False, free_slots=None, queued=None):
    """Return a recommendation for new placements and a separately gated trial."""
    if incremental_peers is not None:
        _number(incremental_peers, 'incremental_peers', integer=True)
    if free_slots is not None or queued is not None:
        if incremental_peers is None or live_capacity is not None or ready is not None:
            raise ValueError('additional counts require authenticated peers and no totals')
        _number(free_slots, 'free_slots', integer=True)
        _number(queued, 'queued', integer=True)
        live_capacity, ready = incremental_peers + free_slots, incremental_peers + queued
    for name, value in (('authorized', authorized), ('supported', supported),
                        ('live_capacity', live_capacity), ('ready', ready),
                        ('trial_jobs_left', trial_jobs_left)):
        _number(value, name, integer=True)
    _number(seconds_left, 'seconds_left')
    _number(trial_s, 'trial_s', positive=True)
    if saving_s is not None and (type(saving_s) not in (int, float) or not math.isfinite(saving_s)):
        raise ValueError('invalid saving_s')
    if (_number(tie_fraction, 'tie_fraction') >= 1 or type(decline_confirmed) is not bool
            or not isinstance(levels, list)):
        raise ValueError('invalid tie fraction, confirmation or trials')
    passed = []
    for n, row in enumerate(levels, 1):
        if type(row['level']) is not int or row['level'] != n:
            raise ValueError('require consecutive levels starting at 1')
        if row['status'] == 'PASS':
            for key in ('rate', 'eta_s'):
                if key in row and row[key] is not None:
                    _number(row[key], key, positive=True)
            passed.append(row)
        elif row['status'] not in ('UNKNOWN', 'UNSAFE') or n != len(levels):
            raise ValueError('stop at the first inconclusive or unsafe level')

    cap = min(authorized, supported, live_capacity, ready)
    n = len(passed)
    gain = None
    if n >= 2 and all(row.get('rate') is not None for row in passed[-2:]):
        gain = passed[-1]['rate'] / passed[-2]['rate'] - 1
        if not math.isfinite(gain):
            gain = None
    preferred = min(n, cap)
    pending = len(levels) > n
    target = n + 1

    def result(action, reason):
        return dict(action=action, reason=reason, candidate=target,
                    preferred_measured=preferred, latest_rate_gain=gain)

    if pending and levels[-1]['status'] == 'UNSAFE':
        return result('STOP', 'safety_limit')
    if target > authorized:
        return result('STOP', 'authorization_limit')
    if target > ready:
        return result('HOLD', 'insufficient_ready_work')
    if target > live_capacity:
        return result('HOLD', 'wait_for_safe_capacity')
    needed = target if incremental_peers is None else 1
    if needed > trial_jobs_left or trial_s > seconds_left:
        return result('STOP', 'trial_budget')
    if target > supported:
        return result('REVIEW', 'adapter_limit')
    if pending:
        return result('RECHECK', 'resolve_inconclusive_trial')
    if incremental_peers is not None and incremental_peers != n:
        return result('HOLD', 'wait_for_comparable_peers')
    if not n:
        return result('TRIAL', 'baseline')
    return result('TRIAL', 'add_one_probe' if incremental_peers is not None else 'test_next_level')


if __name__ == '__main__':
    print(json.dumps(decide(**json.load(sys.stdin)), allow_nan=False))
