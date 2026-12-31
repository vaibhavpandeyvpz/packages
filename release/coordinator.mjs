import { appendFileSync, mkdirSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import assert from 'node:assert/strict';
import { apps, channels, owner, release, homebrew, chocolatey, winget } from './packages.mjs';
import { packages, tap, github, wingetState, chocolateyState, updateRepo, submitWinget } from './registry.mjs';

const env = process.env;
const put = (file, data) => {
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, data);
};
const output = (name, value) => {
  if (env.GITHUB_OUTPUT) appendFileSync(env.GITHUB_OUTPUT, `${name}=${value}\n`);
};
function selected(list, choice) {
  if (!choice || choice === 'all') return list;
  assert(list.includes(choice), 'Unknown app or channel');
  return [choice];
}
const head = async repo => (await github(`/repos/${repo}/git/ref/heads/main`)).object.sha;

async function plan() {
  const entries = [];
  const resubmit = env.RESUBMIT === 'true';
  if (resubmit) assert.equal(env.CHANNEL, 'chocolatey', 'Select only Chocolatey for a correction');
  const targets = selected(channels, env.CHANNEL);
  const tapSha = targets.includes('homebrew') ? await head(tap) : null;
  for (const app of selected(Object.keys(apps), env.APP)) {
    const data = await github(`/repos/${owner}/${app}/releases/latest`);
    const r = release(app, data);
    for (const channel of targets) {
      let candidate, status, change = false, push = false;
      if (channel === 'winget') {
        candidate = winget(r);
        ({ status, push = false } = await wingetState(r));
      } else {
        if (channel === 'homebrew') {
          const file = await github(`/repos/${tap}/contents/Casks/${apps[app].cask}.rb?ref=${tapSha}`);
          candidate = homebrew(r, Buffer.from(file.content, 'base64').toString('utf8'));
        } else {
          candidate = chocolatey(r);
        }
        change = candidate.old !== r.version;
        status = change ? 'Update from ' + candidate.old : 'Current';
        if (channel === 'chocolatey') {
          const state = await chocolateyState(r, candidate.old, undefined, resubmit);
          status = state.status;
          push = Boolean(state.push);
          if (state.hold) change = false;
        }
      }
      entries.push({ app, version: r.version, channel, status, change, push, files: candidate.files });
    }
  }
  return { tapSha, entries };
}

export function checks(entries, preview) {
  const jobs = new Map();
  for (const { app, channel, change, push } of entries) {
    if (!preview && !change && !push) continue;
    const runners = channel === 'homebrew'
      ? (app === 'hooman' ? ['macos-26', 'macos-26-intel'] : ['macos-26'])
      : ['windows-latest'];
    for (const os of runners) {
      const key = channel + os;
      if (!jobs.has(key)) jobs.set(key, { channel, os, apps: [] });
      jobs.get(key).apps.push(app);
    }
  }
  return [...jobs.values()].map(job => ({ ...job, apps: job.apps.join(',') }));
}

async function publish({ tapSha, entries }) {
  assert(env.GITHUB_REPOSITORY === packages && env.GITHUB_REF === 'refs/heads/main');
  assert(await head(packages) === env.GITHUB_SHA, 'Packages changed during validation');
  const token = env.DISTRIBUTION_TOKEN;
  const changed = entries.filter(e => e.change);
  for (const repo of [packages, tap]) {
    const list = changed.filter(e => (e.channel === 'homebrew') === (repo === tap));
    if (!list.length) continue;
    const files = Object.assign({}, ...list.map(e => e.files));
    const message = 'Update ' + [...new Set(list.map(e => e.app + ' ' + e.version))].join(' and ');
    await updateRepo(repo, repo === tap ? tapSha : env.GITHUB_SHA, files, message,
      repo === tap ? token : env.GH_TOKEN);
  }
  for (const e of entries.filter(e => e.push && e.channel === 'chocolatey')) {
    assert(env.CHOCOLATEY_API_KEY, 'Configure CHOCOLATEY_API_KEY');
    const spec = `candidate/chocolatey/${e.app}/${e.app}.nuspec`;
    const nupkg = `${e.app}.${e.version}.nupkg`;
    // Pack in a clean job. This runner never installs the candidate applications.
    const run = args => {
      try {
        execFileSync('choco', args, { stdio: 'pipe', env: { ...env, DISTRIBUTION_TOKEN: '', GH_TOKEN: '', CHOCOLATEY_API_KEY: '' } });
      } catch {
        throw new Error(`Chocolatey ${args[0]} failed for ${nupkg}. Check the exact version before retrying.`);
      }
    };
    run(['pack', spec, '--outdir', process.cwd()]);
    run(['push', nupkg, '--source=https://push.chocolatey.org/', '--key=' + env.CHOCOLATEY_API_KEY]);
    console.log('Submitted ' + nupkg);
  }
  for (const e of entries.filter(e => e.push && e.channel === 'winget')) {
    await submitWinget(e, token);
  }
}

async function main() {
  const mode = process.argv[2] ?? 'preview';
  assert(['preview', 'plan', 'publish'].includes(mode));
  const result = await plan();
  const digest = createHash('sha256').update(JSON.stringify(result)).digest('hex');
  const matrix = checks(result.entries, mode === 'preview');
  const report = ['| App | Version | Channel | Status |', '|---|---|---|---|'];
  for (const { app, version, channel, status, files } of result.entries) {
    report.push(`| ${app} | ${version} | ${channel} | ${status} |`);
    for (const [path, content] of Object.entries(files)) put('candidate/' + path, content);
  }
  console.log(report.join('\n'));
  if (env.GITHUB_STEP_SUMMARY) appendFileSync(env.GITHUB_STEP_SUMMARY, report.join('\n') + '\n');
  output('jobs', JSON.stringify(matrix));
  output('digest', digest);
  if (mode === 'publish') {
    assert.equal(digest, env.TESTED_DIGEST, 'Plan changed during validation. Run again.');
    await publish(result);
  }
}
if (import.meta.main) await main();
