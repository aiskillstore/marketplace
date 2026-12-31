# shellcheck shell=bash
# Sourced by every script in scripts/. Loads the API key from
# YOUTUBE_TRANSCRIPT_API_KEY, or from the file save_key.sh writes, so the key
# survives new sessions and sandboxed agent shells that don't inherit env vars.

KEY_FILE="$HOME/.config/getyoutubetranscript/api_key"
# shellcheck disable=SC2034 # API_BASE is consumed by sourcing callers.
API_BASE="https://getyoutubetranscript.com/api/v1"

if [ -z "${YOUTUBE_TRANSCRIPT_API_KEY:-}" ] && [ -r "$KEY_FILE" ]; then
    YOUTUBE_TRANSCRIPT_API_KEY="$(tr -d '[:space:]' < "$KEY_FILE")"
fi

if [ -z "${YOUTUBE_TRANSCRIPT_API_KEY:-}" ]; then
    echo "Error: no API key yet. Run scripts/request_code.sh <email>, then pipe the emailed code into scripts/save_key.sh <email> (see SKILL.md, 'API key setup')." >&2
    exit 1
fi

case "$YOUTUBE_TRANSCRIPT_API_KEY" in
    *[!A-Za-z0-9_-]*)
        echo "Error: the API key has unexpected characters; check YOUTUBE_TRANSCRIPT_API_KEY or ${KEY_FILE}." >&2
        exit 1
        ;;
esac

# curl with the Authorization header read from standard input (--config -), so
# the key is never a command-line argument and stays out of process listings.
# printf is a shell builtin, so it does not show up there either.
api_curl() {
    printf 'header = "Authorization: Bearer %s"\n' "$YOUTUBE_TRANSCRIPT_API_KEY" | curl --config - "$@"
}
