#!/usr/bin/env bash
# The caller verifies release digests before extracting anything.
set -euo pipefail
src=$(realpath "$1")
out=$(realpath -m "$2")
ver=$3
mkdir -p "$out"
if [[ $APP == hooman ]]; then
  cp "$src/hoomanjs-desktop-$ver-linux-x64.deb" "$out/hooman-desktop_${ver}_amd64.deb"
  cp "$src/hoomanjs-desktop-$ver-linux-arm64.deb" "$out/hooman-desktop_${ver}_arm64.deb"
  exit
fi
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
cd "$tmp"
cp "$src"/ApkStudio-*.AppImage app
# Rebuilding an interrupted release must yield the same archive.
export SOURCE_DATE_EPOCH=1609459200
chmod +x app
./app --appimage-extract >/dev/null
mkdir -p pkg/{DEBIAN,opt/apkstudio,usr/bin,usr/share/doc/apkstudio}
cp -a squashfs-root/usr pkg/opt/apkstudio/
chmod -R a+rX pkg/opt
ln -s /opt/apkstudio/usr/bin/apkstudio pkg/usr/bin/apkstudio
install -Dm644 squashfs-root/apkstudio.desktop pkg/usr/share/applications/apkstudio.desktop
sed -i 's/^Name=.*/Name=APK Studio/' pkg/usr/share/applications/apkstudio.desktop
install -Dm644 squashfs-root/apkstudio.png pkg/usr/share/icons/hicolor/512x512/apps/apkstudio.png
install -m644 "$src/apkstudio-LICENSE" pkg/usr/share/doc/apkstudio/copyright
cat >pkg/DEBIAN/control <<EOF
Package: apkstudio
Version: $ver-1
Section: devel
Priority: optional
Architecture: amd64
Maintainer: Vaibhav Pandey <contact@vaibhavpandey.com>
Installed-Size: $(du -sk pkg | cut -f1)
Depends: libc6 (>= 2.35), libstdc++6 (>= 12), libgcc-s1, libgl1, libopengl0, libglx0, libegl1, libfontconfig1, libfreetype6, libx11-6, libx11-xcb1, libxcb1, libxcb-cursor0, libxkbcommon-x11-0, libdbus-1-3, libxext6, libxrender1, libxkbcommon0, zlib1g
Recommends: adb, default-jre, zipalign, apksigner
Homepage: https://vaibhavpandey.com/apkstudio/
Description: Desktop IDE for Android application packages
 Inspect APKs and edit manifests, resources and Smali code.
 Configure external Android tools in APK Studio to rebuild and sign apps.
EOF
dpkg-deb --threads-max=1 --root-owner-group -Zxz -z5 --build pkg "$out/apkstudio_${ver}-1_amd64.deb"
