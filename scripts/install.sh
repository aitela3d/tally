#!/bin/bash
# Builds Tally and installs it to Applications in place of the previous version.
# Entries live elsewhere (~/Library/Containers/app.tally.Tally) and survive the update.
set -euo pipefail
cd "$(dirname "$0")/.."
mkdir -p build/logs
echo "==> Screens"; npm run build:mac > build/logs/web.log 2>&1 || { tail -20 build/logs/web.log; exit 1; }
echo "==> App"; xcodegen generate --quiet
xcodebuild -project Tally.xcodeproj -scheme Tally -configuration Release -destination 'platform=macOS,arch=arm64' \
    -derivedDataPath build/DerivedData.noindex -allowProvisioningUpdates build > build/logs/release.log 2>&1 || { grep -E "error:" build/logs/release.log | head -20; exit 1; }
APP=build/DerivedData.noindex/Build/Products/Release/Tally.app
DEST=/Applications/Tally.app
LSREGISTER=/System/Library/Frameworks/CoreServices.framework/Frameworks/LaunchServices.framework/Support/lsregister
codesign --verify --strict "$APP"
if pgrep -xq Tally; then
    echo "==> Closing the running Tally"
    osascript -e 'tell application id "app.tally.Tally" to quit' || true
    for _ in $(seq 1 40); do pgrep -xq Tally || break; sleep 0.25; done
    if pgrep -xq Tally; then echo "Tally did not quit, nothing was installed"; exit 1; fi
fi
# The new version takes the place of the old one in a single step: there is no halfway state.
rm -rf "$DEST.new"; ditto "$APP" "$DEST.new"
rm -rf "$DEST"; mv "$DEST.new" "$DEST"
# The built copy must not compete with the installed one in Spotlight and Applications.
"$LSREGISTER" -u "$PWD/$APP" > /dev/null 2>&1 || true; rm -rf "$APP"
"$LSREGISTER" -f "$DEST" || true
echo "Installed Tally $(defaults read "$DEST/Contents/Info" CFBundleShortVersionString)"
