"""Trading Signal Analysis — reproducible example with synthetic data."""

from decimal import Decimal as D


def expected(wins, losses, gain, loss, cost):
    if min(wins, losses, gain, loss, cost) < 0 or not wins + losses or not gain + loss:
        raise ValueError("Invalid sample")
    p = D(wins) / D(wins + losses)
    return p * gain - (1 - p) * loss - cost, D(loss + cost) / D(gain + loss)


if __name__ == "__main__":
    net, rate = expected(60, 40, 8, 7, 3)
    print(f"Mean {net:.2f} bp | break-even {rate:.2%}")
