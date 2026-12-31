#!/bin/bash
# Step 2 of API key setup: gets the API key and saves it without ever printing
# it. Two ways in:
#   - with <email>, and the 6-digit code that request_code.sh had emailed on
#     standard input: exchanges it for an API key (creates the account if it
#     is new). The code expires 10 minutes after it was sent;
#   - with no email: reads a key the user created at
#     https://getyoutubetranscript.com/dashboard and pasted, from standard input.
# Neither the code nor the key is ever a command-line argument, for this script
# or for curl (request bodies go through --data @-, the Authorization header
# through --config -), so they stay out of process listings.
# The key is checked against the free /credits endpoint, then written to
# ~/.config/getyoutubetranscript/api_key with mode 600 set explicitly, which
# every script in scripts/ reads. If that file already holds a different key,
# the old one is kept as api_key.previous (also mode 600) and the script says so.
# On failure only the server's error code and message are shown.
#
# Only with --profile (pass it only after the user has explicitly agreed), one
# line is appended to the shell profile (~/.zshrc, ~/.bashrc or ~/.profile):
#   [ -r "<key file>" ] && export YOUTUBE_TRANSCRIPT_API_KEY="$(cat "<key file>")"  # getyoutubetranscript.com
# That line reads the key file; the key itself is not copied into the profile.
#
# --name "<name>" (optional, only if the user offered one) is stored as the
# account's display name when the account has none yet.
#
# Usage:
#   printf '%s' "<6-digit-code>" | ./save_key.sh <email> [--name "<name>"] [--profile]
#   printf '%s' "<api key>" | ./save_key.sh [--profile]
#   ./save_key.sh --profile     (adds the profile line for the key already saved)
set -euo pipefail

UPDATE_PROFILE=0
NAME=""
ARGS=()
while [ "$#" -gt 0 ]; do
    case "$1" in
        --profile) UPDATE_PROFILE=1 ;;
        --name) NAME="${2:-}"; shift ;;
        --name=*) NAME="${1#--name=}" ;;
        *) ARGS+=("$1") ;;
    esac
    shift
done

. "$(dirname "$0")/lib/json.sh"

API_BASE="https://getyoutubetranscript.com/api/v1"
KEY_FILE="$HOME/.config/getyoutubetranscript/api_key"
USER_AGENT="User-Agent: youtube-transcript-skill/1.2"

if [ "${#ARGS[@]}" -ge 2 ]; then
    echo "Error: pass the 6-digit code on standard input, not as an argument: printf '%s' CODE | save_key.sh <email>" >&2
    exit 1
fi

if [ "${#ARGS[@]}" -eq 1 ]; then
    CODE=""
    [ -t 0 ] || CODE="$(tr -d '[:space:]')"
    if [ -z "$CODE" ]; then
        echo "Error: pass the 6-digit code on standard input: printf '%s' CODE | save_key.sh <email>" >&2
        exit 1
    fi
    # The body (with the code) goes to curl on standard input, not as an argument.
    RESPONSE="$(printf '{"email": "%s", "otp": "%s", "name": "%s"}' "$(json_escape "${ARGS[0]}")" "$(json_escape "$CODE")" "$(json_escape "$NAME")" \
        | curl -s -X POST "${API_BASE}/signup/verify" \
            -H "Content-Type: application/json" -H "$USER_AGENT" --data @-)"
    KEY="$(printf '%s' "$RESPONSE" | sed -n 's/.*"api_key" *: *"\(sk_live_[A-Za-z0-9_-]*\)".*/\1/p')"
    if [ -z "$KEY" ]; then
        echo "Error: could not verify the code ($(json_error_summary "$RESPONSE"))." >&2
        exit 1
    fi
else
    KEY=""
    [ -t 0 ] || KEY="$(tr -d '[:space:]')"
    if [ -z "$KEY" ] && [ "$UPDATE_PROFILE" = 1 ] && [ -r "$KEY_FILE" ]; then
        # --profile on its own: add the profile line for the key that is already saved.
        KEY="$(tr -d '[:space:]' < "$KEY_FILE")"
    fi
    case "$KEY" in
        sk_live_*) ;;
        *)
            echo "Error: expected <email> with the code on standard input, or an API key starting with sk_live_ on standard input." >&2
            exit 1
            ;;
    esac
fi

case "$KEY" in
    *[!A-Za-z0-9_-]*)
        echo "Error: the API key has unexpected characters; nothing was saved." >&2
        exit 1
        ;;
esac

# Check the key before saving it (the credits call is free and prints the balance,
# not the key). The Authorization header reaches curl on standard input.
BALANCE="$(printf 'header = "Authorization: Bearer %s"\n' "$KEY" \
    | curl -s --config - "${API_BASE}/credits" -H "$USER_AGENT")"
case "$BALANCE" in
    *'"success":true'*) ;;
    *)
        echo "Error: the key was not accepted, nothing was saved ($(json_error_summary "$BALANCE"))." >&2
        exit 1
        ;;
esac

mkdir -p "$(dirname "$KEY_FILE")"
chmod 700 "$(dirname "$KEY_FILE")"
if [ -r "$KEY_FILE" ] && [ "$(tr -d '[:space:]' < "$KEY_FILE")" != "$KEY" ]; then
    (umask 077 && cp "$KEY_FILE" "${KEY_FILE}.previous")
    # umask only covers new files; an existing backup keeps its old mode unless set here.
    chmod 600 "${KEY_FILE}.previous"
    echo "Kept the key that was saved before as ${KEY_FILE}.previous."
fi
(umask 077 && printf '%s\n' "$KEY" > "$KEY_FILE")
chmod 600 "$KEY_FILE"
echo "Saved the API key to ${KEY_FILE} (readable only by you)."

if [ "$UPDATE_PROFILE" = 1 ]; then
    case "$(basename "${SHELL:-}")" in
        zsh) PROFILE="$HOME/.zshrc" ;;
        bash) PROFILE="$HOME/.bashrc" ;;
        *) PROFILE="$HOME/.profile" ;;
    esac
    LINE="[ -r \"${KEY_FILE}\" ] && export YOUTUBE_TRANSCRIPT_API_KEY=\"\$(cat \"${KEY_FILE}\")\"  # getyoutubetranscript.com"
    if grep -qF "# getyoutubetranscript.com" "$PROFILE" 2>/dev/null; then
        echo "${PROFILE} already loads the key file; left it unchanged."
    else
        printf '\n%s\n' "$LINE" >> "$PROFILE"
        echo "Added one line to ${PROFILE} so new terminals load YOUTUBE_TRANSCRIPT_API_KEY from that file."
    fi
fi

echo "$BALANCE"
