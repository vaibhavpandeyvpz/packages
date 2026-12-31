import assert from 'node:assert/strict';
import { apps, compare, owner, wingetRoot } from './packages.mjs';

export const packages = owner + '/packages';
export const tap = owner + '/homebrew-tap';
const upstream = 'microsoft/winget-pkgs';
const fork = owner + '/winget-pkgs';

export async function github(path, { method = 'GET', body, optional = false, token = process.env.GH_TOKEN } = {}) {
  assert(path.startsWith('/'));
  if (method !== 'GET') assert(token, 'Missing publishing credential');
  const response = await fetch('https://api.github.com' + path, {
    method, signal: AbortSignal.timeout(45000),
    headers: { Accept: 'application/vnd.github+json', ...(token && { Authorization: 'Bearer ' + token }) },
    body: JSON.stringify(body),
  });
  if (response.status === 404 && optional) return null;
  if (!response.ok) throw new Error(`GitHub ${method} ${path} failed (HTTP ${response.status})`);
  return response.json();
}

export async function chocoStatus(app, version) {
  const url = `https://community.chocolatey.org/api/v2/Packages(Id='${app}',Version='${version}')`;
  const response = await fetch(url, { cache: 'no-store', signal: AbortSignal.timeout(30000) });
  if (response.status === 404) return null;
  assert(response.ok, `Chocolatey returned HTTP ${response.status}`);
  const xml = await response.text();
  const status = xml.match(/<d:PackageStatus>([a-zA-Z ]+)<\/d:PackageStatus>/)?.[1];
  assert(status && xml.includes(`<d:Version>${version}</d:Version>`), 'Unrecognized Chocolatey record');
  return status;
}

export async function chocolateyState({ app, version }, old, lookup = chocoStatus, resubmit = false) {
  const status = await lookup(app, version);
  if (resubmit) {
    assert.equal(old, version, 'Corrections must keep the existing package version');
    assert.equal(status, 'Submitted', 'Only a submitted package can be corrected');
    return { status: 'Resubmit Chocolatey correction', push: true };
  }
  if (status) return { status: `Chocolatey ${status}`, push: false };
  // A new version must not leapfrog an unresolved moderation request.
  if (old !== version) {
    const previous = await lookup(app, old);
    if (previous !== 'Approved') return { status: `Waiting on ${old} (${previous ?? 'missing'})`, hold: true };
  }
  return { status: 'Submit to Chocolatey', push: true };
}

export async function wingetState({ app, version }, get = github) {
  const { name, firstPR } = apps[app];
  const initial = await get(`/repos/${upstream}/pulls/${firstPR}`);
  if (!initial.merged) {
    assert(initial.state === 'open', `Initial WinGet PR #${firstPR} closed without merging`);
    return { status: `Waiting on [#${firstPR}](${initial.html_url})` };
  }
  const folder = await get(`/repos/${upstream}/contents/${wingetRoot(app)}`);
  const versions = folder.filter(e => e.type === 'dir').map(e => e.name);
  assert(versions.length, 'Missing WinGet versions');
  const latest = versions.sort(compare).at(-1);
  if (compare(latest, version) >= 0) return { status: 'In WinGet manifests at ' + latest };
  const query = `repo:${upstream} is:pr in:title "VaibhavPandey.${name}"`;
  const result = await get('/search/issues?q=' + encodeURIComponent(query) + '&sort=created&order=desc&per_page=100');
  assert(!result.incomplete_results, 'Incomplete WinGet search');
  const existing = result.items.find(p => p.state === 'open' ||
    p.title.split(/[^0-9.]+/).includes(version));
  if (existing) return { status: `Review [#${existing.number}](${existing.html_url}) (${existing.state})` };
  return { status: 'Open WinGet PR', push: true };
}

// Create a commit in the target repository without checking out the very large WinGet tree.
async function commit(repo, parent, files, message, token) {
  const post = (path, body) => github(`/repos/${repo}/git/${path}`, { method: 'POST', token, body });
  const tree = await post('trees', {
    base_tree: parent.tree.sha,
    tree: Object.entries(files).map(([path, content]) => ({ path, mode: '100644', type: 'blob', content })),
  });
  return post('commits', { message, tree: tree.sha, parents: [parent.sha] });
}

export async function updateRepo(repo, branchSha, files, message, token) {
  const parent = await github(`/repos/${repo}/git/commits/${branchSha}`);
  const next = await commit(repo, parent, files, message, token);
  await github(`/repos/${repo}/git/refs/heads/main`, {
    method: 'PATCH', token, body: { sha: next.sha, force: false },
  });
  console.log(`https://github.com/${repo}/commit/${next.sha}`);
}

export async function submitWinget({ app, version, files }, token) {
  assert(token, 'Configure DISTRIBUTION_TOKEN');
  const branch = `release-${app}-${version}`;
  const head = owner + ':' + branch;
  const title = `Update: VaibhavPandey.${apps[app].name} to ${version}`;
  const pulls = await github(`/repos/${upstream}/pulls?state=all&head=${head}`);
  if (pulls.length) return console.log('Existing submission', pulls[0].html_url);
  const ref = await github(`/repos/${fork}/git/ref/heads/${branch}`, { optional: true });
  if (!ref) {
    const base = await github(`/repos/${upstream}/git/ref/heads/master`);
    const parent = await github(`/repos/${upstream}/git/commits/${base.object.sha}`);
    const next = await commit(fork, parent, files, title, token);
    await github(`/repos/${fork}/git/refs`, {
      method: 'POST', token, body: { ref: 'refs/heads/' + branch, sha: next.sha },
    });
  } else {
    // Recover if branch creation succeeded but opening the PR failed.
    const existing = await github(`/repos/${fork}/commits/${ref.object.sha}`);
    assert(existing.parents.length === 1 && existing.files.length === Object.keys(files).length);
    for (const file of existing.files) {
      assert(file.status === 'added' && Object.hasOwn(files, file.filename), 'Unexpected WinGet changes');
      const blob = await github(`/repos/${fork}/git/blobs/${file.sha}`);
      assert.equal(Buffer.from(blob.content, 'base64').toString('utf8'), files[file.filename]);
    }
  }
  const pr = await github(`/repos/${upstream}/pulls`, {
    method: 'POST', token, body: {
      head, base: 'master', title,
      body: `Updates one manifest set for the [upstream release](https://github.com/${owner}/${app}/releases/tag/v${version}).\n\nValidated with \x60winget validate\x60 and checked the Windows installer SHA-256 against the release.`,
    },
  });
  console.log(pr.html_url);
}
