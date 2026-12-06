#!/bin/sh
# Setup from the installed Skill; no full repository checkout is required.
set -eu
skill=$(CDPATH= cd -- "$(dirname -- "$0")/.." && pwd -P)
sh "$skill/scripts/install-global-cli.sh"
WEBHELM_SOURCE_MODE=0 "$skill/bin/webhelm" setup
"$HOME/.local/bin/webhelm" status
