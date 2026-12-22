import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
const { launchBrowser } = await import(process.env.BROWSER_TEST_RUNTIME);
const html = await readFile(new URL('../dist/index.html', import.meta.url), 'utf8');
const demo = JSON.parse(await readFile(new URL('../src/demo.json', import.meta.url), 'utf8'));
const views = ['overview', 'realtime', 'analysis', 'ranking', 'request-events', 'credentials', 'quota-history'];
assert.ok(!/data:image\/(png|webp|jpeg)|assets\/screenshots|CLIProxyAPI Integration/.test(html));
for (const engine of ['chromium', 'webkit']) {
  const browser = await launchBrowser(engine);
  try {
    for (const width of [390, 728, 1100, 1440, 1920, 2560]) {
      const context = await browser.newContext({ viewport: { width, height: 900 }, locale: 'zh-CN', reducedMotion: 'reduce' });
      await context.route('https://keeper.test/**', route => route.fulfill({ contentType: 'text/html', body: html }));
      const page = await context.newPage();
      const errors = [];
      page.on('pageerror', error => errors.push(error.message));
      await page.goto('https://keeper.test/');
      assert.equal(await page.locator('html').getAttribute('lang'), 'zh-cn');
      assert.equal(await page.locator('h1 svg rect').count(), 6);
      assert.equal(await page.locator('h1 svg text').textContent(), 'KEEPER');
      assert.equal(await page.locator('img').count(), 0);
      const firstScreen = await page.evaluate(() => ({
        productTop:document.querySelector('#product').getBoundingClientRect().top,
        titleTop:document.querySelector('#view-title').getBoundingClientRect().top,
        logoTop:document.querySelector('.hero-logo').getBoundingClientRect().top,
        logoBottom:document.querySelector('.hero-logo').getBoundingClientRect().bottom,
        arrowBottom:document.querySelector('.hero-scroll').getBoundingClientRect().bottom,
        height:innerHeight
      }));
      assert.ok(firstScreen.productTop >= firstScreen.height-1,'product content starts after the first screen');
      assert.ok(firstScreen.titleTop >= firstScreen.height,'product headline cannot intrude into brand screen');
      assert.ok(firstScreen.logoTop >= 0 && firstScreen.logoBottom < firstScreen.height,'large brand is visible on entry');
      assert.ok(firstScreen.arrowBottom <= firstScreen.height,'scroll affordance stays inside first screen');
      await page.locator('.hero-scroll').click();
      await page.waitForFunction(() => document.querySelector('#product').getBoundingClientRect().top < 40);
      assert.equal(await page.evaluate(() => location.hash),'#product');
      assert.match(await page.locator('footer').innerText(), /© 2026/);
      assert.match(await page.locator('footer').innerText(), /万千流转，皆有迹可循/);
      assert.equal(await page.locator('footer a[href="https://github.com/Willxup"]').count(), 1);
      assert.equal(await page.locator('footer a[href="https://github.com/Willxup/cpa-usage-keeper"]').count(), 1);
      assert.equal(await page.locator('footer a[href*="LICENSE"]').count(), 0);
      assert.equal(await page.locator('main p:not(.deployment-intro), .eyebrow, .intro, .product-caption, .detail-pills').count(), 0);
      assert.equal(await page.evaluate(() => getComputedStyle(document.body).backgroundColor), 'rgb(250, 249, 246)', 'warm paper background is applied to body');
      assert.equal(await page.locator('#detail-diagnostics').evaluate(el => getComputedStyle(el).scale), 'none', 'editorial diagnostics renders at native 1:1 scale');
      assert.equal(await page.locator('#detail-quota').evaluate(el => getComputedStyle(el).scale), 'none', 'editorial quota ROI renders at native 1:1 scale');
      assert.match(await page.locator('#detail-diagnostics').innerText(), /88\.0%/);
      assert.match(await page.locator('#detail-quota').innerText(), /3\.8x/);
      const overviewStyle = await page.locator('#preview-main').evaluate(el => {const matrix = new DOMMatrix(getComputedStyle(el).transform); return {radius:getComputedStyle(el).borderRadius,upright:matrix.a===1 && matrix.b===0 && matrix.c===0 && matrix.d===1};});
      assert.equal(overviewStyle.radius,'24px');
      assert.equal(overviewStyle.upright,true);
      assert.equal(await page.locator('.keeper-stat').count(),0);
      assert.equal(await page.locator('.token-chart svg').getAttribute('preserveAspectRatio'),'none');
      const backdrop = await page.locator('.backdrop-host').evaluate(el => {
        const box = el.getBoundingClientRect();
        const bd = el.querySelector('.backdrop');
        const style = getComputedStyle(bd);
        const canvas = bd.querySelector('.flowCanvas');
        return {position:getComputedStyle(el).position,width:box.width,height:box.height,opacity:style.opacity,mask:style.maskImage,grid:style.backgroundImage,renderer:bd.dataset.renderer || null,canvasW:canvas.width,canvasH:canvas.height};
      });
      assert.equal(backdrop.position,'fixed');
      assert.equal(backdrop.width,width);
      assert.equal(backdrop.height,900);
      assert.equal(backdrop.opacity,'0.8');
      assert.equal(backdrop.mask,'none');
      assert.match(backdrop.grid,/linear-gradient/);
      if (backdrop.renderer === 'webgl') {
        assert.ok(backdrop.canvasW > 0 && backdrop.canvasW <= 480, `WebGL backing width capped <= 480 (${backdrop.canvasW}) ${engine}/${width}`);
        assert.ok(backdrop.canvasH > 0 && backdrop.canvasH <= 300, `WebGL backing height capped <= 300 (${backdrop.canvasH}) ${engine}/${width}`);
      }
      const brandUses = await page.evaluate(() => [...document.querySelectorAll('header .brand svg use, footer .brand svg use')].map(u => ({ href: u.getAttribute('href'), w: u.getBoundingClientRect().width })));
      assert.equal(brandUses.length, 2, `header and footer reuse wordmark via <use> ${engine}/${width}`);
      assert.ok(brandUses.every(u => u.href === '#keeper-wordmark' && u.w > 80), `reused header/footer wordmarks render visibly ${engine}/${width}`);
      if (width >= 1920) {
        const contentWidth = await page.locator('.site').evaluate(el => el.getBoundingClientRect().width);
        assert.ok(contentWidth/width >= (width === 1920 ? .9 : .74),'wide layout uses available space');
      }
      for (const language of ['en', 'zh-cn', 'zh-tw']) {
        await page.locator('#language').click();
        await page.locator(`[data-language="${language}"]`).click();
        await page.evaluate(() => document.fonts.ready);
        assert.equal(await page.locator('header [data-t="navDetails"]').textContent(),{en:'Features','zh-cn':'功能特性','zh-tw':'功能特色'}[language]);
        const axes = await page.evaluate(() => {
          const center = selector => { const rect = document.querySelector(selector).getBoundingClientRect(); return rect.left + rect.width/2; };
          const logo = document.querySelector('.hero-logo svg');
          const bounds = logo.getBBox();
          const paintedCenter = new DOMPoint(bounds.x + bounds.width/2,bounds.y + bounds.height/2).matrixTransform(logo.getScreenCTM());
          return {target:center('.site'),logo:paintedCenter.x,buttons:center('.hero-actions'),tabs:center('.view-tabs'),nav:getComputedStyle(document.querySelector('header nav')).display === 'none' ? null : center('header nav')};
        });
        for (const name of ['logo','buttons','tabs','nav']) if (axes[name] !== null) assert.ok(Math.abs(axes[name]-axes.target) <= 1, `${name} shares center axis ${engine}/${width}/${language}`);
        assert.equal(await page.locator('[data-t]').evaluateAll(nodes => nodes.filter(n => !n.textContent.trim() || n.textContent === 'undefined').length), 0);
        assert.equal(await page.locator('[data-period], .period-switch').count(),0);
        const range = 'day';
        let previewBounds;
        for (const view of views) {
            await page.locator(`#tab-${view}`).click();
            assert.equal(await page.locator('#screen').getAttribute('aria-labelledby'), `tab-${view}`);
            assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `page overflow ${engine}/${width}/${language}/${range}/${view}`);
            assert.ok(await page.locator('#preview-main').innerText());
            assert.ok(await page.locator('#preview-accent').innerText());
            assert.ok(!/NaN|undefined/.test(await page.locator('.composition').innerText()));
            // 不用重叠掩盖数据，演示卡片和它们的文字都应完整放进容器。
            const geometry = await page.locator('.composition').evaluate(el => {
              const cards = [...el.querySelectorAll('.demo-card:not([hidden])')];
              const parent = el.getBoundingClientRect();
              const rects = cards.map(card => card.getBoundingClientRect());
              const layers = cards.map(card => Number.parseInt(getComputedStyle(card).zIndex,10) || 0);
              const textRects = cards.map(card => [...card.querySelectorAll('.demo-card-heading,.token-total,.token-x-axis span,.token-y-axis span,.token-series-name,.token-series-value')].filter(element => getComputedStyle(element).display !== 'none').map(element => { const range = document.createRange(); range.selectNodeContents(element); return range.getBoundingClientRect(); }));
              return {
                left:parent.left,width:parent.width,count:cards.length,
                inside:rects.every(rect => rect.bottom <= parent.bottom+1 && rect.top >= parent.top-1 && rect.left >= parent.left-1 && rect.right <= parent.right+1),
                valueClear:textRects.every((texts,index) => texts.every(text => rects.every((rect,other) => other === index || layers[other] < layers[index] || (layers[other] === layers[index] && other < index) || text.right <= rect.left || text.left >= rect.right || text.bottom <= rect.top || text.top >= rect.bottom)))
              };
            });
            assert.ok(geometry.inside, `clipped card ${engine}/${width}/${view}`);
            assert.ok(geometry.valueClear, `cards never obscure another card's label or value ${engine}/${width}/${view}`);
            assert.equal(geometry.count,view === 'credentials' ? 3 : 2);
            previewBounds ??= geometry;
            assert.ok(Math.abs(geometry.left-previewBounds.left) < 1 && Math.abs(geometry.width-previewBounds.width) < 1,`all tabs use the same full-width composition ${engine}/${width}/${view}`);
            if (view === 'overview') {
              assert.equal(await page.locator('#preview-main [data-token-area]').count(),3);
              assert.equal(await page.locator('#preview-main [data-token-series]').count(),3);
              const total = demo[range].tokens.reduce((a,b) => a+b,0);
              assert.equal(await page.locator('[data-metric="tokens"]').textContent(),(total/1e6).toFixed(2)+'M');
              assert.equal(await page.locator('#preview-main').evaluate(el => {const matrix = new DOMMatrix(getComputedStyle(el).transform); return matrix.a===1 && matrix.b===0 && matrix.c===0 && matrix.d===1;}),true);
              assert.ok(await page.locator('.token-chart').evaluate(el => el.scrollWidth <= el.clientWidth+1),'chart axes fit the card');
            }
        }
      }
      await page.locator('#tab-overview').click();
      assert.equal(await page.locator('dialog,.open-preview').count(),0,'removed preview dialog is not shipped');
      await page.locator('#preview-main [data-token-series="1"]').click();
      assert.equal(await page.locator('#preview-main [data-token-area]').count(),2);
      assert.equal(await page.locator('#preview-main [data-token-series="1"]').getAttribute('aria-pressed'),'false');
      assert.ok(await page.locator('#preview-main [data-token-series="1"]').evaluate(el => el === document.activeElement));
      await page.keyboard.press('Space');
      assert.equal(await page.locator('#preview-main [data-token-area]').count(),3);
      for (const index of [0,1,2]) await page.locator(`#preview-main [data-token-series="${index}"]`).click();
      assert.equal(await page.locator('#preview-main [data-token-area]').count(),0);
      assert.ok(!/NaN|undefined/.test(await page.locator('#preview-main').innerHTML()));
      for (const index of [0,1,2]) await page.locator(`#preview-main [data-token-series="${index}"]`).click();
      assert.equal(await page.locator('#preview-main [data-token-area]').count(),3);
      await page.locator('#tab-analysis').click();
      await page.locator('#preview-main [data-model="1"]').click();
      assert.equal(await page.locator('#preview-main [data-model="1"]').getAttribute('aria-pressed'), 'true');
      assert.ok(await page.locator('#preview-main [data-model="1"]').evaluate(el => el === document.activeElement));
      await page.locator('#tab-request-events').click();
      await page.locator('#preview-main [data-record="1"]').click();
      assert.match(await page.locator('#preview-accent').innerText(), /1,836/);
      await page.locator('#preview-main [data-record="2"]').click();
      assert.match(await page.locator('#preview-accent').innerText(), /4,102/);
      assert.ok(await page.locator('#preview-main [data-record="2"]').evaluate(el => el === document.activeElement));
      await page.locator('#tab-overview').focus();
      await page.keyboard.press('ArrowRight');
      assert.equal(await page.locator('#tab-realtime').getAttribute('aria-selected'), 'true');
      assert.match(await page.locator('#preview-main').innerText(), /延遲診斷/);
      await page.reload();
      assert.equal(await page.locator('html').getAttribute('lang'), 'zh-tw');
      await page.goto('https://keeper.test/?lang=en');
      assert.equal(await page.locator('html').getAttribute('lang'), 'en');
      const cases = [[['fr-FR'],'en'],[['zh-HK'],'zh-tw'],[['zh-Hans-HK'],'zh-cn'],[['zh-Hant-CN'],'zh-tw'],[['de','zh-SG'],'zh-cn'],[['en-US','zh-TW'],'en'],[[],'en']];
      for (const [languages,expected] of cases) assert.equal(await page.evaluate(l => detectLanguage(l),languages),expected);
      await page.emulateMedia({ reducedMotion: 'reduce' });
      assert.equal(await page.locator('.backdrop > .coolGlow').evaluate(el => getComputedStyle(el).animationName),'none');
      await page.locator('#theme-toggle').click();
      assert.equal(await page.locator('html').getAttribute('data-theme'), 'dark');
      assert.equal(await page.evaluate(() => getComputedStyle(document.body).backgroundColor), 'rgb(21, 20, 18)', 'dark charcoal background applies in dark mode');
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `dark mode has zero overflow ${engine}/${width}`);
      await page.locator('#theme-toggle').click();
      assert.equal(await page.locator('html').getAttribute('data-theme'), null);
      assert.deepEqual(errors,[]);
      console.log(`PASS ${engine} ${width}px: 3 languages × 7 demos + dark theme + native 1:1 editorials`);
      await context.close();
    }
    const noJS = await browser.newContext({ javaScriptEnabled: false });
    await noJS.route('https://keeper.test/**',route => route.fulfill({ contentType:'text/html',body:html }));
    const fallback = await noJS.newPage();
    await fallback.goto('https://keeper.test/');
    assert.equal(await fallback.locator('h1 svg text').textContent(),'KEEPER');
    assert.equal(await fallback.locator('[data-metric="tokens"]').textContent(),'689.42M');
    assert.equal(await fallback.locator('#demo-trigger').getAttribute('href'),'https://willxup.github.io/cpa-usage-keeper/','no-JS Live Demo links directly to demo URL');
    assert.equal(await fallback.locator('#demo-popover').isVisible(),false,'no-JS demo popover stays hidden');
    assert.equal(await fallback.locator('.composition [data-token-area]').count(),3,'Token Trends is prerendered without JavaScript');
    assert.ok(await fallback.locator('#detail-diagnostics svg').count() > 0);
    for (const [key,text] of Object.entries({diagnosticsTitle:'Not just how much.\nHow well.',quotaTitle:'A quota is more\nthan a percentage.',startTitle:'Your CPA. Your History.\nYour Keeper.'})) {
      assert.equal(await fallback.locator(`[data-t="${key}"]`).textContent(),text,'fallback has real line breaks');
    }
    await noJS.close();
    const degraded = await browser.newContext({ locale:'fr-FR' });
    await degraded.addInitScript(() => {
      HTMLCanvasElement.prototype.getContext = () => null;
      Storage.prototype.getItem = () => { throw new Error('Unavailable'); };
      Storage.prototype.setItem = () => { throw new Error('Unavailable'); };
    });
    await degraded.route('https://keeper.test/**',route => route.fulfill({contentType:'text/html',body:html}));
    const degradedPage = await degraded.newPage();
    await degradedPage.goto('https://keeper.test/');
    assert.equal(await degradedPage.locator('html').getAttribute('lang'),'en');
    await degradedPage.locator('#language').click();
    await degradedPage.locator('[data-language="zh-cn"]').click();
    assert.equal(await degradedPage.locator('html').getAttribute('lang'),'zh-cn');
    assert.equal(await degradedPage.locator('.backdrop').getAttribute('data-renderer'),null);
    await degraded.close();
    console.log(`PASS ${engine}: no-JS rendered charts; blocked storage/WebGL fallback`);
  } finally { await browser.close(); }
}
