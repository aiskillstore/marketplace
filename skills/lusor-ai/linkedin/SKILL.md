---
name: linkedin
description: Open the LinkedIn app on Android and iPhone and handle its sign-in wall. Use when the task involves LinkedIn profiles, jobs, posts, messages or the feed, so the agent knows the app needs the person's account before it shows anything.
keywords: [linkedin, profile, jobs, job search, feed, post, connections, messaging, network, sign in]
platform: [android, ios]
app_package: com.linkedin.android
bundle_id: com.linkedin.LinkedIn
---

# LinkedIn

## Opening
- Open it with `device_openApp({app: "com.linkedin.android"})` on Android or `device_openApp({app: "com.linkedin.LinkedIn"})` on iPhone.
- Signed out, the app opens on a welcome screen with two sign-in buttons, an "or" divider, a join link, a promo carousel and the legal agreement line. It has no search field and no tabs.

## The sign-in wall
- There is no way to browse without signing in. The promo carousel's link is an advert, not a way in.
- Never sign in, join or type an email, phone number or password unless the task gives them and asks you to. Otherwise stop and ask the person to sign in on the phone.
- A verification code, security check or CAPTCHA is the person's to complete. Stop and ask them.

## When the person is signed in
- Read the tab labels at the bottom and the search field at the top from the screen before tapping.
- Report a person's name, headline and company, or a job's title, company and location, as the screen shows them.

## Do not act for the person
Connect, Follow, Message, Post, Like, Easy Apply and Apply act in the person's name. Tap them only when the task asks for that action on that person, post or job. Opening a profile can tell its owner who viewed it, so open only the profiles the task needs.

## Interruptions
- A notification or contacts prompt: tap Don't allow or Not now.
- A Premium offer: close it. Never start a trial or a subscription.
