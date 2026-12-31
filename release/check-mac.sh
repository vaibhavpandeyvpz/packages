#!/usr/bin/env bash
set -euo pipefail
# Homebrew clones the tap, so commit the generated casks only in this temporary checkout.
git -C candidate init -q
git -C candidate add Casks
git -C candidate -c user.name=CI -c user.email=ci@example.invalid commit -qm "Test casks"
brew tap vaibhavpandeyvpz/tap "$PWD/candidate"
IFS=, read -ra targets <<< "$TARGETS"
for id in "${targets[@]}"; do
  case "$id" in
    apkstudio) cask=apk-studio; app="APK Studio" ;;
    hooman) cask=hooman; app=Hooman ;;
    *) exit 1 ;;
  esac
  ref="vaibhavpandeyvpz/tap/$cask"
  brew install --cask "$ref"
  expected=$(brew info --cask --json=v2 "$ref" | jq -r '.casks[0].version')
  actual=$(/usr/libexec/PlistBuddy -c 'Print :CFBundleShortVersionString' "/Applications/$app.app/Contents/Info.plist")
  test "$actual" = "$expected"
  if [[ "$id" == apkstudio ]]; then apkstudio --cli --help; fi
  brew uninstall --cask "$ref"
done
