"""Trading Fee Calculator — reproducible example with synthetic data."""

from decimal import Decimal as D


def compare(entry, exit_price, units, role="maker", baseline_bp=10):
    if (
        min(entry, exit_price, units) <= 0
        or baseline_bp < 0
        or role not in ("maker", "taker")
    ):
        raise ValueError("Supply positive prices, size and one role for both fills")
    gross = (exit_price - entry) * units
    value = (entry + exit_price) * units
    fixed, share = (D("0.3"), D("0.02")) if role == "maker" else (D("1.2"), D("0.06"))
    fees = {
        "Benchmark": value * baseline_bp / D(10000),
        "Fair Fixed": value * fixed / D(10000),
        "Fair PnL": max(gross, 0) * share,
    }
    return {name: (fee, gross - fee) for name, fee in fees.items()}


if __name__ == "__main__":
    for exit_price in ("100.20", "99", "102"):
        for name, (fee, net) in compare(100, D(exit_price), 10).items():
            print(f"Exit {exit_price} | {name} | fee {fee} | net {net}")
