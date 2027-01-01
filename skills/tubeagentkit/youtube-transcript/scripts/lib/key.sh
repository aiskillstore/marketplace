# shellcheck shell=bash
# Sourced by every script in scripts/. Loads the API key from
# YOUTUBE_TRANSCRIPT_API_KEY, or from the file save_key.sh writes, so the key
# survives new sessions and sandboxed agent shells that don't inherit env vars.

# Empty when HOME is not set, so nothing outside the user's home is ever read.
KEY_FILE="${HOME:+$HOME/.config/getyoutubetranscript/api_key}"
# shellcheck disable=SC2034 # API_BASE is consumed by sourcing callers.
API_BASE="https://getyoutubetranscript.com/api/v1"

if [ -z "${YOUTUBE_TRANSCRIPT_API_KEY:-}" ] && [ -e "${KEY_FILE%/*}" ] && { [ ! -x "${KEY_FILE%/*}" ] || { [ -e "$KEY_FILE" ] && [ ! -r "$KEY_FILE" ]; }; }; then
    echo "Error: ${KEY_FILE} cannot be read, so it is not known whether a key is saved. Check its permissions; do not set up a new key." >&2
    exit 1
fi

# Root is let through: a container often mounts a home folder that belongs to another user.
if [ -z "${YOUTUBE_TRANSCRIPT_API_KEY:-}" ] && [ -e "$KEY_FILE" ] && { [ ! -f "$KEY_FILE" ] || { [ ! -O "$KEY_FILE" ] && [ "$(id -u)" != 0 ]; }; }; then
    echo "Error: ${KEY_FILE} is not a regular file that belongs to you, so it was not read. Do not set up a new key." >&2
    exit 1
fi

if [ -z "${YOUTUBE_TRANSCRIPT_API_KEY:-}" ] && [ -r "$KEY_FILE" ]; then
    YOUTUBE_TRANSCRIPT_API_KEY="$(LC_ALL=C tr -d '[:space:]' < "$KEY_FILE")"
fi

if [ -z "${YOUTUBE_TRANSCRIPT_API_KEY:-}" ]; then
    echo "Error: no API key yet. Run scripts/request_code.sh <email>, then scripts/save_key.sh <email> with the emailed code (see SKILL.md, 'API key setup')." >&2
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
# printf is a shell builtin, so it does not show up there either. -q (it must come
# first) skips ~/.curlrc, so personal curl settings cannot log or redirect the request.
# -S prints network errors even when a script passes -s.
api_curl() {
    printf 'header = "Authorization: Bearer %s"\n' "$YOUTUBE_TRANSCRIPT_API_KEY" | curl -q -S --proto '=https' --config - "$@"
}
