---
name: amazon-shopping
description: Navigate and automate the Amazon Shopping app on Android and iPhone. Use when the task involves searching Amazon, filtering results by price, browsing products, adding to cart, or checking out.
keywords: [amazon, shopping, buy, purchase, cart, add to cart, product, search amazon, price, price range, filters, deals, checkout, order]
platform: [android, ios]
app_package: com.amazon.mShop.android.shopping
bundle_id: com.amazon.Amazon
---

# Amazon Shopping App: Navigation & Automation

## App Launch
- Package: `com.amazon.mShop.android.shopping`
- Launch via verb: `open_app({ app: "com.amazon.mShop.android.shopping", activity: ".HomeActivity" })`
  (or omit `activity` to dispatch the LAUNCHER intent).
- Cold start takes 3-5s; wait before interacting.
- Tap the bottom-left Home tab to return to Home and refresh the page to the top.

## Search Flow
1. Tap the search bar at the top of the home screen (resource_id: `com.amazon.mShop.android.shopping:id/chrome_search_hint_view`) with `tap`.
2. Type your query with `type({ text: "<query>" })` (plain text, no encoding). Pass `clear: true` to wipe a stale query.
3. Press Enter via `key({ keyCode: 66 })`; do NOT tap a suggestion unless specifically required.
4. **Wait 2-3s** for search results to load. Results appear in a scrollable list.

## Search Results
- Product cards are vertically stacked. Each card contains title, price, rating, and Prime badge.
- Prices are often in a separate text view below the title.
- The same product may appear multiple times as different color variants (e.g., "soundcore P20i" in Black and Blue as separate listings). When looking for unique products, check the product title, not just position in the results list.
- The first 1-2 results are typically **Sponsored** (marked with a "Sponsored Ad" prefix). Sponsored products are real products and can be tapped into for full details and reviews. The "Customers say" summary availability varies on sponsored products.
- To scroll results: `swipe({ startX: 540, startY: 1800, endX: 540, endY: 600, durationMs: 300 })` (swipe up).

## Product Detail Page
- After tapping a product, the detail page loads in 1-2s.
- The **Add to Cart** button is usually below the fold. Scroll down to find it.
- Resource ID for Add to Cart: `com.amazon.mShop.android.shopping:id/add-to-cart-button`
- "Buy Now" is nearby and places the order in one step: use it when the user asks to buy now; otherwise add to cart.
- Product title, price, and rating are near the top of the page.

## Cart
- Cart icon is in the top-right corner of most screens.
- Resource ID: `com.amazon.mShop.android.shopping:id/chrome_action_bar_cart_count`
- Cart page shows item list with quantities and subtotal.

## "Customers Say" AI Summary
- Not all products have the AI-generated "Customers say" summary in their reviews. It typically appears on products with a large number of reviews (5,000+), but there is no hard threshold.
- When present, the summary text lives inside the `aw-udpv3-customer-reviews_feature_div` element in the review section.
- If a product lacks this summary after checking the review section, extract it as "N/A"; do not scroll endlessly looking for it.

## Navigating to Reviews
- Tapping the review count (e.g., "98,305 Reviews") on a product page scrolls DOWN on the same page; it does NOT open a new page.
- After viewing reviews, pressing Back returns to SEARCH RESULTS, not to the top of the product page. Plan accordingly.
- The review section uses tab buttons: Details | Explore | Reviews | Top. The "Customers say" summary appears under the Reviews tab content.

## Common Pitfalls
- **Popups**: Amazon often shows location, notification, or sign-in prompts. Dismiss with `back` or tap "Not now" or "Skip".
- **Loading spinners**: Wait at least 2s after any navigation before asserting state.
- **Bottom sheets**: "Choose your location" or delivery prompts may overlay content. Dismiss before interacting with underlying elements.
- **Sign-in walls**: Some actions (Add to Cart, Checkout) require sign-in. If a sign-in screen appears, the task may be blocked.

## Filters and price range
- When a filter chip under the search bar matches the task exactly (for example "Under $25" or a brand), tap it. It needs no slider.
- Otherwise tap Filters on the results page, beside the result count. A sheet opens with sections such as Prime & Delivery, Price & Deals, Customer Reviews and Brands. Scroll the sheet to reach a section.
- Price & Deals has a two-handle price slider with the low and high prices shown above or beside it, and deal options such as All Discounts and Today's Deals.
- Set the slider with `device_fill` and a range value such as "20 to 60". Don't drag the handles by hand.
- Read both prices back. A slider snaps to fixed steps, so a bound can land on a rounded step instead of the task's exact number. Treat a snapped bound as an approximate range: report the range it shows and do not claim an exact match.
- Tap the button at the bottom of the sheet ("Show N results") to apply. Check the results page now shows the price filter before reading any result.
- If the fill fails twice, close the sheet with its X, use the nearest price chip if one fits, and report the range you could apply.

## iPhone
- Open it with `device_openApp({app: "com.amazon.Amazon"})`.
- The search bar is at the top, and the bottom bar holds Home, You, Cart and the Menu. Tap the bottom-left Home tab to return to Home and refresh the page to the top. Search, results, filters and product pages follow the steps above.
- The resource ids and key codes above are Android only. On an iPhone, find each control by its label (Search Amazon, Add to Cart, Buy Now, Filters), and submit a search with `device_press({key: "Enter"})`.
- There is no Back key. `device_back({})` taps the back arrow at the top left of the screen.

## Timing Guidelines
- App cold start: 3-5s.
- Search results load: 2-3s.
- Product page load and Add to Cart confirmation: 1-2s.
- Page scroll settle: 500ms.
