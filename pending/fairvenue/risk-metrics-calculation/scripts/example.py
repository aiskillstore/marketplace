"""Risk Metrics Calculation — reproducible example with synthetic data."""

from decimal import Decimal as D


def metrics(equity, k):
    if min(equity, default=0) <= 0 or not 1 <= k < len(equity):
        raise ValueError("Expected positive equity and a valid tail count")
    high = peak = trough = 0
    worst = D(0)
    returns = []
    for i, value in enumerate(equity[1:], 1):
        returns.append(D(value) / equity[i - 1] - 1)
        if value >= equity[high]:
            high = i
        drop = 1 - D(value) / equity[high]
        if drop > worst:
            worst, peak, trough = drop, high, i
    recovery = (
        next(
            (i for i in range(trough + 1, len(equity)) if equity[i] >= equity[peak]),
            None,
        )
        if worst
        else None
    )
    return worst, peak, trough, recovery, sum(sorted(returns)[:k]) / k


if __name__ == "__main__":
    print(
        "Drawdown, peak, trough, recovery, mean tail return",
        *metrics([100, 110, 88, 99, 111], 1),
    )
