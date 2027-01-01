# Kubernetes — Detailed Architecture Guide (Kubernetes Manifests / Pod Security Restricted, PDB & NetworkPolicy)

## 1. Restricted Pod Security & Deterministic Scheduling Contracts

- Pin every container image by immutable `@sha256:` digest, disable `automountServiceAccountToken` unless the workload calls the Kubernetes API, and enforce `runAsNonRoot: true`, `readOnlyRootFilesystem: true`, `allowPrivilegeEscalation: false`, `seccompProfile: RuntimeDefault`, and `capabilities.drop: ["ALL"]`.
- Declare explicit CPU/memory `requests` and memory `limits` (matching memory `requests` equal to memory `limits` for `Burstable` QoS with predictable memory bounds when CPU limits are omitted, or setting equal CPU and memory requests/limits for `Guaranteed` QoS) while avoiding arbitrary CPU throttling traps.
- Combine `topologySpreadConstraints` across `topology.kubernetes.io/zone` with a `PodDisruptionBudget` (`minAvailable` or `maxUnavailable`) so voluntary node drains never take down all replicas simultaneously.
- Mount writable scratch directories (`/tmp`, cache volumes) exclusively via size-bounded `emptyDir: { sizeLimit: ... }` volumes so containers remain strictly immutable outside designated ephemeral storage.
- Validate manifests offline with `kubectl apply --dry-run=server`, `kubeconform -strict`, and Kyverno/OPA admission checks before reconciling via GitOps.

## 2. Zero-Downtime Lifecycle Probes & Default-Deny Network Segmentation

- Separate `startupProbe` (slow cold boot protection), `readinessProbe` (traffic gating against real local health without cascading upstream failures), and `livenessProbe` (deadlock recovery only).
- Add a native `lifecycle.preStop: { sleep: { seconds: 8 } }` delay (Kubernetes `SleepAction`, compatible with shell-less distroless `65532` images) aligned with `terminationGracePeriodSeconds` so kube-proxy and ingress controllers propagate EndpointSlice removal before the process stops accepting connections.
- Pair every namespace and workload with explicit `NetworkPolicy` rules restricting ingress to labeled callers and restricting egress strictly to DNS and explicitly authorized downstream services.
- Configure `RollingUpdate` with `maxUnavailable: 0` and bounded `maxSurge` alongside `progressDeadlineSeconds` so broken rollouts halt automatically instead of cycling indefinitely.
- Avoid coupling `livenessProbe` to external database availability; a transient DB blip should fail readiness or shed load, not trigger a cluster-wide restart storm.
