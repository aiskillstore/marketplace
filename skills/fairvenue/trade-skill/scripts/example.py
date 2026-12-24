"""Trade Planner — reproducible example with synthetic data."""

from decimal import Decimal as D


def plan(entry, target, stop, fee_bp):
    if not (target > entry > stop > 0) or fee_bp < 0:
        raise ValueError("Expected a positive long setup and nonnegative fees")
    rate = fee_bp / D(10000)
    gain = target - entry - (entry + target) * rate
    loss = entry - stop + (entry + stop) * rate
    return gain, loss, loss / (gain + loss) if gain > 0 else None


if __name__ == "__main__":
    for stop in (D(98), D(97)):
        gain, loss, hit = plan(D(100), D(104), stop, D(10))
        print(f"Stop {stop} | net gain {gain} | loss {loss} | break-even {hit:.2%}")
