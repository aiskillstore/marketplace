---
name: react-native
description: "Production React Native engineering for Fabric and Hermes covering UI-thread Reanimated worklets, FlashList cell recycling, JSI TurboModule boundaries, and zero-jank 120Hz scrolling."
license: MIT
metadata:
  category: "Cross-Platform Mobile"
  version: "2.4.0"
---

# React Native

Production React Native engineering for Fabric and Hermes covering UI-thread Reanimated worklets, FlashList cell recycling, JSI TurboModule boundaries, and zero-jank 120Hz scrolling.

## Workspace & Compiler Baseline Check (Step 1)

When this skill is active in an AI coding agent (`Cursor`, `Claude Code`, `Windsurf`, `OpenCode`, `Codex`, or `Cline`), run the bundled `check-react-native.mjs --json` workspace diagnostic script from the project root as Step 1 before generating, refactoring, or reviewing code:

```console
node .agents/skills/react-native/scripts/check-react-native.mjs --json || node "$HOME/.agents/skills/react-native/scripts/check-react-native.mjs" --json || node "%USERPROFILE%/.agents/skills/react-native/scripts/check-react-native.mjs" --json || node .claude/skills/react-native/scripts/check-react-native.mjs --json || node .cursor/skills/react-native/scripts/check-react-native.mjs --json
```

*(Resolves both project-local installs at `.agents/skills/react-native/scripts/check-react-native.mjs`, `.claude/skills/react-native/scripts/check-react-native.mjs`, `.cursor/skills/react-native/scripts/check-react-native.mjs` and global `-g` installs at `~/.agents/skills/react-native/`.)*

## When to Use

Apply this skill when working on tasks involving:

- Architecting React Native screens on Fabric and Hermes with 60-120fps scroll performance
- Offloading gestures and scroll-driven header transitions to UI-thread Reanimated worklets
- Eliminating blank-cell flashes in large lists via FlashList recycling and stable item types
- Bridging native iOS/Android capabilities through typed JSI TurboModule specs

## Architecture & Implementation Rules

### 1. UI-Thread Worklets & Zero-Bridge Gesture Discipline
- Run scroll listeners, pan gestures, and layout springs on the UI thread with `useSharedValue`, `useAnimatedScrollHandler`, and `useAnimatedStyle` rather than calling `setState` per frame over the JS thread.
- Avoid inline anonymous objects or arrow callbacks inside recycled list items; hoist `StyleSheet.create` objects and memoize row components with `React.memo` and primitive props.
- Prefer `transform` (`translateY`, `scale`) and `opacity` inside animated styles so Fabric composites layers directly on the GPU without triggering Yoga layout passes.

### 2. Safe-Area Edges, Keyboard Handling & Native Module Boundaries
- Use `react-native-safe-area-context` (`useSafeAreaInsets`) instead of legacy `SafeAreaView` so Android edge-to-edge system bars and iOS Dynamic Island insets align identically.
- Keep TurboModule Codegen interfaces flat with plain JSON-serializable primitives or `ArrayBuffer` payloads, validating native errors into typed discriminated unions before reaching UI components.
- Guard every native subscription (`AppState`, `Linking`, `Keyboard`) with symmetric teardown in `useEffect` cleanup callbacks to prevent ghost listeners across fast screen transitions.

### 3. Reference Pattern (`src/mobile/VirtualizedFeedScreen.tsx`)

