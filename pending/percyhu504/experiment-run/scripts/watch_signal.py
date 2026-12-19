"""Optional, read-only watchdog input for a direct or delegated wait."""
from pathlib import Path
import sqlite3
import time


def watchdog_signal(root, monitor, watchdog_state, epoch):
    """Use the active project's reader. Never tick, acknowledge or renew the watch."""
    try:
        from scripts import coordinator_watchdog as watch
    except ImportError as exc:
        raise ValueError('watchdog needs the trusted project root on PYTHONPATH') from exc
    try:
        config = watch.binding(watchdog_state)
        source = Path(root) / (monitor or 'monitor/current.json')
        if (config['root'] != str(root) or config['source'] != str(source)
                or source.resolve() != source):
            raise ValueError('watchdog covers a different controller')
        state = watch.snapshot(watchdog_state)
        if (state['instance'] != config['instance'] or state['epoch'] != epoch
                or not state['fresh']):
            return dict(status='WATCH_UNVERIFIED', source='watchdog')
        if state['alerts']:
            row = state['alerts'][0]
            return dict(status='COORDINATOR_ALERT', source='watchdog',
                        reason=row['reason'], event_id=row['event_id'])
        if time.time() >= state['due'] - watch.GRACE:
            return dict(status='PRIMARY_REVIEW_DUE', source='watchdog')
    except sqlite3.Error as exc:
        raise ValueError('unreadable watchdog store') from exc
