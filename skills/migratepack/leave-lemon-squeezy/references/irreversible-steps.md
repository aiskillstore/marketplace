# Steps that cannot be undone

Read at the source on **January 1, 2027**. The seller takes every step on this page, outside this skill. Copy the steps for the chosen provider into the plan, each with what must be true first. A yes from the seller does not hand the step to you.

"No way back found" means that the pages we read describe no way back. It does not prove that there is none.

## With every provider

| Step | Why there is no way back | Must be true first |
|---|---|---|
| **March 31, 2027 passes** | Payments stop. What is hosted on Lemon Squeezy can't be reached any more: files, links, license keys, the License API ([source](https://docs.lemonsqueezy.com/migration/digital-fulfillment)). Access to tax and financial records ends ([source](https://docs.lemonsqueezy.com/migration/faq)) | Keys and activations, files, orders, customers, subscriptions and tax documents are saved. Links are copied by hand from each variant, because the API doesn't return them |
| **Sending Lemon Squeezy's form** for a move to another provider (My account, Settings, Migration) | No way back found, and we don't know whether it can be sent twice | The provider has accepted the store. Creem asks to be written to **before** the form is sent ([source](https://docs.creem.io/getting-started/migrate/lemon-squeezy/technical-guide)) |
| **Cancelling a subscription on Lemon Squeezy** | It can be resumed only until `ends_at` ([source](https://docs.lemonsqueezy.com/api/subscriptions/update-subscription)) | **The order depends on the provider. Use its table below.** Too late charges customers twice, too early can lose them. When a subscription moves to Stripe or Polar, the move itself ends the old one. Nobody cancels that one by hand |
| **Writing to customers** | An email can't be taken back | The new checkout works with a real purchase. The seller has read the text and the list |
| **Deleting the store or the account** | No way back found | The exports were opened and checked. The last payout has arrived |

## Stripe Managed Payments

| Step | Why there is no way back | Must be true first |
|---|---|---|
| **Closing Lemon Squeezy to new orders**, which is part of starting the subscription migration | Lemon Squeezy blocks API requests that create new orders, for good ([source](https://docs.lemonsqueezy.com/migration/guide/subscriptions)). From then on the migration can't be restarted, for example with another Stripe account ([source](https://docs.lemonsqueezy.com/migration/guide/faqs)) | The right Stripe account is connected. Customers are copied. **All** new sales run through Stripe. The product mapping is prepared |
| **The same step starts a 14-day notice to customers** | Lemon Squeezy emails them. A customer who opts out is cancelled at the end of the paid period, unless they opt back in before the 14 days are over ([source](https://docs.lemonsqueezy.com/migration/guide/subscriptions)) | The seller has told customers first. Each batch has its own 14 days, so start the last one by mid-March |
| **Copy products** in the Toolkit, in the live account | It can be run only once ([source](https://docs.lemonsqueezy.com/migration/guide/go-live)) | Products are final on Lemon Squeezy. Payment links were not already copied from the sandbox, or there will be duplicates |
| **Cancelling subscriptions that can't move**, such as PayPal and usage-based ones | See the first table | The customer has bought the new subscription. Cancel the old one before it renews, so that nobody pays twice ([source](https://docs.lemonsqueezy.com/migration/guide/eligibility)) |

Lemon Squeezy's pages differ on the order: one puts the closing before the product mapping ([source](https://docs.lemonsqueezy.com/migration/guide/setup)), another after it ([source](https://docs.lemonsqueezy.com/migration/guide/faqs)). So treat the first click in the live subscription step as final.

A moved subscription can show `expired` in the `subscription_migrated` webhook. The customer has not left. Don't remove access. ([source](https://docs.lemonsqueezy.com/migration/digital-fulfillment))

## Polar

| Step | Why there is no way back | Must be true first |
|---|---|---|
| **Setting up benefits for past buyers** | Their keys move to Polar at this moment. From then on only Polar's answer counts for them, and devices activated later on Lemon Squeezy are not on Polar ([source](https://polar.sh/docs/migrate-lemon-squeezy)). No way back found | The seller has chosen which benefits come over. The app update that checks keys with Polar first is ready to ship. Buyers with several keys for one product are listed |
| **Switching billing** | "Switching can't be undone" ([source](https://polar.sh/docs/migrate-lemon-squeezy)) | The app update that checks keys with Polar first is out. Lemon Squeezy's cancellation email is off. Webhook handlers ignore customers who switched. New sales run on Polar. The cards are copied |

Subscriptions that renew within 24 hours are skipped and not tried again. Start the switch again for them after the renewal.

## Paddle

| Step | Why there is no way back | Must be true first |
|---|---|---|
| **Cancelling the old subscriptions** | See the first table. After the import or the new checkout, not before | The Paddle subscription is active. For renewals close to the import date, agree with Paddle how to avoid a double charge ([source](https://developer.paddle.com/migrate/other-platforms/lemon-squeezy/migration-checklist.md)) |

## Dodo Payments

| Step | Why there is no way back | Must be true first |
|---|---|---|
| **Importing into live mode** | No way back found | The same run in test mode was checked. Customers on a reduced price have a product at that price, because the import charges the full product price ([source](https://docs.dodopayments.com/miscellaneous/subscription-migration)) |
| **Cancelling the old subscriptions** | See the first table. Here it comes **before** Dodo's first charge, or customers pay twice: the import does not stop Lemon Squeezy ([source](https://docs.dodopayments.com/miscellaneous/subscription-migration)) | The date is agreed with their team. Each old subscription is set to end at its current period, on or before its `first_billing_date` at Dodo. Lemon Squeezy's cancellation email is off, and webhook handlers don't remove access |

For the seller: type API keys into the tool's prompt, not behind `--provider-api-key`. Command lines are kept in the shell history.

## Creem

| Step | Why there is no way back | Must be true first |
|---|---|---|
| **Importing license keys into a Creem test store** with Creem's migration skill | A license key belongs to one Creem store, test stores included. A test store made by the skill can be claimed for 7 days. If nobody claims it, its API key is deleted about a day later, but the store and its imported keys stay. A new test store then gets `license_key_taken` for each of those keys ([source](https://creem.io/MIGRATE-LEMONSQUEEZY.md), Steps 1 and 8). No way back found | The seller has decided for Creem, not only to try it. They know where the claim token is saved and the date it expires, and will claim the store before then. Whoever has the token can claim the store, customer list included |
| **Cancelling the old subscriptions** | See the first table. After the new subscription, not before | `subscription.active` has arrived from Creem for that customer ([source](https://docs.creem.io/getting-started/migrate/lemon-squeezy/technical-guide)) |

## If the app is installed on customers' devices

Copies that are already installed keep asking the address they were built with. Only Lemon Squeezy controls `api.lemonsqueezy.com`. Ship the update that asks the new place early, and count how many customers still run an old version before March 31, 2027.
