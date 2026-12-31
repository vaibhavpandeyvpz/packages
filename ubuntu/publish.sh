#!/usr/bin/env bash
set -euo pipefail
source release/key.sh
key=CE2A01657759B68E301509B64CEC7280A947B0D3
cd output
changes="${NAME}_$VERSION-1~ppa1~resolute1_source.changes"
grep -Fx "Source: $NAME" "$changes"
grep -Fx "Distribution: resolute" "$changes"
debsign -p"$GNUPGHOME/sign" -k"$key" "$changes"
gpg --export "$key" > "$GNUPGHOME/upload.gpg"
for file in *.dsc *.buildinfo "$changes"; do gpgv --keyring "$GNUPGHOME/upload.gpg" "$file"; done
dscverify --no-default-keyrings --keyring "$GNUPGHOME/upload.gpg" "$changes"
args=(-s)
if [[ $PUBLISH == true ]]; then args=(); fi
dput "${args[@]}" "ppa:vaibhavpandeyvpz/$APP" "$changes"
