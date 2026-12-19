"""Bounded, read-only interactive fallback for one active experiment attempt.

Exit 0 reports an observation for review, 1 an empty wait, 2 a read/usage
error. No event delivery, ACK, restart or terminal verification. Run on the
owner's Linux host. Paths for --stage and --monitor are relative to --root.
Use --monitor paired/current.json to bind a replacement for the default queue,
--require-locks on queues with lifetime owner/guardian locks, and optionally
--watchdog-state DIR --epoch N to include the registered coordinator watchdog.

When present, observation.json registers the production and isolated probe
roots, e.g. {"version":1,"production":"work","probes":["trials/trial6"]}.
An aggregate wait ignores retired queue/ files. Positive outcomes are not
acceptance evidence. PRODUCTION_DONE requires reconciliation of all branches.
Use a separate adapter for SQLite WAL databases (read-only opens can write
shared-memory files). These readers expect SQLite rollback journals.
"""
import argparse
from datetime import datetime
import fcntl
import json
import math
from pathlib import Path
import time

from observation_sources import alive, dispatcher, pending, registration, relative


HOLD_REASONS = {
    'HOLD', 'LOCAL_HOLD', 'MONITOR_HOLD', 'OPERATOR_HOLD', 'OWNER_OVERDUE',
    'LOCAL_SUPERVISION_UNVERIFIED', 'CONTINUATION_UNVERIFIED', 'WATCH_UNVERIFIED',
    'SUPERVISION_UNVERIFIED', 'COORDINATOR_UNVERIFIED', 'WATCH_ALERT',
    'WATCHER_LOST', 'STALE_WATCHER', 'DEADLINE_EXPIRED',
}
LIVE = ('WAITING', 'EXECUTING', 'RUNNING', 'STARTING')
DONE = ('DONE', 'SUCCEEDED', 'STAGE_DONE')


def timestamp(value):
    if isinstance(value, str):
        value = datetime.fromisoformat(value.replace('Z', '+00:00')).timestamp()
    if type(value) not in (int, float) or not math.isfinite(value):
        raise ValueError('invalid timestamp')
    return value


def unowned(lock, required):
    # Compatible queues and guardians hold exclusive locks throughout their lifetimes.
    if lock.exists():
        if not lock.is_file():
            raise ValueError(f'unexpected lock {lock}')
        with lock.open('rb') as stream:
            try:
                fcntl.flock(stream, fcntl.LOCK_SH | fcntl.LOCK_NB)
            except BlockingIOError:
                return False
            return True
    return required


def warning(record, path):
    if record.get('hold'):
        return dict(status='HOLD', source=str(path))
    if record.get('alerts') or record.get('error'):
        return dict(status='REVIEW_REQUIRED', source=str(path))
    if 'owner' in record and not alive(record['owner']):
        return dict(status='OWNER_LOST', source=str(path))


