#!/usr/bin/env bash
set -euo pipefail
source release/key.sh
key=AE7B9C35B237FF478517BA8B033419374398D7CC
cd output
# Preserve existing entries and never replace a binary already referenced by clients.
cp ../prior/Packages Packages
for file in *.deb; do
  if grep -Fxq "Filename: ./$file" ../prior/Packages; then continue; fi
  if [[ $PUBLISH == true ]]; then
    if gh release view apt --json assets --jq '.assets[].name' | grep -Fx "$file"; then
      # Recover an interrupted upload. Only reuse the same bytes.
      digest=$(gh release view apt --json assets --jq ".assets[] | select(.name==\"$file\") | .digest")
      echo "${digest#sha256:}  $file" | sha256sum -c -
    else
      gh release upload apt "$file"
    fi
  fi
  mkdir scan
  ln "$file" "scan/$file"
  (cd scan && dpkg-scanpackages --multiversion . /dev/null) >> Packages
  rm "scan/$file"
  rmdir scan
done
gzip -9nc Packages >Packages.gz
{
  echo 'Origin: Vaibhav Pandey'
  echo 'Label: APK Studio and Hooman'
  echo 'Architectures: amd64 arm64'
  echo "Date: $(date -Ru)"
  echo 'SHA256:'
  for file in Packages Packages.gz; do printf ' %s %16s %s\n' "$(sha256sum "$file"|cut -d' ' -f1)" "$(stat -c %s "$file")" "$file"; done
} >Release
"$GNUPGHOME/sign" -u "$key" --clearsign -o InRelease Release
"$GNUPGHOME/sign" -u "$key" -abs -o Release.gpg Release
for sig in InRelease Release.gpg; do
  args=("$sig")
  if [[ $sig == Release.gpg ]]; then args+=(Release); fi
  gpgv --keyring "$PWD/../prior/vaibhavpandey.gpg" "${args[@]}"
done
if [[ $PUBLISH == true ]] && ! cmp -s Packages ../prior/Packages; then
  backup="Packages-$(sha256sum ../prior/Packages | cut -d' ' -f1)"
  if ! gh release view apt --json assets --jq '.assets[].name' | grep -Fx "$backup"; then
    cp ../prior/Packages "$backup"
    gh release upload apt "$backup"
  fi
  gh release upload apt Packages Packages.gz Release Release.gpg --clobber
  gh release upload apt InRelease --clobber
fi
