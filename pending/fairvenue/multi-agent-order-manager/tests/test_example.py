"""Offline checks for the bundled example."""

import runpy
import unittest
from pathlib import Path

mod = runpy.run_path(str(Path(__file__).resolve().parents[1] / "scripts/example.py"))

Ledger = mod["Ledger"]


class ReservationTests(unittest.TestCase):
    def test_race(self):
        for _ in range(10):
            book = Ledger(5)
            book.reserve("first", "C", 4)
            book.reconcile("first", 3)
            self.assertEqual(book.balance(), (3, 1, 1))
            self.assertEqual(sorted(mod["race"](book).values()), [0, 1])
            self.assertEqual(book.balance(), (3, 2, 0))

    def test_unknown_and_late_fill(self):
        book = Ledger(4)
        book.reserve("a", "A", 4)
        book.reconcile("a", 1)
        book.timeout("a")
        self.assertEqual(book.reserve("a", "A", 4)[1], 0)
        self.assertEqual(book.balance(), (1, 3, 0))
        book.reconcile("a", 2, terminal=True)
        book.reconcile("a", 2, terminal=True)
        self.assertEqual(book.balance(), (2, 0, 2))
        self.assertEqual(book.timeout("a").status, "closed")

    def test_denial_sticks(self):
        book = Ledger(1)
        book.reserve("a", "A", 1)
        self.assertEqual(book.reserve("b", "B", 1)[1], 0)
        book.reconcile("a", 0, terminal=True)
        self.assertEqual(book.reserve("b", "B", 1)[1], 0)
        self.assertEqual(book.reserve("c", "B", 1)[1], 1)

    def test_conflicts(self):
        book = Ledger(3)
        book.reserve("a", "A", 3)
        book.reconcile("a", 2)
        for args in [("a", "B", 3), ("a", "A", 2), ("b", "A", True), ("", "A", 1)]:
            with self.assertRaises(ValueError):
                book.reserve(*args)
        for n in (1, 4, True):
            with self.assertRaises(ValueError):
                book.reconcile("a", n)
        self.assertEqual(book.balance(), (2, 1, 0))

    def test_terminal(self):
        book = Ledger(3)
        book.reserve("a", "A", 3)
        book.reconcile("a", 2, terminal=True)
        with self.assertRaises(ValueError):
            book.reconcile("a", 3, terminal=True)
        self.assertEqual(book.balance(), (2, 0, 1))


if __name__ == "__main__":
    unittest.main()
