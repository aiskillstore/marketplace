"""Portfolio Rebalancing — reproducible example with synthetic data."""

from decimal import Decimal as D


def rebalance(a, b, target_a, band, fee_bp):
    if (
        min(a, b, band) < 0
        or a + b <= 0
        or not 0 <= target_a <= 1
        or not 0 <= fee_bp < 10000
    ):
        raise ValueError("Check balances, weights and fees")
    drift = D(a) / (a + b) - target_a
    if abs(drift) <= band:
        return D(0), D(0), D(0)
    if drift < 0:
        sold, bought, cost = rebalance(b, a, 1 - target_a, band, fee_bp)
        return bought, sold, cost
    rate = fee_bp / D(10000)
    sell = (a - target_a * (a + b)) * (1 + rate) / (1 + rate - 2 * target_a * rate)
    buy = sell * (1 - rate) / (1 + rate)
    return -sell, buy, sell - buy


if __name__ == "__main__":
    print("Change A, change B, costs", *rebalance(600, 400, D("0.5"), D("0.05"), 10))
