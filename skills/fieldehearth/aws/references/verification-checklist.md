# AWS — Pre-Release Verification Checklist

## 1. Configuration & Baseline Gates

- [ ] ECS `execution_role_arn` and application `task_role_arn` are strictly separated with resource-scoped `aws_iam_policy_document` blocks and zero `*` wildcard actions.
- [ ] ECS services deploy into private subnets (`assign_public_ip = false`), set `readonlyRootFilesystem = true`, and inject secrets solely via Secrets Manager `valueFrom` ARNs.
- [ ] `deployment_circuit_breaker` enables automatic `rollback = true` and CloudWatch log groups declare bounded `retention_in_days`.

## 2. Runtime & Reliability Verification

- [ ] IAM Access Analyzer and policy simulations confirm zero unintended cross-account or wildcard permissions.
- [ ] Deploying a deliberately failing health-check revision triggers automatic ECS circuit-breaker rollback with zero dropped ALB requests.
- [ ] Application Auto Scaling scales out under synthetic CPU load and stabilizes cleanly after `scale_in_cooldown`.
