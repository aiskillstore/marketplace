---
name: remotion
description: "Production Remotion programmatic video engineering covering deterministic frame-driven motion, clamped spring interpolation, dynamic `calculateMetadata` duration sizing, and zero-flicker asset preloading."
license: MIT
metadata:
  category: "Programmatic Video Rendering"
  version: "2.4.0"
---

# Remotion

Production Remotion programmatic video engineering covering deterministic frame-driven motion, clamped spring interpolation, dynamic `calculateMetadata` duration sizing, and zero-flicker asset preloading.

## Workspace & Compiler Baseline Check (Step 1)

When this skill is active in an AI coding agent (`Cursor`, `Claude Code`, `Windsurf`, `OpenCode`, `Codex`, or `Cline`), run the bundled `check-remotion.mjs --json` workspace diagnostic script from the project root as Step 1 before generating, refactoring, or reviewing code:

```console
node .agents/skills/remotion/scripts/check-remotion.mjs --json || node "$HOME/.agents/skills/remotion/scripts/check-remotion.mjs" --json || node "%USERPROFILE%/.agents/skills/remotion/scripts/check-remotion.mjs" --json || node .claude/skills/remotion/scripts/check-remotion.mjs --json || node .cursor/skills/remotion/scripts/check-remotion.mjs --json
```

*(Resolves both project-local installs at `.agents/skills/remotion/scripts/check-remotion.mjs`, `.claude/skills/remotion/scripts/check-remotion.mjs`, `.cursor/skills/remotion/scripts/check-remotion.mjs` and global `-g` installs at `~/.agents/skills/remotion/`.)*

## When to Use

Apply this skill when working on tasks involving:

- Building deterministic React-based video compositions in Remotion 4 driven purely by `useCurrentFrame()`
- Authoring dynamic-length compositions using `calculateMetadata` and typed `inputProps` contracts
- Eliminating render flicker caused by CSS transitions, `setTimeout`, or unawaited font and media loads
- Rendering headless Chromium/FFmpeg MP4 outputs with audio-synced `<Sequence>` timelines and safe margins

## Architecture & Implementation Rules

### 1. Pure Frame-Driven Determinism & Clamped Spring Kinematics
- Drive every visual property exclusively from `useCurrentFrame()` and `useVideoConfig()`; never use CSS `transition`, CSS `@keyframes`, `requestAnimationFrame`, or `Date.now()`, which desynchronize across headless multi-tab Chromium workers.
- Always pass `extrapolateLeft: 'clamp'` and `extrapolateRight: 'clamp'` to `interpolate()` calls so out-of-range frames cannot produce negative opacity or off-canvas coordinate explosions.
- Compose multi-beat scenes with `<Sequence from={...} durationInFrames={...} premountFor={fps}>` so each child receives a local 0-based timeline and decodes media frames ahead of its cut point.

### 2. Dynamic Metadata Resolution & Blocking Asset Readiness
- Compute dynamic `durationInFrames`, `width`, `height`, and resolved remote URLs inside `calculateMetadata` before Chrome launches render tabs rather than mutating timeline length inside render hooks.
- Wrap custom webfont loads and external JSON fetches with `delayRender()` / `continueRender()` paired with explicit timeout handling (`cancelRender`) so frames never capture fallback system typography.
- Reference local bundled images, fonts, and audio through `staticFile()` and prefer `<OffthreadVideo>` over `<Html5Video>` during server renders to avoid browser decode stalls.

### 3. Reference Pattern (`src/remotion/MetricCardComposition.tsx`)

