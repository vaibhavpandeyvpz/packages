#!/usr/bin/env bash
# Source only in the isolated signing job.
set -euo pipefail
export GNUPGHOME
GNUPGHOME=$(mktemp -d)
trap 'gpgconf --kill gpg-agent || true; rm -rf "$GNUPGHOME"' EXIT
printf '%s\n' "$SIGNING_KEY" | gpg --batch --import
printf '%s' "$SIGNING_PASSWORD" >"$GNUPGHOME/pass"
unset SIGNING_PASSWORD SIGNING_KEY
cat >"$GNUPGHOME/sign" <<'EOF'
#!/bin/sh
exec gpg --batch --pinentry-mode loopback --passphrase-file "$GNUPGHOME/pass" "$@"
EOF
chmod 700 "$GNUPGHOME/sign"
