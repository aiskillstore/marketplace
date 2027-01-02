---
name: ui-skills
description: Use when designing, building, polishing, repairing or reviewing a Pi Roam app, plugin, widget or interface. Start with native Pi and Elanor components. Check interaction, motion, phone layouts and return visits.
---

# UI skills

For Pi Roam work, aim for something that looks and behaves as though it shipped with Pi. Reuse its typography, semantic colours, spacing, icons, navigation and control states before introducing new ones. Give the main interaction its own character.

Design the moment someone came for. Make the useful object interactive, not merely a dashboard about it. Use the project's stack and its host's design language; tools and libraries are choices, not a visual direction.

## Start with the job

Recover the request, corrections and accepted examples. Before work, define an observable test: from this entry, with this example, this action produces this visible result and leaves this other thing alone. Inspect the existing route and its neighbours.

- **Review:** inspect without changing the product; report the screen or line, effect and proposed fix. Stop at findings.
- **Repair:** work within the existing interaction; test the affected path and neighbours. Do not redesign for a small defect.
- **Build or change the main interaction:** follow the full process below. Compare the obvious approach with a more imaginative one; choose what makes the job clearer, easier or more enjoyable, not novelty alone.

Decide reversible details yourself. Ask when the answer materially changes the job, risk or authority. If access, an entry point or a safe test host is missing, do the safe portion and say what remains unproved. A specification or preview is not integration.

Complete this thought: “I opened this to …; I can already see …; when I …, it …”. Put representative content and the first useful action on screen. If setup is the job, make the first choice visibly consequential. Design phone use for a thumb and a short glance, not a shrunken desktop.

## Pi Roam

For every Pi build, repair or review, read [Pi checks](references/pi-checks.md) relative to this skill’s folder. Start with Pi’s own docs (`pi:pi-roam`, then `pi:ui-extension-points`; for a plugin also `pi:writing-plugins`). Inspect the installed version, its extension point and the nearest built-in interaction. Choose the narrowest native contribution and use Pi and Elanor controls where they fit. A distinct recurring job may earn a Home tile; another step on the same record belongs in its existing app; a short choice may belong beside chat.

Demonstrate the actual interaction in its intended host, not a lookalike, unless a separate preview was requested. See `pi:testing` for `openPage` and the browser harness. Use an authorised disposable test environment, separate files and credentials, and fictional content. Do not experiment on a live installation. Check Home, app switching, chat and embedded views separately when relevant: the same label may lead somewhere different.

**Example:** In a fictional night-garden journal, a reader taps a moonflower entry to find the observation behind it. The entry opens the exact authorised passage in a native sheet; a quiet highlight connects the flower to the sentence while the words stay still. Back returns to the same entry, scroll position and unsent note. On a phone the sheet fills the screen and the action remains within thumb reach. If access is withdrawn, the passage and title disappear and a neutral unavailable message replaces them. This is an interaction to test, not a template for every app.

## Art direction and motion

Choose what the eye finds first and how the experience feels. Shape hierarchy through composition, type, space and contrast. Use illustration, expressive type, colour, geometry or restraint as the subject and host warrant. Keep the character of a distinctive working control. Look at the whole window, then edges, optical alignment, type rhythm, icons and state changes at actual size. Cover the logo: could this belong to anything? Improve the interaction before adding decoration.

Direct motion for cause, continuity, progress, anticipation or pleasure. Decide what moves, what stays anchored and where attention lands. Respond immediately; tune timing and easing to distance. Let a second input interrupt cleanly without losing focus or work. Stillness may be better. Honour reduced motion with equivalent static cues; avoid flashing and pause hidden loops. Profile expensive effects on a slower device or a labelled proxy.

## Prove the experience

Apply the full journey to builds, the affected path to repairs, and report gaps without changing the product for reviews.

- **Access and control:** check keyboard order, visible focus, screen-reader names and updates, named icon buttons, touch targets, contrast, paste, zoom and safe areas. Use accessible host primitives. Empty, waiting, success and recoverable error states must be clear. Confirm destructive actions. A preview never authorises sending, publishing, spending or changing access.
- **Entry and return:** open the exact delivered route in the intended host. Check desktop and phone, normal and larger text, and relevant themes. Return through the usual entry; verify the destination on screen and restore selection, scroll, focus and authorised draft. Test interruptions, conflicting edits, late responses and access loss.
- **Evidence and privacy:** show only selected, authorised material. Recheck reader, request, record, revision and passage before revealing evidence. Reject stale or mismatched responses; clear protected content on revocation. Never accept arbitrary reply-supplied destinations or code, auto-send, or replace an unsent draft.
- **Motion and timing:** replay the same task before and after in motion on desktop and phone with matched data and settings. Time first feedback and usable content separately, including a slow run. Inspect stalls, interruptions, focus, reduced motion and restored state. Stills cannot prove timing. With no baseline, time the new route without claiming improvement; label proxies and missing tests.
- **Independent first use:** for a changed first screen or interaction, show a reviewer who did not build it the opening and result, with safe fixtures and no narration. Can they identify the job, first action and actual change? A fresh agent is a labelled proxy. If unavailable, self-check and mark independent review outstanding.

For builds and repairs, fix material misses within the authorised scope and replay. For reviews, stop at findings. Report real versus simulated evidence and remaining gaps. Only the person can confirm delight.
