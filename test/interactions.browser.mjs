import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
const {launchBrowser} = await import(process.env.BROWSER_TEST_RUNTIME);
const html = await readFile(new URL('../dist/index.html', import.meta.url), 'utf8');

const srgbChannel = value => {
  const v = value / 255;
  return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
};
const luminance = ([r, g, b]) => 0.2126 * srgbChannel(r) + 0.7152 * srgbChannel(g) + 0.0722 * srgbChannel(b);

for (const engine of ['chromium', 'webkit']) {
  const browser = await launchBrowser(engine);
  try {
    const page = await browser.newPage({viewport: {width: 1440, height: 900}, reducedMotion: 'reduce'});
    const errors = [];
    page.on('pageerror', err => errors.push(err.message));
    await page.route('https://keeper.test/**', route => route.fulfill({contentType: 'text/html', body: html}));
    await page.goto('https://keeper.test/?lang=en');
    await page.evaluate(() => document.fonts.ready);

    // 1. Desktop model names in Overview and Analysis never truncate.
    const overviewTruncated = await page.locator('#preview-main .token-series-name').evaluateAll(nodes => nodes.some(n => n.scrollWidth > n.clientWidth + 1));
    assert.equal(overviewTruncated, false, `${engine}: overview model names fit without truncation`);

    await page.locator('#tab-analysis').click();
    const analysisTruncated = await page.locator('#preview-main .model-rank-name').evaluateAll(nodes => nodes.some(n => n.scrollWidth > n.clientWidth + 1));
    assert.equal(analysisTruncated, false, `${engine}: analysis model names fit without truncation`);

    // 2. Instant chart tooltip appears within viewport bounds and dismisses on Escape / tab switch.
    await page.locator('#tab-realtime').click();
    const firstCircle = page.locator('#preview-main .scatter-plot circle').first();
    await firstCircle.scrollIntoViewIfNeeded();
    const circleBox = await firstCircle.boundingBox();
    await page.mouse.move(circleBox.x + circleBox.width / 2, circleBox.y + circleBox.height / 2);
    const tipVisible = await page.locator('.chart-tooltip').isVisible();
    assert.equal(tipVisible, true, `${engine}: scatter hover displays chart tooltip`);
    const tipBounds = await page.locator('.chart-tooltip').boundingBox();
    assert.ok(tipBounds.x >= 0 && tipBounds.x + tipBounds.width <= 1440, `${engine}: tooltip stays inside viewport`);
    assert.match(await page.locator('.chart-tooltip').innerText(), /TTFT/);
    await page.keyboard.press('Escape');
    assert.equal(await page.locator('.chart-tooltip').isVisible(), false, `${engine}: Escape hides tooltip`);
    await page.mouse.move(circleBox.x + circleBox.width / 2, circleBox.y + circleBox.height / 2);
    assert.equal(await page.locator('.chart-tooltip').isVisible(), true);
    await page.evaluate(() => document.documentElement.dispatchEvent(new PointerEvent('pointerleave')));
    assert.equal(await page.locator('.chart-tooltip').isVisible(), false, `${engine}: pointer leaving viewport hides tooltip`);

    // 3. Request Events row selection toggles between cache telemetry and HTTP 502 error diagnostics, with AA badge contrast.
    await page.locator('#tab-request-events').click();
    const endpointTruncated = await page.locator('#preview-main .req-model-text small').evaluateAll(nodes => nodes.some(n => n.scrollWidth > n.clientWidth + 1));
    assert.equal(endpointTruncated, false, `${engine}: desktop request endpoints fit without truncation`);
    const statusAligned = await page.evaluate(() => {
      const h = document.querySelector('#preview-main .request-head > span:nth-child(3)').getBoundingClientRect();
      const p = document.querySelector('#preview-main .request-row .status-pill').getBoundingClientRect();
      return Math.abs((h.left + h.width / 2) - (p.left + p.width / 2)) <= 1.5;
    });
    assert.equal(statusAligned, true, `${engine}: Status header centers over status pills`);
    assert.equal(await page.locator('#preview-accent .inspector-cache-bar').count(), 1);
    await page.locator('#preview-main [data-record="3"]').click();
    assert.equal(await page.locator('#preview-accent .inspector-alert').count(), 1);
    assert.match(await page.locator('#preview-accent').innerText(), /HTTP 504/);

    const pillColors = await page.locator('#preview-main .status-pill').evaluateAll(nodes => nodes.map(node => {
      const style = getComputedStyle(node);
      const parse = str => (str.match(/[\d.]+/g) || [0, 0, 0, 1]).map(Number);
      const fg = parse(style.color), bg = parse(style.backgroundColor);
      const alpha = bg.length >= 4 ? bg[3] : 1;
      const blended = [0, 1, 2].map(i => bg[i] * alpha + 255 * (1 - alpha));
      return {fg: fg.slice(0, 3), bg: blended};
    }));
    for (const {fg, bg} of pillColors) {
      const l1 = Math.max(luminance(fg), luminance(bg));
      const l2 = Math.min(luminance(fg), luminance(bg));
      assert.ok((l1 + 0.05) / (l2 + 0.05) >= 4.5, `${engine}: status pill meets WCAG AA contrast`);
    }

    // 4. Credentials default layering keeps Codex in front, while hovering a rear card brings it forward.
    await page.locator('#tab-credentials').click();
    await page.mouse.move(10, 10);
    const defaultZ = await page.evaluate(() => ({
      main: Number(getComputedStyle(document.querySelector('#preview-main')).zIndex),
      accent: Number(getComputedStyle(document.querySelector('#preview-accent')).zIndex)
    }));
    assert.ok(defaultZ.main > defaultZ.accent, `${engine}: Codex defaults to foreground`);
    const rearClear = await page.evaluate(() => {
      const main = document.querySelector('#preview-main').getBoundingClientRect();
      const third = document.querySelector('#preview-third').getBoundingClientRect();
      const claudeClear = [...document.querySelectorAll('#preview-accent .cred-health-strip strong, #preview-accent .quota-meter strong')].every(el => el.getBoundingClientRect().right <= third.left + 1);
      const tracksClear = [...document.querySelectorAll('#preview-accent .quota-track, #preview-third .quota-track')].every(el => el.getBoundingClientRect().bottom <= main.top + 1);
      return claudeClear && tracksClear;
    });
    assert.equal(rearClear, true, `${engine}: rear Claude and Antigravity quota bars/percentages are unobstructed`);
    for (const checkWidth of [1100, 1200]) {
      await page.setViewportSize({width: checkWidth, height: 900});
      const subClear = await page.evaluate(w => {
        const main = document.querySelector('#preview-main').getBoundingClientRect();
        return [...document.querySelectorAll('#preview-accent .quota-track, #preview-third .quota-track')].every(el => {
          const r = el.getBoundingClientRect();
          return w < 1200 ? r.top >= main.bottom - 1 : r.bottom <= main.top + 1;
        });
      }, checkWidth);
      assert.equal(subClear, true, `${engine}/${checkWidth}: credential quota tracks stay unobstructed`);
    }
    await page.setViewportSize({width: 1440, height: 900});
    const claudeCard = page.locator('#preview-accent');
    await claudeCard.scrollIntoViewIfNeeded();
    const claudeBox = await claudeCard.boundingBox();
    await page.mouse.move(claudeBox.x + 24, claudeBox.y + 24);
    const hoverZ = await page.evaluate(() => ({
      main: Number(getComputedStyle(document.querySelector('#preview-main')).zIndex),
      accent: Number(getComputedStyle(document.querySelector('#preview-accent')).zIndex)
    }));
    assert.ok(hoverZ.accent > hoverZ.main, `${engine}: hovering rear credential card peeks forward`);
    await page.mouse.move(10, 10);
    const healthContrast = await page.locator('#preview-main .cred-health-strip').evaluate(strip => {
      const toRgb = cssColor => {
        const c = document.createElement('canvas');
        c.width = c.height = 1;
        const ctx = c.getContext('2d');
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, 1, 1);
        ctx.fillStyle = cssColor;
        ctx.fillRect(0, 0, 1, 1);
        return [...ctx.getImageData(0, 0, 1, 1).data].slice(0, 3);
      };
      const strong = strip.querySelector('strong');
      return {fg: toRgb(getComputedStyle(strong).color), bg: toRgb(getComputedStyle(strip).backgroundColor)};
    });
    assert.ok((Math.max(luminance(healthContrast.fg), luminance(healthContrast.bg)) + 0.05) / (Math.min(luminance(healthContrast.fg), luminance(healthContrast.bg)) + 0.05) >= 4.5, `${engine}: 5h health score meets WCAG AA contrast`);

    assert.deepEqual(errors, []);
    console.log(`PASS ${engine}: instant tooltips, non-truncated legends, request error/cache inspector, AA badges, and interactive credential peek`);
    await page.close();
  } finally {
    await browser.close();
  }
}
