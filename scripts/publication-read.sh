# Only retry GETs. Buffer all pages so a broken request cannot contribute a
# partial status list to the next attempt.
publication_read() {
  local endpoint=$1 attempt response diagnostic
  local -a options=()
  case "$endpoint" in
    "repos/$REPOSITORY/commits/"*/statuses\?per_page=100) options=(--paginate) ;;
    "repos/$REPOSITORY/actions/runs/"*) ;;
    *) return 1 ;;
  esac
  diagnostic=$(mktemp) || return 1
  for attempt in 1 2 3; do
    if response=$(gh api --method GET "${options[@]}" "$endpoint" 2>"$diagnostic"); then
      rm -f "$diagnostic"
      printf '%s\n' "$response"
      return 0
    fi
    if ! grep -Eqi 'TLS handshake timeout|i/o timeout|connection reset by peer|unexpected EOF|context deadline exceeded|HTTP 50[0234]([^0-9]|$)' "$diagnostic"; then
      rm -f "$diagnostic"
      echo 'Publication status read failed without a retryable transport error' >&2
      return 1
    fi
    echo "Transient publication status read failure (attempt $attempt/3)" >&2
    if [ "$attempt" -lt 3 ]; then sleep "$((attempt * 3))"; fi
  done
  rm -f "$diagnostic"
  echo 'transport_exhausted=true' >> "$GITHUB_OUTPUT"
  return 1
}
