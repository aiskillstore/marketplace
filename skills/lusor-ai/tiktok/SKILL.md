---
name: tiktok
description: Browse and read the TikTok app on Android and iPhone. Use when the task involves the For You or Following feed, watching or reading videos, likes, comments, saves, shares, a creator's profile, a sound, or searching TikTok.
keywords: [tiktok, tik tok, for you, fyp, following, video, feed, like, comment, share, bookmark, creator, sound, search tiktok]
platform: [android, ios]
app_package: com.zhiliaoapp.musically
bundle_id: com.zhiliaoapp.musically
---

# TikTok

## Opening and moving around
- Open it with `device_openApp({app: "com.zhiliaoapp.musically"})`. The id is the same on Android and iPhone.
- The app opens on the For You feed. The feed tabs are at the top: Following and For You, with LIVE or Explore in some regions. The Search icon (magnifying glass) is at the top right.
- The bottom bar holds Home, Friends or Shop, the Create button (+), Inbox and Profile. Pick tabs by label, not position.
- Each video fills the screen. Swipe up on the video to show the next one, and swipe down to go back one.
- One tap on the video pauses it. A double tap likes it, so never double tap unless the task asks for a like.

## Reading a video
The feed is a full-screen video, and its text labels may be missing or out of date while it plays. When `watch_video` is available, call it to watch and read the currently playing video in one call; it stops automatically on the first loop and returns the creator, caption, audio transcript, visual scenes, on-screen text, and counts. Use `device_screenshot` when `watch_video` is unavailable or for static visual confirmation when needed.
- Bottom left, top to bottom: the white line directly above the caption on a TikTok feed is the creator's display name, not their `@handle` (the real `@handle` only appears when you open the creator's profile; never label a feed display name as `@handle`). Below it are the caption with hashtags, then the sound line with a music note. A line starting "Contains:", a play triangle or "original sound" is not the caption. Tap "more" to expand a cut caption.
- Never tap a long caption by its text. When the text selector does not match, the tap scrolls to look for it and swipes through many videos. Read the caption from `watch_video` or a static `device_screenshot` instead.
- The right rail, top to bottom: the creator's profile picture (a + under it follows them), the heart with the like count, the speech bubble with the comment count, the bookmark with the save count, the arrow with the share count, and the spinning sound disc at the bottom.
- "Add 1st" under the speech bubble means no comments. "Share" under the arrow means no share count is shown.
- Tap the speech bubble to open the comments sheet. Close it with its X or by swiping it down.
- Tap the sound disc to open that sound's page and the videos that use it.

## Search and profiles
- Tap the Search icon (magnifying glass) at the top right to open the search screen. The top input box often shows a trending suggestion placeholder, and "Search" to its right is the submit button. Target the search input box itself (to the left of "Search") by its snapshot `{ref}` from `device_snapshot`, fill it with your query, and press Enter; tapping "Search" first submits the placeholder. Results have tabs such as Top, Videos, Users, Sounds, LIVE and Hashtags. Open a video tile from search results or a profile grid by its snapshot `{ref}` from `device_snapshot`.
- Search and the Videos tab work signed out once you close the login sheet with its X.
- A profile shows the @handle, the Following, Followers and Likes counts, the Follow button and the video grid. Pinned videos come first and carry a "Pinned" label, so the first tile is not always the newest video.

## First launch on iPhone
The screens come in this order:
1. The system notification prompt: tap Don't Allow.
2. TikTok's own permissions screen with Allow: close it without allowing anything.
3. The Terms screen, "Welcome to TikTok", with "Agree and continue" at the bottom. This is the Terms gate in Interruptions below.
4. "Choose what you like", a grid of interests: tap Skip at the bottom left. Next stays disabled until an interest is picked.

The App Tracking Transparency prompt comes later, after the first tap on Profile. Tap "Ask App Not to Track".

## Interruptions
- Choose your interests: tap Skip. A "Swipe up" hint: swipe up once.
- Notification permission: tap Don't allow. A cookie banner: choose the option that declines optional cookies.
- Log in or sign up sheet: close it with its X. If the task needs an account, stop and ask the person. Create an account only when the task asks for one and gives its details. Then follow the sign-up guide below.
- Terms, Agree and continue, or a birthdate prompt: stop and ask the person. Never invent a birthdate.
- A video labeled Sponsored or Ad, a LIVE card, or a Shop card with a product: swipe past it unless the task is about it. Never open a product or buy anything the task did not ask for.

## Reference guides
- [references/sign-in-and-signup.md](references/sign-in-and-signup.md): creating an account on iPhone when the task asks for one, including the email code boxes, the birthday wheels and the phone number screen.

## Before reporting
Report each value with the video it came from: the creator's display name (or their `@handle` only when you opened the creator's profile and read it there; never label a feed display name as `@handle`), the start of the caption, and the count as the screen shows it (for example 12.4K).
