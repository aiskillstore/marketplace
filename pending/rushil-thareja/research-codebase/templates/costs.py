"""Cost meter with a hard cap, shared by every job that spends money."""

from __future__ import annotations

from dataclasses import dataclass


class BudgetExceededError(Exception):
    """A paid job reached its hard cap and was stopped."""


class OutOfCreditError(Exception):
    """The provider refused a call for lack of credit (HTTP 402); never retried."""


@dataclass
class CostMeter:
    """Running cost of one job; raises once the cap is reached."""

    cap_usd: float
    spent_usd: float = 0.0

    def add(self, usd: float) -> None:
        """Record spend and stop the job if the total reaches the cap."""
        self.spent_usd += usd
        if self.spent_usd >= self.cap_usd:
            raise BudgetExceededError(
                f"spent ${self.spent_usd:.2f}, cap ${self.cap_usd:.2f}; job stopped"
            )
