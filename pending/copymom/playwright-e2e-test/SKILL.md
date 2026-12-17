---
name: playwright-e2e-test
description: "Tests one user journey in a real browser, with selectors that survive a redesign. Use for the two or three journeys that must never break."
---

# Write a Playwright end-to-end test

Ask for any of these that are missing before you start: journey, start url, runs.

Write a Playwright test for this journey: {{journey}}. Start from {{start_url}}. Find elements by role, label or visible text, never by CSS class. Wait for something the user can see, never for a fixed time. Create the data the test needs and clean it up, so it can run alone and in parallel. Run it {{runs}} times and show me the result.

Run a new test ten times in a row. A test that passes nine times is worse than none.
