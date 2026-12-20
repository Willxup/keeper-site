const copy = /* COPY */;
/* PREVIEW_RENDERER */
const views = ['overview', 'realtime', 'analysis', 'ranking', 'request-events', 'credentials', 'quota-history'];
let language = 'en';
let currentView = 'overview';
const period = 'day';
const selection = { model: -1, record: 0, hiddenTokens: [], quotaWindow: 'fiveHour', reqMode: 'details', session: 0, logSection: 'response', rankingBoard: 'usage', rankingGranularity: 'daily', rankingModel: -1, rankingMetric: 'usage' };
const tabs = [...document.querySelectorAll('[role="tab"]')];
const languageTrigger = document.querySelector('#language');
const languageMenu = document.querySelector('#language-menu');
const languageOptions = [...languageMenu.querySelectorAll('[data-language]')];
const themeToggle = document.querySelector('#theme-toggle');
const demoWrap = document.querySelector('.demo-cta-wrap');
const demoTrigger = document.querySelector('#demo-trigger');
const demoPopover = document.querySelector('#demo-popover');
const demoCopyButton = document.querySelector('#demo-copy');
const demoCopyLabel = document.querySelector('#demo-copy-label');
let demoPopoverPinned = false;
let demoPointerActivating = false;
let demoSuppressFocusOpen = false;
let demoHoverTimer;
let demoCopyTimer;
let theme = 'light';
const stage = document.querySelector('#screen');
const tabTrack = document.querySelector('.view-tabs');
const tabIndicator = document.createElement('span');
tabIndicator.className = 'tab-indicator';
tabIndicator.setAttribute('aria-hidden','true');
tabTrack.append(tabIndicator);
const reducedTransitions = matchMedia('(prefers-reduced-motion: reduce)');
const reducePreviewMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
let stageMeasureKey = '';
let stageAnimation;
let indicatorAnimation;
let layoutFrame;
let hideChartTooltip;

