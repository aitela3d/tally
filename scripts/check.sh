#!/bin/bash
# Everything that must pass before a release: types, rules, storage and sync, both screens in the Safari engine, the Mac database.
# Independent parts run at the same time. The two Vite builds do not: they share one lock.
set -uo pipefail
cd "$(dirname "$0")/.."
L=build/logs; mkdir -p "$L"
screens() { npx playwright test > "$L/screens.log" 2>&1 || return 1; npm run build:mac > "$L/web.log" 2>&1 || return 1; }
mac() { xcodegen generate --quiet && xcodebuild test -project Tally.xcodeproj -scheme Tally -destination 'platform=macOS,arch=arm64' -derivedDataPath build/DerivedData.noindex > "$L/mac.log" 2>&1; }
npx tsc --noEmit > "$L/types.log" 2>&1 & A=$!
npx vitest run > "$L/rules.log" 2>&1 & B=$!
screens & C=$!
BAD=0
wait $A && echo "types: ok" || { BAD=1; cat "$L/types.log"; }
wait $B && grep -E "Tests " "$L/rules.log" || { BAD=1; tail -40 "$L/rules.log"; }
wait $C && tail -1 "$L/screens.log" || { BAD=1; tail -40 "$L/screens.log" "$L/web.log"; }
mac && grep -E "Executed [0-9]+ tests" "$L/mac.log" | tail -1 || { BAD=1; grep -E "error:|failed" "$L/mac.log" | head -20; }
exit $BAD
