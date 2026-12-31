#!/usr/bin/env bash
# Source only in the isolated signing job.
set -euo pipefail
: "${SIGNING_KEY:?Missing signing key}" "${SIGNING_PASSWORD:?Missing signing passphrase}"
export GNUPGHOME
GNUPGHOME=$(mktemp -d)
trap 'gpgconf --kill gpg-agent || true; rm -rf "$GNUPGHOME"' EXIT
printf '%s\n' "$SIGNING_KEY" | gpg --batch --import
# These two keys were created using PowerShell's CRLF-terminated stdin.
# Reproduce that input exactly when using GnuPG on Linux.
printf '%s\r\n' "${SIGNING_PASSWORD%$'\r'}" >"$GNUPGHOME/pass"
unset SIGNING_PASSWORD SIGNING_KEY
cat >"$GNUPGHOME/sign" <<'EOF'
#!/bin/sh
exec gpg --batch --pinentry-mode loopback --passphrase-file "$GNUPGHOME/pass" "$@"
EOF
chmod 700 "$GNUPGHOME/sign"
