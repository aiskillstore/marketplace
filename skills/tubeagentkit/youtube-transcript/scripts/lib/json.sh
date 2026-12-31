# shellcheck shell=bash
# Sourced by request_code.sh and save_key.sh. Escapes a value we did not choose
# (an email, a name, a code) for use inside a JSON string: backslashes and
# double quotes are escaped, control characters become spaces.
json_escape() {
    printf '%s' "$1" | tr '\000-\037' ' ' | sed -e 's/\\/\\\\/g' -e 's/"/\\"/g'
}

# Prints only the "code" and "message" fields of an API error response, so an
# error never echoes the raw body (which on a success path can hold a key).
json_error_summary() {
    local code message
    code="$(printf '%s' "$1" | sed -n 's/.*"code" *: *"\([A-Za-z0-9_]*\)".*/\1/p' | head -n 1)"
    message="$(printf '%s' "$1" | sed -n 's/.*"message" *: *"\([^"]*\)".*/\1/p' | head -n 1)"
    printf '%s%s' "${code:-UNKNOWN}" "${message:+: $message}"
}
