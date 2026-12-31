import assert from 'node:assert/strict';
import { appendFileSync, writeFileSync } from 'node:fs';
import { apps, compare, owner, read, releaseAssets } from './packages.mjs';
import { github } from './registry.mjs';

export function inputs(app, data) {
  const { version, asset } = releaseAssets(app, data);
  const apk = app === 'apkstudio';
  const image = version === '7.0.1' ? 'ApkStudio-Linux-x64.AppImage' :
    `ApkStudio-${version}-x86_64.AppImage`;
  const arches = apk ? ['amd64'] : ['amd64', 'arm64'];
  const files = apk ? [image] : ['x64', 'arm64'].map(cpu => `hoomanjs-desktop-${version}-linux-${cpu}.deb`);
  const name = apk ? app : 'hooman-desktop';
  return { app, version, name, arches, files: files.map(file => ({ file, ...asset(file) })) };
}

export function outdated(target, current) {
  for (const v of current) assert(compare(target, v) >= 0, `Refusing downgrade from ${v} to ${target}`);
  return !current.includes(target);
}

export function aptNeeded({ version, name, arches, files }, index) {
  const covered = new Set();
  for (const block of index.trim().split(/\n\n+/)) {
    const fields = Object.fromEntries([...block.matchAll(/^([\w-]+): (.+)$/gm)].map(m => m.slice(1)));
    if (fields.Package !== name) continue;
    const v = name === 'apkstudio' ? fields.Version.replace(/-1$/, '') : fields.Version;
    if (outdated(version, [v])) continue;
    const i = arches.indexOf(fields.Architecture);
    assert(i >= 0);
    if (name === 'hooman-desktop') assert.equal(fields.SHA256, files[i].hash, 'Replaced Debian asset');
    covered.add(fields.Architecture);
  }
  return covered.size !== arches.length;
}

async function json(url) {
  // Launchpad can otherwise return an empty archive cached before the last upload.
  const response = await fetch(url, { cache: 'no-store', signal: AbortSignal.timeout(45000) });
  if (!response.ok) throw Error(`${url} returned ${response.status}`);
  return response.json();
}

export function ppaSource(entries, version) {
  const relevant = entries.filter(e => e.distro_series_link === 'https://api.launchpad.net/1.0/ubuntu/resolute' &&
    ['Published', 'Pending', 'Superseded'].includes(e.status));
  const upstream = e => e.source_package_version.split('-')[0];
  if (outdated(version, relevant.map(upstream))) return null;
  return relevant.find(e => upstream(e) === version && e.status !== 'Superseded') ??
    relevant.find(e => upstream(e) === version);
}

async function needed(plan, channel) {
  const { app, name, version } = plan;
  switch (channel) {
    case 'apt': return aptNeeded(plan, read('prior/Packages'));
    case 'ppa': {
      const url = `https://api.launchpad.net/1.0/~${owner}/+archive/ubuntu/${app}`;
      const { entries } = await json(url + '?ws.op=getPublishedSources&exact_match=true&source_name=' + name);
      const source = ppaSource(entries, version);
      if (!source) return true;
      assert(source.self_link.startsWith(url + '/+sourcepub/'));
      const binaries = await json(source.self_link + '?ws.op=getPublishedBinaries');
      if (!binaries.entries.some(b => b.binary_package_name === name && b.status === 'Published')) {
        const builds = await json(source.self_link + '?ws.op=getBuilds');
        const states = builds.entries.map(b => b.buildstate);
        const message = `Launchpad has the ${name} ${version} source. Binary publication is pending (${states.join(', ') || 'awaiting build'}).`;
        if (states.some(s => /failed|failure|cancelled|chroot problem|dependency wait/i.test(s))) throw Error(message);
        console.warn('::warning::' + message);
        appendFileSync(process.env.GITHUB_STEP_SUMMARY, message + '\n\n');
      }
      return false;
    }
    default: throw Error('Unknown channel');
  }
}

async function main() {
  const { APP: app, CHANNEL: channel, PUBLISH } = process.env;
  assert(Object.hasOwn(apps, app));
  const plan = inputs(app, await github(`/repos/${owner}/${app}/releases/latest`));
  const { name, version, files } = plan;
  const pending = await needed(plan, channel);
  const build = PUBLISH !== 'true' || pending;
  const status = pending ? 'update available' :
    channel === 'ppa' ? 'source submitted' : 'current';
  const summary = `${app} ${version} • ${channel} • ${status} • ${PUBLISH === 'true' ? 'live' : 'preview'}`;
  console.log(summary);
  appendFileSync(process.env.GITHUB_STEP_SUMMARY, summary + '\n');
  appendFileSync(process.env.GITHUB_OUTPUT, `build=${build}\nversion=${version}\nname=${name}\n`);
  if (!build) return;
  writeFileSync('checksums', files.map(f => f.hash + '  ' + f.file + '\n').join(''));
}

if (import.meta.main) await main();
