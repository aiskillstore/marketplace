# Kubernetes — Pre-Release Verification Checklist

## 1. Configuration & Baseline Gates

- [ ] Every pod spec satisfies Pod Security `restricted` (`runAsNonRoot`, `readOnlyRootFilesystem`, `allowPrivilegeEscalation: false`, `capabilities.drop: [ALL]`, `seccompProfile: RuntimeDefault`).
- [ ] All container images use immutable `@sha256:` digests, explicit resource `requests`/`limits`, and `automountServiceAccountToken: false` where Kubernetes API access is unneeded.
- [ ] Static validation (`kubeconform -strict`) and policy checks pass for `Deployment`, `PodDisruptionBudget`, and default-deny `NetworkPolicy` resources.

## 2. Runtime & Reliability Verification

- [ ] Rolling updates with `maxUnavailable: 0` and `preStop` sleep complete under synthetic load with zero HTTP 502/503 connection resets.
- [ ] Pods spread evenly across availability zones and survive a voluntary `kubectl drain` while honoring `PodDisruptionBudget` floors.
- [ ] Blocked east-west probes verify `NetworkPolicy` drops unauthorized namespace traffic while permitting DNS and declared downstream ports.
