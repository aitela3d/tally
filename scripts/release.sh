#!/bin/bash
# Builds a downloadable Tally.dmg for a GitHub release.
# The app is ad-hoc signed (no paid Apple Developer account, so not notarized): on first launch the
# user confirms it once in System Settings → Privacy & Security → Open Anyway.
set -euo pipefail
cd "$(dirname "$0")/.."
OUT=build/release DERIVED=build/DerivedData.release.noindex
mkdir -p "$OUT" build/logs
echo "==> Screens"; npm run build:mac > build/logs/web.log 2>&1 || { tail -20 build/logs/web.log; exit 1; }
echo "==> App (ad-hoc signed, stripped)"; xcodegen generate --quiet
# Stripping removes debug symbols, which also carry absolute build paths of the machine.
xcodebuild -project Tally.xcodeproj -scheme Tally -configuration Release -destination 'platform=macOS,arch=arm64' -derivedDataPath "$DERIVED" \
    CODE_SIGN_STYLE=Manual CODE_SIGN_IDENTITY=- DEVELOPMENT_TEAM= PROVISIONING_PROFILE_SPECIFIER= \
    DEPLOYMENT_POSTPROCESSING=YES STRIP_INSTALLED_PRODUCT=YES STRIP_STYLE=non-global COPY_PHASE_STRIP=YES \
    build > build/logs/release-dmg.log 2>&1 || { grep -E "error:" build/logs/release-dmg.log | head -20; exit 1; }
APP="$DERIVED/Build/Products/Release/Tally.app"
codesign --verify --deep --strict "$APP"
echo "==> Checking that no local paths are left in the app"
if grep -rlaF "$HOME" "$APP" | head -5 | grep .; then echo "FAILED: the app still contains local paths."; exit 1; fi
echo "==> Packaging"
STAGE=$(mktemp -d); trap 'rm -rf "$STAGE"' EXIT
ditto "$APP" "$STAGE/Tally.app"; ln -s /Applications "$STAGE/Applications"; rm -f "$OUT/Tally.dmg"
hdiutil create -volname Tally -srcfolder "$STAGE" -format UDZO -imagekey zlib-level=9 "$OUT/Tally.dmg" -quiet
hdiutil verify "$OUT/Tally.dmg" -quiet
echo "Tally $(defaults read "$PWD/$APP/Contents/Info" CFBundleShortVersionString) → $OUT/Tally.dmg ($(du -h "$OUT/Tally.dmg" | cut -f1))"
shasum -a 256 "$OUT/Tally.dmg"
# The built copy must not compete with the installed one in Spotlight and Applications.
/System/Library/Frameworks/CoreServices.framework/Frameworks/LaunchServices.framework/Support/lsregister -u "$PWD/$APP" > /dev/null 2>&1 || true
rm -rf "$APP"
