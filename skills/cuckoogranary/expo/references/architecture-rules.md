# Expo — Detailed Architecture Guide (TypeScript / Expo SDK 52, Expo Router Typed Routes, SecureStore & EAS Updates)

## 1. Continuous Native Generation (CNG) & Runtime-Safe OTA Updates

- Treat `ios/` and `android/` as generated prebuild artifacts; encode every native entitlement, Info.plist usage description, and Gradle permission via `app.config.ts` and deterministic Expo config plugins.
- Pin `runtimeVersion: { policy: 'appVersion' }` (or `fingerprint`) so `expo-updates` never downloads a JS bundle against an incompatible native TurboModule binary.
- Guard manual `Updates.checkForUpdateAsync()` checks behind `!__DEV__ && Updates.isEnabled`, applying fetched bundles at safe route boundaries rather than mid-checkout.
- Separate `development`, `preview`, and `production` EAS channels with distinct bundle identifiers so internal QA installs sit side-by-side with App Store releases.
- Never bundle server secrets inside `EXPO_PUBLIC_*` environment variables; those values inline directly into the client Hermes bundle.

## 2. Typed Expo Router Flows & Recoverable Hardware Permissions

- Validate `useLocalSearchParams` values at screen entry with runtime type guards because external deep links can supply malformed strings or string arrays.
- Render explicit denied-state fallbacks with `Linking.openSettings()` when `useCameraPermissions()` returns `canAskAgain: false` so users are never trapped on a blank camera view.
- Store session tokens and cryptographic keys in `expo-secure-store` with `AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY` accessibility rather than unencrypted `AsyncStorage`.
- Debounce barcode scan callbacks with a `useRef` lock before calling `router.replace` so high-FPS camera frames do not push duplicate destination screens.
- Verify native module compatibility with `npx expo-doctor` and `npx expo install --check` before cutting an EAS production build.
