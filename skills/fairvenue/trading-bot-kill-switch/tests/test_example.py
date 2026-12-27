"""Offline checks for the manual stop drill."""

import json
import runpy
import unittest
from pathlib import Path

mod = runpy.run_path(str(Path(__file__).resolve().parents[1] / "scripts/example.py"))
replay = mod["replay"]
restart = mod["restart"]
check_send = mod["check_send"]
timeout = mod["timeout"]
confirmed = mod["confirmed"]
late_fill = mod["late_fill"]


class KillSwitchTests(unittest.TestCase):
    def test_pause_precedes_cancel(self):
        working = replay(timeout[:1])
        paused = replay(timeout[:2])
        self.assertEqual(paused["open_orders"], 1)
        self.assertEqual(paused["cancel_attempts"], 0)
        for action in ("new", "retry", "replace"):
            self.assertEqual(check_send(working, action), "allowed")
            self.assertEqual(check_send(paused, action), "blocked")
            self.assertEqual(check_send({}, action), "blocked")

    def test_timeout_and_repeated_stop(self):
        pending = replay(timeout[:3])
        self.assertEqual(pending["order"], "cancel_pending")
        self.assertIsNone(pending["open_orders"])
        state = replay(timeout)
        self.assertEqual(state, replay(timeout[:4]))
        self.assertEqual(state["cancel_attempts"], 1)
        self.assertEqual(state["order"], "unknown")
        self.assertIsNone(state["open_orders"])
        self.assertEqual(
            (state["cancelled"], state["unresolved"], state["position"]), (0, 3, 2)
        )

    def test_no_open_orders_with_position(self):
        for journal, cancelled, position in ((confirmed, 3, 2), (late_fill, 2, 3)):
            state = replay(journal)
            self.assertEqual(state["open_orders"], 0)
            self.assertEqual(state["unresolved"], 0)
            self.assertEqual(state["cancelled"], cancelled)
            self.assertEqual(state["position"], position)
            self.assertEqual(state["order"], "cancelled")

    def test_late_fill_before_confirmation(self):
        after_fill = replay(late_fill[:-2])
        self.assertEqual(after_fill, replay(late_fill[:-1]))
        self.assertEqual((after_fill["unresolved"], after_fill["position"]), (2, 3))
        self.assertIsNone(after_fill["open_orders"])
        duplicate = [["fill", "B", 1], ["cancelled", 2], ["stop"], ["cancel"]]
        self.assertEqual(replay(late_fill + duplicate), replay(late_fill))

    def test_full_fill_wins_race(self):
        state = replay(timeout[:3] + [["fill", "C", 3], ["timeout"]])
        self.assertEqual(state["order"], "filled")
        self.assertEqual(state["position"], 5)
        self.assertEqual(state["cancelled"], 0)
        self.assertEqual(state["open_orders"], 0)

    def test_restart_stays_paused(self):
        for journal in (confirmed, late_fill):
            for end in range(2, len(journal) + 1):
                saved = json.dumps(journal[:end])
                restored = restart(saved, end)
                self.assertTrue(restored["paused"])
                self.assertEqual(check_send(restored, "retry"), "blocked")
                self.assertEqual(restored["cancel_attempts"], int(end >= 3))
                self.assertEqual(
                    restored["filled"] + restored["cancelled"] + restored["unresolved"],
                    5,
                )

    def test_restart_requires_stop_and_complete_journal(self):
        for saved, count in (
            (None, 1),
            (json.dumps(timeout[:1]), 1),
            (json.dumps(timeout[:-1]), len(timeout)),
        ):
            with self.subTest(saved=saved), self.assertRaises(ValueError):
                restart(saved, count)

    def test_inconsistent_histories(self):
        for journal in (
            [["cancel"]],
            [["stop"], ["cancelled", 5]],
            timeout + [["fill", "A", 1]],
            timeout + [["fill", "B", 4]],
            timeout + [["fill", "B", 1], ["cancelled", 3]],
            confirmed + [["fill", "B", 1]],
            confirmed + [["cancelled", 1]],
            timeout + [["fill", "", 1]],
            timeout + [["fill", "B", True]],
            timeout + [["fill", "B", 0]],
        ):
            with self.subTest(journal=journal), self.assertRaises(ValueError):
                replay(journal)


if __name__ == "__main__":
    unittest.main()
