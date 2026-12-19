import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
const {launchBrowser}=await import(process.env.BROWSER_TEST_RUNTIME);
const html=await readFile(new URL('../dist/index.html',import.meta.url),'utf8');
for(const engine of ['chromium','webkit']){
 const browser=await launchBrowser(engine);
 try{
  const page=await browser.newPage({viewport:{width:390,height:900},reducedMotion:'reduce'});
  await page.route('https://keeper.test/**',route=>route.fulfill({contentType:'text/html',body:html}));
  await page.goto('https://keeper.test/?lang=en');
  for(const width of [390,728,1100,1440,1920,2560]){
   await page.setViewportSize({width,height:900});
   for(const language of ['en','zh-cn','zh-tw']){
    await page.locator('#language').click();
    await page.locator(`[data-language="${language}"]`).click();
    await page.locator('#tab-quota-history').click();
    for(const selector of ['#preview-main','#detail-quota']){
     const layout=await page.locator(selector).evaluate(card=>{
      const rect=s=>card.querySelector(s).getBoundingClientRect();
      const plot=rect('.quota-plot'),svg=rect('.quota-combo-body svg'),legend=rect('.quota-combo-legend');
      const labels=[...card.querySelectorAll('.quota-remaining-labels span')];
      const bars=[...card.querySelectorAll('[data-quota-series="tokens"]')].map(el=>el.getBoundingClientRect());
      const step=bars[1].left-bars[0].left;
      const equalBars=bars.length===16&&bars.every((bar,index)=>Math.abs(bar.width-bars[0].width)<.1&&(!index||Math.abs(bar.left-bars[index-1].left-step)<.1));
      const endRect=labels[1].getBoundingClientRect();
      const barClear=bars.every(bar=>endRect.left>=bar.right-0.5||endRect.right<=bar.left+0.5||endRect.bottom<=bar.top+0.5||endRect.top>=bar.bottom-0.5);
      return {equalBars,barClear,svgContained:svg.top>=plot.top-.5&&svg.bottom<=plot.bottom+.5,labelsClear:labels.map(el=>el.textContent).join(',')==='100%,41%'&&labels.every(el=>{const r=el.getBoundingClientRect();return r.top>=plot.top-.5&&r.bottom<=plot.bottom+.5}),noTicks:!card.querySelector('.quota-token-axis,.quota-cost-axis,.quota-axis-head,.quota-plot .plot-grid,.plot-axis'),legendClear:legend.top>=svg.bottom,cardContained:legend.bottom<=card.getBoundingClientRect().bottom,overflow:card.scrollWidth>card.clientWidth+1};
     });
     for(const key of ['equalBars','barClear','svgContained','labelsClear','noTicks','legendClear','cardContained'])assert.equal(layout[key],true,`${engine}/${width}/${language}/${selector}: ${key}`);
     assert.equal(layout.overflow,false);
    }
   }
   console.log(`PASS ${engine}/${width}: both quota charts × three locales; no numeric axes/grid; endpoint labels and legend remain readable`);
  }
  await page.close();
 }finally{await browser.close()}
}
