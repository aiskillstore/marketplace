---
name: launch-on-launchyay
description: Launches a founder's own product on LaunchYay, a launch platform where products go live together on Tuesdays and people vote for a week. Checks the product's site against the rules, writes the page with the founder, hands it in, takes the free place and puts the badge in the site's code. Use when somebody wants to launch their app, site or tool, asks how their LaunchYay launch is doing, or whether their badge is up.
license: MIT
compatibility: Needs the LaunchYay MCP server at https://launchyay.com/mcp and a LaunchYay account (sign-in by OAuth). Without the server, the same steps go by hand on https://launchyay.com/launch.
metadata:
  author: LaunchYay
  homepage: https://launchyay.com/assistants
---

# Launch a product on LaunchYay

[LaunchYay](https://launchyay.com/) is a launch platform for founders. This skill is made by LaunchYay itself. It covers the free way, which asks for the LaunchYay badge on the product's home page.

## Before you start

1. **Whose product is it?** Only launch what belongs to the person you work for. If you can't tell, ask.
2. **Is the server there?** Look for the tools `start_launch`, `update_launch`, `take_place`, `check_badge` and `get_my_launches`. If they are missing, the address to add is `https://launchyay.com/mcp`; the steps for each assistant stand on https://launchyay.com/assistants. The person signs in themselves.
3. **Does it fit?** Open the product's home page. The rules are at https://launchyay.com/rules. In short: a real product that people can use now. Not taken are a page with only a waiting list, casinos and betting, adult content, token sales, fake followers or reviews, and software that harms. Say so before you start, not after a no.

## Steps

1. **Start it.** Call `start_launch` with the website address. It makes a draft that nobody else sees.
2. **Write the page together.** Show the person every field that came back. Mend what is wrong or empty with words that are true on their own site: the name, one line on what it does, what it is, who it is for, what you can do with it. Leave out numbers and praise that the site doesn't show.
3. **Hand it in.** Call `update_launch`. It first shows what would change and gives a confirm. Show that to the person, and send the confirm only after their yes. If the answer is a no, tell them the reason as it was given, change the page together, and hand it in again.
4. **Take the place.** After the yes, call `take_place`. It shows the day and until when the badge has to be there. Ask again before you confirm.
5. **Put the badge up.** `get_my_launches` gives the exact code.
   - Do you work in the site's code: put the code in the home page, in the HTML that the server sends, where visitors see it. The foot of the page is fine. Leave the code exactly as it is: no `nofollow`, not hidden, not loaded later by a script. Show the change before you publish.
   - Otherwise: give the person the code, and say where it goes.
6. **Check it.** Once the site is published, call `check_badge`. If it doesn't count, it says what to change.

## Afterwards

- "How is my launch doing?": `get_my_launches` for that launch. Give the votes, comments, visits and place as they come back, without rounding up.
- The badge stays up after the week too: the link from the launch page to the product stays followed as long as it is there. Tell them before they take it away.

## What this skill never does

- It doesn't pay, vote, comment or ask others for votes.
- It doesn't take a page down. The person does that on the site.
- It doesn't promise visitors, votes or a place among the winners.
- Prices, the way without a badge and the length of the queue stand at https://launchyay.com/pricing: read them there, don't quote them from memory.
