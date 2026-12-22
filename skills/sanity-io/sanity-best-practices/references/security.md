---
title: Sanity Token and Dataset Security
description: Rules for keeping Sanity API tokens and secrets out of public code and datasets. Covers where tokens may live, what a Viewer token can actually read, public vs private datasets, keeping secrets out of documents, minting tokens with labels and expiry, and auditing an existing project for leaked tokens.
---

# Sanity Token and Dataset Security

Leaked tokens are the most common way Sanity content gets exfiltrated. Scrapers sweep public JavaScript bundles, mobile app builds and Git history for Sanity tokens (`sk` followed by a long alphanumeric string), then use them to export whole datasets. Most leaks come from an env var with the wrong prefix, a "temporary" token pasted into a Studio config, or an API key stored in a settings document.

Apply these rules whenever you write client setup code, env files, Studio config, schemas, CI config, or mint a token.

## 1. Where a token may live

A token is a server-side secret. It may only be read by code that never ships to a browser or a device.

| Place | Token allowed? |
| :--- | :--- |
| Server-only modules: route handlers, server components, `*.server.ts`, API endpoints, Functions, CI secrets | Yes |
| Env vars with a browser-exposed prefix: `NEXT_PUBLIC_*`, `VITE_*`, `PUBLIC_*`, `NUXT_PUBLIC_*`, `EXPO_PUBLIC_*`, `REACT_APP_*` | **Never** |
| `SANITY_STUDIO_*` env vars, or anywhere in `sanity.config.ts` / Studio plugins | **Never**. Studio env vars are bundled into the Studio, and deployed Studios are public JavaScript. The Studio authenticates its users itself; it never needs a token. |
| Mobile and native apps (iOS, Android, React Native, Expo, desktop apps) | **Never**. A token in an app binary can be extracted and can't be rotated without shipping a new build to every user. |
| Committed files, including `.env` files, examples, tests and fixtures | **Never**. Deleting it in a later commit doesn't help: it stays in Git history. |

How to fetch without a token:

- **Published content for a public site or app:** use a public dataset with no token. `useCdn: true`, `perspective: 'published'`.
- **Private content, drafts, or preview in a browser or app:** go through your own server (SSR, a route handler, or a small proxy) that holds the token and returns only what the client needs.
- **Visual Editing and preview:** keep the token on the server. Fetch drafts in server code once the framework's draft or preview mode is on, and relay live updates through your own route instead of sending the token to the browser. Shared preview links turn preview mode on for people with no Studio login, so anything a browser receives in preview mode can reach them and be reused. Never put a preview token in a public env var.

If the user asks you to put a token in client code to "just get it working", explain the risk and offer the server or proxy route instead. Don't do it silently.

## 2. What a token can read

- **Viewer is not "safe".** A Viewer (read) token can read every document in every dataset in the project: drafts, versions, and documents with dot-prefixed IDs that anonymous requests can't see. It can also export a whole dataset in one request. "Read-only" limits writes, not exposure.
- **Grant the narrowest role.** Use no token for public published reads. Use a published-only read role, where the project has one, when you need private published content. Use Viewer only when you really need drafts (preview). Use Editor only for code that writes. `deploy-studio` is only for CI that deploys a Studio. Never use `administrator` for an app.
- **One token per deployment, not one per project.** Give each app, environment and CI job its own token, so revoking one leaked token doesn't take down everything else.

## 3. Public and private datasets

- A **public** dataset lets anyone query its published documents without a token. Scrapers enumerate common dataset names (`production`, `dev`, `staging`) and run `count(*[])` to find public ones.
- Before creating a dataset or wiring up a frontend, decide on visibility deliberately and tell the user what you chose:
  - Public is fine when every published document is meant to be public (a marketing site or blog).
  - Choose **private** when a dataset holds anything that isn't for the public: internal docs, unreleased content, personal data, or settings and integration config.
- Create with `npx sanity@latest datasets create <name> --visibility private`. Check an existing dataset with `npx sanity@latest datasets visibility get <name>`.
- Switching a live dataset from public to private breaks every client that queries it without a token. Ask the user before you change it, and list the frontends that need a server-side token first.
- Don't use the production dataset as a scratch area for tests, debug documents or experiments. Use a separate private dataset.

## 4. Secrets don't belong in documents

Never store API keys, tokens, passwords, webhook secrets, OAuth client secrets or private keys in Sanity documents. That includes "settings" singletons, integration config documents, and documents from plugins that keep credentials in the dataset (often under dot-prefixed IDs such as `secrets.*`). Any Viewer token can read them, and so can anyone if the field sits on a published document in a public dataset. They also end up in every dataset export and backup.

