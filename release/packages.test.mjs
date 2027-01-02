import test from 'node:test';
import assert from 'node:assert/strict';
import { release, homebrew, chocolatey, channels, winget, compare, owner } from './packages.mjs';
import { checks } from './coordinator.mjs';
import { chocolateyState, wingetState } from './registry.mjs';

function fixture(app, version = '999.10.2') {
  const desktop = 'hoomanjs-desktop-' + version;
  const names = app === 'hooman'
    ? [desktop + '-win32-x64.exe', desktop + '-darwin-arm64.dmg', desktop + '-darwin-x64.dmg']
    : ['ApkStudio-Windows-x64.zip', 'ApkStudio-macOS-arm64.dmg'];
  return {
    tag_name: 'v' + version, published_at: '2026-12-31',
    assets: names.map((name, i) => ({
      name, state: 'uploaded', size: 1, digest: 'sha256:' + String(i + 1).repeat(64),
      browser_download_url: `https://github.com/${owner}/${app}/releases/download/v${version}/${name}`,
    })),
  };
}

test('desktop coordinator covers the tap and both Windows registries', () => {
  assert.deepEqual(channels, ['homebrew', 'chocolatey', 'winget']);
});

for (const app of ['hooman', 'apkstudio']) {
  const r = release(app, fixture(app));
  test(app + ' generates consistent Chocolatey and WinGet candidates', () => {
    const choco = chocolatey(r);
    const spec = choco.files[`chocolatey/${app}/${app}.nuspec`];
    const iconPath = app === 'hooman' ? 'src/desktop/build/icon.png' : 'docs/assets/icon.png';
    assert(spec.includes(`<iconUrl>https://cdn.jsdelivr.net/gh/${owner}/${app}@v${r.version}/${iconPath}</iconUrl>`));
    assert(spec.includes(`/blob/v${r.version}/LICENSE</licenseUrl>`));
    assert(spec.includes(`/releases/tag/v${r.version}</releaseNotes>`));
    assert(spec.includes(`<version>${r.version}</version>`));
    const install = choco.files[`chocolatey/${app}/tools/chocolateyinstall.ps1`];
    assert(install.includes(r.win.url) && install.includes(r.win.hash));
    const files = Object.values(winget(r).files);
    assert.equal(files.length, 3);
    assert(files.every(s => s.includes('PackageVersion: ' + r.version)));
    assert(files.some(s => s.includes(r.win.hash) && s.includes(r.win.url)));
    assert(files.some(s => s.includes('releases/tag/v' + r.version)));
    if (app === 'hooman') {
      const locale = files.find(s => s.includes('ManifestType: defaultLocale'));
      assert.match(locale, /^PrivacyUrl: https:\/\/vaibhavpandey\.com\/hooman\/privacy\/$/m);
    }
  });

  test(app + ' rejects same-version replacements and downgrades', () => {
    const current = chocolatey(r).old;
    assert.throws(() => chocolatey(release(app, fixture(app, current))), /changed/);
    assert.throws(() => chocolatey(release(app, fixture(app, '0.0.1'))), /downgrade/);
  });
}

test('stable, complete, upstream-owned assets only', () => {
  assert(compare('1.10.0', '1.9.9') > 0);
  for (const patch of [{ draft: true }, { prerelease: true }, { tag_name: 'v1.0.0-rc.1' },
    { tag_name: 'v1.2.3;echo' }, { assets: [] }]) {
    assert.throws(() => release('hooman', { ...fixture('hooman'), ...patch }));
  }
  for (const patch of [{ size: 0 }, { digest: null }, { browser_download_url: 'https://example.org' }]) {
    const data = fixture('hooman');
    Object.assign(data.assets[0], patch);
    assert.throws(() => release('hooman', data));
  }
});

test('both Homebrew checksums follow the matching architecture', () => {
  const r = release('hooman', fixture('hooman'));
  const source = `  version "1.0.0"
  sha256 arm: "${'a'.repeat(64)}", intel: "${'b'.repeat(64)}"
  url "https://github.com/${owner}/hooman/releases/download/v#{version}/hoomanjs-desktop-#{version}-darwin-#{arch}.dmg",`;
  const next = homebrew(r, source).files['Casks/hooman.rb'];
  assert(next.includes(`arm: "${r.mac[0].hash}", intel: "${r.mac[1].hash}"`));
  assert.equal(homebrew(r, next).old, r.version);
  assert.throws(() => homebrew(r, next.replace(r.mac[1].hash, 'd'.repeat(64))));
});

test('a missing Chocolatey version retries independently of manifest updates', async () => {
  const r = release('apkstudio', fixture('apkstudio'));
  for (const status of ['Submitted', 'Approved', 'Rejected']) {
    assert.equal((await chocolateyState(r, r.version, async () => status)).push, false);
  }
  assert((await chocolateyState(r, r.version, async () => null)).push);
  assert((await chocolateyState(r, '7.0.1', async (_, v) => v === r.version ? null : 'Submitted')).hold);
  assert((await chocolateyState(r, '7.0.1', async (_, v) => v === r.version ? null : 'Approved')).push);
});

test('Chocolatey corrections require explicit selection and an existing submission at the same version', async () => {
  const r = { app: 'apkstudio', version: '7.0.1' };
  const submitted = async () => 'Submitted';
  assert.equal((await chocolateyState(r, r.version, submitted)).push, false);
  assert.equal((await chocolateyState(r, r.version, submitted, true)).push, true);
  await assert.rejects(chocolateyState(r, '7.0.0', submitted, true), /existing package version/);
  for (const status of ['Approved', 'Rejected', null]) {
    await assert.rejects(chocolateyState(r, r.version, async () => status, true), /submitted package/);
  }
});

test('WinGet waits for the initial merge and avoids duplicate reviews', async () => {
  const r = release('hooman', fixture('hooman'));
  const state = (...results) => wingetState(r, async () => results.shift());
  const initial = { merged: true };
  const older = [{ type: 'dir', name: '1.78.0' }];
  assert(!(await state({ merged: false, state: 'open' })).push);
  assert(!(await state(initial, [{ type: 'dir', name: r.version }])).push);
  assert(!(await state(initial, older, { items: [{ state: 'open' }] })).push);
  assert(!(await state(initial, older, { items: [{ state: 'closed', title: 'Update to ' + r.version }] })).push);
  assert((await state(initial, older, { items: [] })).push);
});

test('no-op runs skip expensive jobs and never test APK Studio on Intel Macs', () => {
  const entries = ['apkstudio', 'hooman'].map(app => ({ app, channel: 'homebrew' }));
  assert.deepEqual(checks(entries, false), []);
  assert.deepEqual(checks(entries, true).map(j => j.apps), ['apkstudio,hooman', 'hooman']);
  entries[0].change = true;
  assert.deepEqual(checks(entries, false).map(j => j.os), ['macos-26']);
});
