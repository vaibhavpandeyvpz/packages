#!/usr/bin/env bash
set -euo pipefail
mkdir prior
cd prior
gh release download apt -p InRelease -p vaibhavpandey.gpg
echo 'a266d564444e3f875f4defa54632d02b8096084b312ffafb15b484225f79d822  vaibhavpandey.gpg' | sha256sum -c -
gpgv --keyring "$PWD/vaibhavpandey.gpg" --output Release InRelease
hash=$(awk '$3 == "Packages" && length($1)==64 {print $1}' Release)
[[ $hash =~ ^[a-f0-9]{64}$ ]]
if ! gh release download apt -p Packages || [[ $(sha256sum Packages | cut -d' ' -f1) != "$hash" ]]; then
  # An interrupted metadata replacement can leave the previous InRelease in place.
  gh release download apt -p "Packages-$hash"
  mv "Packages-$hash" Packages
fi
echo "$hash  Packages" | sha256sum -c -
