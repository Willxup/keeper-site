import assert from 'node:assert/strict';
import test from 'node:test';
import {readFile, readdir} from 'node:fs/promises';
import {execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';

const root = new URL('../', import.meta.url);

test('build publishes only the self-contained HTML into dist', async () => {
  const output = execFileSync(process.execPath, [fileURLToPath(new URL('build.mjs', root))], {
    cwd: fileURLToPath(new URL('test/', root)),
    encoding: 'utf8'
  });
  assert.match(output, /Built dist\/index\.html/);
  assert.deepEqual(await readdir(new URL('dist/', root)), ['index.html']);
  const html = await readFile(new URL('dist/index.html', root), 'utf8');
  assert.match(html, /^<!doctype html>/i);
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
  assert.doesNotMatch(html.split('<script>')[0], /\\n/);
  assert.doesNotMatch(html, /asset:logo|asset:favicon|\/\* (?:STYLES|APP|COPY|PREVIEW_RENDERER|LOGIN_BACKDROP) \*\//);
});
