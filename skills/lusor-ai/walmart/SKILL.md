---
name: walmart
description: Search and compare products in the Walmart app on Android and iPhone. Use when the task involves finding a product, filtering or sorting results, or reading a product's price, rating, review count or delivery options.
keywords: [walmart, shop, product, search, price, rating, reviews, filters, sort, deals, delivery, pickup, cart]
platform: [android, ios]
app_package: com.walmart.android
bundle_id: com.walmart.electronics
---

# Walmart

## Opening and moving around
- Open it with `device_openApp({app: "com.walmart.android"})` on Android or `device_openApp({app: "com.walmart.electronics"})` on iPhone.
- The app works as a guest. A "Sign In" link at the top left and an empty cart mean no one is signed in.
- The bottom bar holds Shop, My Items, Sparky, Services and Account. Pick tabs by label, not position. Sparky is Walmart's chat assistant. Don't use it unless the task asks.

## Searching
1. Tap the search field on Shop, type the query and press Enter.
2. The results header gives the count: "1000+ Results" on Android, or Results for "query" with the count in parentheses on iPhone.
3. Under the header sit filter pills (Filters, Brand, Get it fast, All deals) and a row of shortcut chips such as Savings, Get it today and Under $50.

## Filters and sort
- Sorting is inside the Filters sheet, not a separate button. Sort by offers Best Match, Price: Low to High, Price: High to Low, Best Seller, Highly Rated and New Arrivals.
- The Filters sheet also lists Brand, Customer Rating, Availability, Deals and sections that depend on the product type. Scroll the sheet to reach a section.
- Apply with the results button at the bottom of the sheet. Read the results header and the selected pills back after applying.
- On iPhone the search results stay in the accessibility tree behind the open Filters sheet. Match controls inside the sheet.

## Reading a product
- A result card shows the title, price, rating with the review count, and delivery line. Results marked Sponsored come first. Skip them unless the task asks for the first result of any kind.
- On the product page the price is large, with "Price when purchased online" beside it. The rating row sits under the brand link: stars, the average in parentheses (for example (4.4)) and the review count as a link.
- Delivery, pickup and shipping options sit under the price. One may read "Out of stock" while another is available. Report the option the task asks about.

## iPhone gotcha
On iPhone a tap on a result card may add the item to the cart instead of opening it. Check the cart count after each tap. If an item was added by mistake, open the cart and remove that item. Confirm the cart is back to its earlier state, since it may already hold the person's items.

On the product page a sticky bar above the tab bar holds Buy now and Add to cart. It stays on screen while you scroll. Keep taps away from it unless the task asks you to buy.

## Do not buy unless explicitly asked
- When the task asks you to buy an item, buy it: tap Add to cart or Buy now, continue to checkout and complete the payment confirmation with Place order.
- Otherwise never tap Add to cart, Buy now, Continue to checkout or Place order.
- A purchase prompt the task did not ask for stops the run, and you ask the person.
- Unless the task asks, leave offers alone: a OnePay "As low as" offer with Check Offer, a Walmart+ trial or a protection plan checkbox.

## Interruptions
- A sign in prompt: close it unless the task needs the person's account. If it does, stop and ask the person.
- A location or notification prompt: tap Don't allow unless the task needs it.
- The header may show a shipping address. Don't report it.

## Reference guides
- [references/filters-and-sort.md](references/filters-and-sort.md): the fulfillment bar, filter pills and the two-column Filters sheet.
- [references/product-page.md](references/product-page.md): a safe tap on a result card, the product page sections and the bottom bar.

## Before reporting
Report the product title with its price, rating and review count as the screen shows them.
