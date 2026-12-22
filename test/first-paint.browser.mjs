import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';

const {launchBrowser} = await import(process.env.BROWSER_TEST_RUNTIME);
const html = await readFile(new URL('../dist/index.html', import.meta.url), 'utf8');
// The page as it looks on a slow network: markup has arrived, the application script has not.
const beforeApp = html.slice(0, html.lastIndexOf('<script>')) + '</body></html>';

for (const engine of ['chromium', 'webkit']) {
  const browser = await launchBrowser(engine);
  const open = async (options, body = html, query = '') => {
    const context = await browser.newContext({viewport: {width: 1280, height: 900}, reducedMotion: 'reduce', ...options});
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.route('https://keeper.test/**', route => route.fulfill({contentType: 'text/html', body}));
    await page.goto('https://keeper.test/' + query);
    return {context, page, errors};
  };
  const state = page => page.evaluate(() => {
    const visible = selector => getComputedStyle(document.querySelector(selector)).visibility === 'visible';
    const root = document.documentElement;
    return {lang: root.lang, pending: 'langPending' in root.dataset, dark: root.dataset.theme === 'dark', meta: document.querySelector('meta[name="theme-color"]').content, text: visible('[data-t="start"]'), card: visible('#preview-main>*'), logo: visible('.hero-logo svg')};
  });
  try {
    for (const [locale, lang] of [['zh-CN', 'zh-cn'], ['zh-HK', 'zh-tw']]) {
      const {context, page} = await open({locale, colorScheme: 'dark'}, beforeApp);
      assert.deepEqual(await state(page), {lang, pending: true, dark: true, meta: '#151412', text: false, card: false, logo: true}, `${engine}/${locale}: no English flash and the system theme applies before the app runs`);
      await page.waitForTimeout(3200);
      assert.equal((await state(page)).text, true, `${engine}/${locale}: text still appears if the app never runs`);
      await context.close();
    }
    {
      const {context, page} = await open({locale: 'en-US', colorScheme: 'light'}, beforeApp);
      assert.deepEqual(await state(page), {lang: 'en', pending: false, dark: false, meta: '#faf9f6', text: true, card: true, logo: true}, `${engine}: English visitors see prerendered text immediately`);
      await context.close();
    }
    {
      const {context, page, errors} = await open({locale: 'zh-CN', colorScheme: 'dark'});
      assert.deepEqual(await state(page), {lang: 'zh-cn', pending: false, dark: true, meta: '#151412', text: true, card: true, logo: true}, `${engine}: the app reveals localized text`);
      assert.equal(await page.locator('.hero [data-t="start"]').textContent(), '开始使用');
      await page.emulateMedia({colorScheme: 'light'});
      await page.waitForFunction(() => !document.documentElement.dataset.theme);
      await page.emulateMedia({colorScheme: 'dark'});
      await page.waitForFunction(() => document.documentElement.dataset.theme === 'dark');
      await page.locator('#theme-toggle').click();
      await page.emulateMedia({colorScheme: 'light'});
      await page.emulateMedia({colorScheme: 'dark'});
      await page.waitForTimeout(100);
      assert.equal((await state(page)).dark, false, `${engine}: a manual choice stops following the system`);
      await page.reload();
      assert.equal((await state(page)).dark, false, `${engine}: a manual light choice survives reload on a dark system`);
      assert.deepEqual(errors, []);
      await context.close();
    }
    {
      const {context, page} = await open({locale: 'zh-CN', colorScheme: 'dark'}, html, '?lang=EN&theme=light');
      const result = await state(page);
      assert.deepEqual([result.lang, result.dark], ['en', false], `${engine}: URL parameters win over browser preferences`);
      await context.close();
    }
    console.log(`PASS ${engine}: visitor language and system theme apply before first paint`);
  } finally {
    await browser.close();
  }
}
