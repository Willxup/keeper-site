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
  for(const width of [320,360,390,540,768,990,999,1000]){
   await page.setViewportSize({width,height:900});
   for(const language of ['en','zh-cn','zh-tw']){
    await page.locator('#language').click();
    await page.locator(`[data-language="${language}"]`).click();
    for(const view of ['overview','realtime','analysis','request-events','credentials','quota-history']){
     await page.locator(`#tab-${view}`).click();
     const bounds=await page.evaluate(()=>{
      const rect=document.querySelector('.site').getBoundingClientRect();
      return {left:rect.left,right:innerWidth-rect.right,overflow:document.documentElement.scrollWidth>innerWidth};
     });
     const gutter=width<1000?Math.max(16,Math.min(24,width*.04)):Math.max(48,Math.min(128,width*.05))/2;
     assert.ok(Math.abs(bounds.left-gutter)<.1&&Math.abs(bounds.right-gutter)<.1,`${engine}/${width}/${language}/${view}: symmetric gutters`);
     assert.equal(bounds.overflow,false,`${engine}/${width}/${language}/${view}: no page overflow`);
    }
   }
   console.log(`PASS ${engine}/${width}: gutters, 3 locales × 6 scenes`);
  }
  await page.close();
 }finally{await browser.close()}
}