```tsx
import React, { useCallback } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { FlashList, type ListRenderItemInfo } from '@shopify/flash-list';
import Animated, {
  Extrapolation, interpolate, useAnimatedScrollHandler,
  useAnimatedStyle, useSharedValue,
} from 'react-native-reanimated';

export interface FeedCard {
  readonly id: string;
  readonly kind: 'metric' | 'alert';
  readonly headline: string;
  readonly subtitle: string;
}

const AnimatedFlashList = Animated.createAnimatedComponent(FlashList<FeedCard>);

const FeedRow = React.memo(({ item }: { readonly item: FeedCard }) => (
  <View style={[styles.card, item.kind === 'alert' && styles.alertCard]}>
    <Text style={styles.headline} numberOfLines={1}>{item.headline}</Text>
    <Text style={styles.subtitle} numberOfLines={2}>{item.subtitle}</Text>
  </View>
));

export function VirtualizedFeedScreen({ items }: { readonly items: readonly FeedCard[] }) {
  const scrollY = useSharedValue(0);
  const onScroll = useAnimatedScrollHandler({
    onScroll: (event) => { scrollY.value = event.contentOffset.y; },
  });
  const headerStyle = useAnimatedStyle(() => ({
    opacity: interpolate(scrollY.value, [0, 72], [1, 0.85], Extrapolation.CLAMP),
    transform: [{ translateY: interpolate(scrollY.value, [0, 72], [0, -14], Extrapolation.CLAMP) }],
  }));
  const renderItem = useCallback(
    ({ item }: ListRenderItemInfo<FeedCard>) => <FeedRow item={item} />,
    [],
  );
  return (
    <SafeAreaView style={styles.root} edges={['top', 'left', 'right']}>
      <Animated.View style={[styles.header, headerStyle]}>
        <Text style={styles.title}>Live Telemetry</Text>
      </Animated.View>
      <AnimatedFlashList
        data={items}
        renderItem={renderItem}
        keyExtractor={(item) => item.id}
        getItemType={(item) => item.kind}
        estimatedItemSize={92}
        onScroll={onScroll}
        scrollEventThrottle={16}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#0f172a' },
  header: { paddingHorizontal: 16, paddingVertical: 12 },
  title: { color: '#f8fafc', fontSize: 22, fontWeight: '700' },
  card: { marginHorizontal: 16, marginVertical: 6, padding: 14, borderRadius: 12, backgroundColor: '#1e293b' },
  alertCard: { borderWidth: 1, borderColor: '#f59e0b' },
  headline: { color: '#f8fafc', fontSize: 16, fontWeight: '600' },
  subtitle: { color: '#cbd5e1', fontSize: 13, marginTop: 4 },
});
```

## React Native Workspace & Architecture Baseline Check (Baseline CLI)

When implementing, refactoring, or auditing React Native modules, use the bundled read-only workspace inspector to inspect `package.json`, `tsconfig.json`, `metro.config.js`, target `*.tsx, *.ts` files, and React Native architectural gates (`reanimatedWorkletScrollAndHeaderStyle`, `flashListVirtualizationPropsAndMemoRow`, `safeAreaViewEdgesAndStyleSheet`, `noScrollViewMapForLargeFeedInRnHygiene`) before modifying files:

```console
node .agents/skills/react-native/scripts/check-react-native.mjs --json
```

*(If loaded from `.cursor/skills/react-native` or `.claude/skills/react-native`, run the corresponding `scripts/check-react-native.mjs` path from the workspace root.)*

| Flag | Description |
| :--- | :--- |
| `--json` | Emit structured JSON workspace diagnostics (`reactNativePackagesReady`, `targetFilesFound`, `reanimatedWorkletScrollAndHeaderStyle`, `flashListVirtualizationPropsAndMemoRow`, `safeAreaViewEdgesAndStyleSheet`, `noScrollViewMapForLargeFeedInRnHygiene`, `strictPassed`, `recommendations`) |
| `--strict` | Exit with code 1 if `reactNativePackagesReady`, `targetFilesFound`, `reanimatedWorkletScrollAndHeaderStyle`, `flashListVirtualizationPropsAndMemoRow`, `safeAreaViewEdgesAndStyleSheet`, or `noScrollViewMapForLargeFeedInRnHygiene` fail (supported alone or combined with `--json` / `--schema`) |
| `--schema` | Print resolved React Native manifest inventory, matched files per gate, and anti-pattern diagnostics |
| `--cwd <dir>` | Inspect a target workspace directory instead of the current working directory |

## Implementation Workflow

1. Audit `package.json`, Hermes/Fabric Gradle and Podfile flags, and list rendering hot paths before refactoring React Native screens. Run `node .agents/skills/react-native/scripts/check-react-native.mjs --json` from the workspace root to inspect active workspace baseline settings in one read-only pass.
2. Implement composable changes following `references/architecture-rules.md`.
3. Add or update deterministic tests covering nominal paths, boundary conditions, and failure states.
4. Verify workspace baseline invariants with `node .agents/skills/react-native/scripts/check-react-native.mjs --strict` and walk through `references/verification-checklist.md` before finalizing.

## Additional References

- [Architecture Rules](./references/architecture-rules.md)
- [Verification Checklist](./references/verification-checklist.md)
