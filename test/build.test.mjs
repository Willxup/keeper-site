import assert from 'node:assert/strict';
import test from 'node:test';
import {readFile, readdir} from 'node:fs/promises';
import {execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';

const root = new URL('../', import.meta.url);

const build = (env = {}) => execFileSync(process.execPath, [fileURLToPath(new URL('build.mjs', root))], {
  cwd: fileURLToPath(new URL('test/', root)),
  encoding: 'utf8',
  env: {...process.env, SITE_URL: '', CF_PAGES_URL: '', ...env}
});

test('share metadata uses the public address, and only the real domain becomes canonical', async () => {
  const head = async env => { build(env); return (await readFile(new URL('dist/index.html', root), 'utf8')).match(/<head>[\s\S]*?<\/head>/)[0]; };
  const preview = await head({CF_PAGES_URL: 'https://abc123.keeper.pages.dev'});
  assert.match(preview, /property="og:image" content="https:\/\/abc123\.keeper\.pages\.dev\/share-card\.jpg"/);
  assert.doesNotMatch(preview, /rel="canonical"|og:url/);
  const production = await head({CF_PAGES_URL: 'https://abc123.keeper.pages.dev', SITE_URL: 'https://keeper.example/'});
  assert.match(production, /<link rel="canonical" href="https:\/\/keeper\.example\/">/);
  assert.match(production, /property="og:url" content="https:\/\/keeper\.example\/"/);
  assert.match(production, /property="og:image" content="https:\/\/keeper\.example\/share-card\.jpg"/);
  for (const name of ['og:title', 'og:description', 'og:image:width', 'og:image:height', 'og:image:alt', 'twitter:card']) assert.ok(production.includes(`"${name}"`), name);
  assert.throws(() => execFileSync(process.execPath, [fileURLToPath(new URL('build.mjs', root))], {env: {...process.env, SITE_URL: 'keeper.example'}, stdio: 'pipe'}), 'an address without a scheme fails the build instead of publishing broken links');
});

test('build publishes only the self-contained pages, share card, and robots.txt into dist', async () => {
  const output = build();
  assert.match(output, /Built dist\/index\.html/);
  assert.deepEqual((await readdir(new URL('dist/', root))).sort(), ['404.html', 'index.html', 'robots.txt', 'share-card.jpg']);
  const missing = await readFile(new URL('dist/404.html', root), 'utf8');
  assert.match(missing, /<meta name="robots" content="noindex">/);
  assert.match(missing, /<a class="button primary" href="\/">/);
  assert.match(missing, /MIT License/);
  assert.doesNotMatch(missing, /asset:(?:logo|favicon)|\/\* (?:BOOT|STYLES) \*\//);
  assert.ok(Buffer.byteLength(missing) < 48 * 1024, `404 page stays small (${Buffer.byteLength(missing)} B)`);
  assert.equal(await readFile(new URL('dist/robots.txt', root), 'utf8'), 'User-agent: *\nAllow: /\n');
  const html = await readFile(new URL('dist/index.html', root), 'utf8');
  assert.match(html, /^<!doctype html>/i);
  assert.doesNotMatch(html, /<!-- CANONICAL -->|site:share-card/);
  const notice = html.match(/<!--\n(MIT License[\s\S]*?)\n-->/)?.[1];
  assert.ok(notice, 'license notices are embedded as a non-rendered HTML comment');
  assert.ok(notice.includes(await readFile(new URL('LICENSE', root), 'utf8')));
  assert.match(notice, /^Copyright \(c\) 2026 Will$/m, 'original Keeper copyright is retained');
  assert.match(html, /rel="icon" type="image\/svg\+xml" href="data:image\/svg\+xml,/);
  assert.match(html, /data-quota-series="remaining" data-start="100" data-end="41"/);
  assert.match(html, /Beyond a running total\./);
  assert.match(html, /Per-Key Read-Only/);
  assert.match(html, /4 Scoped Views/);
  assert.match(html, /https:\/\/willxup\.github\.io\/cpa-usage-keeper\//);
  assert.match(html, /id="demo-popover"/);
  assert.match(html, /id="demo-copy"/);
  assert.match(html, /keeper-demo/);
  assert.doesNotMatch(html, /Max 5x/);
  assert.match(html, /https:\/\/github\.com\/Willxup\/cpa-plugin-usage-keeper/);
  assert.match(html, /id="theme-toggle"/);
  assert.match(html, /id="tab-ranking"/);
  assert.match(html, /3\.8x/);
  assert.match(html, /88\.0%/);
  const headHtml = html.match(/<head>([\s\S]*?)<\/head>/)?.[1] || '';
  assert.match(headHtml, /<meta name="theme-color" content="#faf9f6">/);
  assert.match(headHtml, /keeper-site-theme/, 'head contains synchronous theme init script');
  assert.match(headHtml, /keeper-site-language/, 'head resolves the visitor language before first paint');
  assert.doesNotMatch(html, /\/\* BOOT \*\//);
  assert.equal((html.match(/Illustrative data · No live accounts connected/g) || []).length, 1, 'previewCopy is embedded only once');
  assert.match(html, /const previewCopy = copy;/);
  assert.equal((html.match(/id="keeper-wordmark"/g) || []).length, 1, 'Keeper wordmark SVG is defined once');
  assert.equal((html.match(/href="#keeper-wordmark"/g) || []).length, 2, 'header and footer reuse wordmark via <use>');
  assert.doesNotMatch(html, /<feFlood|<feBlend/, 'redundant Antigravity filter primitives are removed');
  assert.ok(Buffer.byteLength(html) < 330 * 1024, `self-contained bundle stays compact (${Buffer.byteLength(html)} B < 330 KiB)`);
  assert.doesNotMatch(html.split('<script>').slice(0, -1).join('<script>'), /\\n/);
  assert.doesNotMatch(html, /asset:logo|asset:favicon|\/\* (?:STYLES|APP|COPY|PREVIEW_RENDERER|LOGIN_BACKDROP) \*\//);
});
