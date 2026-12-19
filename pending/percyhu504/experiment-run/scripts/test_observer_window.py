"""Run with python -B test_observer_window.py. No live queue or model required."""
import json
import os
from pathlib import Path
import signal
import subprocess
import sys
import tempfile
import time
import unittest
from unittest.mock import patch

import observer_window as window


class WindowTest(unittest.TestCase):
    def setUp(self):
        directory = tempfile.TemporaryDirectory()
        self.addCleanup(directory.cleanup)
        self.root = Path(directory.name)
        self.state = self.root / 'supervisor.json'
        self.state.write_text(json.dumps(dict(status='RUNNING', nodes={
            'training': dict(status='RUNNING', last_epoch=1, last_progress=1)})))
        self.observer = window.Observer(self.root, None)
        self.plan = window.run(self.observer)
        self.token = self.plan['window']

    def test_budget_and_silent_loss(self):
        self.assertEqual(self.plan['action'], 'DELEGATE')
        self.assertEqual(self.plan['parent_deadline'] - self.plan['observer_until'], 60)
        for seconds in (0, 89, 3601):
            self.assertEqual(window.run(self.observer, seconds=seconds)['action'], 'DIRECT')
        self.assertEqual(window.run(self.observer, check=self.token)['action'], 'DIRECT')

    def test_matching_and_late_replies(self):
        until = self.plan['observer_until']
        # Keep the supervisor fresh while the training metrics stay unchanged.
        os.utime(self.state, (until, until))
        with patch.object(time, 'time', return_value=until) as clock:
            def reply(token):
                return window.run(self.observer, check=self.token, timeout_reply=token)
            self.assertEqual(reply(None)['action'], 'DIRECT')
            self.assertEqual(reply('other')['action'], 'DIRECT')
            renewed = reply(self.token)
            self.assertEqual(renewed['action'], 'DELEGATE')
            self.assertNotEqual(renewed['window'], self.token)
            clock.return_value += 10
            self.assertEqual(reply(self.token), renewed)
            stale = window.run(self.observer, check=renewed['window'], timeout_reply=self.token)
            self.assertEqual(stale['action'], 'DIRECT')
            for when in (until - 1, until + 60, until + 70):
                clock.return_value = when
                self.assertEqual(reply(self.token)['action'], 'DIRECT')
            self.assertEqual(window.run(self.observer, watch=self.token)['status'], 'WINDOW_EXPIRED')

    def test_scope_binding(self):
        for other in (window.Observer(self.root, 'different'),
                      window.Observer(self.root, None, require_locks=True)):
            with self.assertRaises(ValueError):
                window.run(other, watch=self.token)

    def test_alert_during_queue_refresh(self):
        queue = dict(status='EXECUTING', mode='a', time=1)
        failure = dict(status='FAIL_FAST', source='a/fail_fast.json')
        with patch.object(self.observer, 'read', side_effect=[queue, dict(queue, time=2)]), \
                patch.object(self.observer, 'stage_signal', return_value=failure):
            outcome = window.run(self.observer, check=self.token)
        self.assertEqual(outcome['action'], 'RECONCILE')
        self.assertEqual(outcome['observation']['status'], 'FAIL_FAST')
        self.assertEqual(outcome['observation']['observed_stage'], 'a')

    def test_mid_read_advance_bounded(self):
        first = dict(status='EXECUTING', mode='a')
        second = dict(status='EXECUTING', mode='b')
        done = dict(status='STAGE_DONE', source='a/supervisor.json')
        with patch.object(self.observer, 'read', side_effect=[first, None, second, second,
                                                              None, first]), \
                patch.object(self.observer, 'stage_signal', return_value=done):
            outcome = window.run(self.observer, check=self.token)
        self.assertEqual(outcome['observation']['status'], 'QUEUE_CHANGED')

    def test_abort_and_hold_while_relay_missing(self):
        (self.root / 'fail_fast.json').touch()
        check = window.run(self.observer, check=self.token)
        self.assertEqual(check['action'], 'RECONCILE')
        self.assertEqual(check['observation']['status'], 'FAIL_FAST')
        (self.root / 'STOP').touch()
        check = window.run(self.observer, check=self.token)
        self.assertEqual(check['observation']['status'], 'STOP_REQUESTED')

    def test_watcher_stale_before_end(self):
        (self.root / 'monitor').mkdir()
        (self.root / 'monitor/current.json').write_text(json.dumps(
            dict(status='RUNNING', next_check=time.time() - 90)))
        result = window.run(self.observer, watch=self.token)
        self.assertEqual(result['window'], self.token)
        self.assertEqual(result['status'], 'STALE_MONITOR')

    def test_error_response(self):
        cmd = [sys.executable, '-B', window.__file__, '--root', str(self.root)]
        for options in (['--watch', 'invalid'], ['--timeout-reply', self.token]):
            output = subprocess.check_output(cmd + options)
            self.assertEqual(json.loads(output)['status'], 'OBSERVER_ERROR')
        self.state.write_text('{')
        output = subprocess.check_output(cmd + ['--check', self.token])
        self.assertEqual(json.loads(output)['status'], 'OBSERVER_ERROR')

    def test_frozen_relay_and_unreported_stop(self):
        # Freeze just our temporary read-only child. The coordinator reads
        # the attempt independently, without waiting for a message.
        before = self.state.read_bytes(), self.state.stat().st_mtime_ns
        cmd = [sys.executable, '-B', window.__file__, '--root', str(self.root)]
        with subprocess.Popen(cmd + ['--watch', self.token], stdout=subprocess.PIPE) as relay:
            try:
                time.sleep(.12)
                self.assertIsNone(relay.poll())
                relay.send_signal(signal.SIGSTOP)
                check = cmd + ['--check', self.token]
                self.assertEqual(json.loads(subprocess.check_output(check, timeout=3))['action'],
                                 'DIRECT')
                (self.root / 'queue').mkdir()
                (self.root / 'queue/status.json').write_text('{"status":"STOPPED"}')
                result = json.loads(subprocess.check_output(check, timeout=3))
                self.assertEqual(result['observation']['status'], 'STOPPED')
            finally:
                relay.kill()
                relay.wait(timeout=3)
        self.assertEqual(before, (self.state.read_bytes(), self.state.stat().st_mtime_ns))


if __name__ == '__main__':
    unittest.main()
