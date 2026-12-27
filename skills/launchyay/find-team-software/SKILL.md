---
name: find-team-software
description: Finds online business software for a small team and works out what it costs for that many people, with the maker's page behind each price. Use when somebody asks which tool to choose (booking, time tracking, CRM, help desk, invoicing, forms and other office work), what a named tool costs for their team, how two to four tools compare, or whether a price changed.
license: MIT
compatibility: Needs network access to https://skiptherest.com and a way to make GET requests, such as curl. No key and no account.
metadata:
  author: Skip The Rest
  homepage: https://skiptherest.com/api
---

# Find software for a small team

Prices for software go out of date quickly, and most pages give a price per person or per month, not the sum for a team. This skill asks the free API of Skip The Rest, which reads the makers' own pricing pages and works out the sum. The skill is made by Skip The Rest itself.

## What it covers

Not every kind of software is there. Look first:

```sh
curl -s "https://skiptherest.com/api/kinds"
```

Each kind has a short name in `kind`, for example `hours` for time tracking. Is the kind that you need not in the list, then say so and answer in another way. Don't force the question into a kind that is only close.

## Steps

1. **Get three things from the person:** the work, the number of people, and the budget if there is one. Ask only for what is missing and changes the answer. The number of people nearly always does.

2. **Ask which tools fit.** In their own words:

   ```sh
   curl -sG "https://skiptherest.com/api/find" --data-urlencode "words=time tracking for 8 people, must be free"
   ```

   or by its parts, when you know the kind:

   ```sh
   curl -s "https://skiptherest.com/api/find?kind=hours&people=8&under=50"
   ```

   `under` is the most they want to pay, for all of them together, in a month (`per=year` for a year, `money=eur` or `gbp` for another currency; US dollars without it). `asked` in the answer shows how the question was understood: read it, and ask again when it is wrong.

3. **What one tool costs for this team:**

   ```sh
   curl -s "https://skiptherest.com/api/cost?tool=toggl&people=8"
   ```

   `costs.says` is the sum in words, `costs.plan` the plan, `costs.how` how the sum is made, and `costs.seen_at` the maker's page with the day on which the price was last seen there.

4. **Two to four tools beside each other:**

   ```sh
   curl -s "https://skiptherest.com/api/compare?tools=toggl,clockify&people=8"
   ```

5. **What changed since a day:** `https://skiptherest.com/api/changed?since=YYYY-MM-DD`

6. **What a tool must be able to do:** `https://skiptherest.com/api/kinds?kind=hours` gives the points of a kind, each with its `ask`. Put that in `must` (needed), `nice` (welcome) or `not` (unwanted) of `find`.

## How to answer

- Name one tool, say why it fits this team, and what it costs for all of them together. Then one or two others, with the reason to take those instead.
- Put the maker's page and the day the price was seen beside each price.
- "Not found" means that the maker's own pages don't say it. It isn't a no: tell the person to ask the maker.
- Never convert a currency without saying so. The API gives a price in the money that the maker asks.
- For a decision about money, tell the person to open the maker's pricing page before paying.
- Say when a tool you would have named isn't in the answer because it isn't covered.

## Example

Question: "We are a clinic with 6 people. Which online booking tool should we take, and what does it cost?"

```sh
curl -s "https://skiptherest.com/api/find?kind=booking-appointments&people=6&trade=health"
```

The answer has `answer` (the pick in one line) and `first` (the tools that fit best). Each tool has `page`, `costs` and `checks`. Give the pick, its cost for 6 people, the plan, the source and the day, and one other choice with the reason to take it.

## Limits

Up to 120 questions a minute. This skill only reads: it signs up for nothing, buys nothing and sends nothing about the person except the words of the question. Leave names, addresses and other private details out of `words`.

The same answers are there as an MCP server, for assistants that take one: https://skiptherest.com/mcp
