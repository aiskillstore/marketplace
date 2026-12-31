#!/bin/bash
# Step 2 of API key setup: gets the API key and saves it without ever printing
# it. Two ways in:
#   - with <email>, and the 6-digit code that request_code.sh had emailed:
#     exchanges it for an API key (creates the account if it is new). The code
#     expires 10 minutes after it was sent and works once;
#   - with no email: takes a key the user created at
#     https://getyoutubetranscript.com/dashboard.
# The code or key is read from standard input. In a terminal the script asks for
# it with a hidden prompt, so it is not shown and not kept in shell history.
# Neither is ever a command-line argument, for this script or for curl (request
# bodies go through --data @-, the Authorization header through --config -).
#
# The key is written to ~/.config/getyoutubetranscript/api_key (mode 600), which
# every script in scripts/ reads. If that file already holds a different key,
# nothing changes unless you pass --replace (ask the user first). Everything that
# could stop the key from being saved is checked before the code is used. On
# failure only the server's error code and message are shown.
#
# --name "<name>" (optional, only if the user offered one) is stored as the
# account's display name when the account has none yet.
#
# Usage:
#   ./save_key.sh <email> [--name "<name>"] [--replace]     (code on standard input or typed)
#   ./save_key.sh [--replace]                               (key on standard input or typed)
set -euo pipefail

fail() {
    echo "Error: $1" >&2
    exit 1
}

REPLACE=0
NAME=""
EMAIL=""
while [ "$#" -gt 0 ]; do
    case "$1" in
        --replace) REPLACE=1 ;;
        --name)
            case "${2:-}" in
                ""|--*) fail "--name needs a name after it. Nothing was changed." ;;
            esac
            NAME="$2"
            shift
            ;;
        --name=*) NAME="${1#--name=}" ;;
        --*) fail "unknown option $1. Nothing was changed." ;;
        *@*)
            [ -z "$EMAIL" ] || fail "more than one email address. Nothing was changed."
            EMAIL="$1"
            ;;
        *) fail "the only argument besides options is an email address. A code or an API key is never an argument: pipe it in, or run this in a terminal and type it when asked. Nothing was changed." ;;
    esac
    shift
done

. "$(dirname "$0")/lib/json.sh"

