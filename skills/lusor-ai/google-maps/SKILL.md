---
name: google-maps
description: Search places and read place details in the Google Maps app on Android and iPhone. Use when the task involves finding a place, business or address, reading its rating, review count, category or opening hours, browsing nearby categories, or looking up directions.
keywords: [google maps, maps, map, place, address, directions, rating, reviews, opening hours, nearby, restaurants, hotels, coffee, route]
platform: [android, ios]
app_package: com.google.android.apps.maps
bundle_id: com.google.Maps
---

# Google Maps

## Opening and moving around
- Open it with `device_openApp({app: "com.google.android.apps.maps"})` on Android or `device_openApp({app: "com.google.Maps"})` on iPhone.
- The bottom bar holds Explore, You and Contribute. Pick tabs by label, not position.
- On Explore the top row is the "Search here" box with voice search and Lens, and the account avatar, which reads "Sign in" when no one is signed in. The app works signed out.
- Under the search box sit category chips such as Restaurants, Hotels, Coffee and Shopping, and a "See nearby attractions" pill. The map buttons are Layers and a directions button.
- Maps may open on a place card left from an earlier session. Close that card before you start a new search.
- Clear search returns to Explore but doesn't focus "Search here". Tap "Search here" again before you type.

## Searching
1. Tap "Search here", type the place name, and press Enter.
2. A name with one clear match opens its place page directly, with no results list. A broader query shows a list of results over the map. Tap the result that matches the task.
3. Check that the title at the top of the place sheet is the place the task names before reading anything.
4. A category search may put a Sponsored card first. Skip it unless the task asks for the first result of any kind.

## Reading a place
- The place sheet shows the name, the rating with the review count in parentheses (for example 4.8 stars (304,429)), the category, and the open status with the next opening or closing time.
- The action buttons under it include Directions, Call and, for some places, Tickets or a Directory. Scroll the row sideways to reach the rest.
- The tabs under the buttons are Overview, Reviews and Photos, with extra tabs such as Tickets for some places. On iPhone the place opens in a half sheet. Swipe the sheet up to reach the tabs.
- Tap the open status line to expand the hours for every day. Report the hours as the screen shows them.

## Directions
- Tap Directions to choose a travel mode and read the routes, times and distances.
- Never tap Start to begin turn by turn navigation unless the task asks for it.
- Report the travel time, distance and route name for the mode the task asks for.

## Location and privacy
- A location services warning on the map means the phone's location is off. Don't turn it on unless the task needs the phone's own location. If it does, ask the person first.
- Don't report the phone's own location, home or work addresses, or the You tab's history unless the task asks for them.

## Interruptions
- A sign in prompt: close it or tap "Not now" unless the task needs the person's account. If it does, stop and ask the person.
- A notification or location prompt: tap Don't allow unless the task needs it.
- Never write a review, add a photo or edit a place from Contribute unless the task asks.

## Reference guides
- [references/filters-and-layers.md](references/filters-and-layers.md): the layers sheet, Explore chips, category filter chips and the full Filters sheet.
- [references/directions-and-routes.md](references/directions-and-routes.md): the place sheet, directions controls, travel modes and the computed route screen.

## Before reporting
Report the place name with each value you read: rating, review count, category, status and hours as the screen shows them.
