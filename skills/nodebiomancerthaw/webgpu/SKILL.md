---
name: webgpu
description: "Production WebGPU and WGSL compute/render pipeline patterns covering workgroup shared memory, uniform-control-flow barriers, 16-byte struct alignment, and device-loss recovery."
license: MIT
metadata:
  category: "Web 3d And Shaders"
  version: "2.4.0"
---

# WebGPU

Production WebGPU and WGSL compute/render pipeline patterns covering workgroup shared memory, uniform-control-flow barriers, 16-byte struct alignment, and device-loss recovery.

## When to Use

Apply this skill when working on tasks involving:

- Writing WGSL compute shaders with workgroup shared memory reductions, histograms, or prefix sums
- Debugging WebGPU validation errors around `var<uniform>` 16-byte alignment, bind group layouts, or buffer usage flags
- Optimizing GPU dispatch occupancy, coalesced storage-buffer reads, and staged CPU readbacks (`MAP_READ`)
- Handling WebGPU adapter limits, `device.lost` recovery, and explicit `GPUBuffer`/`GPUTexture` destruction

## Workspace & Compiler Baseline Check (Step 1)

When this skill is active in an AI coding agent (`Cursor`, `Claude Code`, `Windsurf`, `OpenCode`, `Codex`, or `Cline`), immediately run the bundled `check-webgpu.mjs --json` workspace diagnostic script from the project root as Step 1 before generating, refactoring, or reviewing code:

```console
node .agents/skills/webgpu/scripts/check-webgpu.mjs --json || node .claude/skills/webgpu/scripts/check-webgpu.mjs --json || node .cursor/skills/webgpu/scripts/check-webgpu.mjs --json
```

*(Automatically resolves whether the skill is installed at `.agents/skills/webgpu/scripts/check-webgpu.mjs`, `.claude/skills/webgpu/scripts/check-webgpu.mjs`, or `.cursor/skills/webgpu/scripts/check-webgpu.mjs`.)*

## Architecture & Implementation Rules

### 1. Workgroup Memory, Uniform Barriers & Strict Memory Alignment
- Call `workgroupBarrier()` and `storageBarrier()` strictly in uniform control flow across all invocations in a workgroup; never place a barrier inside a thread-divergent `if (gid.x < count)` branch.
- Aggregate high-contention atomic updates in `var<workgroup>` shared memory first and flush once per bin to `var<storage, read_write>` global buffers to eliminate global atomic bottlenecks.
- Align `var<uniform>` structs to 16-byte boundaries (`vec4<u32>` or explicit padding fields) and keep host `Uint32Array` staging layouts byte-for-byte identical to WGSL struct offsets.

### 2. Async Pipeline Creation, Staged Readbacks & Resource Lifecycles
- Compile pipelines asynchronously via `createComputePipelineAsync` / `createRenderPipelineAsync` and validate shader compilation with `shaderModule.getCompilationInfo()` before dispatch.
- Double-buffer `GPUBufferUsage.MAP_READ | COPY_DST` staging buffers and never stall the frame loop with synchronous readbacks per draw call.
- Attach `device.lost` handlers and call `.destroy()` explicitly on temporary buffers and textures when resizing viewports or rebuilding pipelines to prevent VRAM exhaustion.

### 3. Reference Pattern (`shaders/prefix_histogram.wgsl`)

```wgsl
struct DispatchParams {
    element_count: u32,
    bit_shift: u32,
    num_workgroups: u32,
    _pad0: u32,
};

@group(0) @binding(0) var<uniform> params: DispatchParams;
@group(0) @binding(1) var<storage, read> keys_in: array<u32>;
@group(0) @binding(2) var<storage, read_write> global_hist: array<atomic<u32>, 256>;

const WORKGROUP_SIZE: u32 = 256u;
const RADIX_BINS: u32 = 256u;

var<workgroup> local_hist: array<atomic<u32>, 256>;

@compute @workgroup_size(256, 1, 1)
fn main(
    @builtin(local_invocation_id) lid: vec3<u32>,
    @builtin(global_invocation_id) gid: vec3<u32>,
    @builtin(num_workgroups) nwg: vec3<u32>,
) {
    let local_idx = lid.x;
    if (local_idx < RADIX_BINS) {
        atomicStore(&local_hist[local_idx], 0u);
    }
    workgroupBarrier();

    let total_threads = max(nwg.x * WORKGROUP_SIZE, 1u);
    var cursor = gid.x;
    while (cursor < params.element_count) {
        let key = keys_in[cursor];
        let bucket = (key >> params.bit_shift) & 0xFFu;
        atomicAdd(&local_hist[bucket], 1u);
        cursor = cursor + total_threads;
    }

    workgroupBarrier();

    if (local_idx < RADIX_BINS) {
        let bin_count = atomicLoad(&local_hist[local_idx]);
        if (bin_count > 0u) {
            atomicAdd(&global_hist[local_idx], bin_count);
        }
    }
}
```

## WebGPU Workspace & Architecture Baseline Check (Baseline CLI)

When implementing, refactoring, or auditing WebGPU modules, use the bundled read-only workspace inspector to inspect `shaders/prefix_histogram.wgsl`, `package.json`, `tsconfig.json`, target `*.wgsl` files, and WebGPU architectural gates (`alignedUniformStructAndStorageBindings`, `workgroupAtomicSharedMemory`, `uniformWorkgroupBarriersAndBoundsGuard`, `noDivergentWorkgroupBarrierHygiene`) before modifying files:

```console
node .agents/skills/webgpu/scripts/check-webgpu.mjs --json
```

*(If loaded from `.cursor/skills/webgpu` or `.claude/skills/webgpu`, run the corresponding `scripts/check-webgpu.mjs` path from the workspace root.)*

| Flag | Description |
| :--- | :--- |
| `--json` | Emit structured JSON workspace diagnostics (`webgpuShaderWorkspaceReady`, `targetFilesFound`, `alignedUniformStructAndStorageBindings`, `workgroupAtomicSharedMemory`, `uniformWorkgroupBarriersAndBoundsGuard`, `noDivergentWorkgroupBarrierHygiene`, `strictPassed`, `recommendations`) |
| `--strict` | Exit with code 1 if `webgpuShaderWorkspaceReady`, `targetFilesFound`, `alignedUniformStructAndStorageBindings`, `workgroupAtomicSharedMemory`, `uniformWorkgroupBarriersAndBoundsGuard`, or `noDivergentWorkgroupBarrierHygiene` fail (supported alone or combined with `--json` / `--schema`) |
| `--schema` | Print resolved WebGPU manifest inventory, matched files per gate, and anti-pattern diagnostics |
| `--cwd <dir>` | Inspect a target workspace directory instead of the current working directory |

## Implementation Workflow

1. Inspect WGSL bind-group layouts, uniform struct padding, workgroup barrier uniformity, and host `GPUBuffer` usage flags before editing compute/render passes. Run `node .agents/skills/webgpu/scripts/check-webgpu.mjs --json` from the workspace root to inspect active workspace baseline settings in one read-only pass.
2. Implement composable changes following `references/architecture-rules.md`.
3. Add or update deterministic tests covering nominal paths, boundary conditions, and failure states.
4. Verify workspace baseline invariants with `node .agents/skills/webgpu/scripts/check-webgpu.mjs --strict` and walk through `references/verification-checklist.md` before finalizing.

## Additional References

- [Architecture Rules](./references/architecture-rules.md)
- [Verification Checklist](./references/verification-checklist.md)
