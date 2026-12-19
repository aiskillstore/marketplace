"""Local watch snapshots only. No services, hardware or user state."""
from pathlib import Path
from types import SimpleNamespace
import sqlite3
import sys
import tempfile
import unittest
from unittest.mock import patch

from watch_signal import watchdog_signal


class Signals(unittest.TestCase):
    def test_bound_watch(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            config = dict(root=tmp, source=str(root / 'paired/current.json'), instance='one')
            data = dict(instance='one', epoch=2, fresh=True, due=10**10, alerts=[])
            api = SimpleNamespace(binding=lambda _: config, snapshot=lambda _: data, GRACE=90)
            stub = SimpleNamespace(coordinator_watchdog=api)
            with patch.dict(sys.modules, scripts=stub):
                def read():
                    return watchdog_signal(root, Path('paired/current.json'), root, 2)
                self.assertIsNone(read())
                with self.assertRaises(ValueError):
                    watchdog_signal(root, None, root, 2)
                for key, value in [('fresh', False), ('epoch', 3), ('instance', 'two')]:
                    with patch.dict(data, {key: value}):
                        self.assertEqual(read()['status'], 'WATCH_UNVERIFIED')
                data['due'] = 0
                self.assertEqual(read()['status'], 'PRIMARY_REVIEW_DUE')
                data['alerts'] = [dict(event_id='e', reason='OWNER_OVERDUE', delivery='STANDBY_ACK')]
                self.assertEqual(read()['event_id'], 'e')
                with patch.object(api, 'snapshot', side_effect=sqlite3.OperationalError()):
                    with self.assertRaises(ValueError):
                        read()
