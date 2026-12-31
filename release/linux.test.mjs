import test from 'node:test';
import assert from 'node:assert/strict';
import { inputs, aptNeeded, outdated, recipe, snapApproved, ppaSource } from './linux.mjs';
import { read, owner } from './packages.mjs';

function mock(app, version, names) {
  return { tag_name: 'v' + version, published_at: '2026-12-31', assets: names.map((name, i) => ({
    name, digest: 'sha256:' + String(i + 1).repeat(64), state: 'uploaded', size: 1,
    browser_download_url: `https://github.com/${owner}/${app}/releases/download/v${version}/${name}`,
  })) };
}

const apk = mock('apkstudio', '99.1.0', ['ApkStudio-99.1.0-x86_64.AppImage']);
const debs = mock('hooman', '99.1.0', ['x64', 'arm64'].map(cpu => `hoomanjs-desktop-99.1.0-linux-${cpu}.deb`));
const plan = inputs('hooman', debs);

test('Linux rejects incomplete, pre-release, substituted and missing-digest inputs', () => {
  for (const change of [{ prerelease: true }, { tag_name: 'v1.1.1+linux' }, { assets: debs.assets.slice(0, 1) },
    ...[{ state: 'started' }, { browser_download_url: 'https://example.com' }, { digest: null }]
      .map(delta => ({ assets: [{ ...debs.assets[0], ...delta }, debs.assets[1]] }))]) {
    assert.throws(() => inputs('hooman', { ...debs, ...change }));
  }
});

test('APT requires both architectures and detects checksum drift and rollback', () => {
  const index = plan.arches.map((arch, i) =>
    `Package: hooman-desktop\nVersion: 99.1.0\nArchitecture: ${arch}\nSHA256: ${plan.files[i].hash}\n`);
  assert(aptNeeded(plan, index[0]));
  assert(!aptNeeded(plan, index.join('\n')));
  assert.throws(() => aptNeeded(plan, index[0].replace('99.1.0', '99.2.0')));
  assert.throws(() => aptNeeded(plan, index[0].replace('SHA256: ', 'SHA256: f')));
});

test('APK Studio uses Debian revision and supports legacy AppImage naming', () => {
  const legacy = inputs('apkstudio', mock('apkstudio', '7.0.1', ['ApkStudio-Linux-x64.AppImage']));
  assert(!aptNeeded(legacy, 'Package: apkstudio\nArchitecture: amd64\nVersion: 7.0.1-1\n'));
  assert.throws(() => inputs('apkstudio', mock('apkstudio', '7.0.2', ['ApkStudio-Linux-x64.AppImage'])));
});

test('Arch preserves makepkg variables, updates all digests and refuses changed assets', () => {
  for (const p of [inputs('apkstudio', apk), plan]) {
    const old = read(`aur/${p.name}-bin/PKGBUILD`);
    const next = recipe(p, old, 'b'.repeat(64));
    assert(next.includes('pkgver=99.1.0'));
    for (const f of p.files) assert(next.includes(f.hash) && next.includes(f.file.replace(p.version, '$pkgver')));
    assert.equal(recipe(p, next, 'b'.repeat(64)), next);
    assert.throws(() => recipe(p, next.replace(p.files[0].hash, 'f'.repeat(64)), 'b'.repeat(64)));
  }
});

test('an accepted PPA source prevents duplicate uploads while Launchpad publishes binaries', () => {
  const source = { distro_series_link: 'https://api.launchpad.net/1.0/ubuntu/resolute',
    source_package_version: '2.0.0-1~ppa1~resolute1', status: 'Pending' };
  assert.equal(ppaSource([source], '2.0.0'), source);
  assert.equal(ppaSource([{ ...source, distro_series_link: 'https://api.launchpad.net/1.0/ubuntu/noble' }], '2.0.0'), null);
  assert.equal(ppaSource([source], '2.0.1'), null);
  assert.throws(() => ppaSource([source], '1.0.0'));
});

test('classic approval applies only to explicitly listed snap names', () => {
  for (const value of ['', 'true', 'all', 'hooman-beta', 'apkstudio']) assert(!snapApproved('hooman', value));
  assert(snapApproved('hooman', 'apkstudio, hooman'));
  assert(snapApproved('apkstudio', 'apkstudio'));
});

test('current versions are skipped and a newer release wins even in unordered history', () => {
  assert(outdated('1.10.0', ['1.9.0']));
  assert(!outdated('1.10.0', ['1.9.0','1.10.0']));
  assert.throws(() => outdated('1.10.0', ['1.10.0', '1.11.0']));
});
