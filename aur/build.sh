#!/usr/bin/env bash
# Run in an Arch base-devel container without publishing credentials.
set -euo pipefail
useradd -m builder
cp "/recipes/$NAME-bin/PKGBUILD" /home/builder/
cd /home/builder
runuser -u builder -- makepkg --printsrcinfo > /out/SRCINFO
cp PKGBUILD /out/
arches=(x86_64)
if [[ $NAME == hooman-desktop ]]; then arches+=(aarch64); fi
for cpu in "${arches[@]}"; do
  echo "CARCH=$cpu" > .makepkg.conf
  runuser -u builder -- makepkg --cleanbuild --nodeps --nocheck --noconfirm
  pkg="$NAME-bin-$VERSION-1-$cpu.pkg.tar.zst"
  pacman -Qp "$pkg"
  bsdtar -tf "$pkg" > contents
  grep -Fx "usr/bin/$NAME" contents
  grep -Fx "usr/share/applications/$NAME.desktop" contents
  cp "$pkg" /out/
done
