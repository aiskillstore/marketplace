# FairVenue SDK Check for AI agents

Compare Python and installed packages with the FairVenue TS2 SDK requirements.

[Skill instructions](SKILL.md) · [Python example](scripts/example.py) · [Tests](tests/test_example.py)

## Install

```sh
npx skills add FairVenue/fairvenue-sdk-check
```

## Ask your agent

> Use `$fairvenue-sdk-check`. Compare the Python interpreter that runs my TS2 bot with the SDK requirements. Show expected and installed versions. Leave my environment unchanged.

## Worked example

The sample uses Python 3.12.0 and four synthetic package records. Three match. The fourth shows `cffi` 2.0.0 next to the required 2.1.1.

For a local check, run `python3 scripts/example.py --local` using the bot’s interpreter. It reads installed package metadata for [FairVenue TS2 SDK 0.4.12](https://github.com/FairVenue/fairvenue-agent-kit/blob/1ca24be497f2924cfbf93a084705a3ce06db42d7/experimental/native-testnet/pyproject.toml). A match confirms versions only. The SDK runs separate import and startup checks.

## Run offline

Use Python 3.10 or later. This example runs offline with synthetic data and the Python standard library. It requires no API keys and submits no orders.

```sh
git clone https://github.com/FairVenue/fairvenue-sdk-check.git
cd fairvenue-sdk-check
python3 scripts/example.py
python3 -m unittest discover -s tests -v
```

[Browse all FairVenue trading skills](https://github.com/FairVenue/trading-skills) · [FairVenue Agent Kit](https://github.com/FairVenue/fairvenue-agent-kit) · [FairVenue](https://fairvenue.xyz/)
