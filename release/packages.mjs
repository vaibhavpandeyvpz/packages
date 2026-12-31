import { readFileSync, readdirSync } from 'node:fs';
import assert from 'node:assert/strict';

export const owner = 'vaibhavpandeyvpz';
export const apps = {
  apkstudio: { name: 'APKStudio', cask: 'apk-studio', firstPR: 522854 },
  hooman: { name: 'Hooman', cask: 'hooman', firstPR: 522825 },
};
export const channels = ['homebrew', 'scoop', 'chocolatey', 'winget'];
export const read = path => readFileSync(path, 'utf8').replaceAll('\r\n', '\n');
const stable = /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/;

export function compare(a, b) {
  assert(stable.test(a) && stable.test(b), 'Expected stable major.minor.patch versions');
  const prior = b.split('.');
  for (const [i, part] of a.split('.').entries()) {
    if (part !== prior[i]) return BigInt(part) > BigInt(prior[i]) ? 1 : -1;
  }
  return 0;
}

// Construct URLs from trusted names. Never interpolate release text into scripts.
export function releaseAssets(app, data) {
  assert(Object.hasOwn(apps, app));
  assert(!data.draft && !data.prerelease && data.published_at, 'Release is not published and stable');
  const v = data.tag_name.slice(1);
  assert(data.tag_name.startsWith('v') && stable.test(v), 'Unexpected release tag');
  const asset = name => {
    const url = `https://github.com/${owner}/${app}/releases/download/v${v}/${name}`;
    const matches = data.assets.filter(a => a.name === name);
    assert.equal(matches.length, 1, `Missing or duplicate asset ${name}`);
    const [a] = matches;
    assert(a.state === 'uploaded' && a.size > 0 && a.browser_download_url === url &&
      /^sha256:[\da-f]{64}$/.test(a.digest), `Incomplete or unexpected asset ${name}`);
    return { url, hash: a.digest.slice(7) };
  };
  return { version: v, asset };
}

export function release(app, data) {
  const { version: v, asset } = releaseAssets(app, data);
  const desktop = `hoomanjs-desktop-${v}`;
  return {
    app, version: v,
    win: asset(app === 'hooman' ? desktop + '-win32-x64.exe' : 'ApkStudio-Windows-x64.zip'),
    mac: app === 'hooman'
      ? [asset(desktop + '-darwin-arm64.dmg'), asset(desktop + '-darwin-x64.dmg')]
      : [asset('ApkStudio-macOS-arm64.dmg')],
  };
}

function checkVersion(old, version, same) {
  assert(compare(old, version) <= 0, `Refusing downgrade from ${old} to ${version}`);
  assert(old !== version || same, `Published asset changed for ${version}`);
}

export function scoop({ app, version, win }) {
  const path = `bucket/${app}.json`;
  const manifest = JSON.parse(read(path));
  const installer = manifest.architecture['64bit'];
  const url = win.url + (app === 'hooman' ? '#/dl.7z' : '');
  const old = manifest.version;
  checkVersion(old, version, installer.url === url && installer.hash === win.hash);
  assert.equal(manifest.autoupdate.architecture['64bit'].url.replaceAll('$version', version), url);
  manifest.version = version;
  Object.assign(installer, { url, hash: win.hash });
  return { old, files: { [path]: JSON.stringify(manifest, null, 4) + '\n' } };
}

export function homebrew({ app, version, mac }, source) {
  const path = `Casks/${apps[app].cask}.rb`;
  const old = source.match(/^  version "([^"]+)"$/m)?.[1];
  const hashes = source.match(/[a-f0-9]{64}/g) ?? [];
  assert.equal(hashes.length, mac.length);
  checkVersion(old, version, hashes.every((s, i) => s === mac[i].hash));
  const url = source.match(/^  url "([^"]+)"/m)?.[1];
  for (const [i, { url: expected }] of mac.entries()) {
    assert.equal(url.replaceAll('#{version}', version).replace('#{arch}', ['arm64', 'x64'][i]), expected);
  }
  let index = 0;
  const updated = source.replace(`version "${old}"`, `version "${version}"`)
    .replace(/[a-f0-9]{64}/g, () => mac[index++].hash);
  return { old, files: { [path]: updated } };
}

export function chocolatey({ app, version, win }) {
  const root = `chocolatey/${app}`;
  const spec = `${root}/${app}.nuspec`;
  const install = `${root}/tools/chocolateyinstall.ps1`;
  const xml = read(spec);
  const script = read(install);
  const old = xml.match(/<version>([^<]+)<\/version>/)?.[1];
  const url = script.match(/url64bit\s+= '([^']+)'/)?.[1];
  const hash = script.match(/checksum64\s+= '([a-f0-9]{64})'/)?.[1];
  assert(hash && url, 'Installer fields missing');
  checkVersion(old, version, url === win.url && hash === win.hash);
  assert.equal(xml.split('/v' + old).length, 4, 'Expected license, icon and release links');
  const files = { [spec]: xml.replace(`<version>${old}</version>`, `<version>${version}</version>`)
    .replaceAll('/v' + old, '/v' + version) };
  for (const name of readdirSync(root + '/tools').sort()) {
    const path = root + '/tools/' + name;
    files[path] = path === install ? script.replace(url, win.url).replace(hash, win.hash) : read(path);
  }
  return { old, files };
}

export const wingetRoot = app => `manifests/v/VaibhavPandey/${apps[app].name}`;
export function winget({ app, version, win }) {
  const files = {};
  for (const type of ['', '.installer', '.locale.en-US']) {
    const name = `VaibhavPandey.${apps[app].name}${type}.yaml`;
    const content = read(`winget/${app}/${name}.in`).replaceAll('@VERSION@', version)
      .replaceAll('@URL@', win.url).replaceAll('@SHA256@', win.hash.toUpperCase());
    assert(content.includes('PackageVersion: ' + version) && !/@[A-Z]+@/.test(content));
    files[`${wingetRoot(app)}/${version}/${name}`] = content;
  }
  return { files };
}
