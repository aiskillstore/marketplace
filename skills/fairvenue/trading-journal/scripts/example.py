"""Trading Journal — reproducible example with synthetic data."""

from decimal import Decimal as D


def summarize(rows):
    groups = {}
    seen = set()
    for trade_id, tag, gross, cost, risk in rows:
        if not trade_id or trade_id in seen or risk <= 0:
            raise ValueError("Check trade identifiers and planned risk")
        seen.add(trade_id)
        count, g, c, r = groups.get(tag, (0, D(0), D(0), D(0)))
        groups[tag] = (count + 1, g + gross, c + cost, r + risk)
    return {
        tag: (n, g, c, g - c, (g - c) / n, (g - c) / r)
        for tag, (n, g, c, r) in groups.items()
    }


if __name__ == "__main__":
    rows = [
        ("A", "pullback", 4, D("0.30"), 2),
        ("B", "pullback", -1, D("0.30"), 2),
        ("C", "breakout", 1, D("1.20"), 2),
    ]
    report = summarize(rows)
    for tag, stats in report.items():
        print(tag, "| count, gross, costs, net, mean, net/risk", *stats)
    net = sum(v[3] for v in report.values())
    print(f"Net {net} | net/risk {net / sum(row[-1] for row in rows):.3f}")
