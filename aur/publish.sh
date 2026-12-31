#!/usr/bin/env bash
set -euo pipefail
dir="aur/$NAME-bin"
cp output/PKGBUILD "$dir/"
cp output/SRCINFO "$dir/.SRCINFO"
git add "$dir/PKGBUILD" "$dir/.SRCINFO"
if ! git diff --cached --quiet; then
  git config user.name 'github-actions[bot]'
  git config user.email '41898282+github-actions[bot]@users.noreply.github.com'
  git commit -m "Update $NAME-bin to $VERSION"
  git pull --rebase origin main
  git push origin HEAD:main
fi
tag="arch-$APP-$VERSION"
if gh release view "$tag" --json assets --jq '.assets[].name' > existing; then
  for file in output/*.pkg.tar.zst; do
    if ! grep -Fxq "$(basename "$file")" existing; then gh release upload "$tag" "$file"; fi
  done
  gh release edit "$tag" --draft=false --latest=false
else
  gh release create "$tag" --target "$(git rev-parse HEAD)" --latest=false \
    --title "$NAME $VERSION for Arch Linux" --notes "Verify the package digest before installing with pacman -U." output/*.pkg.tar.zst
fi
