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

    // 1. Desktop model names in Overview and Analysis never truncate; capture editorial DOM refs to verify zero rebuild across tab/control clicks.
    await page.evaluate(() => {
      window.__diagChild = document.querySelector('#detail-diagnostics').firstElementChild;
      window.__quotaChild = document.querySelector('#detail-quota').firstElementChild;
    });
    const overviewCheck = await page.evaluate(() => {
      const hmRects = [...document.querySelectorAll('#preview-accent .token-activity-heatmap rect')];
      const r0 = hmRects[0]?.getBoundingClientRect();
      const accentStyle = getComputedStyle(document.querySelector('#preview-accent'));
      return {
        hmCount: hmRects.length,
        hmSized: Boolean(r0 && r0.width > 0 && Math.abs(r0.width - r0.height) < 0.2),
        hmRx: hmRects[0] ? getComputedStyle(hmRects[0]).rx : '',
        hmColors: new Set(hmRects.map(r => getComputedStyle(r).fill)).size,
        noRedundantBlur: (accentStyle.backdropFilter || accentStyle.webkitBackdropFilter || 'none') === 'none',
        background: accentStyle.backgroundColor
      };
    });
    assert.equal(overviewCheck.hmCount, 364, `${engine}: heatmap renders 364 cells`);
    assert.equal(overviewCheck.hmSized, true, `${engine}: CSS-styled heatmap rects render square`);
    assert.equal(overviewCheck.hmRx, '1.8px', `${engine}: CSS-styled heatmap rects preserve rounded corners`);
    assert.equal(overviewCheck.hmColors, 6, `${engine}: CSS-styled heatmap preserves all 6 intensity levels`);
    assert.equal(overviewCheck.noRedundantBlur, true, `${engine}: opaque desktop overview accent card drops redundant backdrop-filter`);
    assert.equal(overviewCheck.background, 'rgb(255, 255, 255)', `${engine}: unblurred overview foreground card is fully opaque`);
    // Both themes follow Keeper's light-to-deep ramp, and the legend always matches the cells.
    const heatRamp = () => page.evaluate(() => ({
      cells: [1, 2, 3, 4, 5].map(level => getComputedStyle(document.querySelector(`#preview-accent .hm-${level}`)).fill),
      legend: [...document.querySelectorAll('#preview-accent .token-activity-legend i')].slice(1).map(el => getComputedStyle(el).backgroundColor)
    }));
    const ramps = {light: ['rgb(219, 234, 254)', 'rgb(147, 197, 253)', 'rgb(96, 165, 250)', 'rgb(59, 130, 246)', 'rgb(29, 78, 216)'], dark: ['rgb(96, 165, 250)', 'rgb(59, 130, 246)', 'rgb(37, 99, 235)', 'rgb(29, 78, 216)', 'rgb(30, 64, 175)']};
    assert.deepEqual(await heatRamp(), {cells: ramps.light, legend: ramps.light}, `${engine}: light heatmap uses Keeper's ramp`);
    await page.locator('#theme-toggle').click();
    assert.deepEqual(await heatRamp(), {cells: ramps.dark, legend: ramps.dark}, `${engine}: dark heatmap uses Keeper's ramp`);
    await page.locator('#theme-toggle').click();
    const overviewTruncated = await page.locator('#preview-main .token-series-name').evaluateAll(nodes => nodes.some(n => n.scrollWidth > n.clientWidth + 1));
    assert.equal(overviewTruncated, false, `${engine}: overview model names fit without truncation`);

    await page.locator('#tab-analysis').click();
    const analysisTruncated = await page.locator('#preview-main .model-rank-name').evaluateAll(nodes => nodes.some(n => n.scrollWidth > n.clientWidth + 1));
    assert.equal(analysisTruncated, false, `${engine}: analysis model names fit without truncation`);

    // 2. Instant chart tooltip, borderless Keeper scatter dots, and dual-track Model Speed alignment.
    await page.locator('#tab-realtime').click();
    const scatterLight = await page.evaluate(() => {
      const dots = [...document.querySelectorAll('#preview-main .scatter-plot circle.scatter-dot')];
      const st = getComputedStyle(dots[0]);
      return {
        count: dots.length,
        allBorderless: dots.every(d => d.getAttribute('r') === '3.2' && d.getAttribute('stroke') === 'none' && getComputedStyle(d).stroke === 'none'),
        fill: st.fill,
        ttftLine: getComputedStyle(document.querySelector('#preview-main [data-scatter-ref="ttft"]')).stroke,
        latLine: getComputedStyle(document.querySelector('#preview-main [data-scatter-ref="latency"]')).stroke,
        skyText: getComputedStyle(document.querySelector('#preview-main .scatter-ref-label.sky')).fill,
        roseText: getComputedStyle(document.querySelector('#preview-main .scatter-ref-label.rose')).fill
      };
    });
    assert.ok(scatterLight.count >= 36 && scatterLight.count <= 40, `${engine}: scatter cloud has 36-40 points (${scatterLight.count})`);
    assert.equal(scatterLight.allBorderless, true, `${engine}: scatter dots are borderless with r=3.2`);
    assert.equal(scatterLight.fill, 'rgba(45, 212, 191, 0.62)', `${engine}: light scatter dots match Keeper translucent teal`);
    assert.equal(scatterLight.ttftLine, 'rgb(56, 189, 248)', `${engine}: light TTFT ref line matches Keeper`);
    assert.equal(scatterLight.latLine, 'rgb(251, 113, 133)', `${engine}: light latency ref line matches Keeper`);
    assert.equal(scatterLight.skyText, 'rgb(3, 105, 161)', `${engine}: light TTFT ref label matches Keeper`);
    assert.equal(scatterLight.roseText, 'rgb(190, 18, 60)', `${engine}: light latency ref label matches Keeper`);
    const speedCheck = await page.evaluate(() => {
      const rows = [...document.querySelectorAll('#preview-accent .speed-row')];
      const scaleBox = document.querySelector('#preview-accent .speed-scale > div').getBoundingClientRect();
      const midTick = document.querySelector('#preview-accent .speed-scale > div span:nth-child(2)').getBoundingClientRect();
      const midTickCenter = midTick.left + midTick.width / 2;
      return rows.map(row => {
        const name = row.querySelector('.speed-model > span:last-child');
        const track = row.querySelector('.speed-track').getBoundingClientRect();
        const trackMid = track.left + track.width / 2;
        const bar = row.querySelector('.speed-track > i').getBoundingClientRect();
        const earlier = row.querySelector('.speed-node.earlier').getBoundingClientRect();
        const recent = row.querySelector('.speed-node.recent').getBoundingClientRect();
        const recentCenter = recent.left + recent.width / 2;
        return {
          truncated: name.scrollWidth > name.clientWidth + 1,
          hasBarAndDumbbell: bar.width > 10 && earlier.width > 4 && recent.width > 4,
          aligned: Math.abs(bar.right - recentCenter) <= 1,
          scaleAligned: Math.abs(track.left - (scaleBox.left + 6)) <= 1.5 && Math.abs(track.right - (scaleBox.right - 6)) <= 1.5,
          midTickCentered: Math.abs(midTickCenter - trackMid) <= 1.5
        };
      });
    });
    assert.equal(speedCheck.length, 3);
    assert.ok(speedCheck.every(r => !r.truncated), `${engine}: desktop Model Speed names never truncate`);
    assert.ok(speedCheck.every(r => r.hasBarAndDumbbell), `${engine}: Model Speed renders both fill bar and dumbbell`);
    assert.ok(speedCheck.every(r => r.aligned), `${engine}: Model Speed bar end aligns 1:1 with Recent dumbbell dot`);
    assert.ok(speedCheck.every(r => r.scaleAligned), `${engine}: Model Speed scale aligns with visual tracks`);
    assert.ok(speedCheck.every(r => r.midTickCentered), `${engine}: Model Speed 30 midpoint tick centers at 50% of track`);
    const firstCircle = page.locator('#preview-main .scatter-plot circle').first();
    await firstCircle.scrollIntoViewIfNeeded();
    const circleBox = await firstCircle.boundingBox();
    await page.mouse.move(circleBox.x + circleBox.width / 2, circleBox.y + circleBox.height / 2);
    const hoveredDot = await firstCircle.evaluate(el => ({r: parseFloat(getComputedStyle(el).r), stroke: getComputedStyle(el).stroke}));
    assert.ok(Math.abs(hoveredDot.r - 4.8) <= 0.1, `${engine}: scatter dot enlarges to 4.8px on hover (got ${hoveredDot.r}px)`);
    assert.equal(hoveredDot.stroke, 'none', `${engine}: scatter dot stays borderless on hover`);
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
    // Touch tap-to-inspect opens tooltip and tapping outside dismisses it.
    await firstCircle.evaluate(el => {
      const r = el.getBoundingClientRect();
      el.dispatchEvent(new PointerEvent('pointerdown', {pointerType: 'touch', clientX: r.left + r.width / 2, clientY: r.top + r.height / 2, bubbles: true}));
    });
    assert.equal(await page.locator('.chart-tooltip').isVisible(), true, `${engine}: touch tap opens chart tooltip`);
    await page.evaluate(() => document.body.dispatchEvent(new PointerEvent('pointerdown', {pointerType: 'touch', clientX: 8, clientY: 8, bubbles: true})));
    assert.equal(await page.locator('.chart-tooltip').isVisible(), false, `${engine}: tapping outside dismisses touch tooltip`);

    // 2b. Community Ranking interactive 5-board switch, TTFT 3-zone ruler, Daily/Weekly Insights & 7-metric model drilldown.
    await page.locator('#tab-ranking').click();
    assert.equal(await page.locator('#preview-main .podium-card').count(), 3);
    assert.match(await page.locator('#preview-main .rank-row.is-self').innerText(), /689\.42M/);
    await page.locator('#preview-main [data-ranking-board="ttft"]').click();
    assert.ok(await page.locator('#preview-main .ttft-ruler').count() >= 3, `${engine}: TTFT board renders 3-zone TTFT rulers`);
    assert.match(await page.locator('#preview-main').innerText(), /186ms/);
    await page.locator('#preview-accent [data-ranking-granularity="weekly"]').click();
    assert.equal(await page.locator('#preview-accent [data-ranking-granularity="weekly"]').getAttribute('aria-pressed'), 'true');
    await page.locator('#preview-accent [data-ranking-model="1"]').focus();
    await page.keyboard.press('Enter');
    assert.equal(await page.locator('#preview-accent .rank-back-btn').evaluate(el => el === document.activeElement), true, `${engine}: opening a model moves focus to the back button`);
    await page.keyboard.press('Enter');
    assert.equal(await page.locator('#preview-accent [data-ranking-model="1"]').evaluate(el => el === document.activeElement), true, `${engine}: going back returns focus to the opened model`);
    await page.locator('#preview-accent [data-ranking-model="0"]').click();
    assert.equal(await page.locator('#preview-accent [data-ranking-metric]').count(), 7, `${engine}: model drilldown renders all 7 metrics`);
    await page.locator('#preview-accent [data-ranking-metric="ttftMs"]').click();
    assert.match(await page.locator('#preview-accent .model-detail-hero').innerText(), /410ms/);
    assert.equal(await page.locator('#preview-accent .token-mix-bar i').count(), 5, `${engine}: model detail renders 5-segment Token Breakdown`);
    await page.locator('#preview-accent [data-ranking-model="-1"]').click();
    assert.equal(await page.locator('#preview-accent .insight-model-row').count(), 5);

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
    await page.locator('#preview-accent [data-log-section="headers"]').click();
    assert.match(await page.locator('#preview-accent .raw-log-code').innerText(), /x-session-id/);
    await page.locator('#preview-main [data-record="3"]').click();
    assert.equal(await page.locator('#preview-accent .inspector-alert').count(), 1);
    assert.match(await page.locator('#preview-accent').innerText(), /HTTP 504/);
    const inspectorFits = await page.locator('#preview-accent .inspector-grid .mini-metric').evaluateAll(tiles => tiles.every(tile => {
      const tr = tile.getBoundingClientRect(), sr = tile.querySelector('strong').getBoundingClientRect();
      return sr.right <= tr.right + 0.5 && tile.querySelector('strong').scrollWidth <= tile.querySelector('strong').clientWidth + 1;
    }));
    assert.equal(inspectorFits, true, `${engine}: HTTP 504 and all inspector metrics stay cleanly inside their tiles`);
    await page.locator('#preview-main [data-req-mode="sessions"]').click();
    assert.equal(await page.locator('#preview-main .session-row').count(), 3, `${engine}: Sessions view renders 3 coding-agent sessions`);
    await page.locator('#preview-main [data-session="1"]').click();
    assert.match(await page.locator('#preview-accent').innerText(), /Codex CLI/);
    await page.locator('#preview-main [data-req-mode="details"]').click();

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

    // 4. Credentials restores compact triangular overlap stack and Keeper 1-line 30-cell 9px 5h health strip.
    await page.locator('#tab-credentials').click();
    await page.mouse.move(10, 10);
    const defaultZ = await page.evaluate(() => {
      const mainStyle = getComputedStyle(document.querySelector('#preview-main'));
      return {
        main: Number(mainStyle.zIndex),
        accent: Number(getComputedStyle(document.querySelector('#preview-accent')).zIndex),
        mainBlur: mainStyle.backdropFilter || mainStyle.webkitBackdropFilter || 'none',
        mainBackground: mainStyle.backgroundColor
      };
    });
    assert.ok(defaultZ.main > defaultZ.accent, `${engine}: Codex defaults to foreground`);
    assert.equal(defaultZ.mainBlur, 'none', `${engine}: opaque desktop foreground credential card drops redundant backdrop-filter`);
    assert.equal(defaultZ.mainBackground, 'rgb(255, 255, 255)', `${engine}: unblurred Codex card never shows rear card text through it`);
    await page.locator('#theme-toggle').click();
    assert.equal(await page.locator('#preview-main').evaluate(el => getComputedStyle(el).backgroundColor), 'rgb(38, 35, 32)', `${engine}: dark Codex card is fully opaque`);
    await page.locator('#theme-toggle').click();
    await page.mouse.move(10, 10);
    const credLayout = await page.evaluate(() => {
      const comp = document.querySelector('.composition').getBoundingClientRect();
      const main = document.querySelector('#preview-main').getBoundingClientRect();
      const accent = document.querySelector('#preview-accent').getBoundingClientRect();
      const third = document.querySelector('#preview-third').getBoundingClientRect();
      const sideClear = accent.right <= third.left + 1;
      const overlappingY = main.top < accent.bottom - 15 && main.top < third.bottom - 15;
      const overlappingX = main.left < accent.right - 20 && main.right > third.left + 20;
      const claudeClear = [...document.querySelectorAll('#preview-accent .cred-health-strip strong, #preview-accent .quota-meter strong')].every(el => el.getBoundingClientRect().right <= third.left + 1);
      const rearTopContentClear = [...document.querySelectorAll('#preview-accent .credential-title, #preview-accent .cred-metrics, #preview-accent .cred-health-strip, #preview-accent .quota-track, #preview-accent .quota-meter strong, #preview-accent .quota-meter-meta, #preview-third .credential-title, #preview-third .cred-metrics, #preview-third .cred-health-strip, #preview-third .quota-track, #preview-third .quota-meter strong, #preview-third .quota-meter-meta')].every(el => el.getBoundingClientRect().bottom <= main.top + 1);
      const metricsBorderless = getComputedStyle(document.querySelector('#preview-main .cred-metrics')).borderTopWidth === '0px' && getComputedStyle(document.querySelector('#preview-main .cred-health-strip')).borderTopWidth === '0px';
      const noExtraHealthHead = document.querySelectorAll('#screen .cred-health-head').length === 0;
      const strips = [...document.querySelectorAll('#screen .cred-health-strip')].map(strip => {
        const cells = [...strip.querySelectorAll('.cred-health-cells i')];
        return {
          height: strip.getBoundingClientRect().height,
          count: cells.length,
          uniform9px: cells.every(c => Math.abs(c.getBoundingClientRect().height - 9) <= 0.5),
          hasQuiet: cells.some(c => c.classList.contains('quiet')),
          minWidth: Math.min(...cells.map(c => c.getBoundingClientRect().width))
        };
      });
      return {compHeight: comp.height, sideClear, overlappingY, overlappingX, claudeClear, rearTopContentClear, metricsBorderless, noExtraHealthHead, strips};
    });
    assert.ok(credLayout.compHeight <= 540, `${engine}: desktop credentials composition stays compact (${credLayout.compHeight.toFixed(1)}px <= 540px)`);
    assert.equal(credLayout.sideClear, true, `${engine}: rear Claude and Antigravity cards sit cleanly side-by-side`);
    assert.equal(credLayout.overlappingY, true, `${engine}: Codex overlaps lower corners of rear Claude and Antigravity cards`);
    assert.equal(credLayout.overlappingX, true, `${engine}: Codex bridges horizontally across both rear cards`);
    assert.equal(credLayout.claudeClear, true, `${engine}: rear Claude scores are unobstructed`);
    assert.equal(credLayout.rearTopContentClear, true, `${engine}: rear Claude and Antigravity headers, metrics, 5h strips, and quota bars + percentages stay completely unobstructed above Codex`);
    assert.equal(credLayout.metricsBorderless, true, `${engine}: credential metrics and health strip are borderless`);
    assert.equal(credLayout.noExtraHealthHead, true, `${engine}: compact 5h health strip has no extra header row`);
    assert.equal(credLayout.strips.length, 3);
    assert.ok(credLayout.strips.every(s => s.height <= 22 && s.count === 30 && s.uniform9px && s.hasQuiet && s.minWidth >= 4), `${engine}: all 3 credentials render Keeper 1-line 30-cell 9px uniform health strips`);
    for (const checkWidth of [1100, 1200]) {
      await page.setViewportSize({width: checkWidth, height: 900});
      const subClear = await page.evaluate(w => {
        const comp = document.querySelector('.composition').getBoundingClientRect();
        const main = document.querySelector('#preview-main').getBoundingClientRect();
        const accent = document.querySelector('#preview-accent').getBoundingClientRect();
        const third = document.querySelector('#preview-third').getBoundingClientRect();
        const quotasClear = [...document.querySelectorAll('#preview-accent .quota-track, #preview-accent .quota-meter strong, #preview-third .quota-track, #preview-third .quota-meter strong')].every(el => {
          const r = el.getBoundingClientRect();
          return w < 1200 ? r.top >= main.bottom - 1 : r.bottom <= main.top + 1;
        });
        const overlapOk = w < 1200 ? accent.top >= main.bottom - 1 : (comp.height <= 540 && main.top < accent.bottom - 15 && main.top < third.bottom - 15);
        return quotasClear && overlapOk;
      }, checkWidth);
      assert.equal(subClear, true, `${engine}/${checkWidth}: credential layout maintains expected stacking/overlap and unobstructed quotas`);
    }
    await page.setViewportSize({width: 1440, height: 900});
    // Small colored text stays readable (WCAG AA) in both themes.
    for (const mode of ['light', 'dark']) {
      await page.evaluate(value => setTheme(value), mode);
      for (const [view, selector] of [['ranking', '.rank-avatar'], ['request-events', '.inspector-grid .mini-metric>strong']]) {
        await page.evaluate(value => selectView(value), view);
        const worst = await page.locator(selector).evaluateAll(nodes => {
          const canvas = document.createElement('canvas');
          canvas.width = canvas.height = 1;
          const context = canvas.getContext('2d', {willReadFrequently: true});
          const luminance = (...layers) => {
            for (const layer of layers) { context.fillStyle = layer; context.fillRect(0, 0, 1, 1); }
            const [r, g, b] = [...context.getImageData(0, 0, 1, 1).data].map(value => (value /= 255) <= .04045 ? value / 12.92 : ((value + .055) / 1.055) ** 2.4);
            return .2126 * r + .7152 * g + .0722 * b;
          };
          const solid = getComputedStyle(document.documentElement).getPropertyValue('--panel-solid');
          return Math.min(...nodes.map(node => {
            const own = getComputedStyle(node);
            const behind = [solid, getComputedStyle(node.parentElement).backgroundColor, own.backgroundColor];
            const [text, back] = [luminance(...behind, own.color), luminance(...behind)];
            return (Math.max(text, back) + .05) / (Math.min(text, back) + .05);
          }));
        });
        assert.ok(worst >= 4.5, `${engine}/${mode}: ${selector} contrast ${worst.toFixed(2)} meets 4.5:1`);
      }
    }
    await page.evaluate(() => { setTheme('light'); selectView('credentials'); });

    // 4b. Plan badges display Max (no Max 5x), animate when motion is enabled, and pause under reduced motion.
    assert.doesNotMatch(await page.locator('body').innerText(), /Max 5x/);
    const credBadges = await page.locator('#screen .plan-badge').allInnerTexts();
    assert.deepEqual(credBadges.map(s => s.trim()), ['Pro 20x', 'Max', 'Pro'], `${engine}: credentials plan badges show Pro 20x, Max, Pro`);
    const roiBadges = await page.locator('#detail-quota .plan-badge').allInnerTexts();
    assert.deepEqual(roiBadges.map(s => s.trim()), ['Pro 20x', 'Max', 'Pro'], `${engine}: ROI plan badges show Pro 20x, Max, Pro`);
    await page.emulateMedia({reducedMotion: 'no-preference'});
    const badgeAnims = await page.evaluate(() => [...document.querySelectorAll('#screen .plan-badge, #detail-quota .plan-badge')].map(el => ({
      text: el.textContent.trim(),
      sheen: getComputedStyle(el, '::before').animationName,
      flow: getComputedStyle(el.querySelector('.plan-badge-flow')).animationName,
      corona: getComputedStyle(el.querySelector('.plan-badge-corona')).animationName
    })));
    assert.equal(badgeAnims.length, 6);
    for (const item of badgeAnims) {
      assert.notEqual(item.sheen, 'none', `${engine}: ${item.text} sheen animates`);
      assert.notEqual(item.flow, 'none', `${engine}: ${item.text} solar flow animates`);
      assert.notEqual(item.corona, 'none', `${engine}: ${item.text} corona animates`);
    }
    await page.emulateMedia({reducedMotion: 'reduce'});
    const pausedAnims = await page.evaluate(() => [...document.querySelectorAll('#screen .plan-badge')].every(el =>
      getComputedStyle(el, '::before').animationName === 'none' &&
      getComputedStyle(el.querySelector('.plan-badge-flow')).animationName === 'none' &&
      getComputedStyle(el.querySelector('.plan-badge-corona')).animationName === 'none'
    ));
    assert.equal(pausedAnims, true, `${engine}: reduced motion pauses all plan badge animations`);

    // 4c. Antigravity & Gemini vector defs are intact with zero duplicate SVG IDs across the whole DOM.
    const svgCheck = await page.evaluate(() => {
      const ids = [...document.querySelectorAll('svg [id]')].map(el => el.id);
      const agMasks = document.querySelectorAll('[data-provider="antigravity"] svg mask').length;
      const agFilters = document.querySelectorAll('[data-provider="antigravity"] svg filter').length;
      const gemPaths = document.querySelectorAll('#detail-diagnostics [data-provider="gemini"] svg path').length;
      const gemGrads = document.querySelectorAll('#detail-diagnostics [data-provider="gemini"] svg linearGradient').length;
      return {total: ids.length, unique: new Set(ids).size, agMasks, agFilters, gemPaths, gemGrads};
    });
    assert.equal(svgCheck.total, svgCheck.unique, `${engine}: zero duplicate SVG IDs across page`);
    assert.ok(svgCheck.agMasks >= 2 && svgCheck.agFilters >= 20, `${engine}: Antigravity renders exact masked blur blobs`);
    assert.equal(svgCheck.gemPaths, 4, `${engine}: Gemini renders exact 4-layer vector star`);
    assert.equal(svgCheck.gemGrads, 3, `${engine}: Gemini renders 3 directional gradients`);

    // 4d. Token Share ribbon SVG gets generous horizontal width and borderless Keeper rows.
    const ribbonMetrics = await page.locator('#detail-diagnostics .ribbon-stage').evaluate(stage => {
      const sr = stage.getBoundingClientRect();
      const svg = stage.querySelector('.ribbon-svg').getBoundingClientRect();
      const total = stage.querySelector('.ribbon-total');
      const rowStyle = getComputedStyle(stage.querySelector('.ribbon-row'));
      return {ratio: svg.width / sr.width, totalText: total.textContent.trim(), rowBg: rowStyle.backgroundColor, rowBorderTop: rowStyle.borderTopWidth};
    });
    assert.ok(ribbonMetrics.ratio >= 0.35, `${engine}: Token Share SVG takes >= 35% of ribbon-stage width (${(ribbonMetrics.ratio * 100).toFixed(1)}%)`);
    assert.equal(ribbonMetrics.totalText, '100%');
    assert.equal(ribbonMetrics.rowBg, 'rgba(0, 0, 0, 0)', `${engine}: Token Share rows are borderless without pill boxes`);
    assert.equal(ribbonMetrics.rowBorderTop, '0px');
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

    // 5. Quota History 5-hour / Weekly switcher updates chart and Requests efficiency stats.
    await page.locator('#tab-quota-history').click();
    await page.locator('#preview-main [data-quota-window="weekly"]').click();
    assert.match(await page.locator('#preview-main .quota-chart-value').innerText(), /68%/);
    assert.match(await page.locator('#preview-accent').innerText(), /220\.00M/);
    assert.match(await page.locator('#preview-accent').innerText(), /29,000/);

    // 6. Principle index meets WCAG AA contrast in both light and dark modes.
    for (const dark of [false, true]) {
      if (dark) await page.locator('#theme-toggle').click();
      const idxContrast = await page.locator('.principle-index').first().evaluate(el => {
        const toRgb = css => {
          const c = document.createElement('canvas'); c.width = c.height = 1;
          const ctx = c.getContext('2d'); ctx.fillStyle = document.documentElement.dataset.theme === 'dark' ? '#1d1b18' : '#ffffff';
          ctx.fillRect(0, 0, 1, 1); ctx.fillStyle = css; ctx.fillRect(0, 0, 1, 1);
          return [...ctx.getImageData(0, 0, 1, 1).data].slice(0, 3);
        };
        const style = getComputedStyle(el);
        const bg = getComputedStyle(el.closest('article')).backgroundColor;
        return {fg: toRgb(style.color), bg: toRgb(bg), op: Number(style.opacity)};
      });
      assert.equal(idxContrast.op, 1);
      const ratio = (Math.max(luminance(idxContrast.fg), luminance(idxContrast.bg)) + 0.05) / (Math.min(luminance(idxContrast.fg), luminance(idxContrast.bg)) + 0.05);
      assert.ok(ratio >= 4.5, `${engine} (${dark ? 'dark' : 'light'}): principle-index meets WCAG AA contrast (${ratio.toFixed(2)})`);
      if (dark) {
        await page.locator('#tab-realtime').click();
        const scatterDark = await page.evaluate(() => {
          const dot = document.querySelector('#preview-main .scatter-plot circle.scatter-dot');
          const st = getComputedStyle(dot);
          return {
            fill: st.fill,
            stroke: st.stroke,
            ttftLine: getComputedStyle(document.querySelector('#preview-main [data-scatter-ref="ttft"]')).stroke,
            latLine: getComputedStyle(document.querySelector('#preview-main [data-scatter-ref="latency"]')).stroke,
            skyText: getComputedStyle(document.querySelector('#preview-main .scatter-ref-label.sky')).fill,
            roseText: getComputedStyle(document.querySelector('#preview-main .scatter-ref-label.rose')).fill
          };
        });
        assert.equal(scatterDark.fill, 'rgba(94, 234, 212, 0.72)', `${engine} (dark): scatter dots match Keeper dark translucent teal`);
        assert.equal(scatterDark.stroke, 'none', `${engine} (dark): scatter dots remain borderless`);
        assert.equal(scatterDark.ttftLine, 'rgb(125, 211, 252)', `${engine} (dark): TTFT ref line matches Keeper dark`);
        assert.equal(scatterDark.latLine, 'rgb(253, 164, 175)', `${engine} (dark): latency ref line matches Keeper dark`);
        assert.equal(scatterDark.skyText, 'rgb(125, 211, 252)', `${engine} (dark): TTFT ref label matches Keeper dark`);
        assert.equal(scatterDark.roseText, 'rgb(253, 164, 175)', `${engine} (dark): latency ref label matches Keeper dark`);
        const ribbonContrasts = await page.locator('#detail-diagnostics .ribbon-share').evaluateAll(nodes => nodes.map(el => {
          const toRgb = css => {
            const c = document.createElement('canvas'); c.width = c.height = 1;
            const ctx = c.getContext('2d'); ctx.fillStyle = '#1d1b18';
            ctx.fillRect(0, 0, 1, 1); ctx.fillStyle = css; ctx.fillRect(0, 0, 1, 1);
            return [...ctx.getImageData(0, 0, 1, 1).data].slice(0, 3);
          };
          return {fg: toRgb(getComputedStyle(el).color), bg: toRgb(getComputedStyle(el.closest('.ribbon-row')).backgroundColor)};
        }));
        assert.equal(ribbonContrasts.length, 4);
        for (const {fg, bg} of ribbonContrasts) {
          const r = (Math.max(luminance(fg), luminance(bg)) + 0.05) / (Math.min(luminance(fg), luminance(bg)) + 0.05);
          assert.ok(r >= 4.5, `${engine} (dark): ribbon-share meets WCAG AA contrast (${r.toFixed(2)})`);
        }
      }
    }
    await page.locator('#theme-toggle').click();
    const detailsPreserved = await page.evaluate(() => ({
      diag: document.querySelector('#detail-diagnostics').firstElementChild === window.__diagChild,
      quota: document.querySelector('#detail-quota').firstElementChild === window.__quotaChild
    }));
    assert.equal(detailsPreserved.diag, true, `${engine}: #detail-diagnostics DOM stays intact across tab switches and preview clicks`);
    assert.equal(detailsPreserved.quota, true, `${engine}: #detail-quota DOM stays intact across tab switches and preview clicks`);

    assert.deepEqual(errors, []);
    console.log(`PASS ${engine}: tooltips (hover + touch), Ranking 5-board/7-metric, Sessions + Raw Log, HTTP 504 fit, Quota Weekly toggle, AA contrast (light + dark), and credential peek`);
    await page.close();
  } finally {
    await browser.close();
  }
}
