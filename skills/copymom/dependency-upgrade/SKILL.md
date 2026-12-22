---
name: dependency-upgrade
description: "Upgrades a package by reading its changelog, fixing breaking changes and running tests. Use Security advisories."
---

# Upgrade a dependency

Ask for any of these that are missing before you start: package, from, to.

Upgrade {{package}} from {{from}} to {{to}}. Read the changelog and migration guide for breaking changes, update the affected call sites, run the tests and build, and list anything that needs a human decision. Do not upgrade other packages.

"Do not upgrade other packages" keeps the diff reviewable.
