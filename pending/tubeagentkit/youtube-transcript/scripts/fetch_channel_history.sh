#!/bin/bash
# Gets a channel's daily growth history (GET /channel/history). 1 credit per successful call.
#
# Usage:
#   YOUTUBE_TRANSCRIPT_API_KEY=sk_live_... ./fetch_channel_history.sh <@handle_or_url_or_id> [days]
#
# Prints JSON: data.tracking_since and data.points (date, subscribers, total_views, videos), oldest first.
# For a channel not tracked before, this call records today's numbers as the first point and starts tracking it.
set -euo pipefail

CHANNEL="${1:?Usage: fetch_channel_history.sh <@handle_or_url_or_id> [days]}"
DAYS="${2:-365}"

source "$(dirname "$0")/lib/key.sh"

api_curl -s -G "${API_BASE}/channel/history" \
    --data-urlencode "channel=${CHANNEL}" \
    --data-urlencode "days=${DAYS}"
