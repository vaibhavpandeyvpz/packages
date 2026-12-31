#!/usr/bin/env bash
set -euo pipefail
: "${SNAPCRAFT_STORE_CREDENTIALS:?Missing Snap Store credential}"
snapcraft whoami >/dev/null
snapcraft revisions "$APP" >revisions
if [[ $PUBLISH != true ]]; then exit 0; fi
: "${SNAP_ARCHES:?No approved Snap architectures}"
for file in output/*.snap; do
  arch=${file##*_}
  arch=${arch%.snap}
  [[ " $SNAP_ARCHES " == *" $arch "* ]] || continue
  # Reuse the most recent reviewed revision when a previous upload reached the store.
  rev=$(awk -v arch="$arch" -v v="$VERSION" '$3==arch && $4==v && $1+0>max {max=$1} END {print max}' revisions)
  if [[ -n $rev ]]; then
    snapcraft release "$APP" "$rev" stable
  else
    snapcraft upload "$file" --release=stable
  fi
done
