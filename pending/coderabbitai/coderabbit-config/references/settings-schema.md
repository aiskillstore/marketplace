# Settings schema and hosted support

## Select the settings schema

Agent `protocolVersion: 2` is the JSON response format for both V2 and V3 settings.
Numeric top-level `version: 3` requires the CLI's returned `schema` to be
`https://www.coderabbit.ai/integrations/schema.v3.json`. Unversioned YAML or
numeric `version: 2` uses `https://www.coderabbit.ai/integrations/schema.v2.json`.
Preserve an existing file's version and layout during ordinary edits. Changing
the editor modeline alone is not a migration. If the CLI reports V2 for existing
V3 YAML, stop with a compatibility diagnostic before proposing changes.

V2 profile is `reviews.profile`; V3 profile is `reviews.behavior.profile`.
Settings do not all map one-to-one across versions. Do not copy V2 fields into
V3 or introduce a data-collection/Learnings opt-out setting in V3.

## New-file V3 selection and fallback

Before proposing new V3 settings for hosted reviews, establish GitHub Cloud on
CodeRabbit Cloud from session evidence or a targeted question. The current
[migration guide](https://docs.coderabbit.ai/configuration/guides/migrate-to-v3)
permits those repositories to opt in with `version: 3`. Central configurations,
other Git hosts and self-hosted CodeRabbit follow their documented supported
route; do not extend repository opt-in eligibility to them. Web-app enrollment
is separate. Explicit-file validation can proceed without proving hosted support.

The CLI's automatic new-file selection can be narrower than documented hosted
opt-in. Check the generated YAML, returned schema and any fallback diagnostics;
do not infer general eligibility from the
selected organization or treat a V2 result as proof that V3 is unsupported.
See [agent-guided setup](https://docs.coderabbit.ai/cli#agent-guided-setup).

Explain a new-file V2 result and reuse the user's settled version preference.
If no choice is settled, recommend the supported route and ask only if that
choice affects the requested behavior. A user who explicitly chooses V3 for a
supported hosted repository with no existing config may use a temporary V3
proposal through the same CLI validate/preview/apply contract, retaining the
original `baseHash: none`. Author the V3 shape from the current public schema;
do not just change the modeline or copy the V2 baseline's fields. Successful V3
validation and dry-run are required; a V3 schema-fetch failure cannot be bypassed.
Do not change the CLI's organization/rollout checks or create credentials.

If the user needs V2, retain a generated V2 proposal or use the CLI's documented
V2 creation path. Do not save an unwanted V3 baseline to get to the wizard.
Migration of an existing V2 file is separate work, requiring an explicit request
and the migration guide, including settings managed outside YAML.

## Inline instructions and checks

Use exact shapes from the current public authoring schema and verify the full
proposal with the installed CLI. A merged reader, new SDK or valid `version: 3`
alone does not prove that inline authoring is published. Check both
`reviews.behavior.path_instructions` and `reviews.behavior.pre_merge_checks`
before using them. If absent or rejected, keep those recommendations pending
and explain the authoring gap; continue supported independent settings. Never
use an unreleased schema to force validation or rewrite V3 rules as V2 fields.

When supported, inline rules share identity and scope with directory rules.
Preserve IDs, exclusions, disabled entries and inherited/enforced policy. An
omitted `paths` filter matches all files; `paths: []` matches none. Use a stable
ID for a new rule and do not reuse an existing same-kind ID unless intentionally
editing that rule. A local entry cannot disable an enforced admin rule.
For checks, settle `mode` (`off`, `warning`, `error`) and `report` (`coderabbit`,
`platform`) from user intent before saving. Explain the schema defaults when
leaving them implicit. Platform reporting is not itself branch protection;
entitlements and provider permissions remain separate from YAML validation.

## Directory documents

Instruction and check Markdown documents live under `.coderabbit/instructions/`
and `.coderabbit/pre-merge-checks/`, including nested scopes. They work on GitHub
Cloud with CodeRabbit Cloud for both settings versions. Establish that hosting
before recommending them; do not infer support on GHES, other providers or
self-hosted CodeRabbit. See [document availability](https://docs.coderabbit.ai/configuration/documents#availability).

The config proposal/apply contract writes one YAML file. It does not author or
validate these Markdown documents. Preserve existing documents and account for
their rules when proposing YAML; do not claim that YAML validation covers them.
If the requested result needs new directory documents, explain the separate
authoring/validation work and retain concrete recommendations: the proposed
document location, scope and intended behavior, plus any unresolved check mode
or reporting choice. State that the document route is supported on the established
host, while this YAML workflow leaves that part unfinished. Give the next step
needed to author and validate those documents instead of saying the requested
feature is unavailable. Do not silently expand the YAML workflow into a multi-file
writer or describe unsaved drafts as completed configuration.
