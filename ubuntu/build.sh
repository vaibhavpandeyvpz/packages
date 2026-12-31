#!/usr/bin/env bash
# Run as a normal user on Ubuntu 26.04 with the build dependencies in debian/control.
set -euo pipefail
src=$(realpath "$1")
out=$(realpath -m "$2")
here=$(dirname "$(realpath "$0")")
mkdir -p "$out"
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
cd "$tmp"
ver=7.0.1
hex=$(git -C "$src" rev-parse "v$ver:QHexView")
git -C "$src" archive --prefix="apkstudio-$ver/" "v$ver" | tar xf -
git -C "$src/QHexView" archive --prefix="apkstudio-$ver/QHexView/" "$hex" | tar xf -
tar cJf "apkstudio_${ver}.orig.tar.xz" "apkstudio-$ver"
cd "apkstudio-$ver"
cp -r "$here/apkstudio/debian" .
chmod +x debian/rules
dpkg-buildpackage -S -us -uc
cp ../apkstudio*{.xz,.dsc,.changes,.buildinfo} "$out/"
dpkg-buildpackage -b -us -uc -j3
cp ../apkstudio_*.deb "$out/"
