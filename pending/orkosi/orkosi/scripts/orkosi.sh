#!/usr/bin/env bash
# orkosi.sh - a small curl client for the Orkosi public REST API.
# Needs ORKOSI_API_KEY (Integrations, API in the app); ORKOSI_BASE_URL defaults to https://orkosi.com.
# Exits non-zero on any HTTP error and prints the JSON error envelope on stderr.
set -euo pipefail

BASE_URL="${ORKOSI_BASE_URL:-https://orkosi.com}"
API="${BASE_URL%/}/api/v1/public"

usage() {
  cat <<USAGE
Usage: orkosi.sh <command> [args]

  me                                              Workspace, plan, scopes and credit balance
  products                                        List products
  create-product <name> <description>             Create a product
  tasks <product>                                 List the tasks of a product (id or slug)
  create-task <product> <title> <description>     Create a task on a product
  task <id>                                       One task: status, progress, resolution
  report <id>                                     The report of a task (markdown, PR URL)
  decide <id> <approve|reject|answer> [text]      Approve or reject a pending task, or answer a question
  credits                                         Credit balance (balance, reserved, available)

Environment: ORKOSI_API_KEY (required), ORKOSI_BASE_URL (default https://orkosi.com)
USAGE
}

need_key() {
  if [ -z "${ORKOSI_API_KEY:-}" ]; then
    echo "ORKOSI_API_KEY is not set (create a key under Integrations, API)" >&2
    exit 2
  fi
}

# Escapes a value for a JSON string: backslash, quote, tab, carriage return and newline. The whole value is read
# before anything is replaced, and every sed command is its own -e, so macOS (BSD sed) and Linux (GNU sed) agree.
json_escape() {
  local tab=$'\t' cr=$'\r'
  printf '%s' "$1" | sed -e ':a' -e '$!N' -e '$!ba' \
    -e 's/\\/\\\\/g' -e 's/"/\\"/g' -e "s/$tab/\\\\t/g" -e "s/$cr/\\\\r/g" -e 's/\n/\\n/g'
}

# call <method> <path> [json body]
call() {
  need_key
  local method="$1" path="$2" body="${3:-}" tmp status
  tmp="$(mktemp)"
  if [ -n "$body" ]; then
    status="$(curl -sS -o "$tmp" -w '%{http_code}' -X "$method" "$API$path" \
      -H "Authorization: Bearer $ORKOSI_API_KEY" -H 'Content-Type: application/json' -H 'Accept: application/json' \
      --data "$body")"
  else
    status="$(curl -sS -o "$tmp" -w '%{http_code}' -X "$method" "$API$path" \
      -H "Authorization: Bearer $ORKOSI_API_KEY" -H 'Accept: application/json')"
  fi
  if [ "$status" -ge 400 ]; then
    echo "HTTP $status from $method $path" >&2
    cat "$tmp" >&2
    echo >&2
    rm -f "$tmp"
    exit 1
  fi
  cat "$tmp"
  echo
  rm -f "$tmp"
}

cmd="${1:-}"
[ $# -gt 0 ] && shift

case "$cmd" in
  me) call GET /me ;;
  products) call GET '/products?limit=50' ;;
  create-product)
    [ $# -ge 2 ] || { usage >&2; exit 2; }
    call POST /products "{\"name\":\"$(json_escape "$1")\",\"description\":\"$(json_escape "$2")\"}"
    ;;
  tasks)
    [ $# -ge 1 ] || { usage >&2; exit 2; }
    call GET "/tasks?product_id=$1&limit=50"
    ;;
  create-task)
    [ $# -ge 3 ] || { usage >&2; exit 2; }
    call POST /tasks "{\"product_id\":\"$(json_escape "$1")\",\"title\":\"$(json_escape "$2")\",\"description\":\"$(json_escape "$3")\"}"
    ;;
  task)
    [ $# -ge 1 ] || { usage >&2; exit 2; }
    call GET "/tasks/$1"
    ;;
  report)
    [ $# -ge 1 ] || { usage >&2; exit 2; }
    call GET "/tasks/$1/report"
    ;;
  decide)
    [ $# -ge 2 ] || { usage >&2; exit 2; }
    case "$2" in
      approve|reject) call POST "/tasks/$1/decide" "{\"decision\":\"$2\",\"note\":\"$(json_escape "${3:-}")\"}" ;;
      answer) call POST "/tasks/$1/decide" "{\"decision\":\"answer\",\"answer\":\"$(json_escape "${3:-}")\"}" ;;
      *) echo "decision must be approve, reject or answer" >&2; exit 2 ;;
    esac
    ;;
  credits) call GET /credits ;;
  -h|--help|help|'') usage ;;
  *) echo "Unknown command: $cmd" >&2; usage >&2; exit 2 ;;
esac
