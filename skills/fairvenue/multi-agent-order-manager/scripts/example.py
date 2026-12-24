"""One process, one synthetic budget. All amounts are integer units."""

from concurrent.futures import ThreadPoolExecutor
from threading import Barrier, Lock
from typing import NamedTuple


class Entry(NamedTuple):
    agent: str
    size: int
    filled: int = 0
    status: str = "held"


class Balance(NamedTuple):
    filled: int
    reserved: int
    free: int


def units(n, minimum=0):
    if type(n) is not int or n < minimum:
        raise ValueError(f"Expected an integer of at least {minimum}")
    return n


class Ledger:
    def __init__(self, limit):
        self._limit = units(limit, 1)
        self._rows = {}
        self._lock = Lock()

    def _balance(self):
        filled = sum(r.filled for r in self._rows.values())
        held = sum(
            r.size - r.filled
            for r in self._rows.values()
            if r.status in {"held", "unknown"}
        )
        return Balance(filled, held, self._limit - filled - held)

    def balance(self):
        with self._lock:
            return self._balance()

    def reserve(self, key, agent, size):
        """Return the record and newly granted units."""
        units(size, 1)
        if any(not isinstance(s, str) or not s.strip() for s in (key, agent)):
            raise ValueError("Supply both intent and agent IDs")
        with self._lock:
            if key in self._rows:
                row = self._rows[key]
                if (agent, size) != (row.agent, row.size):
                    raise ValueError("Conflicting intent")
                return row, 0
            ok = size <= self._balance().free
            row = Entry(agent, size, status="held" if ok else "denied")
            self._rows[key] = row
            return row, size if ok else 0

    def timeout(self, key):
        with self._lock:
            row = self._rows[key]
            if row.status == "held":
                self._rows[key] = row._replace(status="unknown")
            return self._rows[key]

    def reconcile(self, key, cumulative, *, terminal=False):
        units(cumulative)
        if type(terminal) is not bool:
            raise ValueError("Supply explicit terminal confirmation")
        with self._lock:
            row = self._rows[key]
            if row.status == "denied" or not row.filled <= cumulative <= row.size:
                raise ValueError("Check grant and cumulative quantity")
            if row.status == "closed":
                if not terminal or cumulative != row.filled:
                    raise ValueError("Review terminal revision")
                return row
            status = "closed" if terminal else "held"
            self._rows[key] = row._replace(filled=cumulative, status=status)
            return self._rows[key]


def race(ledger):
    start = Barrier(2)

    def compete(agent):
        start.wait(timeout=5)
        return agent, ledger.reserve("intent-" + agent, agent, 1)[1]

    with ThreadPoolExecutor(max_workers=2) as pool:
        return dict(pool.map(compete, ("A", "B")))


if __name__ == "__main__":
    ledger = Ledger(5)
    ledger.reserve("first", "C", 4)
    ledger.reconcile("first", 3)
    print("before", ledger.balance())
    grants = race(ledger)
    (winner,) = [agent for agent, grant in grants.items() if grant]
    key = "intent-" + winner
    print("grants", grants, ledger.balance())
    ledger.timeout(key)
    print("retry", ledger.reserve(key, winner, 1), ledger.balance())
    ledger.reconcile(key, 0, terminal=True)
    print("after confirmed cancellation", ledger.balance())
