"""Preview or submit one single-node Slurm experiment from the project root."""

import argparse
import os
import re
import shlex
import subprocess
from datetime import date
from pathlib import Path


def label(value: str) -> str:
    """Accept simple Slurm resource names only."""
    if not re.fullmatch(r"[A-Za-z0-9][A-Za-z0-9_.-]*", value):
        raise argparse.ArgumentTypeError("expected a resource name")
    return value


def positive(value: str) -> int:
    """Reject unbounded or empty requests."""
    if not value.isdecimal() or int(value) < 1:
        raise argparse.ArgumentTypeError("expected a positive integer")
    return int(value)


def main() -> None:
    """Pass an explicit argument vector to srun inside a scheduled allocation."""
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("run", help="YYYY-MM-DD-short-name")
    parser.add_argument("--partition", required=True, type=label)
    parser.add_argument("--account", type=label)
    parser.add_argument("--qos", type=label)
    parser.add_argument("--gpu", type=label, help="site GRES type, omitted for any GPU")
    parser.add_argument("--count", type=positive, default=1)
    parser.add_argument("--cpus", type=positive, default=4)
    parser.add_argument("--memory-gb", type=positive, default=16)
    parser.add_argument("--minutes", type=positive, required=True)
    parser.add_argument("--submit", action="store_true")
    parser.add_argument("command", nargs="+")
    args = parser.parse_args()
    if not re.fullmatch(r"\d{4}-\d{2}-\d{2}-[a-z0-9]+(-[a-z0-9]+)*", args.run):
        parser.error("expected YYYY-MM-DD-short-name")
    try:
        date.fromisoformat(args.run[:10])
    except ValueError:
        parser.error("invalid calendar date")
    raw = Path("experiments") / args.run / "raw"
    gpu = f"{args.gpu}:" if args.gpu else ""
    options = [
        "sbatch", "--parsable", "--nodes=1", "--ntasks=1", "--no-requeue",
        f"--partition={args.partition}", f"--gres=gpu:{gpu}{args.count}",
        f"--cpus-per-task={args.cpus}", f"--mem={args.memory_gb}G",
        f"--time={args.minutes}", f"--job-name={args.run}",
        f"--output={raw}/%j.log",
    ]
    for name in ("account", "qos"):
        if value := getattr(args, name):
            options.append(f"--{name}={value}")
    script = (
        "#!/bin/bash\nset -eu\numask 077\n"
        ': "${SLURM_JOB_ID:?missing Slurm allocation}"\n'
        f'export RUN_DIR="{raw}/$SLURM_JOB_ID"\n'
        'mkdir "$RUN_DIR"\n'
        f"exec srun --ntasks=1 {shlex.join(args.command)}\n"
    )
    if not args.submit:
        print(shlex.join(options), "<<'SLURM_SCRIPT'")
        print(script, end="")
        print("SLURM_SCRIPT")
        return
    if os.environ.get("SLURM_JOB_ID"):
        parser.error("already in a job. Use the existing allocation or submit from login")
    if any(key.startswith("SBATCH_") for key in os.environ):
        parser.error("unset SBATCH_* overrides so the preview matches submission")
    try:
        raw.mkdir(parents=True, exist_ok=True)
        result = subprocess.run(options, input=script, text=True, stdout=subprocess.PIPE, check=True)
    except (OSError, subprocess.CalledProcessError) as exc:
        parser.exit(1, f"Submission failed. Check squeue before retrying. {exc}\n")
    print(result.stdout.strip())


if __name__ == "__main__":
    main()
