"""Quantitative Research — reproducible example with synthetic data."""

from decimal import Decimal as D


def paired(gross_bp, extra_turnover, fee_bp):
    if not gross_bp or len(gross_bp) != len(extra_turnover) or fee_bp < 0:
        raise ValueError("Supply paired windows and a nonnegative rate")
    net = [g - t * fee_bp for g, t in zip(gross_bp, extra_turnover, strict=True)]
    total = sum(extra_turnover)
    return net, sum(net) / D(len(net)), sum(gross_bp) / D(total) if total > 0 else None


if __name__ == "__main__":
    net, mean, threshold = paired([12, 4, -3, 7], [2, 1, 1, 2], D(2))
    print("Net excess (bp)", *net)
    print(f"Mean {mean:.2f} bp | break-even {threshold:.2f} bp")
