# WebGPU — Pre-Release Verification Checklist

## 1. Configuration & Baseline Gates

- [ ] Every `var<uniform>` struct satisfies 16-byte alignment and matches host typed-array byte offsets explicitly.
- [ ] All `workgroupBarrier()` calls sit in uniform control flow and every storage-buffer access guards against `element_count` bounds.
- [ ] Host code queries `adapter.limits`, wires `device.lost` recovery, and creates explicit `GPUBindGroupLayout` descriptors.

## 2. Runtime & Reliability Verification

- [ ] Shader compilation via `getCompilationInfo()` and `naga`/`tint` reports zero WGSL errors or uniformity warnings.
- [ ] Validation error scopes (`pushErrorScope('validation')`) return `null` across nominal and zero-element dispatches.
- [ ] CPU readback tests confirm GPU histogram bin totals equal `element_count` with zero leaked staging buffers across 100 iterations.
