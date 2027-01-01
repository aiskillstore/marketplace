# What each provider takes over

Read at the source on **January 1, 2027**. Open the source again before the seller decides. "Not stated" means that we did not find it on the linked pages.

## Rule out first

| | Business can be in | Does not fit |
|---|---|---|
| **Stripe Managed Payments** | 37 places: US, Canada, UK, Switzerland, Norway, Liechtenstein, all EU countries, Australia, Hong Kong, Japan, Singapore. [List](https://docs.stripe.com/payments/managed-payments/eligibility) | Physical goods, services done by people, live events, sales through a marketplace, accounts controlled by a platform. Buyers in China and Kosovo |
| **Polar** | The countries on its [payout list](https://polar.sh/docs/merchant-of-record/supported-countries), individuals included where Stripe allows it | Physical goods and human services |
| **Paddle** | Everywhere except its [list of unsupported countries](https://www.paddle.com/help/start/intro-to-paddle/which-countries-are-supported-by-paddle) | Not stated on the migration pages. Ask about the product type |
| **Dodo Payments** | Decided by the country that issued the owner's **identity document**, not only by where the company is. [List](https://docs.dodopayments.com/miscellaneous/accepted-countries-and-territories) | Not stated on the migration pages. Ask about the product type |
| **Creem** | The countries on its [list](https://docs.creem.io/merchant-of-record/supported-countries) | Prices in a currency other than USD or EUR |

Expect each provider to review the business before it can sell. Apply before you build.

## What moves

| | Stripe Managed Payments | Polar | Paddle | Dodo Payments | Creem |
|---|---|---|---|---|---|
| **Card subscriptions** | Yes, most without a new card entry | Yes, after Lemon Squeezy copies the cards | Yes, if Paddle accepts the store for an assisted migration. Otherwise customers subscribe again | Yes, with their team. The card export takes about 2 weeks | Each customer enters the card once. Moving saved cards is in development |
| **PayPal subscriptions** | No. Customers buy again | **The pages disagree.** Lemon Squeezy: only subscriptions paid by card can go to another provider. Polar: the subscription moves, PayPal doesn't. Ask Polar before you plan. Without another copied card, the first renewal fails and Polar asks for new payment details | Customers subscribe again | No. Customers add a card | Customers pay by card |
| **PayPal for new sales** | No | No | Yes | "Temporarily unavailable" | No |
| **Cards issued in India** | Yes, but the customer may have to confirm the first renewal | The card moves, the approval for recurring charges doesn't | Renewals are declined. Customers subscribe again | Not moved. Customers subscribe again with another card | Each customer enters the card once |
| **Past-due subscriptions** | Only after the payment is settled | Not stated | No | The file accepts them. Ask what happens to the debt | Not among those its skill copies |
| **Cash App Pay and Link subscriptions** | Cash App Pay yes, Link not stated | Like PayPal, and the pages disagree in the same way | Customers subscribe again | No. Customers add a card | Each customer enters a card once |
| **Usage-based subscriptions** | No. Customers buy again | Not stated | No automatic path. Paddle doesn't bill usage afterwards | Not stated | New meters needed. Not every kind exists |
| **License keys** | No. Build or buy a license server | Yes, same keys. See the exceptions below | No. Build or buy a license server | Yes, same keys. Disabled and expired ones only with an extra option | Yes, same keys |
| **Activated devices** | Depends on the license server | Stay activated under the same ID | Depends on the license server | Customers activate again | **Creem's pages disagree.** Ask before you plan |
| **Files** | No | Yes | No | Not listed as something that moves | Yes, uploaded again by API |
| **Fee per sale** | 3.5% (1.5% through December 1, 2027 for stores that migrate), plus Stripe's payment fees | 5% + 50¢ on the free plan, less on paid plans. 1.5% more for cards from outside the US | 5% + 50¢ | Not checked | 3.9% + 40¢ |
| **Affiliates** | No | Not stated | No | Not stated | Each affiliate is invited again |

**Sources**

- Stripe: [overview](https://docs.lemonsqueezy.com/migration), [fees](https://docs.lemonsqueezy.com/migration/faq), [subscriptions that can't move](https://docs.lemonsqueezy.com/migration/guide/eligibility), [files and keys](https://docs.lemonsqueezy.com/migration/digital-fulfillment), [affiliates](https://docs.lemonsqueezy.com/migration/affiliates)
- Polar: [migration guide](https://polar.sh/docs/migrate-lemon-squeezy). Against it: [Lemon Squeezy on moving to another provider](https://docs.lemonsqueezy.com/migration), "Only subscriptions paid by card can be migrated to another provider"
- Paddle: [overview](https://developer.paddle.com/migrate/other-platforms/lemon-squeezy.md), [what maps to what](https://developer.paddle.com/migrate/other-platforms/lemon-squeezy/data-and-workflow-mapping.md), [PayPal](https://developer.paddle.com/concepts/payment-methods/paypal.md)
- Dodo Payments: [tool](https://docs.dodopayments.com/migrate-to-dodo), [subscriptions](https://docs.dodopayments.com/miscellaneous/subscription-migration), [payment methods](https://docs.dodopayments.com/features/payment-methods)
- Creem: [overview](https://docs.creem.io/getting-started/migrate/lemon-squeezy), [technical guide](https://docs.creem.io/getting-started/migrate/lemon-squeezy/technical-guide), [migration skill](https://creem.io/MIGRATE-LEMONSQUEEZY.md). On devices, the overview says that keys come "without their activations", and the skill says that they come with them

## Read the counts like this

- **Many activated devices:** Polar is the one whose guide says that they stay activated. With Stripe or Paddle, a license server has to take over the keys.
- **Keys without an activation limit:** on Polar their existing devices keep working, but it activates no new ones. Check those keys without a device ID.
- **Buyers with several keys for one product:** Polar moves one key per product for each customer. The others stay on Lemon Squeezy.
- **Past buyers with disabled or expired keys:** they get no key on Polar.
- **Many PayPal subscribers:** they have to act wherever the store goes. Paddle is the only one of the five whose pages we found offering PayPal for new sales today.
- **Mostly card subscriptions, no keys or files, business in one of the 37 places:** Stripe Managed Payments moves the most without customers acting.
- **Trials and 100% discounts without a card:** they can move to Stripe without a payment method. ([source](https://docs.lemonsqueezy.com/migration/guide/eligibility))
- **Setup fees or trials:** payment links copied to Stripe don't include them. Creem has no setup fees. Paddle needs a separate one-time price for a setup fee.
- **Discounts on running subscriptions:** Dodo Payments charges the full product price after the import. Create a product at the price the customer pays today.
- **No license server wanted, and no provider that imports keys fits:** compare the servers that can answer the app's checks before choosing Stripe or Paddle. Lemon Squeezy also publishes a prompt for a coding agent that builds one for Stripe. ([source](https://docs.lemonsqueezy.com/migration/digital-fulfillment))