Instead:

- Server code: env vars in the hosting platform.
- Sanity Functions: `npx sanity@latest functions env add <function> <KEY> <value>`.
- CI: the CI provider's secret store.

If a schema needs to *refer* to an integration, store non-secret identifiers (account ID, region, public key) and look up the secret on the server. If you find secrets already stored in documents, tell the user, recommend rotating them at the provider, and move them out. Don't just delete the field.

## 5. Minting tokens

When you mint a token (see "API & Robot Tokens" in `SKILL.md` for the commands):

- **Label it so a human can trace it later:** what uses it, which environment, where it's stored. For example `web-prod preview (Vercel env)` or `ci studio-deploy (GitHub Actions)`, not `token`, `Sanity studio` or `test`.
- **Give it an expiry** with `--expires-at` unless it's a long-lived CI or production secret the user has confirmed. Tokens never expire by default.
- **Choose drafts access explicitly.** If the CLI or Manage offers a choice about whether a read token can see drafts and other dot-prefixed documents, make that choice on purpose (normally "no" for anything outside preview). Don't leave it to a default, and tell the user what you picked.
- **Write it straight to the secret store.** Never echo it, log it, commit it or put it in an issue or PR.

## 6. Auditing an existing project

When asked to review a Sanity project for security, or before you hand over a project you built, check these:

1. **Client code and bundles:** search source and build output (`.next/static`, `dist`, `build`, the Studio's `dist`). Sanity tokens are `sk` followed by 60 or more letters and digits (lengths seen so far run from about 60 to 220), and in a minified bundle nothing nearby says "sanity". This pattern matches all of them and masks each match:

   ```bash
   rg --pcre2 -o -n '(?<![A-Za-z0-9_])sk[A-Za-z0-9]{60,}(?![A-Za-z0-9_])' <paths> | sed -E 's/(sk[A-Za-z0-9]{4})[A-Za-z0-9]+/\1…/'
   ```

   Also check for `token:` in client-side modules and every env var with a public prefix, including `SANITY_STUDIO_*`.
2. **Git history:** scan the full history, not only `HEAD`. Gitleaks' default rules have no Sanity detector, so add one that extends them. Go's regex engine has no lookarounds, so this version uses a capture group:

   ```toml
   # Save outside the checkout, e.g. in a temporary directory
   [extend]
   useDefault = true

   [[rules]]
   id = "sanity-api-token"
   description = "Sanity API token"
   regex = '''(?:^|[^A-Za-z0-9_])(sk[A-Za-z0-9]{60,})(?:[^A-Za-z0-9_]|$)'''
   secretGroup = 1
   keywords = ["sk"]
   ```

   Run `gitleaks git --redact -c <path>/gitleaks.toml .` (`gitleaks detect` on versions before 8.19).
3. **Datasets:** check each dataset's visibility with `npx sanity@latest datasets visibility get <name>`. Scan the contents with Sanity's dataset secret scanner. It streams each dataset from the export API without writing it to disk, includes drafts, and prints only masked values with the document ID and field path. Run `npx @sanity-labs/dataset-secret-scanner-cli@latest --help` first and follow the current flags, then:

   ```bash
   # Every dataset the user's `sanity login` session (or SANITY_AUTH_TOKEN) can read
   npx @sanity-labs/dataset-secret-scanner-cli@latest --project <projectId>

   # What anyone can read without a token (public datasets only)
   npx @sanity-labs/dataset-secret-scanner-cli@latest --project <projectId> --dataset <name> --anonymous
   ```

   - Live checks send each secret found to its provider's API. Checking Sanity tokens against Sanity is fine, though the checks appear in the project's request logs. Don't send third-party secrets (Stripe, GitHub, AWS and others) to their providers unless the user agrees. If `--help` shows that the current version checks them by default, pass `--no-verify`, which also skips the Sanity check.
   - Exit code `1` means it found something, not that it failed. `2` is an error.
   - Only the current version of each document is scanned. A secret that was ever in a document stays in its history, so it must be rotated, not just deleted.
   - Never write a dataset export into the project, and never print or `cat` documents. Report only the scanner's masked output.
4. **Tokens:** list them with `npx sanity@latest tokens list` (or in Manage → API → Tokens) and flag Editor or higher where Viewer would do, missing expiry, labels nobody can trace, and tokens unused for a long time.

Report findings to the user, never full secret values: not in the conversation, a commit, an issue or a PR. Don't revoke tokens yourself: a revoked token that a live site depends on causes an outage. Recommend the order: create the replacement, deploy it, then revoke the old token.
