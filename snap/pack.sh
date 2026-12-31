#!/bin/bash
# Build classic snaps from the publisher's verified APT downloads on Ubuntu.
set -euo pipefail
src=$(realpath "$1")
out=$(realpath -m "$2")
mkdir -p "$out"
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
cd "$tmp"
arch=${3:-amd64}
case "$arch" in
  amd64) apps=(apkstudio hooman) ;;
  arm64) apps=(hooman) ;;
  *) echo "Unsupported architecture $arch" >&2; exit 1 ;;
esac
for id in "${apps[@]}"; do
  if [ "$id" = apkstudio ]; then
    ver=7.0.1; lic=LGPL-3.0-only; title='APK Studio'
    desc='Inspect Android apps, edit resources and rebuild APKs using your local Android tools.'
    summary='Desktop IDE for Android application packages'
    bin=opt/apkstudio/usr/bin/apkstudio
    deb=apkstudio_7.0.1-1_amd64.deb
    icon=apkstudio; appdir=apkstudio
  else
    ver=1.79.0; lic=MIT; title=Hooman
    desc='Edit files, run tests and review changes in local projects with a local or hosted model.'
    summary='Local-first AI coding agent'
    bin=opt/Hooman/hooman-desktop
    deb="hooman-desktop_1.79.0_${arch}.deb"
    icon=hooman-desktop; appdir=Hooman
  fi
  mkdir -p "$id"/meta/gui
  dpkg-deb -x "$src/$deb" "$id/root"
  mv "$id/root/opt" "$id/opt"
  if [ "$id" = hooman ]; then
    # npm's bundled commands can point to absolute paths on the CI runner.
    npm="$id/opt/Hooman/resources/runtime/node_modules/npm/node_modules"
    for link in "$npm"/.bin/*; do
      [ -L "$link" ] || continue
      target=$(readlink "$link")
      case "$target" in
        /opt/hostedtoolcache/node/*/lib/node_modules/npm/node_modules/*)
          rel=${target#*/lib/node_modules/npm/node_modules/}
          test -f "$npm/$rel"
          ln -sfn "../$rel" "$link"
          ;;
      esac
    done
    while IFS= read -r -d '' link; do
      case "$(realpath -e "$link")" in
        "$tmp/$id"/*) ;;
        *) echo "Broken or external link: $link" >&2; exit 1 ;;
      esac
    done < <(find "$id" -type l -print0)
  fi
  img=$(find "$id/root/usr/share/icons" -name "$icon.png" | sort -Vr | head -1)
  install -m644 "$img" "$id/meta/gui/icon.png"
  mv "$id/root" "$tmp/$id-extra"
  if [ -e "$id/opt/$appdir/chrome-sandbox" ]; then chmod 0755 "$id/opt/$appdir/chrome-sandbox"; fi
  cat > "$id/meta/snap.yaml" <<EOF
name: $id
title: $title
version: '$ver'
summary: $summary
description: |
  $desc
license: $lic
base: core24
grade: stable
confinement: classic
architectures: [$arch]
apps:
  $id:
    command: $bin
EOF
  cat > "$id/meta/gui/$id.desktop" <<EOF
[Desktop Entry]
Type=Application
Name=$title
Exec=$id %F
Icon=\${SNAP}/meta/gui/icon.png
Terminal=false
Categories=Development;
EOF
  snap pack --check-skeleton "$id"
  snap pack --compression=xz "$id" "$out"
done