class Observer:
    def __init__(self, root, stage, require_locks=False, monitor=None, watchdog_state=None, epoch=None):
        self.root = root.resolve(strict=True)
        if not self.root.is_dir():
            raise ValueError('need an attempt directory')
        if stage and Path(stage).is_absolute():
            stage = Path(stage).relative_to(self.root)
        self.stage = self.relative(stage) if stage else None
        self.require_locks = require_locks
        self.monitor = self.relative(monitor) if monitor else None
        if self.monitor and self.monitor.name != 'current.json':
            raise ValueError('bind a local current.json')
        if (watchdog_state is None) != (epoch is None) or (
                epoch is not None and (type(epoch) is not int or epoch < 0)):
            raise ValueError('need --watchdog-state and a nonnegative --epoch together')
        self.watchdog_state = Path(watchdog_state).resolve(strict=True) if watchdog_state is not None else None
        self.epoch = epoch
        self.digest, self.production, self.probes = registration(self.root)
        if self.production and self.stage and self.stage != self.production:
            raise ValueError('--stage must match the registered production root')
        self.control = self.monitor.parent if self.monitor else Path('monitor' if self.production else 'queue')
        self.cache = {}
        self.brokers = set()
        self.locks = set()
        self.started = None

    def missing_owner(self, lock, required=False):
        path = self.root / self.relative(lock)
        if unowned(path, required or lock in self.locks):
            return True
        if path.exists():
            self.locks.add(lock)
        return False

    def relative(self, path):
        return relative(self.root, path)

    def read(self, path):
        file = self.root / self.relative(path)
        try:
            stat = file.stat()
        except FileNotFoundError:
            if path in self.cache:
                raise ValueError(f'lost {path}')
            return None
        key = stat.st_ino, stat.st_mtime_ns, stat.st_ctime_ns, stat.st_size
        if path not in self.cache or self.cache[path][0] != key:
            if not file.is_file():
                raise ValueError(f'unexpected path {path}')
            data = json.loads(file.read_bytes())
            if not isinstance(data, dict) or not isinstance(data.get('status'), str):
                raise ValueError(f'invalid {path}')
            self.cache[path] = key, data
        return self.cache[path][1]

    def capacity_signal(self, stage):
        return pending(self.root, [self.control, Path('.'), stage, *self.probes], self.brokers)

    def marker(self, folder):
        # A parent HOLD fences a nested stage just as it does for continuation.
        for base in [*reversed(folder.parents), folder]:
            for name, status in (('STOP', 'STOP_REQUESTED'), ('HOLD', 'HOLD'),
                                 ('fail_fast.json', 'FAIL_FAST'), ('dispatch-error.json', 'DISPATCH_FAILED'),
                                 ('quarantine.json', 'QUARANTINED'), ('invalidated.json', 'INVALIDATED')):
                path = self.relative(base / name)
                if (self.root / path).exists():
                    return dict(status=status, source=str(path))

    def stage_signal(self, stage, now):
        signal = self.marker(stage)
        if signal:
            return signal
        guardian, supervisor = stage / 'guardian.json', stage / 'supervisor.json'
        guard = self.read(guardian)
        if guard and guard['status'] not in ('RUNNING', 'DONE'):
            return dict(status=guard['status'], source=str(guardian))
        state = self.read(supervisor)
        if state:
            if guard and guard.get('study_id') and state.get('study_id') != guard['study_id']:
                return dict(status='CONFLICT', source=str(supervisor))
            if state['status'] not in ('RUNNING', 'DONE'):
                return dict(status=state['status'], source=str(supervisor))
            issue = warning(state, supervisor)
            if issue:
                return issue
            for node, row in state['nodes'].items():
                if row['status'] not in ('QUEUED', 'LAUNCHING', 'RUNNING', 'SUCCEEDED'):
                    return dict(status=row['status'], source=str(supervisor), node_id=node)
                if row['status'] == 'QUEUED' and row.get('waiting_reason') in HOLD_REASONS:
                    return dict(status=row['waiting_reason'], source=str(supervisor), node_id=node)
                if state['status'] == 'DONE' and row['status'] != 'SUCCEEDED':
                    return dict(status='CONFLICT', source=str(supervisor))
        if guard and guard['status'] == 'RUNNING':
            if 'deadline' in guard and now > timestamp(guard['deadline']):
                return dict(status='DEADLINE_EXPIRED', source=str(guardian))
            # After the controller commits DONE it can exit one guardian tick
            # before the guardian records its own terminal receipt.
            owners = ('identity',) if state and state['status'] == 'DONE' else ('identity', 'controller_identity')
            if (self.missing_owner(stage / 'guardian.lock', self.require_locks)
                    or any(k in guard and not alive(guard[k]) for k in owners)):
                return dict(status='OWNER_LOST', source=str(guardian))
        elif state and state['status'] == 'DONE':
            return dict(status='STAGE_DONE', source=str(supervisor))
        elif guard:
            return dict(status='CONFLICT', source=str(guardian))
        if not state:
            return dict(status='MISSING_STATE', source=str(supervisor))
        if self.require_locks and not guard:
            return dict(status='MISSING_GUARDIAN', source=str(guardian))
        if now - (self.root / supervisor).stat().st_mtime > 180:
            return dict(status='STALE_SUPERVISOR', source=str(supervisor))

    def probe_signal(self, stage, now):
        path = stage / 'incremental-outcome.json'
        result = self.read(path)
        if result and result['status'] != 'PASS':
            return dict(status=result['status'], source=str(path))
        signal = self.stage_signal(stage, now)
        if signal and signal['status'] == 'MISSING_STATE' and not self.read(stage / 'guardian.json'):
            # A registered future queue may only have execution.json. read()
            # still rejects loss of any supervisor or guardian previously seen.
            return signal if result else None
        if signal and signal['status'] == 'STAGE_DONE':
            return None if result else dict(status='MISSING_PROBE_OUTCOME', source=str(path))
        if result and not signal:
            return dict(status='CONFLICT', source=str(path))
        return signal

    def monitor_signal(self, monitor, path, now, signal):
        if not monitor:
            return dict(status='MISSING_MONITOR', source=str(path)) if self.monitor else None
        status = monitor['status']
        if status in DONE:
            if not signal or signal['status'] != 'STAGE_DONE':
                return dict(status='CONFLICT', source=str(path))
            return None
        if status not in LIVE:
            return dict(status=status, source=str(path))
        issue = warning(monitor, path)
        if issue:
            return issue
        if 'next_check' in monitor and now > timestamp(monitor['next_check']) + 30:
            return dict(status='STALE_MONITOR', source=str(path))
        if self.monitor or 'observed' in monitor or 'checked' in monitor:
            checked = monitor.get('observed', monitor.get('checked', (self.root / path).stat().st_mtime))
            if not 0 <= time.time() - timestamp(checked) <= 180:
                return dict(status='STALE_MONITOR', source=str(path))
        if self.monitor and self.missing_owner(self.control / 'monitor.lock'):
            return dict(status='OWNER_LOST', source=str(self.control / 'monitor.lock'))

    def inspect(self):
        if registration(self.root)[0] != self.digest:
            raise ValueError('observation.json changed during wait')
        signal = self.marker(self.control)
        if signal:
            return signal
        if self.watchdog_state is not None:
            from watch_signal import watchdog_signal
            signal = watchdog_signal(self.root, self.monitor, self.watchdog_state, self.epoch)
            if signal:
                return signal
        signal = self.snapshot()
        if self.production:
            started = dispatcher(self.root, self.digest[1])
            if self.started and started != self.started:
                raise ValueError('dispatch-start.json changed during wait')
            self.started = started
            if started and not signal and not alive(started.get('owner')):
                signal = dict(status='OWNER_LOST', source='dispatch-start.json')
        if registration(self.root)[0] != self.digest:
            raise ValueError('observation.json changed during wait')
        return signal

    def snapshot(self):
        now = time.time()
        path = self.control / 'status.json'
        current = self.monitor or Path('monitor/current.json')
        queue = self.read(path)
        monitor = self.read(current) if self.monitor else None
        stage = self.production or self.stage or Path('.')
        if queue:
            status = queue['status']
            if status not in (LIVE if self.monitor or self.production else ('WAITING', 'EXECUTING')):
                return dict(status=status, source=str(path), stage=queue.get('next_gate'))
            issue = warning(queue, path)
            if issue:
                return issue
            if status == 'WAITING':
                if self.monitor or self.production:
                    checked = queue.get('checked', queue.get('observed', (self.root / path).stat().st_mtime))
                else:
                    checked = queue['checked']
                if not 0 <= time.time() - timestamp(checked) <= 180:
                    return dict(status='STALE_QUEUE', source=str(path))
                if not self.production and not (self.monitor and self.stage):
                    stage = None  # next_gate is not an active stage.
            elif not self.production:
                mode = queue.get('mode') or (monitor and (monitor.get('mode') or monitor.get('stage')))
                if mode:
                    stage = self.relative(mode)
                    if self.stage and self.stage != stage:
                        return dict(status='STAGE_MISMATCH', source=str(path), stage=str(stage))
                elif not self.stage and not self.monitor:
                    raise ValueError('missing queue mode or --stage')
        elif monitor and not self.production:
            mode = monitor.get('mode') or monitor.get('stage')
            if mode and self.stage and self.stage != self.relative(mode):
                return dict(status='STAGE_MISMATCH', source=str(current), stage=str(mode))
            if not self.stage:
                stage = None if monitor['status'] == 'WAITING' else self.relative(mode or '.')
        owner = self.control / 'owner.lock'
        if (queue or self.monitor) and self.missing_owner(owner, self.require_locks):
            return dict(status='OWNER_LOST', source=str(owner))
        signal = self.stage_signal(stage, now) if stage else None
        if (queue and 'time' in queue and signal and signal['status'] == 'STAGE_DONE'
                and (self.root / signal['source']).stat().st_mtime < timestamp(queue['time'])):
            return dict(status='STALE_SUPERVISOR', source=signal['source'])
        for probe in self.probes:
            issue = self.probe_signal(probe, now)
            if issue and (not signal or signal['status'] in ('STAGE_DONE', 'MISSING_STATE')):
                signal = issue
        if not signal or signal['status'] in ('STAGE_DONE', 'MISSING_STATE'):
            if not self.monitor:
                monitor = self.read(current)
            label = str(stage) if stage else queue.get('next_gate') if queue else None
            if (self.monitor or self.production or (monitor and monitor.get('stage') in (None, label)
                    and (not queue or monitor.get('queue_state') in (None, queue['status'])))):
                signal = self.monitor_signal(monitor, current, now, signal) or signal
        # Recheck the active mode after the broker reads. Retired stages
        # cannot wake their successor, but retain an observed failure.
        review = None
        if not signal or signal['status'] in ('MISSING_STATE', 'STAGE_DONE'):
            review = self.capacity_signal(stage)
        fresh = self.read(path)
        latest = self.read(current) if self.monitor else monitor
        if fresh != queue or latest != monitor:
            if signal and signal['status'] != 'STAGE_DONE':
                return dict(signal, observed_stage=str(stage), queue_changed=True)
            if fresh and fresh['status'] not in LIVE:
                return dict(status=fresh['status'], source=str(path), stage=fresh.get('next_gate'))
            if any((before or {}).get(k) != (after or {}).get(k)
                   for before, after in ((queue, fresh), (monitor, latest))
                   for k in ('status', 'mode', 'next_gate', 'stage', 'queue_state', 'hold', 'error', 'alerts')):
                self.transition = True
                return None
        if signal and signal['status'] == 'STAGE_DONE':
            if self.production:
                signal['status'] = 'PRODUCTION_DONE'
            return review or signal
        if signal and review:
            return dict(signal, event_id=review['event_id'], event_source=review['source'])
        return signal or review


