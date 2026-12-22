import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
const {launchBrowser}=await import(process.env.BROWSER_TEST_RUNTIME);
const html=await readFile(new URL('../dist/index.html',import.meta.url),'utf8');
const views=['overview','realtime','analysis','ranking','request-events','credentials','quota-history'];
for(const engine of ['chromium','webkit']){
 const browser=await launchBrowser(engine);
 try{
  const page=await browser.newPage({viewport:{width:390,height:900},reducedMotion:'reduce'});
  const errors=[];page.on('pageerror',error=>errors.push(error.message));
  await page.route('https://keeper.test/**',route=>route.fulfill({contentType:'text/html',body:html}));
  await page.goto('https://keeper.test/?lang=en');
  for(const width of [390,728,768,1024,1199,1200,1280,1366,1440,1920]){
   const stacked=width<1200;
   await page.setViewportSize({width,height:900});
   for(const language of ['en','zh-cn','zh-tw']){
    await page.locator('#language').click();await page.locator(`[data-language="${language}"]`).click();
    const sizes=[];
    for(const view of views){
     await page.locator('#tab-'+view).click();
     sizes.push(await page.evaluate(()=>({height:document.querySelector('#screen').getBoundingClientRect().height,next:document.querySelector('#details').getBoundingClientRect().top+scrollY,natural:(()=>{const s=document.querySelector('#screen'),n=s.querySelector('.showcase-note').getBoundingClientRect(),c=s.querySelector('.composition').getBoundingClientRect();return Math.max(c.bottom,n.bottom)-Math.min(c.top,n.top)})()})));
     const indicator=await page.evaluate(()=>{const a=document.querySelector('[role="tab"][aria-selected="true"]').getBoundingClientRect(),b=document.querySelector('.tab-indicator').getBoundingClientRect();return Math.abs(a.left-b.left)<2&&Math.abs(a.top-b.top)<2&&Math.abs(a.width-b.width)<2&&Math.abs(a.height-b.height)<2});
     assert.ok(indicator,`${engine}/${width}/${language}/${view}: indicator matches selected tab`);
     assert.equal(await page.locator('#screen').evaluate(el=>el.getAnimations().length),0,'reduced motion skips transitions');
    }
    if(stacked){
     sizes.forEach((s,i)=>assert.ok(Math.abs(s.height-s.natural)<=1,`${engine}/${width}/${language}/${views[i]}: stacked stage hugs its content without reserved blank space`));
    }else{
     sizes.forEach((s,i)=>assert.ok(s.height-s.natural<=48,`${engine}/${width}/${language}/${views[i]}: desktop stage reserves no large blank space (${Math.round(s.height-s.natural)}px)`));
     assert.ok(Math.max(...sizes.map(s=>s.height))-Math.min(...sizes.map(s=>s.height))<=1,`${engine}/${width}/${language}: stable stage height`);
     assert.ok(Math.max(...sizes.map(s=>s.next))-Math.min(...sizes.map(s=>s.next))<=1,`${engine}/${width}/${language}: following section does not jump`);
    }
    assert.equal(await page.locator('.product-stage').count(),1,'measurement clones are removed');
   }
   console.log(`PASS ${engine}/${width}: seven tabs × three locales, ${stacked?'content-height stage':'stable section positions'}, responsive 1D indicator`);
  }
  await page.setViewportSize({width:1440,height:900});
  await page.waitForTimeout(260);
  await page.setViewportSize({width:320,height:900});
  assert.equal(await page.evaluate(()=>{setLanguage('en');stabilizeStage(true);return document.querySelector('#screen').style.minHeight}),'',`${engine}: narrowing the window never keeps the desktop height`);
  for(const width of [1200,1280,1440]){
   await page.setViewportSize({width,height:900});
   await page.waitForTimeout(260);
   await page.locator('#tab-ranking').click();
   const tops=[];
   for(const board of ['usage','cost','cache','success','ttft']){
    await page.locator(`#preview-main [data-ranking-board="${board}"]`).click();
    tops.push(await page.evaluate(()=>document.querySelector('#details').getBoundingClientRect().top+scrollY));
   }
   assert.ok(Math.max(...tops)-Math.min(...tops)<=1,`${engine}/${width}: switching ranking boards does not move the page`);
  }
  await page.setViewportSize({width:1280,height:900});
  await page.waitForFunction(()=>document.querySelector('#screen').style.minHeight!=='');
  await page.locator('#tab-request-events').click();
  await page.locator('#preview-main [data-record="3"]').click();
  await page.locator('#language').click();await page.locator('[data-language="zh-cn"]').click();
  const nextFailed=await page.evaluate(()=>document.querySelector('#details').getBoundingClientRect().top+scrollY);
  await page.locator('#preview-main [data-record="0"]').click();
  const nextOk=await page.evaluate(()=>document.querySelector('#details').getBoundingClientRect().top+scrollY);
  assert.ok(Math.abs(nextOk-nextFailed)<=1,'stage height remains stable across failed/succeeded record selection');
  await page.locator('footer .brand').click();
  await page.waitForFunction(()=>scrollY<1);
  assert.ok(await page.locator('header').evaluate(el=>el.getBoundingClientRect().top>=0),'return-to-top includes navigation');
  assert.equal(await page.locator('#detail-diagnostics').evaluate(el=>getComputedStyle(el).scale),'none','editorial showcase renders at crisp native 1:1 scale');
  assert.equal(await page.locator('#detail-quota').evaluate(el=>getComputedStyle(el).scale),'none','quota ROI showcase renders at crisp native 1:1 scale');
  await page.emulateMedia({reducedMotion:'no-preference'});
  await page.waitForFunction(()=>!matchMedia('(prefers-reduced-motion: reduce)').matches);
  const animationCount=await page.evaluate(()=>{
   document.querySelector('#tab-overview').click();
   const indAnims=document.querySelector('.tab-indicator').getAnimations();
   const kf=indAnims[0]?.effect?.getKeyframes?.()||[];
   return {
    panel:document.querySelector('#screen').getAnimations().length,
    indicator:indAnims.length,
    composited:kf.length>=2&&kf.every(f=>typeof f.transform==='string'&&f.transform.includes('scaleX')&&!('width' in f)&&!('height' in f))
   };
  });
  assert.equal(animationCount.panel,1);assert.equal(animationCount.indicator,1);
  assert.equal(animationCount.composited,true,`${engine}: tab indicator uses composited transform WAAPI without width/height keyframes`);
  await page.evaluate(()=>{for(const view of ['realtime','analysis','credentials']) document.querySelector('#tab-'+view).click()});
  await page.waitForFunction(()=>!document.querySelector('#screen').getAnimations().length&&!document.querySelector('.tab-indicator').getAnimations().length);
  assert.equal(await page.locator('#screen').getAttribute('data-view'),'credentials','rapid switches finish on latest tab');
  await page.evaluate(()=>document.querySelector('#tab-overview').click());
  await page.emulateMedia({reducedMotion:'reduce'});
  await page.waitForFunction(()=>!document.querySelector('#screen').getAnimations().length&&!document.querySelector('.tab-indicator').getAnimations().length);
  assert.deepEqual(errors,[]);
  console.log(`PASS ${engine}: transitions, rapid switching, reduced-motion changes and complete return-to-top`);
  await page.close();
 }finally{await browser.close()}
}
