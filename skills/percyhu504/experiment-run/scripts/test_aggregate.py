"""Local synthetic queue snapshots and SQLite brokers. No dispatch or services."""
from contextlib import closing
import fcntl
import hashlib
import json
import os
from pathlib import Path
import socket
import sqlite3
import subprocess
import sys
import tempfile
import time
import unittest
from unittest.mock import patch

import observer_window as window
import wait_for_decision as direct


MONITOR = Path('paired/current.json')
PROBE = Path('trials/trial6')
SCOPE = {'version': 1, 'production': 'work', 'probes': [str(PROBE), 'trials/trial7']}
REVIEW = 'GPU_CAPACITY_REVIEW'


def identity():
    stat = Path('/proc/self/stat').read_text()
    return dict(pid=os.getpid(), host_id=socket.gethostname(), start_time=stat[stat.rfind(')')+2:].split()[19],
                boot_id=Path('/proc/sys/kernel/random/boot_id').read_text().strip())


class AggregateTest(unittest.TestCase):
    def setUp(self):
        directory = tempfile.TemporaryDirectory()
        self.addCleanup(directory.cleanup)
        self.root = Path(directory.name) / 'attempt #1?'
        self.root.mkdir()
        self.write('queue/status.json', status='STOPPED')
        (self.root / 'queue/STOP').touch()
        self.write(MONITOR, status='RUNNING', observed=time.time())
        self.state('work')

    def write(self, name, **data):
        path = self.root / name
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_text(json.dumps(data))
        return path

    def state(self, stage, status='RUNNING', **nodes):
        return self.write(Path(stage) / 'supervisor.json', status=status, nodes=nodes)

    def register(self, **scope):
        return self.write('observation.json', **dict(SCOPE, **scope))

    def command(self, *args, module=direct):
        command = [sys.executable, '-B', module.__file__, '--root', str(self.root), *map(str, args)]
        if module is direct:
            command += ['--timeout', '0']
        result = subprocess.run(command, capture_output=True, timeout=5)
        return result.returncode, json.loads(result.stdout)

    def event(self, name, kind=REVIEW, status='PENDING', key='one', at=1):
        path = self.root / name
        path.parent.mkdir(parents=True, exist_ok=True)
        with closing(sqlite3.connect(path)) as db, db:
            db.execute('CREATE TABLE IF NOT EXISTS events(event_id TEXT PRIMARY KEY, payload TEXT, '
                       'status TEXT, persisted_at REAL)')
            db.execute('INSERT OR REPLACE INTO events VALUES (?,?,?,?)',
                       (key, json.dumps(dict(event_type=kind)), status, at))
        return path

    def test_grouped_controller_can_be_required_explicitly(self):
        self.register()
        self.assertEqual(self.command(), (1, dict(status='WAIT_TIMEOUT')))
        current = 'monitor/current.json'
        self.assertEqual(self.command('--monitor', current),
                         (0, dict(status='MISSING_MONITOR', source=current)))
        self.write(current, status='RUNNING', observed=time.time())
        self.assertEqual(self.command('--monitor', current), (1, dict(status='WAIT_TIMEOUT')))

    def test_pinned_stage_after_handoff_without_status(self):
        reader = direct.Observer(self.root, Path('work'), monitor=MONITOR)
        self.assertIsNone(reader.inspect())
        self.write(MONITOR, status='RUNNING', stage='trial7', observed=time.time())
        self.state('trial7')
        (self.root / 'trial7/STOP').touch()
        self.assertEqual(reader.inspect()['status'], 'STAGE_MISMATCH')
        self.assertEqual(self.command('--stage', 'work', '--monitor', MONITOR)[1]['status'],
                         'STAGE_MISMATCH')
        self.assertEqual(self.command('--monitor', MONITOR)[1]['source'], 'trial7/STOP')

    def test_explicit_monitor_uses_live_controller_and_supervisor(self):
        self.assertEqual(self.command()[1]['source'], 'queue/STOP')
        self.write(MONITOR, status='RUNNING', stage='work', owner=identity())
        reader = direct.Observer(self.root, None, monitor=MONITOR)
        self.assertIsNone(reader.inspect())
        self.write('paired/status.json', status='EXECUTING', mode='work')
        self.assertIsNone(reader.inspect())
        for base in ('', 'paired', 'work'):
            for name, result in [('STOP', 'STOP_REQUESTED'), ('HOLD', 'HOLD'), ('fail_fast.json', 'FAIL_FAST')]:
                flag = self.root / base / name
                flag.touch()
                self.assertEqual(reader.inspect()['status'], result)
                flag.unlink()
        self.write('paired/status.json', status='STOPPED')
        self.assertEqual(reader.inspect()['status'], 'STOPPED')
        self.write('paired/status.json', status='EXECUTING', mode='work')
        self.write(MONITOR, status='RUNNING', owner=dict(identity(), start_time='old'))
        self.assertEqual(reader.inspect()['status'], 'OWNER_LOST')
        self.write(MONITOR, status='RUNNING', observed=time.time() - 181)
        self.assertEqual(reader.inspect()['status'], 'STALE_MONITOR')

    def test_supervisor_binding_and_required_locks(self):
        reader = direct.Observer(self.root, 'work', require_locks=True, monitor=MONITOR)
        self.assertEqual(reader.inspect()['status'], 'OWNER_LOST')
        with (self.root / 'paired/owner.lock').open('w') as owner:
            fcntl.flock(owner, fcntl.LOCK_EX)
            self.assertEqual(reader.inspect()['status'], 'MISSING_GUARDIAN')
            self.write('work/guardian.json', status='RUNNING', identity=identity())
            with (self.root / 'work/guardian.lock').open('w') as guard:
                fcntl.flock(guard, fcntl.LOCK_EX)
                self.assertIsNone(reader.inspect())
                self.write('work/guardian.json', status='RUNNING', deadline=time.time() - 1)
                self.assertEqual(reader.inspect()['status'], 'DEADLINE_EXPIRED')
            self.write('work/guardian.json', status='RUNNING')
            self.assertEqual(reader.inspect()['status'], 'OWNER_LOST')

    def test_legacy_holds(self):
        (self.root / 'queue/STOP').unlink()
        self.write('queue/status.json', status='EXECUTING', mode='work')
        reader = direct.Observer(self.root, None)
        for folder in ('', 'work', 'queue'):
            marker = self.root / folder / 'HOLD'
            marker.touch()
            self.assertEqual(reader.inspect()['status'], 'HOLD')
            marker.unlink()
        self.state('work', fit=dict(status='QUEUED', waiting_reason='LOCAL_HOLD'))
        self.assertEqual(reader.inspect()['status'], 'LOCAL_HOLD')

    def test_guardian_finishing_after_controller_exit(self):
        self.register()
        self.state('work', status='DONE')
        self.write('work/guardian.json', status='RUNNING', identity=identity(),
                   controller_identity=dict(identity(), start_time='old'))
        reader = direct.Observer(self.root, None)
        self.assertIsNone(reader.inspect())
        self.write('work/guardian.json', status='DONE')
        self.assertEqual(reader.inspect()['status'], 'PRODUCTION_DONE')
        self.write(PROBE/'incremental-outcome.json', status='PASS')
        self.assertEqual(reader.inspect()['status'], 'MISSING_STATE')

    def test_probe_appears_mid_wait_and_wakes_relay(self):
        self.register()
        self.write('trials/trial7/execution.json', prebound=True)
        self.event('retired/events.sqlite', 'RUN_FAILED')
        self.event('queue/events.sqlite', 'RUN_FAILED')
        reader = direct.Observer(self.root, None, monitor=MONITOR)
        token = window.run(reader)['window']
        name = PROBE / 'gpu-admission/events.sqlite'

        def launch(_):
            self.state(PROBE, trial=dict(status='QUEUED', waiting_reason='waiting for eligible cohort'))
            self.event(name, status='RECEIVED')

        with patch.object(time, 'sleep', side_effect=launch) as sleep:
            result = window.run(reader, watch=token)
        sleep.assert_called_once()
        self.assertEqual(result, dict(status=REVIEW, source=str(name), event_id='one', window=token))
        self.assertEqual(window.run(reader, check=token)['action'], 'RECONCILE')
        self.event(name, status='HANDLED')
        self.assertIsNone(reader.inspect())

    def test_all_brokers_oldest_first_and_read_only(self):
        self.register()
        reader = direct.Observer(self.root, None, monitor=MONITOR)
        for base in (Path('.'), Path('paired'), Path('work'), PROBE, Path('trials/trial7')):
            for name, kind in [('events.sqlite', 'RUN_FAILED'), ('gpu-admission/events.sqlite', REVIEW),
                               ('gpu-queue-guard/events.sqlite', 'GPU_RECOVERY_REVIEW')]:
                path = self.event(base / name, kind, status='ESCALATED')
                before = (path.stat().st_mtime_ns, path.read_bytes())
                self.assertEqual(reader.inspect(), dict(status=kind, event_id='one', source=str(base / name)))
                self.assertEqual(before, (path.stat().st_mtime_ns, path.read_bytes()))
                self.event(base / name, kind, status='HANDLED')
        self.assertIsNone(reader.inspect())
        self.event('events.sqlite', 'FIRST_EPOCH_OK', at=3)
        self.event(PROBE / 'events.sqlite', REVIEW, at=1)
        self.assertEqual(reader.inspect()['status'], REVIEW)

    def test_readonly_wal_never_writes_sidecars_in_the_attempt(self):
        self.register()
        path = self.event('work/events.sqlite', status='HANDLED')
        reader = direct.Observer(self.root, None)

        def observe():
            before = {p.name: p.read_bytes() for p in path.parent.iterdir()}
            with self.assertRaisesRegex(ValueError, 'WAL'):
                reader.inspect()
            self.assertEqual(before, {p.name: p.read_bytes() for p in path.parent.iterdir()})

        with closing(sqlite3.connect(path)) as writer:
            writer.execute('PRAGMA journal_mode=WAL')
            self.event('work/events.sqlite', key='new')
            observe()
        observe()

    def test_dispatch_owner_binding_and_exit(self):
        scope = self.register()
        manifest = self.write('dispatch.json', observation_sha256=hashlib.sha256(scope.read_bytes()).hexdigest())
        digest = hashlib.sha256(manifest.read_bytes()).hexdigest()
        start = self.write('dispatch-start.json', sha256=digest, owner=identity())
        reader = direct.Observer(self.root, None)
        self.assertIsNone(reader.inspect())
        start.unlink()
        with self.assertRaisesRegex(ValueError, 'dispatch-start'):
            reader.inspect()
        self.write('dispatch-start.json', sha256=digest, owner=dict(identity(), pid=0))
        reader = direct.Observer(self.root, None)
        self.assertEqual(reader.inspect()['status'], 'OWNER_LOST')
        self.state('work', status='DONE')
        self.assertEqual(reader.inspect()['status'], 'PRODUCTION_DONE')
        manifest.unlink()
        with self.assertRaisesRegex(ValueError, 'changed'):
            reader.inspect()

    def test_active_monitor_transition_discards_retired_stage_event(self):
        self.write(MONITOR, stage='retired', status='RUNNING')
        self.state('retired')
        self.event('retired/events.sqlite', kind='RUN_FAILED')
        reader = direct.Observer(self.root, None, monitor=MONITOR)
        read = reader.capacity_signal

        def advance(stage):
            result = read(stage)
            if stage == Path('retired'):
                self.write(MONITOR, stage='work', status='RUNNING')
            return result

        with patch.object(reader, 'capacity_signal', side_effect=advance):
            self.assertEqual(direct.wait(reader, 0)[0], 1)

    def test_outcomes_failures_and_future_probes(self):
        self.register()
        reader = direct.Observer(self.root, None)
        self.assertIsNone(reader.inspect())
        self.state(PROBE, fit=dict(status='QUEUED', waiting_reason='LOCAL_HOLD'))
        self.assertEqual(reader.inspect()['status'], 'LOCAL_HOLD')
        self.state(PROBE, fit=dict(status='FAILED'))
        self.assertEqual(reader.inspect()['status'], 'FAILED')
        self.state(PROBE, status='DONE')
        self.assertEqual(reader.inspect()['status'], 'MISSING_PROBE_OUTCOME')
        self.write(PROBE / 'incremental-outcome.json', status='UNKNOWN')
        self.assertEqual(reader.inspect()['status'], 'UNKNOWN')
        self.write(PROBE / 'incremental-outcome.json', status='PASS')
        self.assertIsNone(reader.inspect())
        self.assertIsNone(reader.inspect())
        self.write('trials/trial7/dispatch-error.json', status='DISPATCH_FAILED')
        self.assertEqual(reader.inspect()['status'], 'DISPATCH_FAILED')

    def test_done_production_does_not_mask_probe(self):
        self.register()
        reader = direct.Observer(self.root, None)
        self.state('work', status='DONE')
        self.assertEqual(reader.inspect()['status'], 'PRODUCTION_DONE')
        self.event(PROBE / 'gpu-admission/events.sqlite')
        self.assertEqual(reader.inspect()['status'], REVIEW)
        self.state(PROBE, status='FAILED')
        self.assertEqual(reader.inspect()['status'], 'FAILED')

    def test_missing_and_disappearing_inputs(self):
        self.register()
        reader = direct.Observer(self.root, None, monitor=MONITOR)
        (self.root / 'work/supervisor.json').unlink()
        self.assertEqual(reader.inspect()['status'], 'MISSING_STATE')
        self.state('work')
        paths = [self.state(PROBE), self.event(PROBE / 'events.sqlite', status='HANDLED'),
                 self.root / MONITOR, self.root / 'work/supervisor.json']
        for path in paths:
            with self.subTest(path=path):
                reader = direct.Observer(self.root, None, monitor=MONITOR)
                self.assertIsNone(reader.inspect())
                path.rename(path.with_suffix('.saved'))
                with self.assertRaisesRegex(ValueError, 'lost'):
                    reader.inspect()
                path.with_suffix('.saved').rename(path)

    def test_dispatch_hash_required_and_window_scope_frozen(self):
        scope = self.register()
        options = ['--monitor', MONITOR]
        code, plan = self.command(*options, module=window)
        self.assertEqual(code, 0)
        token = plan['window']
        self.assertEqual(self.command('--watch', token, module=window)[1]['status'], 'OBSERVER_ERROR')
        observer = direct.Observer(self.root, None)
        self.register(probes=[])
        with self.assertRaisesRegex(ValueError, 'changed'):
            observer.inspect()
        self.assertEqual(self.command(*options, '--watch', token, module=window)[1]['status'], 'OBSERVER_ERROR')
        self.write('dispatch.json', observation_sha256=hashlib.sha256(scope.read_bytes()).hexdigest())
        self.assertEqual(self.command(*options)[0], 1)
        self.register()
        self.assertEqual(self.command(*options)[0], 2)
        scope.unlink()
        self.assertEqual(self.command(*options)[0], 2)

    def test_invalid_layout_and_links(self):
        (self.root / 'alias').symlink_to('work')
        for value in ('', '.', 'work', 'work/sub', 'work/../other', 'alias', str(self.root / 'work'), '../q'):
            self.register(probes=[value])
            with self.assertRaises(ValueError):
                direct.Observer(self.root, None)
        self.register()
        for name in ('alias/current.json', '../current.json', '/tmp/current.json', 'paired/status.json'):
            with self.assertRaises(ValueError):
                direct.Observer(self.root, None, monitor=name)
        with self.assertRaises(ValueError):
            direct.Observer(self.root, 'unregistered')
        (self.root / 'trials').symlink_to(self.root.parent)
        self.assertEqual(self.command()[0], 2)

    def test_watchdog_flags_pair_and_window_scope(self):
        self.register()
        for args in (['--watchdog-state', self.root], ['--epoch', '1'],
                     ['--watchdog-state', self.root, '--epoch', '-1']):
            self.assertEqual(self.command(*args)[0], 2)
        observer = direct.Observer(self.root, None, monitor=MONITOR, watchdog_state=self.root, epoch=1)
        with patch('watch_signal.watchdog_signal', return_value=None) as read:
            token = window.run(observer)['window']
            read.assert_called_with(self.root, MONITOR, self.root, 1)
            read.return_value = dict(status='COORDINATOR_ALERT', source='watchdog')
            self.assertEqual(window.run(observer, watch=token)['status'], 'COORDINATOR_ALERT')
            for state, epoch in [(self.root, 2), (self.root.parent, 1)]:
                other = direct.Observer(self.root, None, monitor=MONITOR, watchdog_state=state, epoch=epoch)
                with self.assertRaises(ValueError):
                    window.run(other, watch=token)


if __name__ == '__main__':
    unittest.main()