case "${HOME:-}" in
    /*) ;;
    *) fail "HOME is not set to a full path, so there is no place to save the key." ;;
esac

API_BASE="https://getyoutubetranscript.com/api/v1"
KEY_DIR="$HOME/.config/getyoutubetranscript"
KEY_FILE="$KEY_DIR/api_key"
USER_AGENT="User-Agent: youtube-transcript-skill/1.3"

# The key file and its folder must be the user's own, not links to somewhere else.
if [ -L "$KEY_DIR" ] || [ -L "$KEY_FILE" ] || { [ -e "$KEY_DIR" ] && [ ! -O "$KEY_DIR" ]; }; then
    fail "${KEY_DIR} or the key file in it is a link or belongs to another user. Nothing was saved."
fi
if [ -e "$KEY_DIR" ] && { [ ! -d "$KEY_DIR" ] || [ ! -r "$KEY_DIR" ] || [ ! -w "$KEY_DIR" ] || [ ! -x "$KEY_DIR" ]; }; then
    fail "${KEY_DIR} cannot be opened, so it may already hold a key. Nothing was changed."
fi

# "Saved" includes a file that cannot be read: it may hold a key all the same.
SAVED_KEY=""
HAS_SAVED=0
if [ -e "$KEY_FILE" ]; then
    if [ -r "$KEY_FILE" ]; then
        SAVED_KEY="$(LC_ALL=C tr -d '[:space:]' < "$KEY_FILE")"
        [ -z "$SAVED_KEY" ] || HAS_SAVED=1
    else
        HAS_SAVED=1
    fi
fi
stop_if_saved() {
    if [ "$HAS_SAVED" = 1 ] && [ "$REPLACE" = 0 ]; then
        fail "another API key is already saved in ${KEY_FILE}. Nothing was changed. If the user wants to replace it, run this again with --replace."
    fi
}

# With an email, stop here: later the single-use code would already be spent.
[ -z "$EMAIL" ] || stop_if_saved

# Prove that the key can be saved before asking for anything. The key goes into
# this private file first and is then moved into place in one step; if the script
# stops early, the file is removed.
umask 077
NEW_FILE=""
trap '[ -z "$NEW_FILE" ] || rm -f "$NEW_FILE"' EXIT
{ mkdir -p "$KEY_DIR" && chmod 700 "$KEY_DIR" && NEW_FILE="$(mktemp "$KEY_DIR/.api_key.XXXXXX")"; } 2>/dev/null \
    || fail "cannot write to ${KEY_DIR}. Nothing was saved and no code was used."

save() {
    { printf '%s\n' "$1" > "$NEW_FILE" && chmod 600 "$NEW_FILE" && mv -f "$NEW_FILE" "$KEY_FILE"; } \
        || fail "could not write ${KEY_FILE}. The key was not saved."
    NEW_FILE=""
    echo "Saved the API key to ${KEY_FILE} (readable only by you)."
}

# Reads the code or key without its spaces: a hidden prompt in a terminal
# (empty lines are skipped), otherwise standard input.
read_secret() {
    local secret=""
    if [ -t 0 ]; then
        printf '%s (hidden): ' "$1" >&2
        while [ -z "$secret" ]; do
            IFS= read -rs secret || break
        done
        echo >&2
    else
        secret="$(cat)"
    fi
    printf '%s' "$secret" | LC_ALL=C tr -d '[:space:]'
}

# The credits call is free and prints the balance, not the key. The Authorization
# header reaches curl on standard input.
read_balance() {
    printf 'header = "Authorization: Bearer %s"\n' "$1" \
        | curl -q -sS --proto '=https' --config - "${API_BASE}/credits" -H "$USER_AGENT"
}

if [ -n "$EMAIL" ]; then
    CODE="$(read_secret "6-digit code from the email")"
    [ -n "$CODE" ] || fail "no code. Pipe the 6-digit code in, or run this in a terminal and type it when asked."
    RESPONSE="$(printf '{"email": "%s", "otp": "%s", "name": "%s"}' "$(json_escape "$EMAIL")" "$(json_escape "$CODE")" "$(json_escape "$NAME")" \
        | curl -q -sS --proto '=https' -X POST "${API_BASE}/signup/verify" \
            -H "Content-Type: application/json" -H "$USER_AGENT" --data @-)" \
        || fail "no answer from getyoutubetranscript.com. Nothing was saved. Try again; if the code is refused then, ask for a new one."
    KEY="$(printf '%s' "$RESPONSE" | sed -n 's/.*"api_key" *: *"\(sk_live_[A-Za-z0-9_-]*\)".*/\1/p')"
    [ -n "$KEY" ] || fail "could not verify the code ($(json_error_summary "$RESPONSE"))."
    # The server shows a new key only once, so save it before anything else can fail.
    save "$KEY"
    BALANCE="$(read_balance "$KEY")" || BALANCE=""
    case "$BALANCE" in
        *'"success":true'*) echo "$BALANCE" ;;
        *) echo "Note: the key is saved, but the balance could not be read just now. Run scripts/check_credits.sh later." >&2 ;;
    esac
else
    KEY="$(read_secret "API key")"
    case "$KEY" in
        sk_live_*) ;;
        *) fail "expected an API key starting with sk_live_ on standard input, or <email> as the argument and the code on standard input. Nothing was saved." ;;
    esac
    case "$KEY" in
        *[!A-Za-z0-9_-]*) fail "the API key has unexpected characters. Nothing was saved." ;;
    esac
    [ "$KEY" = "$SAVED_KEY" ] || stop_if_saved
    BALANCE="$(read_balance "$KEY")" || fail "no answer from getyoutubetranscript.com, so the key could not be checked. Nothing was saved."
    case "$BALANCE" in
        *'"success":true'*) ;;
        *) fail "the key check failed ($(json_error_summary "$BALANCE")). Nothing was saved." ;;
    esac
    save "$KEY"
    echo "$BALANCE"
fi

if [ -n "${YOUTUBE_TRANSCRIPT_API_KEY:-}" ] && [ "$YOUTUBE_TRANSCRIPT_API_KEY" != "$KEY" ]; then
    echo "Note: YOUTUBE_TRANSCRIPT_API_KEY is set to a different key and is used instead of the saved one. Remove it from the shell or its startup file to use the saved key." >&2
fi
if [ -e "$KEY_DIR/api_key.previous" ]; then
    echo "Note: an older version of this script left a former key in ${KEY_DIR}/api_key.previous. The user can delete that file." >&2
fi
