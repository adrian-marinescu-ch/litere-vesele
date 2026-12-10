import { cpSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
import { join, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { bootVersionedPage, createBuildUpdater } from './build-runtime.mjs';

export function buildVersion(env = process.env) {
  const sha = env.GITHUB_SHA;
  const run = env.GITHUB_RUN_ID;
  const attempt = env.GITHUB_RUN_ATTEMPT;
  return sha && run && attempt
    ? sha.slice(0, 12) + '-' + run + '-' + attempt
    : 'local-' + randomUUID();
}

export function buildSite({ source, output, version }) {
  if (typeof version !== 'string' || !/^[a-zA-Z0-9][a-zA-Z0-9_-]{0,127}$/.test(version)) {
    throw new Error('Invalid build version');
  }
  source = resolve(source);
  output = resolve(output);
  if (source === output || source.startsWith(output + sep) || output.startsWith(source + sep)) {
    throw new Error('Build output must be separate from the source directory');
  }
  const html = readFileSync(join(source, 'index.html'), 'utf8');
  const prefix = './releases/' + version + '/';
  const moduleTag = /<script\b(?=[^>]*\btype="module")(?=[^>]*\bsrc="\.\/assets\/js\/main\.js")[^>]*><\/script>/g;
  if ([...html.matchAll(moduleTag)].length !== 1) throw new Error('Expected exactly one quiz entry module');

  const bootstrap = '<meta name="lv-build" content="' + version + '" />\n  <script type="module">\n('
    + bootVersionedPage.toString() + ')(' + JSON.stringify(version) + ', '
    + JSON.stringify(prefix + 'assets/js/main.js') + ', '
    + createBuildUpdater.toString() + ');\n  </script>';
  // Rewrite only local asset references, not the brand link, fragment links
  // or query parameters. Relative module imports and JSON fetches naturally
  // resolve inside the same release directory.
  const builtHTML = html.replace(moduleTag, () => bootstrap).replace(
    /(\b(?:href|src)=")\.\/(assets|content|i18n)\//g,
    '$1' + prefix + '$2/',
  );
  rmSync(output, { recursive: true, force: true });
  const release = join(output, 'releases', version);
  mkdirSync(release, { recursive: true });
  for (const dir of ['assets', 'content', 'i18n']) {
    cpSync(join(source, dir), join(release, dir), { recursive: true });
  }
  writeFileSync(join(output, 'index.html'), builtHTML);
  writeFileSync(join(output, 'version.json'), JSON.stringify({ version }) + '\n');
  // No Jekyll processing: publish the generated tree as-is.
  writeFileSync(join(output, '.nojekyll'), '');
  return { version, release };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const root = fileURLToPath(new URL('../', import.meta.url));
  const result = buildSite({ source: join(root, 'site'), output: join(root, 'dist'), version: buildVersion() });
  console.log('Built Litere Vesele version ' + result.version + ' in dist/');
}
