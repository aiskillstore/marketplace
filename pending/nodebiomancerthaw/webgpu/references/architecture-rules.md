# WebGPU — Detailed Architecture Guide (WGSL / WebGPU Compute Pipelines, Workgroup Shared Memory & Uniform Alignment)

## 1. Workgroup Memory, Uniform Barriers & Strict Memory Alignment

- Call `workgroupBarrier()` and `storageBarrier()` strictly in uniform control flow across all invocations in a workgroup; never place a barrier inside a thread-divergent `if (gid.x < count)` branch.
- Aggregate high-contention atomic updates in `var<workgroup>` shared memory first and flush once per bin to `var<storage, read_write>` global buffers to eliminate global atomic bottlenecks.
- Align `var<uniform>` structs to 16-byte boundaries (`vec4<u32>` or explicit padding fields) and keep host `Uint32Array` staging layouts byte-for-byte identical to WGSL struct offsets.
- Choose workgroup sizes as multiples of 64 (e.g., `@workgroup_size(256, 1, 1)`) within `device.limits.maxComputeInvocationsPerWorkgroup` and clamp global indices strictly before every storage load/store.
- Prefer explicit `GPUBindGroupLayout` and `GPUPipelineLayout` definitions over `layout: 'auto'` when multiple compute passes share resource bindings.

## 2. Async Pipeline Creation, Staged Readbacks & Resource Lifecycles

- Compile pipelines asynchronously via `createComputePipelineAsync` / `createRenderPipelineAsync` and validate shader compilation with `shaderModule.getCompilationInfo()` before dispatch.
- Double-buffer `GPUBufferUsage.MAP_READ | COPY_DST` staging buffers and never stall the frame loop with synchronous readbacks per draw call.
- Attach `device.lost` handlers and call `.destroy()` explicitly on temporary buffers and textures when resizing viewports or rebuilding pipelines to prevent VRAM exhaustion.
- Wrap debug passes in `pushErrorScope('validation')` / `popErrorScope()` during CI or headless Chromium WebGPU tests so invalid bindings fail deterministically.
- Query `adapter.limits` and `adapter.features` dynamically instead of assuming optional features like `timestamp-query` or `shader-f16` exist on every GPU.
