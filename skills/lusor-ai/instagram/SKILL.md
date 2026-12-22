---
name: instagram
description: Navigate and automate the Instagram app on Android and iPhone. Use when the task involves browsing profiles, liking posts, following accounts, searching users, or viewing stories and reels.
keywords: [instagram, insta, follow, like, post, story, reel, reels, profile, feed, explore, comment, dm, message, search instagram]
platform: [android, ios]
app_package: com.instagram.android
bundle_id: com.burbn.instagram
---

# Instagram App: Navigation & Automation

## App Launch
- Package: `com.instagram.android`
- Launch via verb: `open_app({ app: "com.instagram.android", activity: ".activity.MainTabActivity" })`
  (or omit `activity` to dispatch the LAUNCHER intent).
- Cold start takes 3-5s; wait before interacting.
- The app opens to the Home feed by default.

## Bottom Navigation Tabs
Five tabs at the bottom of the screen, left to right:
- Home: the feed with posts, stories and reels.
- Search & Explore: search users, tags and places, and the explore grid.
- Create (+), in the center: a new post, reel or story.
- Reels: the short video feed.
- Profile: your profile page.

Newer versions reorder these tabs and may put Messages in the bar. Pick a tab by its label (Home, Search, Reels, Profile), not its position.

## Search Flow
1. Tap the **Search & Explore** tab (magnifying glass icon).
2. Tap the search bar at the top.
3. Type the username or hashtag with `type({ text: "<query>" })`. Pass `clear: true` to wipe a stale query.
4. Press Enter via `key({ keyCode: 66 })` to submit.
5. Results appear in tabs: Top, Accounts, Audio, Tags, Places.
6. Tap the desired account or tag from results.

## Profile Page
- **Follower/Following counts** are tappable; they open the followers/following list.
- **Posts grid** shows below the bio. Tap a post thumbnail to open it.
- **Follow/Unfollow button** appears below the bio for other users' profiles.
- The profile header shows: username, profile pic, post count, followers count, following count, bio.

### Profile Grid Content Filtering
- Grid is ordered most-recent-first (top-left = latest).
- Accessibility labels identify type: `"Reel by..."`, `"Photo by..."`, `"N photos by..."` (carousel).
- If the task restricts to photos, filter the label before tapping; otherwise any type works.
- Like button behaves identically across all content types.

## Followers/Following List
- Accessed by tapping the follower or following count on a profile.
- Scrollable list of users with Follow/Following buttons.
- Each entry shows: profile pic, username, display name, Follow/Following button.
- For data tasks such as "tell me the first 5 followers", record each observed user's `username` and `display_name` in `progress.list` as you scroll, verify the collected entries against the task, and return the normalized rows in `done()`.
- To scroll the list: `swipe({ startX: 540, startY: 1800, endX: 540, endY: 600, durationMs: 300 })`.

## Login Flow (credentials via `type_secret`)
When the task requires signing in, use the credential vault. Never type credential
values with `device_fill` and never ask the human to paste one (see the agent guidelines, Credentials). The available secret ids are listed in the CREDENTIALS section of your
system prompt (e.g. `instagram.username`, `instagram.password`). If no CREDENTIALS
section exists, the session has no vault: do not attempt login; call `request_human()`.

1. Launch the app: `device_openApp({ app: "com.instagram.android" })`. If the "Join Instagram" welcome screen appears, tap "I already have a profile" to open the login form (username/email/mobile number and password fields with a "Log in" button); if you land on the Home feed you are already logged in.
2. Observe the screen with `device_snapshot`: each login form field carries a snapshot `ref` (e.g. `e4`).
3. Focus the username field with `device_tap({ selector: { ref: "<username-field-ref>" } })`, then type the username by id:
   `type_secret({ secret_id: "instagram.username", clear: true })`
4. Focus the password field with `device_tap({ selector: { ref: "<password-field-ref>" } })`, then type the password by id:
   `type_secret({ secret_id: "instagram.password", clear: true })`
5. Tap the **Log in** button.
6. Expect post-login interstitials ("Save your login info?", "Turn on notifications"):
   dismiss with "Not now" or `device_back({})` per Common Pitfalls below.

Notes:
- You never see the credential values; `type_secret` resolves them outside your context
  and returns only `{ ok, secret_id }` when typing into the focused field. Refer to credentials by id everywhere
  (progress cells, `done()` rows included).
- An unknown `secret_id` returns an error listing the available ids; retry with one
  of those instead of falling back to `device_fill` with a guessed value.
- 2FA prompts are out of scope for the vault flow: call `request_human()` if one appears.

