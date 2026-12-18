---
name: uber-eats
description: Open the Uber Eats app on Android and iPhone and handle its sign-in wall. Use when the task involves Uber Eats restaurants, menus, groceries or food delivery, so the agent knows the app needs the person's account before it shows anything.
keywords: [uber eats, ubereats, food delivery, restaurant, menu, order, delivery, groceries, sign in]
platform: [android, ios]
app_package: com.ubercab.eats
bundle_id: com.ubercab.UberEats
---

# Uber Eats

## Opening
- Open it with `device_openApp({app: "com.ubercab.eats"})` on Android or `device_openApp({app: "com.ubercab.UberEats"})` on iPhone.
- A first-run screen reads "Get started with Uber Eats" with a Continue button. Continue leads to "Sign up or Log in with Uber".

## The sign-in wall
- Signed out, Uber Eats shows nothing else: no guest option, no close button, no restaurants, search or tabs.
- The sign-in screen has a phone number field with the country code, a passkey button, Continue, Continue with Google, Continue with Email and Find my account.
- Never type a phone number, email or password, and never pick an account, unless the task gives them and asks you to sign in. Otherwise stop and ask the person to sign in on the phone.
- A one-time code or other verification step is the person's to complete. Stop and ask them.

## When the person is signed in
- The home screen has the delivery address and a search field at the top and tabs at the bottom. Read each label from the screen before tapping it.
- Check the delivery address shown at the top matches the task before reading prices, fees or delivery times.
- Report a restaurant's name, rating, delivery fee and time as the screen shows them.

## Do not order unless explicitly asked
- When the task asks you to order items, order them: add them to the cart, check out and complete the payment confirmation with Place order.
- Otherwise never tap Add to cart, Checkout or Place order.
- An order prompt the task did not ask for stops the run, and you ask the person.
- Don't change the saved address or payment method.

## Interruptions
- A notification or location prompt: tap Don't allow or Not now unless the task needs the phone's location.
- A membership or promo offer: close it. Never start a trial or a subscription.
