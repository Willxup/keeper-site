import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
const {launchBrowser}=await import(process.env.BROWSER_TEST_RUNTIME);
const html=await readFile(new URL('../dist/index.html',import.meta.url),'utf8');
for(const engine of ['chromium','webkit']){
 const browser=await launchBrowser(engine);
 try{for(const width of [390,728,1920]){
  const page=await browser.newPage({viewport:{width,height:900},reducedMotion:'reduce'});
  const errors=[];page.on('pageerror',error=>errors.push(error.message));
  await page.route('https://keeper.test/**',route=>route.fulfill({contentType:'text/html',body:html}));
  await page.goto('https://keeper.test/?lang=en');
  assert.equal(await page.locator('select').count(),0);
  for(const language of ['en','zh-cn','zh-tw']){
   await page.locator('#language').click();
   assert.equal(await page.locator('#language').getAttribute('aria-expanded'),'true');
   await page.locator(`[data-language="${language}"]`).click();
   assert.equal(await page.locator('html').getAttribute('lang'),language);
   assert.equal(await page.locator('#language-menu').isVisible(),false);
   assert.equal(await page.locator(`[data-language="${language}"]`).getAttribute('aria-checked'),'true');
   assert.equal(new URL(page.url()).searchParams.get('lang'),language);
   assert.equal(await page.evaluate(()=>localStorage.getItem('keeper-site-language')),language);
   const dimensions=await page.locator('.hero .hero-actions .button').evaluateAll(nodes=>nodes.map(node=>{const r=node.getBoundingClientRect();return{width:r.width,height:r.height,overflow:node.scrollWidth>node.clientWidth+1}}));
   assert.equal(dimensions.length,2);
   assert.ok(dimensions.every(item=>Math.abs(item.width-dimensions[0].width)<1 && Math.abs(item.height-dimensions[0].height)<1));
   assert.equal(await page.locator('.hero .hero-actions [aria-hidden],.open-preview,[data-open]').count(),0);
   assert.equal(await page.locator('.hero .hero-actions a').nth(1).getAttribute('href'),'https://github.com/Willxup/cpa-usage-keeper');
   if(language==='en') assert.equal(await page.locator('.hero [data-t="start"]').textContent(),'Get Started');
   assert.ok(dimensions.every(item=>!item.overflow));
   assert.equal(await page.locator('.install-choice').count(),5);
   assert.equal(await page.locator('.install-description,.deployment-intro,[data-t="startBody"]').count(),0);
   assert.equal(await page.locator('.install-platform').count(),5);
   assert.ok((await page.locator('.install-choice').evaluateAll(nodes=>nodes.map(node=>node.getBoundingClientRect().height))).every(height=>height<=110));
   assert.ok((await page.locator('.install-choice').evaluateAll(nodes=>nodes.map(node=>node.href))).every(url=>url.includes('#')&&(language==='en'||url.includes('README.zh.md'))));
   if(language==='en') assert.match(await page.locator('[data-t="startTitle"]').textContent(),/Your History\./);
   assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  }
  await page.locator('#language').focus();await page.keyboard.press('ArrowDown');
  assert.equal(await page.locator('[data-language="en"]').evaluate(el=>el===document.activeElement),true);
  await page.keyboard.press('End');assert.equal(await page.locator('[data-language="zh-tw"]').evaluate(el=>el===document.activeElement),true);
  await page.keyboard.press('Home');await page.keyboard.press('Enter');
  assert.equal(await page.locator('html').getAttribute('lang'),'en');
  await page.locator('#language').click();await page.keyboard.press('Escape');
  assert.equal(await page.locator('#language-menu').isVisible(),false);
  assert.equal(await page.locator('#language').evaluate(el=>el===document.activeElement),true);
  await page.locator('#language').click();await page.keyboard.press('Tab');
  assert.equal(await page.locator('.repo-link').evaluate(el=>el===document.activeElement),true);
  await page.locator('#language').click();await page.locator('.hero-logo').click();
  assert.equal(await page.locator('#language-menu').isVisible(),false);
  await page.reload();assert.equal(await page.locator('html').getAttribute('lang'),'en');
  await page.goto('https://keeper.test/?lang=zh-TW');
  assert.equal(await page.locator('html').getAttribute('lang'),'zh-tw','mixed-case lang query param is honored');
  await page.evaluate(()=>{history.replaceState=()=>{throw new Error('Blocked')}});
  await page.locator('#language').click();
  await page.locator('[data-language="zh-cn"]').click();
  assert.equal(await page.locator('html').getAttribute('lang'),'zh-cn');
  assert.equal(await page.locator('#language-menu').isVisible(),false,'menu closes even if replaceState throws');
  assert.deepEqual(errors,[]);
  console.log(`PASS ${engine}/${width}: equal hero buttons, five documented deployments, title casing, localized custom language menu and keyboard/persistence`);
  await page.close();
 }}finally{await browser.close()}
}
