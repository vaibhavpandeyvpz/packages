#!/usr/bin/env bash
# Run on amd64 with dpkg-dev, curl and gzip. Pass the directory of verified upstream files.
set -euo pipefail
src=$(realpath "$1")
out=$(realpath -m "$2")
mkdir -p "$out"
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
cd "$tmp"
check() { echo "$1  $src/$2" | sha256sum -c -; }
check 46062126ffd7f08b7272b655d08bde25ac83889da88631a4716b9ebe42e6a57e ApkStudio-Linux-x64.AppImage
check 97a04924ea5570f5c9184eeea15499378f2624fe26eabbf66400ba6165a17f66 hoomanjs-desktop-1.79.0-linux-x64.deb
check 4860ce406566b98457bd6a8dd53a0358f9401506ad2a8d024f18aafe8ca38248 hoomanjs-desktop-1.79.0-linux-arm64.deb
cp "$src/ApkStudio-Linux-x64.AppImage" app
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
Version: 7.0.1-1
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
dpkg-deb --root-owner-group -Zxz -z5 --build pkg "$out/apkstudio_7.0.1-1_amd64.deb"
cp "$src/hoomanjs-desktop-1.79.0-linux-x64.deb" "$out/hooman-desktop_1.79.0_amd64.deb"
cp "$src/hoomanjs-desktop-1.79.0-linux-arm64.deb" "$out/hooman-desktop_1.79.0_arm64.deb"
cd "$out"
dpkg-scanpackages --multiversion . /dev/null >Packages
gzip -9nc Packages >Packages.gz
{
  echo 'Origin: Vaibhav Pandey'
  echo 'Label: APK Studio and Hooman'
  echo 'Architectures: amd64 arm64'
  echo "Date: $(date -Ru)"
  echo 'SHA256:'
  for file in Packages Packages.gz; do printf ' %s %16s %s\n' "$(sha256sum "$file"|cut -d' ' -f1)" "$(stat -c %s "$file")" "$file"; done
} >Release
