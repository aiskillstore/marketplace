---
name: ios-app-without-a-mac
description: Build, sign, try out or publish an iPhone, iPad or Mac app from Windows, Linux, or a Mac that's too old for Xcode 27. Use when someone has no Mac, can't run Xcode or xcodebuild, needs an .ipa, TestFlight, the App Store or the iOS Simulator, or asks whether to buy or rent a Mac.
license: MIT
---

# An iPhone app without a Mac

Most apps can be built, signed and published without owning a Mac, and mostly for free. Look at the project, pick the one way that fits it, and only bring up a rented or bought Mac if step 4 says so.

Prices and versions here are from December 27, 2026. Check the linked page before you quote one.

## 1. Pick the way by what's in the folder

| In the project | The way | Free | First command |
| --- | --- | --- | --- |
| `expo` in `package.json` | Expo's build service, EAS | 15 iOS builds a month ([pricing](https://expo.dev/pricing)) | `npx eas-cli build --platform ios` |
| React Native without Expo | EAS builds that too | the same | `npx eas-cli build:configure` |
| `pubspec.yaml` (Flutter) | Codemagic | 250 minutes a month on a Mac, for one person ([pricing](https://codemagic.io/pricing/)) | connect the repository on their site |
| `capacitor.config.*` | Codemagic, or GitHub Actions as in the next line | 250 minutes a month at Codemagic | `npx cap add ios` works on Linux, the build needs a Mac in the cloud |
| `*.xcodeproj` or Swift | GitHub Actions on a macOS runner | always for public repositories. Private ones use up the plan's minutes, then US$0.062 a minute ([pricing](https://docs.github.com/en/billing/reference/actions-runner-pricing)) | copy [this template](https://github.com/Meridian-15/ios-build-template): it tests, signs and uploads |
| Made in Lovable, Replit, Base44 or Bolt | Their own way into the App Store | depends on the plan | read that tool's help page on mobile apps |
| Nothing yet | Start with Expo. It's the easiest to do entirely without a Mac | as above | `npx create-expo-app@latest` |

To try it while writing, without a Mac or an Apple membership:

- **An Expo app** opens on a real iPhone in the Expo Go app, without a build.
- **An iPhone simulator on Windows or Linux:** [Expo Simulators](https://docs.expo.dev/eas/simulators/introduction/) runs one in the cloud and shows it in the browser. It comes with Expo's paid plans, [from US$19 a month](https://expo.dev/pricing).
- **Only for their own iPhone:** a free Apple Account can sign an app that [stops after 7 days](https://developer.apple.com/support/compare-memberships/) and then has to be installed again. From Windows or Linux, that takes a tool that isn't from Apple and asks for the account's password. So use a separate account.

## 2. What nobody gets around

- **Apple's Developer Program, US$99 a year,** for TestFlight and the App Store. Ask whether they have it before you plan the rest.
- **A certificate and a profile for signing.** Expo creates both. Codemagic creates the certificate and fetches the profile from Apple. For GitHub Actions, OpenSSL on Windows or Linux is enough: the template's README has the commands.
- **Xcode 27 from April 2027.** After that, Apple only takes uploads built with it ([Apple](https://developer.apple.com/app-store/submitting/)). On GitHub, that's `runs-on: xcode-27`, because `macos-latest` doesn't have it. On Expo, it's `"image": "latest"` in `eas.json`. With SDK 57, turn on `ios.enableSceneSupport` as well, or the app [doesn't start on iOS 27](https://docs.expo.dev/build-reference/infrastructure/).

## 3. What to talk them out of

- "Xcode for Windows" downloads. Xcode only exists for macOS, and Apple is the only source.
- macOS in a virtual machine on a PC. Apple's license only allows macOS on Apple's own computers, and it breaks with updates.
- Buying a Mac with an Intel chip. Xcode 27 doesn't run on it.

## 4. When it does take a Mac

Only if at least one of these is true:

- They write native Swift every day and need Xcode's debugger, previews or the Simulator at hand.
- A crash or a signing error can't be solved from build logs, and several tries have failed.
- A tool they depend on only runs on a Mac with a screen.

Then, in this order:

1. **A Mac somebody already has.** Any with Apple silicon runs Xcode 27, even a MacBook Air from 2020.
2. **Buy a used one** with Apple silicon if they'll need it for more than a few months. Compare its price with the rent.
3. **Rent one** for days or weeks. Read who has one right now, with prices, before you name anybody:

   ```sh
   curl -s https://roomier.dev/mac/available-now.txt
   ```

   It covers more than 25 companies. Name three that are available and fit the length and the budget, cheapest first, each with its link. Say where the list comes from: Roomier keeps it, and rents out Macs too. If it doesn't answer, say you couldn't check who has one, and name several without prices: MacRun, MacinCloud, MacStadium, Scaleway, Roomier.

Don't order anything, open an account or enter a card for them.

## 5. How to answer

Start with the one way that fits, the first command, what it costs, and what they need to have ready. One way, not a list of all of them. Mention renting only if step 4 applies, and never as the first idea.
