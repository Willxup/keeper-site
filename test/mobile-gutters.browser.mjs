import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
const {launchBrowser}=await import(process.env.BROWSER_TEST_RUNTIME);
const html=await readFile(new URL('../dist/index.html',import.meta.url),'utf8');
for(const engine of ['chromium','webkit']){
 const browser=await launchBrowser(engine);
 try{
  const page=await browser.newPage({reducedMotion:'reduce'});
  await page.route('https://keeper.test/**',route=>route.fulfill({contentType:'text/html',body:html}));
  await page.goto('https://keeper.test/?lang=en');
  for(const width of [320,360,390,412,430,540,541,640,768,860,961,990,999,1000,1200,1280,1366,1440]){
   await page.setViewportSize({width,height:900});
   for(const language of ['en','zh-cn','zh-tw']){
    await page.locator('#language').click();
    await page.locator(`[data-language="${language}"]`).click();
    const headerClear=await page.evaluate(()=>{
     const nav=document.querySelector('header nav');
     if(getComputedStyle(nav).display==='none')return true;
     const nr=nav.getBoundingClientRect(),br=document.querySelector('header .brand').getBoundingClientRect(),lr=document.querySelector('#language').getBoundingClientRect();
     return nr.left>=br.right+6&&nr.right<=lr.left-6;
    });
    assert.equal(headerClear,true,`${engine}/${width}/${language}: header nav clears brand and language switcher`);
    const arrowsInside=await page.locator('.install-choice').evaluateAll(nodes=>nodes.every(n=>{const cr=n.getBoundingClientRect(),ar=n.querySelector('[aria-hidden]').getBoundingClientRect();return ar.right<=cr.right+0.5}));
    assert.equal(arrowsInside,true,`${engine}/${width}/${language}: install arrows stay inside cards`);
    const cutLabels=await page.locator('.roi-summary dt').evaluateAll(nodes=>nodes.filter(n=>n.scrollWidth>n.clientWidth+1).map(n=>n.textContent));
    assert.deepEqual(cutLabels,[],`${engine}/${width}/${language}: subscription value labels are not truncated`);
    for(const view of ['overview','realtime','analysis','ranking','request-events','credentials','quota-history']){
     await page.locator(`#tab-${view}`).click();
     const bounds=await page.evaluate(()=>{
      const rect=document.querySelector('.site').getBoundingClientRect();
      return {left:rect.left,right:innerWidth-rect.right,overflow:document.documentElement.scrollWidth>innerWidth};
     });
     const gutter=width<1000?Math.max(16,Math.min(24,width*.04)):Math.max(48,Math.min(128,width*.05))/2;
     assert.ok(Math.abs(bounds.left-gutter)<.1&&Math.abs(bounds.right-gutter)<.1,`${engine}/${width}/${language}/${view}: symmetric gutters`);
     assert.equal(bounds.overflow,false,`${engine}/${width}/${language}/${view}: no page overflow`);
     if(width<=430&&view==='request-events'){
      const cut=await page.locator('#preview-main .req-model-text strong,#preview-main .req-model-text small').evaluateAll(nodes=>nodes.filter(n=>n.scrollWidth>n.clientWidth+1).map(n=>n.textContent.trim()));
      assert.deepEqual(cut,[],`${engine}/${width}/${language}: request models and endpoints are fully readable on phones`);
     }
     if(width>=1200){
      const cut=await page.locator('#screen .demo-card:not([hidden]) *').evaluateAll(nodes=>nodes.filter(n=>n.tagName!=='PRE'&&[...n.childNodes].some(c=>c.nodeType===3&&c.textContent.trim())&&getComputedStyle(n).overflowX!=='visible'&&n.scrollWidth>n.clientWidth+1).map(n=>n.textContent.trim()));
      assert.deepEqual(cut,[],`${engine}/${width}/${language}/${view}: no truncated text on desktop`);
     }
     if(view==='ranking')for(const board of ['cost','cache','success','ttft','usage']){
      await page.locator(`#preview-main [data-ranking-board="${board}"]`).click();
      const cut=await page.locator('#preview-main .podium-handle,#preview-main .podium-value,#preview-main .rank-handle').evaluateAll(nodes=>nodes.filter(n=>n.scrollWidth>n.clientWidth+1).map(n=>n.textContent.trim()));
      assert.deepEqual(cut,[],`${engine}/${width}/${language}/${board}: ranking names and values are not truncated`);
     }
    }
   }
   console.log(`PASS ${engine}/${width}: gutters, 3 locales × 7 scenes`);
  }
  await page.close();
 }finally{await browser.close()}
}
