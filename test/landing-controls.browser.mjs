import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
const {launchBrowser}=await import(process.env.BROWSER_TEST_RUNTIME);
const html=await readFile(new URL('../dist/index.html',import.meta.url),'utf8');
for(const engine of ['chromium','webkit']){
 const browser=await launchBrowser(engine);
 try{for(const width of [320,390,728,1440,1920]){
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
   assert.equal(dimensions.length,3);
   assert.ok(dimensions.every(item=>Math.abs(item.width-dimensions[0].width)<1 && Math.abs(item.height-dimensions[0].height)<1));
   assert.equal(await page.locator('.open-preview,[data-open]').count(),0);
   assert.equal(await page.locator('#demo-trigger').getAttribute('href'),'https://willxup.github.io/cpa-usage-keeper/');
   assert.equal(await page.locator('#demo-trigger').getAttribute('title'),null);
   assert.equal(await page.locator('#demo-trigger').getAttribute('aria-controls'),'demo-popover');
   assert.equal(await page.locator('#demo-trigger').getAttribute('aria-expanded'),'false');
   assert.equal(await page.locator('#demo-popover').isVisible(),false);
   assert.equal(await page.locator('.hero .hero-actions .button.github').getAttribute('href'),'https://github.com/Willxup/cpa-usage-keeper');
   // Live Demo popover click, password display, one-click copy, viewport containment, and Escape/outside dismissal.
   await page.locator('#demo-trigger').click();
   assert.equal(await page.locator('#demo-popover').isVisible(),true,`${engine}/${width}/${language}: clicking Live Demo opens popover`);
   assert.equal(await page.locator('#demo-trigger').getAttribute('aria-expanded'),'true');
   assert.equal(await page.locator('#demo-popover .demo-popover-code').textContent(),'keeper-demo');
   assert.equal(await page.locator('#demo-popover .demo-popover-open').getAttribute('href'),'https://willxup.github.io/cpa-usage-keeper/');
   const popBounds=await page.locator('#demo-popover').boundingBox();
   assert.ok(popBounds.x>=0 && popBounds.x+popBounds.width<=width+0.5,`${engine}/${width}/${language}: demo popover fits inside viewport`);
   assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),`${engine}/${width}/${language}: open popover causes zero horizontal overflow`);
   await page.locator('#demo-copy').click();
   await page.waitForFunction(() => document.querySelector('#demo-copy')?.dataset.copied === 'true');
   assert.equal(await page.locator('#demo-copy').getAttribute('data-copied'),'true');
   assert.equal(await page.locator('#demo-copy-label').textContent(),{en:'Copied','zh-cn':'已复制','zh-tw':'已複製'}[language]);
   await page.keyboard.press('Escape');
   assert.equal(await page.locator('#demo-popover').isVisible(),false,`${engine}/${width}/${language}: Escape closes demo popover`);
   assert.equal(await page.locator('#demo-trigger').getAttribute('aria-expanded'),'false');
   if(language==='en') assert.equal(await page.locator('.hero [data-t="start"]').textContent(),'Get Started');
   assert.ok(dimensions.every(item=>!item.overflow));
   assert.equal(await page.locator('.install-choice').count(),6);
   assert.equal(await page.locator('.install-description,.deployment-intro,[data-t="startBody"]').count(),0);
   assert.equal(await page.locator('.install-platform').count(),6);
   assert.ok((await page.locator('.install-choice').evaluateAll(nodes=>nodes.map(node=>node.getBoundingClientRect().height))).every(height=>height<=110));
   assert.ok((await page.locator('.install-choice.guide-link').evaluateAll(nodes=>nodes.map(node=>node.href))).every(url=>url.includes('#')&&(language==='en'||url.includes('README.zh.md'))));
   assert.equal(await page.locator('.install-choice').nth(5).getAttribute('href'),'https://github.com/Willxup/cpa-plugin-usage-keeper');
   assert.match(await page.locator('.footer-meta').innerText(),/Powered By\s+Willxup/,`${engine}/${width}/${language}: footer keeps the fixed Powered By credit`);
   const footerSize = await page.locator('.footer-meta').evaluate(el => parseFloat(getComputedStyle(el).fontSize));
   assert.ok(footerSize >= 11, `${engine}/${width}: footer font size stays >= 11px (${footerSize}px)`);
   if(language==='en') assert.match(await page.locator('[data-t="startTitle"]').textContent(),/Your History\./);
   assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  }
  if(width>=1440){
   // Desktop hover opens popover, moving across hover bridge keeps it open, and leaving dismisses it.
   await page.mouse.move(10,10);
   const trigBox=await page.locator('#demo-trigger').boundingBox();
   await page.mouse.move(trigBox.x+trigBox.width/2,trigBox.y+trigBox.height/2);
   assert.equal(await page.locator('#demo-popover').isVisible(),true,`${engine}/${width}: hovering Live Demo opens popover`);
   const popBox=await page.locator('#demo-popover').boundingBox();
   await page.mouse.move(popBox.x+popBox.width/2,popBox.y+popBox.height/2);
   assert.equal(await page.locator('#demo-popover').isVisible(),true,`${engine}/${width}: hover bridge keeps popover open`);
   await page.mouse.move(10,10);
   await page.waitForFunction(()=>document.querySelector('#demo-popover').hidden);
  }
  const modified=await page.evaluate(()=>['ctrlKey','metaKey','shiftKey'].map(key=>{
   const trigger=document.querySelector('#demo-trigger');let prevented=null;
   const probe=event=>{prevented=event.defaultPrevented;event.preventDefault()};
   document.addEventListener('click',probe,{once:true});
   trigger.dispatchEvent(new MouseEvent('click',{bubbles:true,cancelable:true,[key]:true}));
   return prevented;
  }));
  assert.deepEqual(modified,[false,false,false],`${engine}/${width}: modifier clicks on Live Demo keep native link behavior`);
  // A blocked clipboard must never report success; the password is selected for manual copying instead.
  await page.evaluate(()=>{Object.defineProperty(navigator,'clipboard',{value:{writeText:()=>Promise.reject(new Error('denied'))},configurable:true});window.__exec=document.execCommand;document.execCommand=()=>false});
  await page.locator('#demo-trigger').click();
  await page.locator('#demo-copy').click();
  await page.waitForFunction(()=>document.querySelector('#demo-copy').dataset.copied==='false');
  assert.equal(await page.locator('#demo-copy-label').textContent(),'請手動複製',`${engine}/${width}: failed copy asks for manual copying`);
  assert.equal(await page.evaluate(()=>getSelection().toString().trim()),'keeper-demo',`${engine}/${width}: failed copy selects the password`);
  assert.equal(await page.locator('#demo-popover').isVisible(),true,`${engine}/${width}: failed copy keeps the popover open`);
  assert.equal(await page.evaluate(()=>{const row=document.querySelector('.demo-popover-cred').getBoundingClientRect(),code=document.querySelector('.demo-popover-code').getBoundingClientRect(),button=document.querySelector('#demo-copy').getBoundingClientRect();return button.right<=row.right+.5&&button.left>=code.right-.5}),true,`${engine}/${width}: failure label fits`);
  await page.evaluate(()=>{delete navigator.clipboard;document.execCommand=window.__exec});
  await page.keyboard.press('Escape');
  // Tabbing past the pinned popover closes it without stealing focus back.
  await page.locator('#demo-popover').evaluate(()=>closeDemoPopover());
  await page.locator('#demo-trigger').focus();
  await page.keyboard.press('Enter');
  assert.equal(await page.locator('#demo-popover').isVisible(),true,`${engine}/${width}: Enter pins the demo popover`);
  await page.locator('#demo-popover .demo-popover-open').focus();
  assert.equal(await page.locator('#demo-popover').isVisible(),true,`${engine}/${width}: focus inside keeps the popover open`);
  await page.locator('#tab-overview').focus();
  assert.equal(await page.locator('#demo-popover').isVisible(),false,`${engine}/${width}: moving focus elsewhere closes the pinned popover`);
  assert.equal(await page.evaluate(()=>document.activeElement.id),'tab-overview');
  // Outside click closes pinned popover, and dark mode keeps popover inside viewport with zero overflow.
  await page.locator('#theme-toggle').click();
  assert.equal(await page.locator('html').getAttribute('data-theme'),'dark');
  await page.locator('#demo-trigger').click();
  assert.equal(await page.locator('#demo-popover').isVisible(),true);
  const darkPop=await page.locator('#demo-popover').boundingBox();
  assert.ok(darkPop.x>=0 && darkPop.x+darkPop.width<=width+0.5,`${engine}/${width}: dark-mode demo popover fits inside viewport`);
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),`${engine}/${width}: dark-mode open popover has zero overflow`);
  await page.locator('.hero-logo').click();
  assert.equal(await page.locator('#demo-popover').isVisible(),false,`${engine}/${width}: clicking outside closes demo popover`);
  await page.locator('#theme-toggle').click();
  await page.locator('#language').focus();await page.keyboard.press('ArrowDown');
  assert.equal(await page.locator('[data-language="en"]').evaluate(el=>el===document.activeElement),true);
  await page.keyboard.press('End');assert.equal(await page.locator('[data-language="zh-tw"]').evaluate(el=>el===document.activeElement),true);
  await page.keyboard.press('Home');await page.keyboard.press('Enter');
  assert.equal(await page.locator('html').getAttribute('lang'),'en');
  await page.locator('#language').click();await page.keyboard.press('Escape');
  assert.equal(await page.locator('#language-menu').isVisible(),false);
  assert.equal(await page.locator('#language').evaluate(el=>el===document.activeElement),true);
  await page.locator('#language').click();await page.keyboard.press('Tab');
  assert.equal(await page.locator('#theme-toggle').evaluate(el=>el===document.activeElement),true);
  await page.locator('#theme-toggle').click();
  assert.equal(await page.locator('html').getAttribute('data-theme'),'dark');
  assert.equal(await page.locator('#theme-toggle').getAttribute('aria-pressed'),'true');
  assert.equal(await page.locator('meta[name="theme-color"]').getAttribute('content'),'#151412','dark theme updates theme-color meta');
  assert.equal(await page.evaluate(()=>localStorage.getItem('keeper-site-theme')),'dark');
  await page.addInitScript(()=>{
   window.__themeBeforeBody=null;
   const mo=new MutationObserver(()=>{
    if(document.body&&window.__themeBeforeBody===null){
     window.__themeBeforeBody={theme:document.documentElement.dataset.theme||null,meta:document.querySelector('meta[name="theme-color"]')?.content||null};
     mo.disconnect();
    }
   });
   mo.observe(document,{childList:true,subtree:true});
  });
  await page.reload();
  assert.equal(await page.locator('html').getAttribute('data-theme'),'dark','dark theme persists across reload');
  const earlyTheme=await page.evaluate(()=>window.__themeBeforeBody);
  assert.deepEqual(earlyTheme,{theme:'dark',meta:'#151412'},`${engine}/${width}: saved dark theme applies in head before body paint (no FOUC)`);
  await page.locator('#theme-toggle').click();
  assert.equal(await page.locator('html').getAttribute('data-theme'),null);
  assert.equal(await page.locator('meta[name="theme-color"]').getAttribute('content'),'#faf9f6','light theme restores theme-color meta');
  await page.locator('#language').click();await page.locator('.hero-logo').click();
  assert.equal(await page.locator('#language-menu').isVisible(),false);
  await page.reload();assert.equal(await page.locator('html').getAttribute('lang'),'en');
  await page.goto('https://keeper.test/?theme=dark');
  assert.equal(await page.locator('html').getAttribute('data-theme'),'dark');
  await page.locator('#theme-toggle').click();
  await page.reload();
  assert.equal(await page.locator('html').getAttribute('data-theme'),null,`${engine}/${width}: a manual theme choice survives reload with ?theme=`);
  await page.goto('https://keeper.test/?lang=zh-TW');
  assert.equal(await page.locator('html').getAttribute('lang'),'zh-tw','mixed-case lang query param is honored');
  await page.evaluate(()=>{history.replaceState=()=>{throw new Error('Blocked')}});
  await page.locator('#language').click();
  await page.locator('[data-language="zh-cn"]').click();
  assert.equal(await page.locator('html').getAttribute('lang'),'zh-cn');
  assert.equal(await page.locator('#language-menu').isVisible(),false,'menu closes even if replaceState throws');
  assert.deepEqual(errors,[]);
  console.log(`PASS ${engine}/${width}: 3 equal hero buttons, Live Demo popover + copy, 6 Bento deployments, dark theme persistence, footer >=11px, localized menu & keyboard`);
  await page.close();
 }}finally{await browser.close()}
}
