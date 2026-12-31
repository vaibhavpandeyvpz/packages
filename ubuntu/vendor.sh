#!/usr/bin/env bash
# Freeze the build dependencies. Only the offline build generates the desktop JS.
set -euo pipefail
dpkg-deb -x "$1" vendor
res=vendor/opt/Hooman/resources
chmod 0755 vendor/opt/Hooman/chrome-sandbox
for link in "$res"/runtime/node_modules/npm/node_modules/.bin/*; do
  [[ -L $link ]] || continue
  target=$(readlink "$link")
  if [[ $target == /opt/hostedtoolcache/node/*/lib/node_modules/npm/node_modules/* ]]; then
    ln -sfn "../${target#*/lib/node_modules/npm/node_modules/}" "$link"
    test -f "$link"
  fi
done
for dir in src/desktop src/vscode; do
  npm ci --prefix "$dir" --no-fund --no-audit --ignore-scripts --allow-remote=all
done
mkdir shared
cp package-lock.json shared/
node <<'JS'
const { dependencies: d } = require('./package.json');
const dependencies = { ajv: d.ajv, 'proper-lockfile': d['proper-lockfile'], zod: d.zod };
require('fs').writeFileSync('shared/package.json', JSON.stringify({ dependencies }));
JS
npm ci --prefix shared --ignore-scripts --no-fund --no-audit --allow-remote=all
mv shared/node_modules .
rm -rf shared
src/desktop/node_modules/.bin/asar extract "$res/app.asar" "$res/app"
rm -rf "$res/app/dist" "$res/app.asar" "$res/app.asar.unpacked"
deps=(vendor node_modules src/desktop/node_modules src/vscode/node_modules)
tar --zstd -cf dependencies.tar.zst "${deps[@]}"
rm -rf "${deps[@]}"
