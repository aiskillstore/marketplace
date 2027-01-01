# Expo — Pre-Release Verification Checklist

## 1. Configuration & Baseline Gates

- [ ] `Updates.checkForUpdateAsync()` runs only when `!__DEV__ && Updates.isEnabled` and never forces mid-flow reloads.
- [ ] Hardware permission screens branch explicitly on `permission.canAskAgain` with a fallback to `Linking.openSettings()`.
- [ ] Sensitive client tokens persist via `expo-secure-store` and external route params validate leading `/` path boundaries.

## 2. Runtime & Reliability Verification

- [ ] `npx expo-doctor` and `npx expo prebuild --clean` pass with zero conflicting native dependency versions.
- [ ] Scanning a QR label triggers exactly one `router.replace` navigation under `scanLocked` reentrancy protection.
- [ ] Denying camera permission twice transitions cleanly to the Settings recovery CTA without crashing.
