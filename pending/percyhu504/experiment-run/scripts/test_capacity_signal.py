"""Synthetic EventBroker rows. Run with python -B test_capacity_signal.py."""
from contextlib import closing
import json
from pathlib import Path
import sqlite3
import subprocess
import sys
import tempfile
import time
import unittest
from unittest.mock import patch

import observer_window as window
import wait_for_decision as direct


REVIEW = 'GPU_CAPACITY_REVIEW'
BROKER = Path('gpu-admission/events.sqlite')


class CapacitySignalTest(unittest.TestCase):
    def setUp(self):
        folder = tempfile.TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        self.root = Path(folder.name) / 'attempt #2?'
        self.root.mkdir()
        self.reader = direct.Observer(self.root, None)

    def write(self, path, **state):
        file = self.root / path
        file.parent.mkdir(parents=True, exist_ok=True)
        pending = file.with_suffix('.pending')
        pending.write_text(json.dumps(state))
        pending.replace(file)

    def queue(self, mode=None):
        if mode:
            self.write('queue/status.json', status='EXECUTING', mode=mode)
            self.write(Path(mode) / 'supervisor.json', status='RUNNING', nodes={})
        else:
            self.write('queue/status.json', status='WAITING', checked=time.time(), next_gate='later')

    def publish(self, base='.', event_id='review', status='PENDING', event_type=REVIEW, at=300):
        file = self.root / base / BROKER
        file.parent.mkdir(parents=True, exist_ok=True)
        with closing(sqlite3.connect(file)) as db, db:
            db.execute('''CREATE TABLE IF NOT EXISTS events (
                event_id TEXT PRIMARY KEY, payload TEXT, status TEXT, persisted_at REAL)''')
            db.execute('INSERT OR REPLACE INTO events VALUES(?,?,?,?)',
                       (event_id, json.dumps(dict(event_type=event_type)), status, at))
        return file

    def test_wait_and_relay_never_claim_or_ack(self):
        self.queue()
        token = window.run(self.reader)['window']
        db = self.publish('queue')
        before = db.read_bytes(), db.stat().st_mtime_ns
        value = dict(status=REVIEW, event_id='review', source=str(Path('queue') / BROKER))
        self.assertEqual(direct.wait(self.reader, 0), (0, value))
        self.assertEqual(window.run(self.reader, watch=token), dict(window=token, **value))
        self.assertEqual(window.run(self.reader, check=token),
                         dict(action='RECONCILE', observation=value))
        self.assertEqual(before, (db.read_bytes(), db.stat().st_mtime_ns))
        self.publish('queue', status='HANDLED')
        self.assertEqual(direct.wait(self.reader, 0), (1, dict(status='WAIT_TIMEOUT')))
        self.assertEqual(window.run(self.reader)['action'], 'DELEGATE')

    def test_only_capacity_reviews_oldest_unhandled_first(self):
        self.write('supervisor.json', status='RUNNING', nodes={})
        self.publish(event_id='done', status='HANDLED', at=1)
        self.publish(event_id='other', event_type='NEW_BEST', at=2)
        self.assertEqual(direct.wait(self.reader, 0)[0], 1)
        self.publish(event_id='later', at=400)
        for status in ('PENDING', 'CLAIMED', 'RECEIVED', 'ESCALATED'):
            self.publish(status=status)
            self.assertEqual(self.reader.inspect(), dict(
                status=REVIEW, source=str(BROKER), event_id='review'))
        self.publish(status='HANDLED')
        self.assertEqual(self.reader.inspect()['event_id'], 'later')

    def test_no_historical_scan_even_if_next_gate_named(self):
        self.publish('later')
        self.queue()
        self.assertIsNone(self.reader.inspect())
        self.queue('live')
        self.assertIsNone(self.reader.inspect())
        self.publish('live', event_id='active')
        self.assertEqual(self.reader.inspect(), dict(
            status=REVIEW, source=str(Path('live') / BROKER), event_id='active'))

    def test_change_during_read_discards_retired_stage(self):
        self.queue('a')
        self.publish('a')
        read = self.reader.capacity_signal

        def advance(stage):
            answer = read(stage)
            if stage == Path('a'):
                self.queue('b')
            return answer

        with patch.object(self.reader, 'capacity_signal', side_effect=advance):
            self.assertEqual(direct.wait(self.reader, 0)[0], 1)

    def test_late_publication_ends_local_wait(self):
        self.queue()
        with patch.object(time, 'sleep', side_effect=lambda _: self.publish()) as sleep:
            self.assertEqual(direct.wait(self.reader, 10)[1]['status'], REVIEW)
        sleep.assert_called_once()

    def test_stops_failures_lost_owners_and_stale_monitors_first(self):
        self.queue('live')
        self.publish('queue')
        strict = direct.Observer(self.root, None, require_locks=True)
        self.assertEqual(strict.inspect()['status'], 'OWNER_LOST')
        self.write('monitor/current.json', status='RUNNING', next_check=time.time() - 60)
        self.assertEqual(self.reader.inspect()['status'], 'STALE_MONITOR')
        self.write('live/supervisor.json', status='RUNNING', nodes={'train': dict(status='FAILED')})
        self.assertEqual(self.reader.inspect()['status'], 'FAILED')
        (self.root / 'live/fail_fast.json').touch()
        self.assertEqual(self.reader.inspect()['status'], 'FAIL_FAST')
        (self.root / 'live/STOP').touch()
        self.assertEqual(self.reader.inspect()['status'], 'STOP_REQUESTED')

    def test_empty_root_never_treated_as_running(self):
        self.assertEqual(self.reader.inspect()['status'], 'MISSING_STATE')
        self.publish()
        self.assertEqual(self.reader.inspect(), dict(
            status='MISSING_STATE', source='supervisor.json', event_id='review',
            event_source=str(BROKER)))
        self.publish(status='HANDLED')
        self.assertEqual(self.reader.inspect(), dict(status='MISSING_STATE', source='supervisor.json'))

    def test_no_creation_and_no_redirected_broker(self):
        self.queue()
        self.assertIsNone(self.reader.inspect())
        self.assertFalse((self.root / BROKER.parent).exists())
        outside = self.publish(self.root.parent / 'unrelated')
        (self.root / BROKER.parent).symlink_to(outside.parent)
        with self.assertRaises(ValueError):
            self.reader.inspect()

    def test_corrupt_broker_reports_read_error(self):
        self.queue()
        self.publish().write_text('broken')
        result = subprocess.run([sys.executable, '-B', direct.__file__, '--root', str(self.root),
                                 '--timeout', '0'], capture_output=True, timeout=5)
        self.assertEqual(result.returncode, 2)
        self.assertEqual(json.loads(result.stdout)['status'], 'READ_ERROR')

    def test_reject_stage_aliases_and_path_escapes(self):
        self.publish('old')
        (self.root / 'alias').symlink_to(self.root / 'old')
        for mode in ('alias', '../other', 'old/../old'):
            self.write('queue/status.json', status='EXECUTING', mode=mode)
            with self.assertRaises(ValueError):
                self.reader.inspect()


if __name__ == '__main__':
    unittest.main()
