---
name: kubernetes
description: "Production Kubernetes workload engineering enforcing Restricted Pod Security Standards, immutable image digests, topology spread, graceful SIGTERM drainage, PodDisruptionBudgets, and default-deny NetworkPolicies."
license: MIT
metadata:
  category: "Containers & Orchestration"
  version: "2.4.0"
---

# Kubernetes

Production Kubernetes workload engineering enforcing Restricted Pod Security Standards, immutable image digests, topology spread, graceful SIGTERM drainage, PodDisruptionBudgets, and default-deny NetworkPolicies.

## When to Use

Apply this skill when working on tasks involving:

- Authoring hardened Kubernetes `Deployment`, `PodDisruptionBudget`, `HorizontalPodAutoscaler`, and `NetworkPolicy` manifests
- Enforcing Pod Security Standards (`restricted`) with non-root UIDs, read-only root filesystems, and dropped Linux capabilities
- Eliminating rolling-update traffic drops via `startupProbe`/`readinessProbe`, `preStop` hooks, and `terminationGracePeriodSeconds`
- Debugging pod scheduling, OOMKills, CrashLoopBackOff, and east-west zero-trust network segmentation

## Workspace & Compiler Baseline Check (Step 1)

When this skill is active in an AI coding agent (`Cursor`, `Claude Code`, `Windsurf`, `OpenCode`, `Codex`, or `Cline`), immediately run the bundled `check-kubernetes.mjs --json` workspace diagnostic script from the project root as Step 1 before generating, refactoring, or reviewing code:

```console
node .agents/skills/kubernetes/scripts/check-kubernetes.mjs --json || node .claude/skills/kubernetes/scripts/check-kubernetes.mjs --json || node .cursor/skills/kubernetes/scripts/check-kubernetes.mjs --json
```

*(Automatically resolves whether the skill is installed at `.agents/skills/kubernetes/scripts/check-kubernetes.mjs`, `.claude/skills/kubernetes/scripts/check-kubernetes.mjs`, or `.cursor/skills/kubernetes/scripts/check-kubernetes.mjs`.)*

## Architecture & Implementation Rules

### 1. Restricted Pod Security & Deterministic Scheduling Contracts
- Pin every container image by immutable `@sha256:` digest, disable `automountServiceAccountToken` unless the workload calls the Kubernetes API, and enforce `runAsNonRoot: true`, `readOnlyRootFilesystem: true`, `allowPrivilegeEscalation: false`, `seccompProfile: RuntimeDefault`, and `capabilities.drop: ["ALL"]`.
- Declare explicit CPU/memory `requests` and memory `limits` (matching memory `requests` equal to memory `limits` for `Burstable` QoS with predictable memory bounds when CPU limits are omitted, or setting equal CPU and memory requests/limits for `Guaranteed` QoS) while avoiding arbitrary CPU throttling traps.
- Combine `topologySpreadConstraints` across `topology.kubernetes.io/zone` with a `PodDisruptionBudget` (`minAvailable` or `maxUnavailable`) so voluntary node drains never take down all replicas simultaneously.

### 2. Zero-Downtime Lifecycle Probes & Default-Deny Network Segmentation
- Separate `startupProbe` (slow cold boot protection), `readinessProbe` (traffic gating against real local health without cascading upstream failures), and `livenessProbe` (deadlock recovery only).
- Add a native `lifecycle.preStop: { sleep: { seconds: 8 } }` delay (Kubernetes `SleepAction`, compatible with shell-less distroless `65532` images) aligned with `terminationGracePeriodSeconds` so kube-proxy and ingress controllers propagate EndpointSlice removal before the process stops accepting connections.
- Pair every namespace and workload with explicit `NetworkPolicy` rules restricting ingress to labeled callers and restricting egress strictly to DNS and explicitly authorized downstream services.

### 3. Reference Pattern (`k8s/base/payments-deployment.yaml`)

