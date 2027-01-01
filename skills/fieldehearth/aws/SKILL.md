---
name: aws
description: "Production Amazon Web Services workload architecture combining separated ECS task/execution IAM roles, deployment circuit breakers with auto-rollback, Secrets Manager injection, private subnets, and autoscaling."
license: MIT
metadata:
  category: "Cloud Platforms"
  version: "2.4.0"
---

# AWS

Production Amazon Web Services workload architecture combining separated ECS task/execution IAM roles, deployment circuit breakers with auto-rollback, Secrets Manager injection, private subnets, and autoscaling.

## When to Use

Apply this skill when working on tasks involving:

- Provisioning hardened AWS ECS Fargate services, Lambda functions, or VPC workloads with least-privilege IAM
- Separating ECS Task Execution IAM roles from application Task Roles scoped to exact resource ARNs
- Configuring automatic rollback circuit breakers, Secrets Manager env injection, and CloudWatch log retention
- Eliminating wildcard IAM policies (`Action: '*'`, `Resource: '*'`), public container IPs, and long-lived IAM user keys

## Workspace & Compiler Baseline Check (Step 1)

When this skill is active in an AI coding agent (`Cursor`, `Claude Code`, `Windsurf`, `OpenCode`, `Codex`, or `Cline`), immediately run the bundled `check-aws.mjs --json` workspace diagnostic script from the project root as Step 1 before generating, refactoring, or reviewing code:

```console
node .agents/skills/aws/scripts/check-aws.mjs --json || node .claude/skills/aws/scripts/check-aws.mjs --json || node .cursor/skills/aws/scripts/check-aws.mjs --json
```

*(Automatically resolves whether the skill is installed at `.agents/skills/aws/scripts/check-aws.mjs`, `.claude/skills/aws/scripts/check-aws.mjs`, or `.cursor/skills/aws/scripts/check-aws.mjs`.)*

## Architecture & Implementation Rules

### 1. Strict IAM Role Separation & Zero Long-Lived Access Keys
- Separate the ECS `execution_role_arn` (pulling ECR images, fetching specific Secrets Manager ARNs, writing CloudWatch logs) from the application `task_role_arn` (exact business S3/DynamoDB/SQS actions on scoped resource ARNs).
- Author IAM policies via `aws_iam_policy_document` with explicit action lists, exact resource ARNs, and condition keys (`aws:SourceAccount`, `kms:ViaService`) rather than inline wildcard JSON blobs.
- Authenticate humans via IAM Identity Center (SSO) and CI/CD pipelines via OIDC federated roles; ban static IAM user access keys across production AWS accounts.

### 2. Self-Healing ECS Rollouts, Private Networking & Bounded Observability
- Enable `deployment_circuit_breaker { enable = true; rollback = true }` alongside `deployment_minimum_healthy_percent = 100` and `deployment_maximum_percent = 200` so unhealthy revisions roll back automatically without capacity drops.
- Run Fargate tasks in private VPC subnets (`assign_public_ip = false`), set `readonlyRootFilesystem = true` on container definitions, and pull images exclusively by immutable ECR `@sha256:` digest.
- Set explicit `retention_in_days` on every `aws_cloudwatch_log_group` and attach target-tracking `aws_appautoscaling_policy` rules with cooldown windows to prevent unbounded log costs and scale thrashing.

### 3. Reference Pattern (`infra/aws/ecs_fargate_service/main.tf`)

