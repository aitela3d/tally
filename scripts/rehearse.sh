#!/bin/bash
# Runs the Mac app hands-free in a trial folder: rehearse.sh <folder> <script.js> [picture.png] [seconds]. Needs a debug build.
APP=build/DerivedData.noindex/Build/Products/Debug/Tally.app/Contents/MacOS/Tally
OUT=$(mktemp); cd "$(dirname "$0")/.."
TALLY_TRIAL="$1" TALLY_SCRIPT="$(cat "$2")" "$APP" > "$OUT" 2>&1 & P=$!
( sleep "${4:-20}"; kill -9 $P 2> /dev/null ) & W=$!
wait $P; echo "exit $?"; { kill $W; wait $W; } 2> /dev/null
grep -a "^ANSWER\|^MENU" "$OUT"; [ -n "$3" ] && grep -a "^SHOT" "$OUT" | cut -c6- | base64 -d > "$3"; rm -f "$OUT"
