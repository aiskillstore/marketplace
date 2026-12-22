---
name: framework-upgrade
description: "Plans a major upgrade from the official migration guide, then does it in steps that each pass. Use when a security fix only exists in the new version."
---

# Upgrade a framework to a new major version

Ask for any of these that are missing before you start: framework, from version, to version, checks.

Upgrade {{framework}} from {{from_version}} to {{to_version}}. Read the official migration guide first and list only the breaking changes that affect this repo, each with the files it touches. Show me that list before you edit. Then work in steps that each leave {{checks}} passing. Use official codemods where they exist and review what they changed. Do not adopt new features along the way.

Upgrade first, use the new features later. Mixing the two makes a failure hard to trace.
