#!/usr/bin/env bash
set -euo pipefail
mkdir prior
cd prior
gh release download apt -p InRelease -p Packages -p vaibhavpandey.gpg
echo 'a266d564444e3f875f4defa54632d02b8096084b312ffafb15b484225f79d822  vaibhavpandey.gpg' | sha256sum -c -
gpgv --keyring "$PWD/vaibhavpandey.gpg" --output Release InRelease
hash=$(awk '$3 == "Packages" && length($1)==64 {print $1}' Release)
echo "$hash  Packages" | sha256sum -c -
