#!/usr/bin/env bash
# Produce an unsigned source upload. Run the local binary test separately without network access.
set -euo pipefail
root=$PWD
ver=$1
src="$root/upstream"
dir="$NAME-$ver"
mkdir -p source "$dir"
git -C "$src" archive "v$ver" | tar xf - -C "$dir"
if [[ $APP == apkstudio ]]; then
  hex=$(git -C "$src" rev-parse "v$ver:QHexView")
  git -C "$src/QHexView" archive "$hex" | tar xf - -C "$dir/QHexView"
else
  (cd "$dir" && bash "$root/ubuntu/vendor.sh" "$root/input/hoomanjs-desktop-$ver-linux-x64.deb")
fi
XZ_OPT=-0 tar cJf "${NAME}_$ver.orig.tar.xz" "$dir"
cd "$dir"
cp -r "$root/ubuntu/$APP/debian" .
chmod +x debian/rules
if [[ $APP == hooman ]]; then cp LICENSE debian/copyright; fi
cat >debian/changelog <<EOF
$NAME ($ver-1~ppa1~resolute1) resolute; urgency=medium

  * Package upstream release $ver for Ubuntu.

 -- Vaibhav Pandey <contact@vaibhavpandey.com>  $(date -Ru)
EOF
dpkg-buildpackage -S -us -uc -d -sa
cd ..
cp "$NAME"_*{.xz,.dsc,.changes,.buildinfo} source/
