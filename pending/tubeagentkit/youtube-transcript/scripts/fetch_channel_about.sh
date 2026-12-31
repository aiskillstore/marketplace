#!/bin/bash
# Gets a channel's About panel (GET /channel/about). 1 credit per successful call.
#
# Usage:
#   YOUTUBE_TRANSCRIPT_API_KEY=sk_live_... ./fetch_channel_about.sh <@handle_or_url_or_id>
#
# Prints JSON: data.total_views, data.videos, data.subscribers, data.joined_date,
# data.joined_text, data.country and data.links.
set -euo pipefail

CHANNEL="${1:?Usage: fetch_channel_about.sh <@handle_or_url_or_id>}"

source "$(dirname "$0")/lib/key.sh"

api_curl -s -G "${API_BASE}/channel/about" \
    --data-urlencode "channel=${CHANNEL}"