```hcl
variable "service_name" {
  type = string
}

variable "cluster_arn" {
  type = string
}

variable "cluster_name" {
  type = string
}

variable "container_image_digest" {
  type = string
}

variable "db_secret_arn" {
  type = string
}

variable "private_subnet_ids" {
  type = list(string)
}

variable "service_security_group_ids" {
  type = list(string)
}

variable "target_group_arn" {
  type = string
}

variable "aws_region" {
  type = string
}

data "aws_iam_policy_document" "ecs_assume_role" {
  statement {
    effect  = "Allow"
    actions = ["sts:AssumeRole"]

    principals {
      type        = "Service"
      identifiers = ["ecs-tasks.amazonaws.com"]
    }
  }
}

resource "aws_cloudwatch_log_group" "service" {
  name              = "/ecs/${var.service_name}"
  retention_in_days = 30
}

resource "aws_iam_role" "execution" {
  name               = "${var.service_name}-ecs-exec"
  assume_role_policy = data.aws_iam_policy_document.ecs_assume_role.json
}

data "aws_iam_policy_document" "execution_secrets" {
  statement {
    effect    = "Allow"
    actions   = ["secretsmanager:GetSecretValue"]
    resources = [var.db_secret_arn]
  }

  statement {
    effect = "Allow"
    actions = [
      "logs:CreateLogStream",
      "logs:PutLogEvents",
    ]
    resources = ["${aws_cloudwatch_log_group.service.arn}:*"]
  }
}

resource "aws_iam_role_policy" "execution_inline" {
  name   = "${var.service_name}-exec-policy"
  role   = aws_iam_role.execution.id
  policy = data.aws_iam_policy_document.execution_secrets.json
}

resource "aws_iam_role" "task" {
  name               = "${var.service_name}-ecs-task"
  assume_role_policy = data.aws_iam_policy_document.ecs_assume_role.json
}

resource "aws_ecs_task_definition" "service" {
  family                   = var.service_name
  requires_compatibilities = ["FARGATE"]
  network_mode             = "awsvpc"
  cpu                      = "512"
  memory                   = "1024"
  execution_role_arn       = aws_iam_role.execution.arn
  task_role_arn            = aws_iam_role.task.arn

  container_definitions = jsonencode([
    {
      name                   = var.service_name
      image                  = var.container_image_digest
      essential              = true
      readonlyRootFilesystem = true
      portMappings = [
        {
          containerPort = 8080
          protocol      = "tcp"
        }
      ]
      secrets = [
        {
          name      = "DATABASE_DSN"
          valueFrom = var.db_secret_arn
        }
      ]
      logConfiguration = {
        logDriver = "awslogs"
        options = {
          awslogs-group         = aws_cloudwatch_log_group.service.name
          awslogs-region        = var.aws_region
          awslogs-stream-prefix = "ecs"
        }
      }
    }
  ])
}

resource "aws_ecs_service" "service" {
  name                               = var.service_name
  cluster                            = var.cluster_arn
  task_definition                    = aws_ecs_task_definition.service.arn
  desired_count                      = 2
  launch_type                        = "FARGATE"
  platform_version                   = "LATEST"
  enable_execute_command             = false
  deployment_minimum_healthy_percent = 100
  deployment_maximum_percent         = 200

  deployment_circuit_breaker {
    enable   = true
    rollback = true
  }

  network_configuration {
    subnets          = var.private_subnet_ids
    security_groups  = var.service_security_group_ids
    assign_public_ip = false
  }

  load_balancer {
    target_group_arn = var.target_group_arn
    container_name   = var.service_name
    container_port   = 8080
  }

  lifecycle {
    ignore_changes = [desired_count]
  }
}

resource "aws_appautoscaling_target" "service" {
  max_capacity       = 10
  min_capacity       = 2
  resource_id        = "service/${var.cluster_name}/${aws_ecs_service.service.name}"
  scalable_dimension = "ecs:service:DesiredCount"
  service_namespace  = "ecs"
}

resource "aws_appautoscaling_policy" "cpu_target" {
  name               = "${var.service_name}-cpu-target"
  policy_type        = "TargetTrackingScaling"
  resource_id        = aws_appautoscaling_target.service.resource_id
  scalable_dimension = aws_appautoscaling_target.service.scalable_dimension
  service_namespace  = aws_appautoscaling_target.service.service_namespace

  target_tracking_scaling_policy_configuration {
    predefined_metric_specification {
      predefined_metric_type = "ECSServiceAverageCPUUtilization"
    }
    target_value       = 60.0
    scale_in_cooldown  = 180
    scale_out_cooldown = 60
  }
}
```

## AWS Workspace & Architecture Baseline Check (Baseline CLI)

When implementing, refactoring, or auditing AWS modules, use the bundled read-only workspace inspector to inspect `infra/aws/ecs_fargate_service/main.tf`, `main.tf`, `.terraform.lock.hcl`, target `*.tf` files, and AWS architectural gates (`separatedExecutionAndTaskIamRoles`, `readonlyRootFsAndSecretsManagerValueFrom`, `circuitBreakerRollbackAndPrivateSubnets`, `noWildcardIamActionOrPublicIpEcsHygiene`) before modifying files:

```console
node .agents/skills/aws/scripts/check-aws.mjs --json
```

*(If loaded from `.cursor/skills/aws` or `.claude/skills/aws`, run the corresponding `scripts/check-aws.mjs` path from the workspace root.)*

| Flag | Description |
| :--- | :--- |
| `--json` | Emit structured JSON workspace diagnostics (`awsEcsFargateTfConfigReady`, `targetFilesFound`, `separatedExecutionAndTaskIamRoles`, `readonlyRootFsAndSecretsManagerValueFrom`, `circuitBreakerRollbackAndPrivateSubnets`, `noWildcardIamActionOrPublicIpEcsHygiene`, `strictPassed`, `recommendations`) |
| `--strict` | Exit with code 1 if `awsEcsFargateTfConfigReady`, `targetFilesFound`, `separatedExecutionAndTaskIamRoles`, `readonlyRootFsAndSecretsManagerValueFrom`, `circuitBreakerRollbackAndPrivateSubnets`, or `noWildcardIamActionOrPublicIpEcsHygiene` fail (supported alone or combined with `--json` / `--schema`) |
| `--schema` | Print resolved AWS manifest inventory, matched files per gate, and anti-pattern diagnostics |
| `--cwd <dir>` | Inspect a target workspace directory instead of the current working directory |

## Implementation Workflow

1. Inspect existing AWS IAM role trust policies, VPC private subnet boundaries, Secrets Manager ARNs, and ECS deployment settings before editing infrastructure. Run `node .agents/skills/aws/scripts/check-aws.mjs --json` from the workspace root to inspect active workspace baseline settings in one read-only pass.
2. Implement composable changes following `references/architecture-rules.md`.
3. Add or update deterministic tests covering nominal paths, boundary conditions, and failure states.
4. Verify workspace baseline invariants with `node .agents/skills/aws/scripts/check-aws.mjs --strict` and walk through `references/verification-checklist.md` before finalizing.

## Additional References

- [Architecture Rules](./references/architecture-rules.md)
- [Verification Checklist](./references/verification-checklist.md)