```tsx
import React from 'react';
import {
  AbsoluteFill, Audio, Sequence, interpolate, spring, staticFile,
  useCurrentFrame, useVideoConfig, type CalculateMetadataFunction,
} from 'remotion';

export interface MetricBeat {
  readonly label: string;
  readonly valueText: string;
  readonly durationSeconds: number;
}

export interface MetricCardProps {
  readonly headline: string;
  readonly beats: readonly MetricBeat[];
  readonly voiceoverAsset: string;
}

export const calculateMetricMetadata: CalculateMetadataFunction<MetricCardProps> = async ({ props }) => {
  const fps = 30;
  const totalSeconds = props.beats.reduce((sum, b) => sum + Math.max(1.5, b.durationSeconds), 1.0);
  return {
    fps,
    width: 1080,
    height: 1920,
    durationInFrames: Math.min(18000, Math.ceil(totalSeconds * fps)),
  };
};

const BeatSlide: React.FC<{ readonly beat: MetricBeat }> = ({ beat }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const entrance = spring({ frame, fps, config: { damping: 200, stiffness: 180 } });
  const clamp = { extrapolateLeft: 'clamp' as const, extrapolateRight: 'clamp' as const };
  const translateY = interpolate(entrance, [0, 1], [64, 0], clamp);
  const opacity = interpolate(frame, [0, 10], [0, 1], clamp);

  return (
    <AbsoluteFill style={{ justifyContent: 'center', alignItems: 'center', padding: 96 }}>
      <div style={{ opacity, transform: `translateY(${translateY}px)`, textAlign: 'center' }}>
        <div style={{ fontSize: 44, color: '#94a3b8', letterSpacing: 2 }}>{beat.label}</div>
        <div style={{ fontSize: 132, fontWeight: 800, color: '#f8fafc' }}>{beat.valueText}</div>
      </div>
    </AbsoluteFill>
  );
};

export const MetricCardComposition: React.FC<MetricCardProps> = ({ beats, voiceoverAsset }) => {
  const { fps } = useVideoConfig();
  let cursor = Math.round(fps * 0.5);
  return (
    <AbsoluteFill style={{ backgroundColor: '#0b1020' }}>
      <Audio src={staticFile(voiceoverAsset)} />
      {beats.map((beat, index) => {
        const span = Math.round(Math.max(1.5, beat.durationSeconds) * fps);
        const start = cursor;
        cursor += span;
        return (
          <Sequence key={`${beat.label}-${index}`} from={start} durationInFrames={span} premountFor={fps}>
            <BeatSlide beat={beat} />
          </Sequence>
        );
      })}
    </AbsoluteFill>
  );
};
```

## Remotion Workspace & Architecture Baseline Check (Baseline CLI)

When implementing, refactoring, or auditing Remotion modules, use the bundled read-only workspace inspector to inspect `remotion.config.ts`, `package.json`, `tsconfig.json`, target `*.tsx, *.ts` files, and Remotion architectural gates (`calculateMetadataDurationCap`, `frameDrivenSpringAndClampedInterpolate`, `premountedSequenceAndStaticFileAudio`, `noCssTransitionOrSetIntervalInRemotionHygiene`) before modifying files:

```console
node .agents/skills/remotion/scripts/check-remotion.mjs --json
```

*(If loaded from `.cursor/skills/remotion` or `.claude/skills/remotion`, run the corresponding `scripts/check-remotion.mjs` path from the workspace root.)*

| Flag | Description |
| :--- | :--- |
| `--json` | Emit structured JSON workspace diagnostics (`remotionPackageConfigReady`, `targetFilesFound`, `calculateMetadataDurationCap`, `frameDrivenSpringAndClampedInterpolate`, `premountedSequenceAndStaticFileAudio`, `noCssTransitionOrSetIntervalInRemotionHygiene`, `strictPassed`, `recommendations`) |
| `--strict` | Exit with code 1 if `remotionPackageConfigReady`, `targetFilesFound`, `calculateMetadataDurationCap`, `frameDrivenSpringAndClampedInterpolate`, `premountedSequenceAndStaticFileAudio`, or `noCssTransitionOrSetIntervalInRemotionHygiene` fail (supported alone or combined with `--json` / `--schema`) |
| `--schema` | Print resolved Remotion manifest inventory, matched files per gate, and anti-pattern diagnostics |
| `--cwd <dir>` | Inspect a target workspace directory instead of the current working directory |

## Implementation Workflow

1. Inspect `remotion.config.ts`, composition `fps`/`width`/`height` contracts, and `<Sequence>` frame math before editing visual layers. Run `node .agents/skills/remotion/scripts/check-remotion.mjs --json` from the workspace root to inspect active workspace baseline settings in one read-only pass.
2. Implement composable changes following `references/architecture-rules.md`.
3. Add or update deterministic tests covering nominal paths, boundary conditions, and failure states.
4. Verify workspace baseline invariants with `node .agents/skills/remotion/scripts/check-remotion.mjs --strict` and walk through `references/verification-checklist.md` before finalizing.

## Additional References

- [Architecture Rules](./references/architecture-rules.md)
- [Verification Checklist](./references/verification-checklist.md)
