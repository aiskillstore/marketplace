---
name: send-whatsapp-from-your-code
description: Send WhatsApp messages and one-time codes from a website, shop or app through the ArabyBot API, from Node.js, Python, PHP, n8n or plain HTTP. Use when a developer wants order notifications, invoice reminders, booking confirmations or phone verification (OTP) over WhatsApp, or asks how to add WhatsApp to their system. Covers keys, templates, the 24-hour window, safe retries, errors and webhooks.
---

# Send WhatsApp from your code

The messages leave from the business's own number on the official WhatsApp Business API. The developer needs an [ArabyBot](https://arabybot.com/?lang=en) account with a connected number and an API key. Documentation: https://arabybot.com/developers

## 1. Choose the right API

| Need | API | Key |
|---|---|---|
| Order, invoice or booking messages | Send API | `abk_…` from **Developer tools** |
| Verify a phone number | Verification codes (OTP) | `ab_otp_…` and a secret, from the OTP app |
| Read orders, change their status, update stock | Store API | `abst_…` from the store's settings |

Keep every key in an environment variable on the server. Never put one in a browser, a mobile app or a public repository. If one leaks, delete it in the dashboard and make a new one.

## 2. Pick the package

| Language | Official package |
|---|---|
| Node.js 18 or newer | [`@arabybot/sdk`](https://www.npmjs.com/package/@arabybot/sdk) on npm |
| Python 3.8 or newer | [`arabybot`](https://pypi.org/project/arabybot/) on PyPI |
| PHP | [`arabybot/arabybot-php`](https://packagist.org/packages/arabybot/arabybot-php) on Packagist |
| n8n | the community node [`n8n-nodes-arabybot`](https://www.npmjs.com/package/n8n-nodes-arabybot) |
| Anything else | HTTPS to `https://app.arabybot.com/api/v1` with `Authorization: Bearer abk_…` |

## 3. Send a template

Outside the 24 hours after the customer's last message, only an approved template can be sent.

```js
import ArabyBot from '@arabybot/sdk';

const arabybot = new ArabyBot({ sendKey: process.env.ARABYBOT_SEND_KEY });

const sent = await arabybot.whatsapp.sendTemplate({
  to: '966501234567',              // country code first, digits only
  template: 'order_shipped',
  language: 'ar',
  variables: ['Sara', '1042'],     // {{1}}, {{2}}
  reference: 'order-1042-shipped', // your own id for this message
});
```

Read the template's own text first (`arabybot.whatsapp.templates()`), so the number and the order of the variables match.

## 4. Never send twice

- Give every message a `reference` built from the event, such as `invoice-88-paid`, not from the time or a random number. The same reference returns the first message and sends nothing new.
- When an answer is lost, repeat the request with the **same** reference. Without one, do not repeat it: the first may have gone out.
- Send from a queue or a scheduled job, not inside the page that takes the order. A slow network must not hold up a checkout.

## 5. Verify a phone number

```js
const { request_id } = await arabybot.otp.send({ phone: '966501234567', lang: 'ar' });
await arabybot.otp.verify({ request_id, code: codeTheUserTyped }); // throws when it is wrong
```

- Keep `request_id` in the session on the server, not in the page.
- Trust the result of `verify` alone. A "verified" value sent by the browser proves nothing.
- Show the waiting time from `retryAfter` when the service asks you to wait, and limit requests per visitor on your side too.

## 6. Handle the errors that matter

| Code | What to do |
|---|---|
| `INVALID_KEY`, `NO_KEY` | Check the environment variable on the server |
| `NOT_IN_PLAN` | The account's plan does not include this API |
| `TEMPLATE_NOT_FOUND`, `TEMPLATE_NOT_APPROVED` | Check the name and the language, or wait for Meta's approval |
| `MONTHLY_LIMIT` | The plan's limit is used up. Stop, and tell the owner |
| 429 | Wait for `retryAfter`, then go on |
| `TIMEOUT`, `NETWORK` | Repeat with the same `reference` |

Log the message id, the reference and the status. Do not log the key, the code or the full text of the message.

## 7. Webhooks

Check the signature against the raw body before reading it (`verifyStoreWebhook`, `verifyOtpWebhook`), answer 200 quickly, and do the work afterwards. The same event can arrive twice, so remember the ones you handled.

## 8. Before going live

- [ ] A test to your own phone arrives, with every variable in its place.
- [ ] Running the same job twice sends one message.
- [ ] Customers agreed to be written to on WhatsApp, and a refusal is stored and respected.
- [ ] The key is in the server's environment, and not in the repository's history.
