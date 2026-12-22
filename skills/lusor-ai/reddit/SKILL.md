---
name: reddit
description: Open and read the Reddit app on Android and iPhone. Use when the task involves Reddit posts, communities (subreddits), comments, votes or searching Reddit, and to recognize the sign-in wall Reddit shows when no one is signed in.
keywords: [reddit, subreddit, community, post, comment, upvote, downvote, karma, search reddit, r/]
platform: [android, ios]
app_package: com.reddit.frontpage
bundle_id: com.reddit.Reddit
---

# Reddit

## Opening
- Open it with `device_openApp({app: "com.reddit.frontpage"})` on Android or `device_openApp({app: "com.reddit.Reddit"})` on iPhone.

## Signed out, there is no way in
When no one is signed in, Reddit opens on a full screen welcome page headed "The most real place on the internet" with only two buttons: "Get Started" and "I already have an account". There is no guest, skip or browse option, and Back on Android leaves the app.
- "Get Started" opens a sheet titled "Get Started" with Continue with Google, Continue with phone number and Continue with email. The iPhone sheet adds Continue with Apple and an "I agree to get emails about cool stuff on Reddit" toggle.
- "I already have an account" opens the same sheet titled "Log in". On iPhone the email option reads "Use email or username".
- Cancel at the bottom of either sheet returns to the welcome page.
- If the task needs Reddit content and you see this page, stop and ask the person to sign in. Never pick a sign-in option, type an email, phone number or password, or create an account yourself. Leave the email toggle as it is.

## Signed in
- The feed opens on Home. The bottom bar holds the main sections, and Search is at the top. Pick them by label, not position.
- To find posts, open Search, type the query and press Enter. Results split into tabs such as Posts, Communities, Comments and People.
- A post card shows the community (r/name), the author, the title, the vote count between the up and down arrows, and the comment count. Tap the title to open the post and its comments.
- Comments are threaded. Tap a collapsed thread or "more replies" to expand it. The sort control above the comments changes the order.

## Do not act for the person
- Never vote, comment, post, join a community, send a chat message or award a post unless the task asks.
- A post marked NSFW or a content warning: stop and ask the person before opening it.

## Interruptions
- A notification prompt: tap Don't allow.
- An app or account prompt over the feed: close it with its X or "Not now".

## Before reporting
Report each value with the post title and community it came from, and the counts as the screen shows them (for example 1.2k).
