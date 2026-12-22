---
name: coderabbit-config
description: Set up or reconnect CodeRabbit, check account and local review readiness, configure inline review cards, and create, update or validate repository settings. Use for onboarding, authentication diagnosis, repository-informed review settings, path instructions and custom checks.
metadata:
  version: "0.3.0"
---

# CodeRabbit Configuration

One entry point for connection, onboarding and repository settings. Select only
the work the user requested; a configuration request does not start a review.

## Choose the configuration task

- **First-time setup, reconnect, account/organization checks, or local CLI
  readiness:** follow [connection and readiness](references/connection.md).
  Report hosted MCP and local CLI readiness separately; their sign-ins remain
  separate. A remote-only request requires no local CLI or Git repository.
- **Create, inspect, change or validate `.coderabbit.yaml`/`.coderabbit.yml`,
  review style, path instructions, or custom checks:** follow
  [repository configuration](references/repository-config.md). These CLI
  operations need no CodeRabbit login. Validation-only requests never generate
  or save changes. For tailored setup, inspect the authorized local checkout and
  propose settings grounded in its code and team guidance. Read
  [settings schema and hosted support](references/settings-schema.md) before
  choosing a format. Keep schema validation, previews and repository writes in
  the CLI; author richer YAML only in a temporary proposal.
- **Enable inline local review cards:** follow
  [local presenter configuration](references/local-review-card.md). This is
  optional host configuration, not a prerequisite for ordinary review output.

For “set up CodeRabbit,” check connection and local readiness first. Do not
generate repository settings or register a presenter unless requested. Reuse
settled account, region and style choices; ask only for missing decisions or
required host consent. Never read, copy or expose authentication credentials.

## Complete the request

Verify the selected operation's result: account/organization and tool access
for a connection; trusted CLI authentication for local readiness; successful
validation and saved hash for a repository change; verified host discovery for
a presenter. Report partial readiness and actual failures without claiming
unverified capabilities. Saving locally does not publish repository settings.

If a review was already requested, continue with `coderabbit-review` and
preserve its target and scope. Otherwise report what is configured and stop.
