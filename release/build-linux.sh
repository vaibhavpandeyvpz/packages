#!/usr/bin/env bash
set -euo pipefail
mkdir input output
repo="https://github.com/vaibhavpandeyvpz/$APP"
if [[ $CHANNEL == arch ]]; then
  docker run --rm -e NAME -e VERSION -v "$PWD/aur:/recipes:ro" -v "$PWD/output:/out" \
    archlinux:base-devel bash /recipes/build.sh
  exit
fi
if [[ $CHANNEL != ppa || $APP == hooman ]]; then
  while read -r hash file; do
    if [[ $CHANNEL == ppa && $file == *arm64.deb ]]; then continue; fi
    curl -fsSL --retry 4 "$repo/releases/download/v$VERSION/$file" -o "input/$file"
    echo "$hash  input/$file" | sha256sum -c -
  done <checksums
fi
if [[ $CHANNEL == ppa ]]; then
  git clone --quiet --depth 1 --branch "v$VERSION" "$repo.git" upstream
  if [[ $APP == apkstudio ]]; then git -C upstream submodule update --init QHexView; fi
  bash ubuntu/build.sh "$VERSION"
  # Test the actual source archive on the target Ubuntu series with networking disabled.
  docker build -t ppa-test -f ubuntu/Dockerfile --build-arg APP="$APP" .
  docker run --rm --network none -v "$PWD/source:/source:ro" -e NAME ppa-test
  mv source/* output/
  exit
fi
if [[ $APP == apkstudio ]]; then
  curl -fsSL --retry 4 "https://raw.githubusercontent.com/vaibhavpandeyvpz/apkstudio/v$VERSION/LICENSE" -o input/apkstudio-LICENSE
fi
bash debian/build.sh input debs "$VERSION"
for file in debs/*.deb; do
  arch=$(dpkg-deb -f "$file" Architecture)
  v=$(dpkg-deb -f "$file" Version)
  [[ $(dpkg-deb -f "$file" Package) == "$NAME" && $file == "debs/${NAME}_${v}_$arch.deb" ]]
  [[ $v == "$VERSION" || ( $APP == apkstudio && $v == "$VERSION-1" ) ]]
  dpkg-deb --fsys-tarfile "$file" | tar tf - > contents
  grep -Fx "./usr/share/applications/$NAME.desktop" contents
  if [[ $CHANNEL == snap ]]; then bash snap/pack.sh debs output "$arch" "$VERSION"; fi
done
if [[ $CHANNEL == apt ]]; then mv debs/*.deb output/; fi
