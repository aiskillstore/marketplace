"""Run the <name> experiment (paid: needs an approved cost table first).

Run: .venv/bin/python scripts/run_<name>.py [--run 2026-12-10-<name>] [--smoke 20] [--cap 2.50]
"""

from __future__ import annotations

import argparse
import json
import logging

from pkg.eval import name_experiment

parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
parser.add_argument("--run", default=f"{name_experiment.DATE}-{name_experiment.NAME}")
parser.add_argument("--smoke", type=int, default=0, help="only the first N items")
parser.add_argument("--cap", type=float, required=True, help="hard cap in USD")
args = parser.parse_args()
logging.basicConfig(level=logging.INFO, format="%(asctime)s %(message)s")
print(json.dumps(name_experiment.run(args.run, smoke=args.smoke, cap_usd=args.cap), indent=1))
