#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")"
for target in Phone Watch; do
  dir="$target/Assets.xcassets/AppIcon.appiconset"
  mkdir -p "$dir"
  platform=ios
  [[ "$target" != Watch ]] || platform=watchos
  echo '{"info":{"author":"xcode","version":1}}' > "$target/Assets.xcassets/Contents.json"
  echo '{"images":[{"filename":"Icon.png","idiom":"universal","platform":"'"$platform"'","size":"1024x1024"}],"info":{"author":"xcode","version":1}}' > "$dir/Contents.json"
  cp Icon.png "$dir/"
done
mark=Phone/Assets.xcassets/BeltMark.imageset
mkdir -p "$mark"
cp ../public/belt-192.png "$mark/mark.png"
echo '{"images":[{"filename":"mark.png","idiom":"universal","scale":"3x"}],"info":{"author":"xcode","version":1}}' > "$mark/Contents.json"
xcodegen generate
args=(-project Bootcamp.xcodeproj -scheme Bootcamp -configuration Release -destination 'generic/platform=iOS' CURRENT_PROJECT_VERSION="${GITHUB_RUN_NUMBER:-1}")
if [[ "${1:-}" != testflight ]]; then
  xcodebuild "${args[@]}" CODE_SIGNING_ALLOWED=NO build
  exit
fi
: "${APPLE_TEAM_ID:?}" "${ASC_ISSUER_ID:?}" "${ASC_KEY_ID:?}" "${ASC_PRIVATE_KEY:?}"
umask 077
d=$(mktemp -d)
trap 'rm -rf "$d"' EXIT
ASC_KEY_ID=$(printf %s "$ASC_KEY_ID" | tr -d '[:space:]')
ASC_ISSUER_ID=$(printf %s "$ASC_ISSUER_ID" | tr -d '[:space:]')
APPLE_TEAM_ID=$(printf %s "$APPLE_TEAM_ID" | tr -d '[:space:]')
key="$d/AuthKey_$ASC_KEY_ID.p8"
node check-apple.mjs "$key"
unset ASC_PRIVATE_KEY
auth=(-allowProvisioningUpdates -authenticationKeyPath "$key" -authenticationKeyID "$ASC_KEY_ID" -authenticationKeyIssuerID "$ASC_ISSUER_ID")
# Preserve target entitlements with local ad hoc signatures during archive.
# Request Apple distribution signing only at export, without development devices.
xcodebuild "${args[@]}" DEVELOPMENT_TEAM="$APPLE_TEAM_ID" CODE_SIGN_STYLE=Automatic \
  CODE_SIGN_IDENTITY=- AD_HOC_CODE_SIGNING_ALLOWED=YES -archivePath "$d/Bootcamp.xcarchive" archive
plutil -create xml1 "$d/export.plist"
plutil -insert method -string app-store-connect "$d/export.plist"
plutil -insert destination -string upload "$d/export.plist"
plutil -insert teamID -string "$APPLE_TEAM_ID" "$d/export.plist"
plutil -insert signingStyle -string automatic "$d/export.plist"
xcodebuild -exportArchive -archivePath "$d/Bootcamp.xcarchive" -exportOptionsPlist "$d/export.plist" -exportPath "$d/export" "${auth[@]}"
