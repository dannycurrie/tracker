#!/bin/bash
# Checks that the anon key alone can't read or write the tracker tables.
# Safe against the live DB, locked or not: the updates and deletes match no
# rows, and the inserts break a constraint.
set -euo pipefail
cd "$(dirname "$0")/.."

env_value() { grep -E "^$1=" .env | tail -1 | cut -d= -f2- | tr -d "\"'\r"; }
URL="$(env_value EXPO_PUBLIC_SUPABASE_URL)/rest/v1"
KEY="$(env_value EXPO_PUBLIC_SUPABASE_ANON_KEY)"
NO_ROW="id=eq.00000000-0000-0000-0000-000000000000"
failed=0

# 42501 is Postgres's "permission denied". Anything else means the request got
# past the permission check, or never reached the database.
check() {
  local label=$1; shift
  local body
  body=$(curl -sS -H "apikey: $KEY" -H "Authorization: Bearer $KEY" -H 'Content-Type: application/json' "$@") || body='request failed'
  if [[ $body == *'"42501"'* ]]; then
    echo "blocked   $label"
  else
    echo "NOT BLOCKED  $label"
    failed=1
  fi
}

for table in goals metrics log_entries nudges why_messages; do
  case $table in
    goals) bad_row='{"name":"","year":2027}' ;;
    metrics) bad_row='{"name":"","type":"timed","timeframe":"weekly"}' ;;
    log_entries) bad_row='{"id":"00000000-0000-0000-0000-000000000000","metric_id":"00000000-0000-0000-0000-000000000000","value":0,"logged_at":"2027-01-01T00:00:00Z"}' ;;
    nudges | why_messages) bad_row='{"id":"00000000-0000-0000-0000-000000000000"}' ;;
  esac
  check "read $table" "$URL/$table?select=id&limit=1"
  check "insert $table" -X POST -d "$bad_row" "$URL/$table"
  check "update $table" -X PATCH -d '{"id":"00000000-0000-0000-0000-000000000000"}' "$URL/$table?$NO_ROW"
  check "delete $table" -X DELETE "$URL/$table?$NO_ROW"
done

[[ $failed == 0 ]] && echo "Locked down." || { echo "Not locked down."; exit 1; }