## Feed & Posts
- Posts show: username, image/video, like button (heart), comment button, share button, save button.
- **Like button**: heart icon below the post image. Tap to like/unlike.
- **Double-tap** on the post image also likes it (but use the heart button for reliability; double-tap timing is tricky via ADB).
- Like count and caption appear below the action buttons.
- Comments link shows "View all N comments"; tap to open comments.

### Accessing Likers List on a Post
**Critical**: The "Liked by [username] and others" TEXT is NOT the element that opens the full list.

- Tapping the text navigates to that single user's profile (dead end).
- Tapping the **"User avatars"** ViewGroup (small profile circles positioned LEFT of the "Liked by" text) opens the full likers bottom sheet.
- Target element pattern: `<ViewGroup /> "User avatars"` immediately preceding the `TextView "Liked by..."`.
- The bottom sheet (`layout_container_bottom_sheet`, title "Likes") contains the scrollable list with `row_user_imageview` entries.

## Reels
- Open the Reels tab in the bottom bar. Each reel fills the screen and starts playing.
- Swipe up on the reel to show the next one, and swipe down to go back one. A double tap likes the reel, so never double tap unless the task asks for a like.
- Bottom left: the profile avatar and username with a Follow button beside it, the caption underneath ("more" expands it), then the audio credit. The audio credit and the Follow button are not part of the caption.
- The right rail, top to bottom: the heart with the like count, the speech bubble with the comment count, the paper plane for sharing, and the three-dot menu. Neither the paper plane nor the menu is a comment count.
- "Add the first comment" in the comments sheet means the reel has no comments.
- The labels on a playing reel may be missing or out of date. Read the username, caption and counts from a screenshot of the current reel.
- A reel marked Sponsored or "Paid partnership" is an ad or a paid post. Swipe past it unless the task is about it.

## Stories
- Story circles appear at the top of the Home feed.
- Tapping a story circle opens the story viewer.
- In story viewer: tap right half to advance, left half to go back, swipe right to skip to next user's story.
- Stories auto-advance after a few seconds.

## Accessibility Notes
- Instagram on Android has **some unlabeled buttons**. The Like/Unlike button in the Activity feed (notifications) is often unlabeled.
- Posts and reels in the feed may not be easily distinguishable by touch; the accessibility tree groups them.
- The heart (like) icon typically has content description "Like" or "Unlike" depending on state.
- Follow/Unfollow buttons have clear text labels.

## iPhone
- Open it with `device_openApp({app: "com.burbn.instagram"})`. The tabs, Search, profiles and Reels work as described above.
- There is no Back key. `device_back({})` taps the back arrow at the top left of the screen.
- The labels in this skill are the ones the screen shows. Android resource ids such as `row_feed_button_like` don't exist on iPhone: find the control by its label (Like, Comment, Share, Follow).

## Common Pitfalls
- **Popups**: Instagram may show notification permission prompts, "Turn on Notifications" modals, or "Add to Home Screen" prompts. Dismiss with `back` or tap "Not Now" or "Skip".
- **Login walls**: Some actions require being logged in. If a login screen appears, the task may be blocked: use `request_human()`.
- **Rate limiting**: Rapid likes, follows, or comments may trigger Instagram's anti-automation detection. Pace actions with natural delays.
- **Reels auto-play**: Navigating to the Reels tab starts video playback. The accessibility tree may change rapidly. Navigate away if reels are not the target.
- **Keyboard covering elements**: After typing in search, the keyboard may cover results. Dismiss keyboard with `key({key:"back"})` if needed, or scroll.
- **Private profiles**: Detect via `row_profile_header_empty_profile_notice_title` = "This account is private". Posts are inaccessible without following, so engagement tasks will fail. Skip and move to the next candidate; track skipped users in memory to avoid retrying.

## Engagement Tasks (Liking Posts)
- Navigate to a user's profile via search.
- Scroll their post grid and tap a post thumbnail to open it.
- Tap the heart icon (Like button) to like the post.
- Use `key({key:"back"})` to return to the profile grid.
- Track progress in memory: which users were visited, how many posts liked per user.

### Like Confirmation Signal
- Like button is `<Button id="row_feed_button_like" />`.
- Content description toggles from `"Like"` to `"Unlike"` after a successful tap.
- Re-query UI state after tapping to confirm the state change registered.

### Navigation depth: likers list, like, return
When liking posts sourced from a post's likers list, it takes **2 back presses** to return to the likers bottom sheet:
1. Post view back to the user's profile
2. Profile back to the likers bottom sheet (still open on the original post)

## Timing Guidelines
- App cold start: 3-5s.
- Search results, profile page or story load: 1-2s.
- Post open: 1s.
- Page scroll settle: 500ms.
