# AWS — Detailed Architecture Guide (AWS ECS Fargate / Least-Privilege IAM, Circuit Breaker Rollback & Secrets Manager)

## 1. Strict IAM Role Separation & Zero Long-Lived Access Keys

- Separate the ECS `execution_role_arn` (pulling ECR images, fetching specific Secrets Manager ARNs, writing CloudWatch logs) from the application `task_role_arn` (exact business S3/DynamoDB/SQS actions on scoped resource ARNs).
- Author IAM policies via `aws_iam_policy_document` with explicit action lists, exact resource ARNs, and condition keys (`aws:SourceAccount`, `kms:ViaService`) rather than inline wildcard JSON blobs.
- Authenticate humans via IAM Identity Center (SSO) and CI/CD pipelines via OIDC federated roles; ban static IAM user access keys across production AWS accounts.
- Inject runtime secrets exclusively through ECS `secrets` (`valueFrom = <secretsmanager-arn>`) rather than plaintext `environment` variables so secret material never appears in `DescribeTaskDefinition` JSON.
- Require IMDSv2 (`http_tokens = "required"`) on any EC2 instances and block public IP auto-assignment (`assign_public_ip = false`) on private application tasks.

## 2. Self-Healing ECS Rollouts, Private Networking & Bounded Observability

- Enable `deployment_circuit_breaker { enable = true; rollback = true }` alongside `deployment_minimum_healthy_percent = 100` and `deployment_maximum_percent = 200` so unhealthy revisions roll back automatically without capacity drops.
- Run Fargate tasks in private VPC subnets (`assign_public_ip = false`), set `readonlyRootFilesystem = true` on container definitions, and pull images exclusively by immutable ECR `@sha256:` digest.
- Set explicit `retention_in_days` on every `aws_cloudwatch_log_group` and attach target-tracking `aws_appautoscaling_policy` rules with cooldown windows to prevent unbounded log costs and scale thrashing.
- Enable `enable_execute_command = false` in production ECS services unless gated by break-glass IAM policies and audited KMS-encrypted Session Manager logging.
- Tag all AWS resources uniformly via provider `default_tags` (`Environment`, `Service`, `Owner`, `ManagedBy`) to enable Cost Explorer allocation and AWS Config compliance tracking.
