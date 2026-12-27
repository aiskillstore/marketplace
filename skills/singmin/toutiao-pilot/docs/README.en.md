<p align="center"><img src="https://raw.githubusercontent.com/Singmin/toutiao-pilot/main/docs/cover.png?raw=1" width="100%" alt="Toutiao Pilot"></p>

<h1 align="center">Toutiao Pilot</h1>

An agent skill for Chinese creator workflows on Toutiao. Discover topics, collect primary evidence, draft an article, review promotional claims in context, and reconcile uncertain submissions before trying again.

![Offline workflow recorded with bundled sample data](walkthrough.gif)

Open the downloaded [offline demo](demo.html) in your browser or run `python scripts/demo.py` to regenerate it.

Start with [SKILL.md](../SKILL.md) or the [single-file Chinese playbook](../MUSE.md). The host provides web access, scheduling and authorized browser actions. The Python utilities run offline and never post to an account. Muse import and live publishing have not been verified.

Run from the repository root with Python 3.10 or newer.

~~~sh
python scripts/feeds.py examples/demo.rss examples/demo.atom
python scripts/pilot.py report examples/metrics.json
python -m unittest discover -s tests -v
~~~

The intentionally incomplete sample in examples/draft.json yields HOLD and exit code 2 when passed to the check command. See [sources and third-party licenses](../SOURCES.md).
