import { test } from 'node:test';
import assert from 'node:assert/strict';
import { submitWinget, tap, updateRepo } from './registry.mjs';
import { winget } from './packages.mjs';

const input = {
  app: 'hooman', version: '4.5.6',
  win: { url: 'https://example.invalid/installer.exe', hash: 'c'.repeat(64) },
};
const candidate = { ...input, ...winget(input) };
const branch = 'release-hooman-4.5.6';
const key = 'test-only';

// All publication tests intercept fetch. No API calls or credentials are needed.
function fakeAPI(t, handle) {
  const requests = [];
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    const { pathname, search } = new URL(url);
    const request = { path: pathname + search, method: options.method,
      body: options.body && JSON.parse(options.body) };
    requests.push(request);
    if (options.method !== 'GET') assert.equal(options.headers.Authorization, 'Bearer ' + key);
    const data = handle(request);
    assert.notEqual(data, undefined, 'Unexpected request ' + pathname);
    return data === null ? new Response(null, { status: 404 }) : Response.json(data);
  });
  return requests;
}

test('publish a cask only by fast-forward from the tested tap commit', async t => {
  const files = { 'Casks/hooman.rb': 'test' };
  const requests = fakeAPI(t, ({ path }) => {
    if (path.endsWith('/git/commits/previous')) return { sha: 'previous', tree: { sha: 'base' } };
    if (path.endsWith('/git/trees')) return { sha: 'new-tree' };
    if (path.endsWith('/git/commits')) return { sha: 'new-commit' };
    if (path.endsWith('/git/refs/heads/main')) return {};
  });
  await updateRepo(tap, 'previous', files, 'Publish', key);
  assert.equal(requests[1].body.base_tree, 'base');
  assert.deepEqual(requests[2].body.parents, ['previous']);
  assert.deepEqual(requests.at(-1).body, { force: false, sha: 'new-commit' });
});

test('WinGet creates exactly one manifest set in the fork then opens the upstream PR', async t => {
  const requests = fakeAPI(t, ({ path }) => {
    if (path.includes('/pulls?')) return [];
    if (path.endsWith('/git/ref/heads/' + branch)) return null;
    if (path.endsWith('/git/ref/heads/master')) return { object: { sha: 'master' } };
    if (path.endsWith('/git/commits/master')) return { sha: 'master', tree: { sha: 'upstream' } };
    if (path.endsWith('/git/trees')) return { sha: 'tree' };
    if (path.endsWith('/git/commits')) return { sha: 'commit' };
    if (path.endsWith('/git/refs')) return {};
    if (path.endsWith('/pulls')) return { html_url: 'test PR' };
  });
  await submitWinget(candidate, key);
  const writes = requests.filter(r => r.method === 'POST');
  assert.equal(writes.length, 4);
  assert(writes.slice(0, 3).every(r => r.path.startsWith('/repos/vaibhavpandeyvpz/winget-pkgs/git/')));
  assert.equal(writes[0].body.base_tree, 'upstream');
  assert.equal(writes[0].body.tree.length, 3);
  assert(writes[0].body.tree.every(f => f.path.startsWith('manifests/v/VaibhavPandey/Hooman/4.5.6/')));
  assert.deepEqual(writes[1].body.parents, ['master']);
  assert.equal(writes[2].body.ref, 'refs/heads/' + branch);
  assert.equal(writes[3].path, '/repos/microsoft/winget-pkgs/pulls');
  assert.equal(writes[3].body.head, 'vaibhavpandeyvpz:' + branch);
});

test('a prior PR or mismatched orphan branch never triggers a second submission', async t => {
  let exists = true;
  const requests = fakeAPI(t, ({ path }) => {
    if (path.includes('/pulls?')) return exists ? [{ html_url: 'existing' }] : [];
    if (path.endsWith('/git/ref/heads/' + branch)) return { object: { sha: 'foreign' } };
    if (path.endsWith('/commits/foreign')) return { parents: [{}], files: [] };
  });
  await submitWinget(candidate, key);
  exists = false;
  await assert.rejects(submitWinget(candidate, key), assert.AssertionError);
  assert(requests.every(r => r.method === 'GET'));
});
