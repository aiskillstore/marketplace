"""Build the offline README demo from the three bundled CLI examples."""
import json
from pathlib import Path
import subprocess
import sys

ROOT = Path(__file__).resolve().parents[1]


def build():
    runs = []
    for action, name in (("rank", "topics"), ("check", "draft"), ("report", "metrics")):
        args = ["scripts/pilot.py", action, f"examples/{name}.json"]
        proc = subprocess.run([sys.executable, "-X", "utf8", *args], cwd=ROOT,
                              capture_output=True, encoding="utf-8")
        if proc.returncode not in ((0, 2) if action == "check" else (0,)):
            raise RuntimeError(proc.stderr or proc.stdout)
        runs.append(dict(cmd="python " + " ".join(args), code=proc.returncode,
                         result=json.loads(proc.stdout),
                         sample=json.loads((ROOT / args[-1]).read_text("utf-8-sig"))))
    template = (ROOT / "scripts/demo.html").read_text("utf-8")
    data = json.dumps(runs, ensure_ascii=False).replace("<", "\\u003c")
    return template.replace("__RUNS__", data)


if __name__ == "__main__":
    path = ROOT / "docs/demo.html"
    path.write_bytes(build().encode("utf-8"))
    print(path.as_uri())
