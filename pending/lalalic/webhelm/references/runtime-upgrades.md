# Node.js Runtime and Extension maintenance

The default Node.js Runtime uses the same Extension, protocol contracts, and Actions as
the optional `rust` branch. Never silently switch Runtime engines or overwrite the signed-in
Chrome profile. The default Node.js Runtime is not a published npm release.

## Runtime-only upgrade

```sh
webhelm restart-state
webhelm upgrade --from /absolute/path/to/reviewed/nodejs-checkout
```

Use a reviewed checkout with dependencies already installed. The Runtime is
staged in a content-addressed directory and activated through a pointer.
Normal upgrades preserve an installed Extension and reuse managed Chrome.
A restart-tolerant Workspace (`blockRuntimeRestart: false`) may hand off a
quiescent single-tab Session, keeping its original Session and Tab ID.
Active calls, unknown leases, Design Mode, pending human action, and local
file server ownership prevent normal restart. Verify before retrying a
failed handoff; do not remove unresolved ownership receipts.

Migration from Rust to Node also honors this Workspace exemption. Its
committed single-tab Session receipt is translated after the old owner exits;
the Node daemon must adopt the original Session and Tab before admission
reopens. An ambiguous migration retains its switch journal for recovery.
Migrating resident Sessions in the reverse direction is not yet validated.

`webhelm upgrade` checks only the future independent webhelm-nodejs npm package. Until a
compatible published release is available, use the explicit local source.
`--force` deliberately skips Session/Queue readiness checks and may terminate
Sessions. Never use it automatically or for silent-upgrade acceptance.

## Independent Extension update

```sh
webhelm extension upgrade
```

The existing Runtime remains running. The command stages its bundled
Extension and reloads the MV3 worker directly with `chrome.runtime.reload()`.
A one-time 3.0.14 migration moves verified, non-active legacy Idle Tabs to
the stable loopback origin configured by `idlePort` in `settings.json`. Legacy Profiles retain 19481; new Profiles allocate a port once. Subsequent reloads do not park or navigate Tabs.
Other Extension-origin pages may still close during Chrome reload.
Do not use a shared source checkout as a production Extension directory.

No live Chrome focus or Windows acceptance is implied by the unit tests.
See the maintainer parity document for the current verification boundary.
