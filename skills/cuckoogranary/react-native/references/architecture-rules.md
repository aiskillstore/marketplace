# React Native — Detailed Architecture Guide (TypeScript / React Native New Architecture (Fabric & Hermes), FlashList & Reanimated)

## 1. UI-Thread Worklets & Zero-Bridge Gesture Discipline

- Run scroll listeners, pan gestures, and layout springs on the UI thread with `useSharedValue`, `useAnimatedScrollHandler`, and `useAnimatedStyle` rather than calling `setState` per frame over the JS thread.
- Avoid inline anonymous objects or arrow callbacks inside recycled list items; hoist `StyleSheet.create` objects and memoize row components with `React.memo` and primitive props.
- Prefer `transform` (`translateY`, `scale`) and `opacity` inside animated styles so Fabric composites layers directly on the GPU without triggering Yoga layout passes.
- Pass `estimatedItemSize` and deterministic `getItemType` to `FlashList` so heterogeneous feed cells recycle native views cleanly instead of remounting subtrees.
- Defer non-urgent telemetry and analytics writes past active gestures using `InteractionManager.runAfterInteractions` to protect Hermes GC pauses during fling animations.

## 2. Safe-Area Edges, Keyboard Handling & Native Module Boundaries

- Use `react-native-safe-area-context` (`useSafeAreaInsets`) instead of legacy `SafeAreaView` so Android edge-to-edge system bars and iOS Dynamic Island insets align identically.
- Keep TurboModule Codegen interfaces flat with plain JSON-serializable primitives or `ArrayBuffer` payloads, validating native errors into typed discriminated unions before reaching UI components.
- Guard every native subscription (`AppState`, `Linking`, `Keyboard`) with symmetric teardown in `useEffect` cleanup callbacks to prevent ghost listeners across fast screen transitions.
- Verify Hermes bytecode compilation and source-map upload in release builds so production crash symbolication maps native frames back to exact TypeScript lines.
- Measure JS and UI frame budgets with the React Native DevTools Performance monitor on mid-tier physical Android hardware rather than high-end desktop simulators.
