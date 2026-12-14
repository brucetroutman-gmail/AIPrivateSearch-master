#!/bin/bash
# Turn the remote test DB connection on or off for this machine. (Who may use it is decided at
# login: only the tester account adm-prem-test@a.com on a machine licensed to the tester customer.)
#
#   tools/testdb.sh status            show which settings are present (values are never printed)
#   tools/testdb.sh on [FILE]         enable; FILE is the DB settings file you were given
#                                     (without FILE, previously disabled settings are re-enabled)
#   tools/testdb.sh off               disable (settings are kept, commented out)
#
# The settings live in /Users/Shared/AIPrivateSearch/.env-aips and are read when the server
# starts, so restart (Start App) after every change.

ENV_FILE="${AIPS_ENV_FILE:-/Users/Shared/AIPrivateSearch/.env-aips}"
KEYS="DB_HOST DB_PORT DB_DATABASE DB_USERNAME DB_PASSWORD"
KEY_PATTERN='DB_(HOST|PORT|DATABASE|USERNAME|PASSWORD)'

usage() { sed -n '2,10p' "$0" | sed 's/^# \{0,1\}//'; exit 1; }

state_of() {
  if grep -q -E "^$1=" "$ENV_FILE" 2>/dev/null; then echo "on"
  elif grep -q -E "^#$1=" "$ENV_FILE" 2>/dev/null; then echo "off (commented out)"
  else echo "missing"; fi
}

show_status() {
  echo "Settings in $ENV_FILE:"
  local on=0
  for key in $KEYS; do
    s=$(state_of "$key"); printf '  %-16s %s\n' "$key" "$s"
    [ "$s" = "on" ] && on=$((on + 1))
  done
  if [ "$on" -eq 5 ]; then echo "Remote test DB: ON"
  elif [ "$on" -eq 0 ]; then echo "Remote test DB: OFF"
  else echo "Remote test DB: INCOMPLETE ($on of 5 settings active)"; fi
}

rewrite_env() { # $1 = new content file; keeps the existing file's owner and permissions
  if [ -f "$ENV_FILE" ]; then cat "$1" > "$ENV_FILE"
  else install -m 600 "$1" "$ENV_FILE"; fi
}

case "$1" in
  status)
    show_status
    ;;
  off)
    [ -f "$ENV_FILE" ] || { echo "No $ENV_FILE; nothing to turn off."; exit 0; }
    tmp=$(mktemp) || exit 1
    sed -E "s/^(${KEY_PATTERN})=/#\1=/" "$ENV_FILE" > "$tmp" && rewrite_env "$tmp"
    rm -f "$tmp"
    show_status
    echo "Restart the app (Start App) for this to take effect."
    ;;
  on)
    tmp=$(mktemp) || exit 1
    if [ -n "$2" ]; then
      [ -f "$2" ] || { echo "Settings file not found: $2"; rm -f "$tmp"; exit 1; }
      for key in $KEYS; do
        grep -q -E "^$key=." "$2" || { echo "Settings file is missing $key"; rm -f "$tmp"; exit 1; }
      done
      { [ -f "$ENV_FILE" ] && grep -v -E "^#?(${KEY_PATTERN})=" "$ENV_FILE"; grep -E "^(${KEY_PATTERN})=" "$2"; } > "$tmp"
    else
      [ -f "$ENV_FILE" ] || { echo "No $ENV_FILE; give the tester settings file: tools/testdb.sh on FILE"; rm -f "$tmp"; exit 1; }
      sed -E "s/^#(${KEY_PATTERN})=/\1=/" "$ENV_FILE" > "$tmp"
    fi
    rewrite_env "$tmp"
    rm -f "$tmp"
    show_status
    echo "Restart the app (Start App) for this to take effect."
    ;;
  *)
    usage
    ;;
esac