function updateThemeButton() {
  if (!themeToggle) return;
  const text = copy[language] || copy.en;
  const isDark = theme === 'dark';
  themeToggle.setAttribute('aria-pressed', String(isDark));
  themeToggle.setAttribute('aria-label', isDark ? text.themeToLight : text.themeToDark);
}
function setTheme(value, persist = false) {
  theme = value === 'dark' ? 'dark' : 'light';
  if (theme === 'dark') document.documentElement.dataset.theme = 'dark';
  else delete document.documentElement.dataset.theme;
  updateThemeButton();
  if (persist) {
    try { localStorage.setItem('keeper-site-theme', theme); } catch { /* 受限上下文忽略持久化。 */ }
  }
}
// 显式 URL、已选语言、浏览器偏好依次生效；书写体系优先于地区。
function detectLanguage(languages) {
  for (const value of languages) {
    const tag = value.toLowerCase();
    if (/^zh(?:-|$)/.test(tag)) {
      if (tag.includes('hant')) return 'zh-tw';
      if (tag.includes('hans')) return 'zh-cn';
      return /(?:^|-)(tw|hk|mo)(?:-|$)/.test(tag) ? 'zh-tw' : 'zh-cn';
    }
    if (/^en(?:-|$)/.test(tag)) return 'en';
  }
  return 'en';
}
function renderDemo() {
  hideChartTooltip?.();
  const cards = renderPreview(currentView,period,language,selection);
  document.querySelector('#preview-main').innerHTML = cards.main;
  document.querySelector('#preview-accent').innerHTML = cards.accent;
  document.querySelector('#preview-accent').hidden = !cards.accent;
  document.querySelector('#preview-third').innerHTML = cards.third || '';
  document.querySelector('#preview-third').hidden = !cards.third;
  document.querySelector('#detail-diagnostics').innerHTML = renderDetail('diagnostics',period,language);
  document.querySelector('#detail-quota').innerHTML = renderDetail('quota-roi',period,language);
}
function updateViewText() {
  const text = copy[language];
  document.querySelector('#view-title').textContent = text['view-' + currentView];
  document.querySelector('.composition').setAttribute('aria-label',text[currentView] + ' · ' + text.demoLabel);
}
function setLanguage(value) {
  language = Object.hasOwn(copy,value) ? value : 'en';
  const text = copy[language];
  document.documentElement.lang = language;
  document.querySelector('#language-label').textContent = {en:'EN','zh-cn':'简中','zh-tw':'繁中'}[language];
  languageTrigger.setAttribute('aria-label',text.languageName + ': ' + {en:'English','zh-cn':'简体中文','zh-tw':'繁體中文'}[language]);
  languageMenu.setAttribute('aria-label',text.languageName);
  languageOptions.forEach(option => option.setAttribute('aria-checked',String(option.dataset.language === language)));
  document.querySelectorAll('[data-t]').forEach(el => { el.textContent = text[el.dataset.t]; });
  document.title = 'CPA Usage Keeper — ' + text.tagline;
  document.querySelector('meta[name="description"]').content = text.intro;
  document.querySelector('.view-tabs').setAttribute('aria-label',text.navProduct);
  document.querySelector('#product').setAttribute('aria-label',text.navProduct);
  document.querySelector('.hero-scroll').setAttribute('aria-label',text.navProduct);
  demoPopover?.setAttribute('aria-label',text.liveDemo);
  syncDemoCopyLabel();
  document.querySelector('#footer-author')?.setAttribute('aria-label',text.footerAuthorAria);
  updateThemeButton();
  document.querySelectorAll('.guide-link').forEach(link => {
    const english = language === 'en';
    const documentUrl = 'https://github.com/Willxup/cpa-usage-keeper' + (english ? '' : '/blob/main/README.zh.md');
    const anchor = english ? (link.dataset.guideEn || 'quick-start') : (link.dataset.guideZh || '快速开始');
    link.href = documentUrl + '#' + anchor;
  });
  updateViewText();
  renderDemo();
  stabilizeStage(true);
  syncTabIndicator(false);
}
// 以当前宽度和语言下六个场景的自然高度取最大值，不用固定大空白兜底。
function stabilizeStage(force = false) {
  const key = `${language}:${stage.clientWidth}:${innerWidth}`;
  if (!force && key === stageMeasureKey) return;
  const probe = stage.cloneNode(true);
  probe.removeAttribute('id');
  probe.removeAttribute('aria-labelledby');
  probe.querySelectorAll('[id]').forEach(element => element.removeAttribute('id'));
  probe.setAttribute('aria-hidden','true');
  probe.inert = true;
  Object.assign(probe.style,{position:'absolute',left:'-10000px',top:'0',width:stage.clientWidth+'px',minHeight:'0',visibility:'hidden',pointerEvents:'none',transform:'none'});
  stage.parentElement.append(probe);
  let height = 0;
  try {
    const probeSelection = {model: -1, record: 0, hiddenTokens: [], quotaWindow: 'fiveHour', reqMode: 'details', session: 0, logSection: 'response', rankingBoard: 'usage', rankingGranularity: 'daily', rankingModel: -1, rankingMetric: 'usage', scope: 'probe'};
    for (const view of views) {
      const cards = renderPreview(view,period,language,probeSelection);
      probe.dataset.view = view;
      probe.querySelector('.showcase-note h2').textContent = copy[language]['view-'+view];
      probe.querySelector('.main-card').innerHTML = cards.main;
      const accent = probe.querySelector('.accent-card');
      accent.innerHTML = cards.accent;
      accent.hidden = !cards.accent;
      const third = probe.querySelector('.third-card');
      third.innerHTML = cards.third || '';
      third.hidden = !cards.third;
      height = Math.max(height,probe.getBoundingClientRect().height);
    }
  } finally { probe.remove(); }
  stage.style.minHeight = Math.ceil(height)+'px';
  stageMeasureKey = key;
}
function syncTabIndicator(animate = false) {
  const active = tabs.find(tab => tab.dataset.view === currentView);
  const before = getComputedStyle(tabIndicator);
  const from = {transform:before.transform,width:before.width,height:before.height};
  indicatorAnimation?.cancel();
  const to = {transform:`translate(${active.offsetLeft}px,${active.offsetTop}px)`,width:active.offsetWidth+'px',height:active.offsetHeight+'px'};
  Object.assign(tabIndicator.style,to);
  tabTrack.dataset.animated = '';
  if (animate && !reducePreviewMotion() && tabIndicator.animate) indicatorAnimation = tabIndicator.animate([from,to],{duration:240,easing:'cubic-bezier(.22,1,.36,1)'});
}
function schedulePreviewLayout() {
  cancelAnimationFrame(layoutFrame);
  layoutFrame = requestAnimationFrame(() => { stabilizeStage(); syncTabIndicator(false); });
}
window.addEventListener('resize',schedulePreviewLayout);
if ('ResizeObserver' in window) {
  let observedWidth = stage.clientWidth;
  new ResizeObserver(() => {
    if (stage.clientWidth === observedWidth) return;
    observedWidth = stage.clientWidth;
    schedulePreviewLayout();
  }).observe(stage);
}
document.fonts?.ready.then(() => { stabilizeStage(true); syncTabIndicator(false); });
document.fonts?.addEventListener('loadingdone',() => { stageMeasureKey = ''; schedulePreviewLayout(); });
reducedTransitions.addEventListener('change',() => {
  if (reducePreviewMotion()) { stageAnimation?.cancel(); indicatorAnimation?.cancel(); }
});
function selectView(view) {
  if (!views.includes(view)) return;
  const changed = currentView !== view;
  stageAnimation?.cancel();
  currentView = view;
  tabs.forEach(tab => {
    const selected = tab.dataset.view === view;
    tab.setAttribute('aria-selected',String(selected));
    tab.tabIndex = selected ? 0 : -1;
  });
  const panel = document.querySelector('#screen');
  panel.setAttribute('aria-labelledby','tab-' + view);
  panel.dataset.view = view;
  const activeTab = tabs.find(tab => tab.dataset.view === view);
  if (activeTab && tabTrack.scrollWidth > tabTrack.clientWidth + 1) {
    activeTab.scrollIntoView({behavior: reducePreviewMotion() ? 'auto' : 'smooth', block: 'nearest', inline: 'nearest'});
  }
  updateViewText();
  renderDemo();
  stabilizeStage();
  syncTabIndicator(changed);
  if (changed && !reducePreviewMotion() && panel.animate) stageAnimation = panel.animate([
    {opacity:.15,transform:'translateY(8px)'},
    {opacity:1,transform:'translateY(0)'}
  ],{duration:220,easing:'cubic-bezier(.22,1,.36,1)'});
}
tabs.forEach((tab,index) => {
  tab.addEventListener('click',() => selectView(tab.dataset.view));
  tab.addEventListener('keydown',event => {
    let next;
    if (event.key === 'ArrowRight') next = (index + 1) % tabs.length;
    if (event.key === 'ArrowLeft') next = (index + tabs.length - 1) % tabs.length;
    if (event.key === 'Home') next = 0;
    if (event.key === 'End') next = tabs.length - 1;
    if (next !== undefined) {
      event.preventDefault();
      selectView(tabs[next].dataset.view);
      tabs[next].focus();
    }
  });
});
// 使用固定演示数据；仅切换模型和请求选区，不模拟后台筛选。
document.addEventListener('click',event => {
  const target = event.target.closest('[data-model],[data-record],[data-token-series],[data-quota-window],[data-req-mode],[data-session],[data-log-section],[data-ranking-board],[data-ranking-granularity],[data-ranking-model],[data-ranking-metric]');
  if (!target) return;
  const scope = target.closest('#preview-accent') ? '#preview-accent' : '#preview-main';
  let attribute;
  if (target.dataset.tokenSeries !== undefined) {
    const index = Number(target.dataset.tokenSeries);
    selection.hiddenTokens = selection.hiddenTokens.includes(index) ? selection.hiddenTokens.filter(value => value !== index) : [...selection.hiddenTokens,index];
    attribute = 'data-token-series';
  }
  else if (target.dataset.model !== undefined) { const model = Number(target.dataset.model); selection.model = selection.model === model ? -1 : model; attribute = 'data-model'; }
  else if (target.dataset.quotaWindow !== undefined) { selection.quotaWindow = target.dataset.quotaWindow; attribute = 'data-quota-window'; }
  else if (target.dataset.reqMode !== undefined) { selection.reqMode = target.dataset.reqMode; attribute = 'data-req-mode'; }
  else if (target.dataset.session !== undefined) { selection.session = Number(target.dataset.session); attribute = 'data-session'; }
  else if (target.dataset.logSection !== undefined) { selection.logSection = target.dataset.logSection; attribute = 'data-log-section'; }
  else if (target.dataset.rankingBoard !== undefined) { selection.rankingBoard = target.dataset.rankingBoard; attribute = 'data-ranking-board'; }
  else if (target.dataset.rankingGranularity !== undefined) { selection.rankingGranularity = target.dataset.rankingGranularity; attribute = 'data-ranking-granularity'; }
  else if (target.dataset.rankingModel !== undefined) { selection.rankingModel = Number(target.dataset.rankingModel); attribute = 'data-ranking-model'; }
  else if (target.dataset.rankingMetric !== undefined) { selection.rankingMetric = target.dataset.rankingMetric; attribute = 'data-ranking-metric'; }
  else { selection.record = Number(target.dataset.record); attribute = 'data-record'; }
  const value = target.getAttribute(attribute);
  renderDemo();
  document.querySelector(`${scope} [${attribute}="${value}"]`)?.focus({preventScroll:true});
});
let saved;
try { saved = localStorage.getItem('keeper-site-language'); } catch { /* 私密模式不依赖持久化。 */ }
const rawExplicit = new URLSearchParams(location.search).get('lang')?.trim();
const explicit = rawExplicit ? (Object.hasOwn(copy, rawExplicit.toLowerCase()) ? rawExplicit.toLowerCase() : /^(?:zh|en)(?:-|$)/i.test(rawExplicit) ? detectLanguage([rawExplicit]) : null) : null;
let savedTheme;
try { savedTheme = localStorage.getItem('keeper-site-theme'); } catch { /* 私密模式不依赖持久化。 */ }
const rawTheme = new URLSearchParams(location.search).get('theme')?.trim().toLowerCase();
setTheme(rawTheme === 'dark' || rawTheme === 'light' ? rawTheme : (savedTheme === 'dark' ? 'dark' : 'light'));
themeToggle?.addEventListener('click', () => setTheme(theme === 'dark' ? 'light' : 'dark', true));
setLanguage(explicit || (Object.hasOwn(copy,saved) ? saved : detectLanguage(navigator.languages || [navigator.language || 'en'])));
function closeLanguageMenu(restoreFocus = false) {
  languageMenu.hidden = true;
  languageTrigger.setAttribute('aria-expanded','false');
  if (restoreFocus) languageTrigger.focus({preventScroll:true});
}
function openLanguageMenu(index = languageOptions.findIndex(option => option.dataset.language === language)) {
  languageMenu.hidden = false;
  languageTrigger.setAttribute('aria-expanded','true');
  languageOptions[Math.max(0,index)].focus({preventScroll:true});
}
languageTrigger.addEventListener('click',() => languageMenu.hidden ? openLanguageMenu() : closeLanguageMenu());
languageTrigger.addEventListener('keydown',event => {
  if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return;
  event.preventDefault();
  openLanguageMenu(event.key === 'ArrowUp' ? languageOptions.length-1 : 0);
});
languageMenu.addEventListener('click',event => {
  const option = event.target.closest('[data-language]');
  if (!option) return;
  setLanguage(option.dataset.language);
  try { localStorage.setItem('keeper-site-language',language); } catch { /* 不影响本次切换。 */ }
  const url = new URL(location.href);
  if (url.searchParams.has('lang')) {
    url.searchParams.set('lang',language);
    try { history.replaceState(null,'',url); } catch { /* 受限上下文忽略历史替换。 */ }
  }
  closeLanguageMenu(true);
});
languageMenu.addEventListener('keydown',event => {
  const index = languageOptions.indexOf(document.activeElement);
  const next = event.key === 'ArrowDown' ? (index+1)%languageOptions.length : event.key === 'ArrowUp' ? (index+languageOptions.length-1)%languageOptions.length : event.key === 'Home' ? 0 : event.key === 'End' ? languageOptions.length-1 : null;
  if (next !== null) { event.preventDefault(); languageOptions[next].focus(); }
  if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); closeLanguageMenu(true); }
  if (event.key === 'Tab') { event.preventDefault(); closeLanguageMenu(); (event.shiftKey ? languageTrigger : (themeToggle || document.querySelector('.repo-link'))).focus(); }
});
function syncDemoCopyLabel() {
  if (!demoCopyButton || !demoCopyLabel) return;
  const text = copy[language] || copy.en;
  demoCopyLabel.textContent = demoCopyButton.dataset.copied === 'true' ? text.demoCopied : text.demoCopy;
}
function openDemoPopover(pinned = false) {
  if (!demoPopover || !demoTrigger) return;
  clearTimeout(demoHoverTimer);
  demoPopover.hidden = false;
  demoTrigger.setAttribute('aria-expanded','true');
  if (pinned) demoPopoverPinned = true;
}
function closeDemoPopover(restoreFocus = false) {
  if (!demoPopover || !demoTrigger) return;
  clearTimeout(demoHoverTimer);
  demoPopoverPinned = false;
  if (!demoPopover.hidden) {
    demoPopover.hidden = true;
    demoTrigger.setAttribute('aria-expanded','false');
  }
  if (restoreFocus) {
    demoSuppressFocusOpen = true;
    demoTrigger.focus({preventScroll:true});
    demoSuppressFocusOpen = false;
  }
}
async function copyText(value) {
  if (navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(value);
      return true;
    } catch { /* 受限上下文退回选区复制。 */ }
  }
  try {
    const field = document.createElement('textarea');
    field.value = value;
    field.setAttribute('readonly','');
    field.style.cssText = 'position:fixed;left:-9999px;top:0;opacity:0';
    document.body.append(field);
    field.select();
    const ok = document.execCommand('copy');
    field.remove();
    return ok;
  } catch {
    return false;
  }
}
if (demoWrap && demoTrigger && demoPopover) {
  const handleDemoEnter = event => {
    if (event.pointerType !== 'touch') openDemoPopover(false);
  };
  demoWrap.addEventListener('pointerenter',handleDemoEnter);
  demoTrigger.addEventListener('pointerenter',handleDemoEnter);
  demoWrap.addEventListener('pointerleave',event => {
    if (event.pointerType !== 'touch' && !demoPopoverPinned) {
      clearTimeout(demoHoverTimer);
      demoHoverTimer = setTimeout(() => closeDemoPopover(), 180);
    }
  });
  demoTrigger.addEventListener('pointerdown',() => { demoPointerActivating = true; });
  demoTrigger.addEventListener('focus',() => {
    if (!demoPointerActivating && !demoSuppressFocusOpen) openDemoPopover(false);
    demoPointerActivating = false;
  });
  demoTrigger.addEventListener('click',event => {
    event.preventDefault();
    demoPointerActivating = false;
    if (!demoPopover.hidden && demoPopoverPinned) closeDemoPopover();
    else openDemoPopover(true);
  });
  demoWrap.addEventListener('focusout',event => {
    if (!demoWrap.contains(event.relatedTarget) && !demoPopoverPinned) closeDemoPopover();
  });
  demoCopyButton?.addEventListener('click',async () => {
    await copyText(demoCopyButton.dataset.copyValue || 'keeper-demo');
    demoCopyButton.dataset.copied = 'true';
    syncDemoCopyLabel();
    clearTimeout(demoCopyTimer);
    demoCopyTimer = setTimeout(() => {
      delete demoCopyButton.dataset.copied;
      syncDemoCopyLabel();
    }, 1800);
  });
  document.addEventListener('pointerup',() => { demoPointerActivating = false; });
  document.addEventListener('pointercancel',() => { demoPointerActivating = false; });
  document.addEventListener('keydown',event => {
    if (event.key === 'Escape' && !demoPopover.hidden) {
      event.preventDefault();
      closeDemoPopover(true);
    }
  });
}
document.addEventListener('pointerdown',event => {
  if (!event.target.closest('.language-switcher')) closeLanguageMenu();
  if (!event.target.closest('.demo-cta-wrap')) closeDemoPopover();
});
document.addEventListener('focusin',event => {
  if (!event.target.closest('.language-switcher')) closeLanguageMenu();
});
// 原始品牌 SVG 的画布右侧留白更多。按实际字体绘制边界居中，不移动或缩放图形本身。
function alignHeroArtwork() {
  const logo = document.querySelector('.hero-logo svg');
  if (!logo) return;
  const bounds = logo.getBBox();
  const viewport = logo.viewBox.baseVal;
  if (bounds.width > 0 && viewport.width > 0) viewport.x = bounds.x + bounds.width / 2 - viewport.width / 2;
}
alignHeroArtwork();
document.fonts?.ready.then(alignHeroArtwork);
document.fonts?.addEventListener('loadingdone',alignHeroArtwork);
window.addEventListener('resize',alignHeroArtwork);
// 内容默认可见，只在首次进入视口时播放入场；无 JS 或减少动态效果时无需等待。
function initPageMotion() {
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  if (reduced.matches || !('IntersectionObserver' in window) || !Element.prototype.animate) return;
  const animations = new Set();
  const observer = new IntersectionObserver(entries => {
    for (const entry of entries) {
      if (!entry.isIntersecting) continue;
      observer.unobserve(entry.target);
      if (reduced.matches || entry.target.contains(document.activeElement)) continue;
      const animation = entry.target.animate([
        {opacity:0,transform:'translateY(22px)'},
        {opacity:1,transform:'translateY(0)'}
      ],{duration:520,delay:Number(entry.target.dataset.revealDelay || 0),easing:'cubic-bezier(.22,1,.36,1)',fill:'backwards'});
      animations.add(animation);
      animation.finished.then(() => animations.delete(animation),() => animations.delete(animation));
    }
  },{threshold:.08});
  document.querySelectorAll('.section-heading,.principle-grid article,.editorial-copy,.live-detail,.sharing,.start-copy,.install-options,footer').forEach(element => {
    element.dataset.reveal = '';
    if (element.matches('.principle-grid article')) element.dataset.revealDelay = String([...element.parentElement.children].indexOf(element)*70);
    observer.observe(element);
  });
  document.addEventListener('focusin',event => event.target.closest('[data-reveal]')?.getAnimations().forEach(animation => animation.cancel()));
  reduced.addEventListener('change',() => {
    if (!reduced.matches) return;
    observer.disconnect();
    animations.forEach(animation => animation.cancel());
    animations.clear();
  });
}
function initChartTooltips() {
  const tip = document.createElement('div');
  tip.className = 'chart-tooltip';
  tip.setAttribute('role', 'tooltip');
  tip.hidden = true;
  document.body.append(tip);
  let activeTarget = null;
  hideChartTooltip = () => {
    activeTarget = null;
    tip.hidden = true;
  };
  const extractTip = node => {
    for (let el = node; el && el !== document.body && el !== document; el = el.parentElement || el.parentNode) {
      if (!el.closest?.('.demo-card,.live-detail')) return null;
      if (el.dataset?.tip) return {el, text: el.dataset.tip};
      if (el.getAttribute?.('title')) {
        const text = el.getAttribute('title');
        el.dataset.tip = text;
        el.removeAttribute('title');
        return {el, text};
      }
      const svgTitle = el.querySelector?.(':scope > title');
      if (svgTitle) {
        const text = svgTitle.textContent;
        el.dataset.tip = text;
        if (!el.getAttribute('aria-label')) el.setAttribute('aria-label', text);
        svgTitle.remove();
        return {el, text};
      }
    }
    return null;
  };
  const placeTip = (x, y) => {
    const pad = 10;
    const w = tip.offsetWidth, h = tip.offsetHeight;
    const left = Math.max(pad, Math.min(innerWidth - w - pad, x - w / 2));
    const top = y - h - 14 >= pad ? y - h - 14 : Math.min(innerHeight - h - pad, y + 18);
    tip.style.transform = `translate3d(${Math.round(left)}px,${Math.round(top)}px,0)`;
  };
  const showTip = (match, x, y) => {
    if (activeTarget !== match.el) {
      activeTarget = match.el;
      const parts = match.text.split(' · ');
      tip.innerHTML = parts.map((part, idx) => idx === 0 ? `<strong>${part.replace(/[&<>]/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;'}[c]))}</strong>` : `<span>${part.replace(/[&<>]/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;'}[c]))}</span>`).join('<i aria-hidden="true">·</i>');
      tip.hidden = false;
    }
    placeTip(x, y);
  };
  document.addEventListener('pointermove', event => {
    if (event.pointerType === 'touch') return;
    const match = extractTip(event.target);
    if (!match) { if (activeTarget) hideChartTooltip(); return; }
    showTip(match, event.clientX, event.clientY);
  }, {passive: true});
  window.addEventListener('scroll', hideChartTooltip, {passive: true});
  window.addEventListener('blur', hideChartTooltip);
  document.documentElement.addEventListener('pointerleave', hideChartTooltip);
  document.addEventListener('pointerout', event => { if (!event.relatedTarget) hideChartTooltip(); });
  document.addEventListener('pointerdown', event => {
    if (event.pointerType !== 'touch') return;
    const match = extractTip(event.target);
    if (!match || (activeTarget === match.el && !tip.hidden)) { hideChartTooltip(); return; }
    showTip(match, event.clientX, event.clientY);
  }, {passive: true});
  document.addEventListener('keydown', event => { if (event.key === 'Escape') hideChartTooltip(); });
}
initChartTooltips();
initPageMotion();
/* LOGIN_BACKDROP */
const lightfield = document.querySelector('.backdrop');
let disposeBackdrop;
function startBackdrop() { disposeBackdrop = mountLoginBackdrop(lightfield,lightfield.querySelector('canvas')); }
startBackdrop();
window.addEventListener('pagehide',() => disposeBackdrop?.());
window.addEventListener('pageshow',event => { if (event.persisted) startBackdrop(); });
