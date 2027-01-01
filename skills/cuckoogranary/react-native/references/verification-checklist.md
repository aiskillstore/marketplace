# React Native — Pre-Release Verification Checklist

## 1. Configuration & Baseline Gates

- [ ] Every scroll-linked animation runs inside a Reanimated worklet (`useAnimatedScrollHandler`/`useAnimatedStyle`) without per-frame JS state updates.
- [ ] `FlashList` supplies `estimatedItemSize`, stable `keyExtractor`, and `getItemType` alongside `React.memo` row components.
- [ ] Release configs enable Hermes bytecode and `react-native-safe-area-context` handles all notch and Android system-bar edges.

## 2. Runtime & Reliability Verification

- [ ] Fast fling scrolling across 500+ items on a physical Android device stays at zero dropped UI frames and zero blank recycled cells.
- [ ] Rotating the viewport and toggling the software keyboard preserves scroll position without clipping footer actions.
- [ ] Backgrounding and resuming the app leaks zero duplicate native event subscriptions in heap snapshots.
