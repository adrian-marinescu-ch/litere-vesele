import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildSite, buildVersion } from '../scripts/build.mjs';
import { createBuildUpdater } from '../scripts/build-runtime.mjs';

const source = fileURLToPath(new URL('../site/', import.meta.url));

test('CI build IDs are unique across commits, runs and reruns; local builds are unique', () => {
  const env = { GITHUB_SHA: 'abcdef0123456789', GITHUB_RUN_ID: '123', GITHUB_RUN_ATTEMPT: '1' };
  const id = buildVersion(env);
  assert.equal(id, 'abcdef012345-123-1');
  assert.notEqual(id, buildVersion({ ...env, GITHUB_RUN_ATTEMPT: '2' }));
  assert.notEqual(id, buildVersion({ ...env, GITHUB_RUN_ID: '124' }));
  assert.notEqual(id, buildVersion({ ...env, GITHUB_SHA: '1111111111111111' }));
  assert.notEqual(buildVersion({}), buildVersion({}));
});

test('release tree pins all browser assets, transitive modules and JSON to the build', (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'lv-build-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const output = join(dir, 'dist');
  const first = buildSite({ source, output, version: 'test-1' });
  assert.equal(JSON.parse(readFileSync(join(output, 'version.json'), 'utf8')).version, 'test-1');
  const html = readFileSync(join(output, 'index.html'), 'utf8');
  assert.match(html, /name="lv-build" content="test-1"/);
  assert.match(html, /href="\.\/releases\/test-1\/assets\/styles\.css"/);
  assert.match(html, /href="\.\/releases\/test-1\/assets\/favicon\.svg"/);
  assert.match(html, /"\.\/releases\/test-1\/assets\/js\/main\.js"/);
  assert.doesNotMatch(html, /src="\.\/assets\//);
  for (const file of ['assets/js/main.js', 'assets/js/engine.js', 'assets/js/storage.js',
    'assets/js/i18n.js', 'i18n/ro.json', 'i18n/en.json', 'content/ro.json',
    'content/en.json', 'content/ro.LICENSE.md']) {
    assert.ok(existsSync(join(first.release, file)), file);
  }
  assert.equal(new URL('../../content/ro.json', 'https://example.test/preview/pr-1/releases/test-1/assets/js/i18n.js').pathname,
    '/preview/pr-1/releases/test-1/content/ro.json');
  const next = buildSite({ source, output, version: 'test-2' });
  assert.deepEqual(readdirSync(join(output, 'releases')), ['test-2']);
  assert.ok(existsSync(next.release));
  assert.equal(JSON.parse(readFileSync(join(output, 'version.json'), 'utf8')).version, 'test-2');
  assert.doesNotMatch(readFileSync(join(output, 'index.html'), 'utf8'), /releases\/test-1\//);
  assert.throws(() => buildSite({ source, output, version: '../bad' }), /Invalid build version/);
});

function fixture({ version = 'v1', latest = 'v1', url = 'https://example.test/litere-vesele/preview/pr-4/?lang=en#main' } = {}) {
  let manifest = latest;
  const fetched = [], navigated = [];
  const updater = createBuildUpdater({
    version, getPageURL: () => url, nonce: () => 'nonce',
    fetchManifest: async (target) => {
      fetched.push(target);
      if (manifest instanceof Error) throw manifest;
      return { version: manifest };
    },
    replace: (target) => navigated.push(target),
  });
  return { updater, fetched, navigated, setLatest: (value) => { manifest = value; } };
}

test('same version reuses assets; version check bypass key is unique and subpath safe', async () => {
  const f = fixture();
  assert.equal(await f.updater.check(), false);
  assert.equal(f.updater.applyPending(), false);
  await f.updater.check();
  assert.equal(f.fetched[0].pathname, '/litere-vesele/preview/pr-4/version.json');
  assert.notEqual(f.fetched[0].search, f.fetched[1].search);
  assert.equal(f.navigated.length, 0);
});

test('new build is queued until a safe boundary, preserves query and hash, navigates once', async () => {
  const f = fixture({ latest: 'v2' });
  assert.equal(await f.updater.check(), true);
  assert.equal(f.navigated.length, 0);
  assert.equal(f.updater.hasPending(), true);
  assert.equal(f.updater.applyPending(), true);
  assert.equal(f.updater.applyPending(), true);
  assert.equal(f.navigated.length, 1);
  const target = new URL(f.navigated[0]);
  assert.equal(target.searchParams.get('lang'), 'en');
  assert.equal(target.searchParams.get('lv_build'), 'v2');
  assert.equal(target.hash, '#main');
  assert.equal(target.pathname, '/litere-vesele/preview/pr-4/');
});

test('stale HTML retry is bounded even when CDN returns old HTML at the new URL', async () => {
  const f = fixture({ latest: 'v2', url: 'https://example.test/site/?lv_build=v2&lang=ro' });
  await f.updater.check();
  assert.equal(f.updater.applyPending(), true);
  const target = new URL(f.navigated[0]);
  assert.ok(target.searchParams.has('lv_retry'));
  const again = fixture({ latest: 'v2', url: target.href });
  await again.updater.check();
  assert.equal(again.updater.applyPending(), false);
  assert.equal(again.navigated.length, 0);
});

test('manifest failure or invalid data does not reload; checks deduplicate in flight', async () => {
  const f = fixture({ latest: new Error('offline') });
  const a = f.updater.check();
  assert.equal(a, f.updater.check());
  assert.equal(await a, false);
  assert.equal(f.updater.applyPending(), false);
  assert.equal(f.fetched.length, 1);
  f.setLatest('../invalid');
  assert.equal(await f.updater.check(), false);
  assert.equal(f.updater.applyPending(), false);
  f.setLatest('v2');
  assert.equal(await f.updater.check(), true);
  f.setLatest(new Error('offline again'));
  assert.equal(await f.updater.check(), false);
  assert.equal(f.updater.hasPending(), true);
});

test('quiz applies queued update only at fresh-session boundary', () => {
  const js = readFileSync(join(source, 'assets/js/main.js'), 'utf8');
  assert.match(js, /function freshSession\(\) \{\s*\/\/[^\n]*\n\s*if \(window\.litereVeseleUpdate\?\.applyPending\(\)\) return;/);
});
