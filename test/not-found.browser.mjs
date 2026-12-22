import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';

const {launchBrowser} = await import(process.env.BROWSER_TEST_RUNTIME);
const page404 = await readFile(new URL('../dist/404.html', import.meta.url), 'utf8');

for (const engine of ['chromium', 'webkit']) {
  const browser = await launchBrowser(engine);
  try {
    for (const [locale, lang, title, home] of [
      ['en-US', 'en', 'This page left no trace.', 'Back to home'],
      ['zh-CN', 'zh-cn', '此处，无迹可循。', '返回首页'],
      ['zh-TW', 'zh-tw', '此處，無跡可循。', '返回首頁']
    ]) {
      for (const [width, colorScheme] of [[320, 'light'], [1440, 'dark']]) {
        const context = await browser.newContext({locale, colorScheme, viewport: {width, height: 800}});
        const page = await context.newPage();
        const errors = [];
        page.on('pageerror', error => errors.push(error.message));
        await page.route('https://keeper.test/**', route => route.fulfill({status: 404, contentType: 'text/html', body: page404}));
        await page.goto('https://keeper.test/some/missing/page');
        const label = `${engine}/${width}/${lang}`;
        assert.equal(await page.locator('html').getAttribute('lang'), lang, label);
        assert.equal(await page.locator('h1').innerText(), title, label);
        assert.equal(await page.locator('.button').innerText(), home, label);
        assert.equal(await page.locator('.button').getAttribute('href'), '/', `${label}: the home link works from nested paths`);
        assert.equal(await page.locator('.hero-logo svg').isVisible(), true, label);
        assert.equal(await page.locator('html').getAttribute('data-theme'), colorScheme === 'dark' ? 'dark' : null, label);
        assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth && document.documentElement.scrollHeight <= innerHeight), `${label}: fits one screen`);
        assert.ok(await page.evaluate(() => { const art = document.querySelector('.hero-logo svg').getBoundingClientRect(), marks = [...document.querySelectorAll('.hero-logo svg *')].map(node => node.getBoundingClientRect()).filter(box => box.width); const left = Math.min(...marks.map(box => box.left)), right = Math.max(...marks.map(box => box.right)); return art.width > 0 && Math.abs((left + right) / 2 - document.documentElement.clientWidth / 2) <= 6; }), `${label}: the wordmark is optically centred`);
        assert.deepEqual(errors, [], label);
        await context.close();
      }
    }
    console.log(`PASS ${engine}: localized 404 page`);
  } finally {
    await browser.close();
  }
}