```yaml
apiVersion: apps/v1
kind: Deployment
metadata: { name: payments-api, namespace: payments }
spec:
  replicas: 3
  revisionHistoryLimit: 5
  progressDeadlineSeconds: 300
  strategy:
    type: RollingUpdate
    rollingUpdate: { maxUnavailable: 0, maxSurge: 1 }
  selector:
    matchLabels: { app.kubernetes.io/name: payments-api }
  template:
    metadata:
      labels: { app.kubernetes.io/name: payments-api, app.kubernetes.io/component: api }
    spec:
      serviceAccountName: payments-api
      automountServiceAccountToken: false
      terminationGracePeriodSeconds: 45
      securityContext:
        runAsNonRoot: true
        runAsUser: 65532
        runAsGroup: 65532
        fsGroup: 65532
        seccompProfile: { type: RuntimeDefault }
      topologySpreadConstraints:
        - maxSkew: 1
          topologyKey: topology.kubernetes.io/zone
          whenUnsatisfiable: DoNotSchedule
          labelSelector: { matchLabels: { app.kubernetes.io/name: payments-api } }
      containers:
        - name: payments-api
          image: oci-registry.internal/platform/payments-api@sha256:4f8d2b1c9e7a6d5f3c2b1a0e9d8c7b6a5f4e3d2c1b0a9f8e7d6c5b4a3f2e1d0c
          ports: [{ name: http, containerPort: 8080, protocol: TCP }]
          securityContext:
            allowPrivilegeEscalation: false
            readOnlyRootFilesystem: true
            capabilities: { drop: ["ALL"] }
          resources:
            requests: { cpu: "250m", memory: "512Mi" }
            limits: { memory: "512Mi" }
          startupProbe: { httpGet: { path: /healthz/startup, port: http }, failureThreshold: 12, periodSeconds: 5 }
          readinessProbe: { httpGet: { path: /healthz/ready, port: http }, periodSeconds: 5, timeoutSeconds: 2 }
          livenessProbe: { httpGet: { path: /healthz/live, port: http }, periodSeconds: 15, timeoutSeconds: 2 }
          lifecycle:
            preStop:
              sleep:
                seconds: 8
          volumeMounts: [{ name: tmp-scratch, mountPath: /tmp }]
      volumes: [{ name: tmp-scratch, emptyDir: { sizeLimit: 128Mi } }]
---
apiVersion: policy/v1
kind: PodDisruptionBudget
metadata: { name: payments-api-pdb, namespace: payments }
spec: { minAvailable: 2, selector: { matchLabels: { app.kubernetes.io/name: payments-api } } }
---
apiVersion: networking.k8s.io/v1
kind: NetworkPolicy
metadata: { name: payments-api-netpol, namespace: payments }
spec:
  podSelector: { matchLabels: { app.kubernetes.io/name: payments-api } }
  policyTypes: [Ingress, Egress]
  ingress:
    - from: [{ namespaceSelector: { matchLabels: { kubernetes.io/metadata.name: ingress-gateway } } }]
      ports: [{ protocol: TCP, port: 8080 }]
  egress:
    - to: [{ namespaceSelector: { matchLabels: { kubernetes.io/metadata.name: kube-system } }, podSelector: { matchLabels: { k8s-app: kube-dns } } }]
      ports: [{ protocol: UDP, port: 53 }, { protocol: TCP, port: 53 }]
    - to: [{ podSelector: { matchLabels: { app.kubernetes.io/name: ledger-postgres } } }]
      ports: [{ protocol: TCP, port: 5432 }]
```

## Kubernetes Workspace & Architecture Baseline Check (Baseline CLI)

When implementing, refactoring, or auditing Kubernetes modules, use the bundled read-only workspace inspector to inspect `k8s/base/payments-deployment.yaml`, `k8s/kustomization.yaml`, `Chart.yaml`, target `*.yaml, *.yml` files, and Kubernetes architectural gates (`podSecurityRestrictedContext`, `immutableDigestAndSaTokenDisabled`, `resourcesProbesPdbAndNetworkPolicy`, `noPrivilegedOrLatestImageTagHygiene`) before modifying files:

```console
node .agents/skills/kubernetes/scripts/check-kubernetes.mjs --json
```

*(If loaded from `.cursor/skills/kubernetes` or `.claude/skills/kubernetes`, run the corresponding `scripts/check-kubernetes.mjs` path from the workspace root.)*

| Flag | Description |
| :--- | :--- |
| `--json` | Emit structured JSON workspace diagnostics (`k8sWorkloadManifestsReady`, `targetFilesFound`, `podSecurityRestrictedContext`, `immutableDigestAndSaTokenDisabled`, `resourcesProbesPdbAndNetworkPolicy`, `noPrivilegedOrLatestImageTagHygiene`, `strictPassed`, `recommendations`) |
| `--strict` | Exit with code 1 if `k8sWorkloadManifestsReady`, `targetFilesFound`, `podSecurityRestrictedContext`, `immutableDigestAndSaTokenDisabled`, `resourcesProbesPdbAndNetworkPolicy`, or `noPrivilegedOrLatestImageTagHygiene` fail (supported alone or combined with `--json` / `--schema`) |
| `--schema` | Print resolved Kubernetes manifest inventory, matched files per gate, and anti-pattern diagnostics |
| `--cwd <dir>` | Inspect a target workspace directory instead of the current working directory |

## Implementation Workflow

1. Inspect cluster Kubernetes version, Pod Security Admission labels, existing Kustomize/Helm overlays, and NetworkPolicy selectors before editing manifests. Run `node .agents/skills/kubernetes/scripts/check-kubernetes.mjs --json` from the workspace root to inspect active workspace baseline settings in one read-only pass.
2. Implement composable changes following `references/architecture-rules.md`.
3. Add or update deterministic tests covering nominal paths, boundary conditions, and failure states.
4. Verify workspace baseline invariants with `node .agents/skills/kubernetes/scripts/check-kubernetes.mjs --strict` and walk through `references/verification-checklist.md` before finalizing.

## Additional References

- [Architecture Rules](./references/architecture-rules.md)
- [Verification Checklist](./references/verification-checklist.md)