class Parser(argparse.ArgumentParser):
    def error(self, message):
        raise ValueError(message)

    def observation_options(self):
        self.add_argument('--root', type=Path, required=True)
        self.add_argument('--stage', type=Path)
        self.add_argument('--monitor', type=Path)
        self.add_argument('--require-locks', action='store_true')
        self.add_argument('--watchdog-state', type=Path)
        self.add_argument('--epoch', type=int)


def from_options(args):
    return Observer(args.root, args.stage, args.require_locks, args.monitor, args.watchdog_state, args.epoch)


def wait(observer, timeout, interval=15):
    """Poll locally. An empty interval makes no assertion about experiment health."""
    deadline = time.monotonic() + timeout
    while True:
        observer.transition = False
        signal = observer.inspect()
        if observer.transition:
            observer.transition = False
            signal = observer.inspect()
            if observer.transition:
                signal = dict(status='QUEUE_CHANGED', source=str(observer.control / 'status.json'))
        if signal:
            return 0, {k: str(v)[:160] for k, v in signal.items() if v is not None}
        remaining = deadline - time.monotonic()
        if remaining <= 0:
            return 1, dict(status='WAIT_TIMEOUT')
        time.sleep(min(remaining, interval))


def main():
    parser = Parser(description=__doc__)
    parser.observation_options()
    parser.add_argument('--timeout', type=float, required=True)
    parser.add_argument('--interval', type=float, default=15)
    try:
        args = parser.parse_args()
        if not (0 <= args.timeout < math.inf and 0 < args.interval < math.inf):
            raise ValueError('need finite timeout >= 0 and interval > 0')
        observer = from_options(args)
        return wait(observer, args.timeout, args.interval)
    except (OSError, ValueError, KeyError, TypeError, AttributeError, OverflowError, RuntimeError) as exc:
        return 2, dict(status='READ_ERROR', error=str(exc)[:160])


if __name__ == '__main__':
    code, result = main()
    print(json.dumps(result))
    raise SystemExit(code)
