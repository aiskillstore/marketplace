"""Backtesting Trading Strategies — reproducible example with synthetic data."""

from decimal import Decimal as D


def replay(opens, signals, fee_bp):
    if (
        len(opens) < 2
        or len(signals) != len(opens) - 1
        or min(opens) <= 0
        or fee_bp < 0
    ):
        raise ValueError("Expected one more open than actionable close signals")
    units = D(0)
    cash = D(0)
    turnover = D(0)
    for price, target in zip(opens[1:], signals, strict=True):
        change = target - units
        cash -= change * price
        turnover += abs(change) * price
        units = target
    gross = cash + units * opens[-1]
    return gross, turnover, gross - turnover * fee_bp / D(10000)


if __name__ == "__main__":
    for fee in (D(10), D(20)):
        print(
            f"Rate {fee} bp | gross, traded value, net",
            *replay([100, 101, 103, 102], [1, 1, 0], fee),
        )
