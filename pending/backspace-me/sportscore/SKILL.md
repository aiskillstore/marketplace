---
name: sportscore
description: Get live scores, fixtures, results, league tables, top scorers, knockout brackets, head-to-head records and player or team stats for football (soccer), basketball, cricket and tennis from SportScore's free API, with no API key. Use when someone asks for a score or result, when a team plays next, how a league table looks or who the top scorers are, or wants to add live sports data or a live-score widget to a website or app.
license: MIT
compatibility: Needs internet access to https://sportscore.com (plain HTTPS GET requests).
metadata:
  author: SportScore
  homepage: https://sportscore.com/developers/
  version: "1.1"
---

# SportScore live sports data

SportScore's public API returns JSON for football (soccer), basketball, cricket and tennis. It needs no API key and no account.

If SportScore MCP tools are connected (`get_matches`, `get_standings` and so on), use those instead. They read the same data.

## Make a request

Every endpoint is a `GET` under `https://sportscore.com/api/v1/`. Pass `sport` as `football`, `basketball`, `cricket` or `tennis`.

```bash
curl -s -A "sportscore-skill/1.0" "https://sportscore.com/api/v1/standings/?sport=football&slug=premier-league"
```

Set a User-Agent that names your app. Default names such as `python-requests` and `node` share one small allowance with every other script that uses them, so they are refused more often.

## Pick the endpoint

| Question | Path under `/api/v1/` |
|---|---|
| Matches in one league on one day | `fixtures/?sport=football&competition=premier-league&date=2026-12-26` |
| Yesterday's results | `fixtures/?sport=basketball&competition=nba&date=2026-12-24&status=finished` |
| What is on now for a sport | `matches/?sport=basketball&limit=20` |
| A team's recent and next matches, and squad | `team/?sport=football&slug=arsenal` |
| League table | `standings/?sport=basketball&slug=nba` |
| Top scorers or assists (football) | `topscorers/?sport=football&slug=premier-league&stat=goals&limit=10` |
| Player leaders (basketball) | `leaders/?sport=basketball&slug=nba&limit=5` |
| Team rankings (basketball) | `team-leaders/?sport=basketball&slug=nba&limit=5` |
| One match in detail | `match/?sport=football&id=jw2r09hkdv9orz8` |
| Head to head | `h2h/?sport=football&team1=arsenal&team2=chelsea` |
| Knockout bracket | `bracket/?sport=football&slug=uefa-champions-league` |
| Player profile | `player/?sport=basketball&slug=lebron-james` |
| Find a slug | `search/?sport=football&q=real%20madrid&limit=20` |

`fixtures/` covers one UTC day, today if you leave out `date`. It also accepts `team=<slug>`, `status=live`, `finished` or `upcoming`, and `limit` up to 200. It names the league with `competition=`; the other league endpoints use `slug=`.

A day in the user's time zone usually covers two UTC days. For 26 December in Bangkok (UTC+7), get the 25th and the 26th, then keep the matches that fall on the 26th there.

## Find the right slug

A slug is usually the name in lower case with hyphens: `manchester-city`, `los-angeles-lakers`, `jannik-sinner`, `la-liga`. Try that first.

Answers may use a longer form, such as `italian-serie-a` for `serie-a`. Both work, in the API and in the widgets.

If you get a 404 or the wrong team, call `search/` and take the entry whose `name` matches exactly. Results are in alphabetical order and include youth, women's and reserve teams, so the first one is often not the one you want.

## Read the answer

- **Times** are UTC. Convert them to the user's time zone and say which zone you used.
- **Status** is `live`, `finished` or `upcoming`. Read `status_text` too, because a cancelled match can still say `upcoming`.
- **Scores** are text. Cricket scores look like `191/8` (runs/wickets). Tennis scores are sets won.
- **Missing scores:** a finished match can have no score on record. It then shows `null`, `-`, or `0` and `0` in tennis. Say the score isn't available. Don't guess it or fill it in from memory.
- **Links:** `url` is a path. Put `https://sportscore.com` in front of it and give it to the user as the source.
- **Match id:** the last part of `url`, when it has one, as in `/football/match/crystal-palace-vs-arsenal/jw2r09hkdv9orz8/`. Use the id for match details. A match slug is shared by every meeting of the same two teams, so it can return the wrong one.
- **No id in `url`:** this is common in cricket and tennis. Use the slug, as in `match/?sport=cricket&slug=india-vs-sri-lanka`. It returns the live match, today's, or the latest one, so check the date.
- **Tables:** football uses `w`, `d`, `l`, `gd` and `pts`. The NBA table uses `w`, `l`, `win_pct` and `games_back`; its `pts` and goal columns are always 0.
- **Errors** are JSON with an `error` field. `No standings data` means there is no table for that competition.

## Limits and credit

- The limit is about 10,000 requests a day per IP address. Lists are cached for about a minute and tables for five, so asking more often gains nothing.
- The data is free with attribution. If you show it on a website or in an app, include this link where the data appears: `<a href="https://sportscore.com/">Powered by SportScore</a>`. Don't add `nofollow` to it. Full terms: https://sportscore.com/developers/terms/

## Add a live widget to a website

If a page only needs to show scores, an iframe is simpler than the API. It updates itself and already carries the credit link.

```html
<iframe src="https://sportscore.com/embed/standings/football/premier-league/" width="100%" height="600" style="border:0" loading="lazy" title="Premier League table"></iframe>
```

These paths work the same way. Swap in any sport and slug:

- `/embed/fixtures/football/team/real-madrid/`
- `/embed/fixtures/football/competition/premier-league/`
- `/embed/topscorers/football/premier-league/`
- `/embed/bracket/football/uefa-champions-league/`
- `/embed/tracker/football/live/` (follows the next live match)

More presets and a builder: https://sportscore.com/embed/
