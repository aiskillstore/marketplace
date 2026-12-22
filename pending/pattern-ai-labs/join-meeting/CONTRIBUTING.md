# Contributing

Thanks for helping to improve AgentCall!

## Before you open a pull request

- **One topic per pull request.** For bigger ideas, open an issue first.
- **Show how to recreate the problem:** what you ran, what happened, what you expected.
- **Say what you tested in a real call,** and what you didn't.
- Security problems: see [SECURITY.md](SECURITY.md), not a public issue.

## Tests

You need Python 3.10+ and Node.js 18+. The tests make no real calls; a fake server stands in.

```bash
pip install -r scripts/python/requirements.txt pytest
npm install --prefix scripts/node
node --test tests/*.mjs
python -m pytest tests/ -v
```

Without the `npm install`, the tests of the Node bridges are skipped.

## Rules

- Keep Python (`scripts/python/`) and Node (`scripts/node/`) the same: options, commands, events.
- `register`, `reserve`, `zoom` and `check_update` work without extra packages.
- Pages in `ui-templates/` load nothing from other websites.
- A bug fix comes with a test that fails without it.
