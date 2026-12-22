// 在首次绘制前确定语言和主题，app.js 直接沿用这里写到根元素上的结果。
// 书写体系优先于地区。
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
(() => {
  const root = document.documentElement;
  const params = new URLSearchParams(location.search);
  const read = key => { try { return localStorage.getItem(key); } catch { return null; } };
  const locales = ['en', 'zh-cn', 'zh-tw'];
  // 显式 URL、已选语言、浏览器偏好依次生效。
  const asked = (params.get('lang') || '').trim().toLowerCase();
  const saved = read('keeper-site-language');
  root.lang = locales.includes(asked) ? asked
    : /^(?:zh|en)(?:-|$)/.test(asked) ? detectLanguage([asked])
    : locales.includes(saved) ? saved
    : detectLanguage(navigator.languages || [navigator.language || 'en']);
  // 预渲染文字是英文：其他语言先隐藏文字，避免慢网络下闪现英文；app.js 未能运行时 3 秒后仍显示英文。
  if (root.lang !== 'en') {
    root.dataset.langPending = '';
    setTimeout(() => { delete root.dataset.langPending; }, 3000);
  }
  // 没有手动选择时跟随系统主题。
  const choice = [(params.get('theme') || '').trim().toLowerCase(), read('keeper-site-theme')].find(value => value === 'dark' || value === 'light');
  if (!choice) root.dataset.themeAuto = '';
  if (choice ? choice === 'dark' : matchMedia('(prefers-color-scheme: dark)').matches) {
    root.dataset.theme = 'dark';
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.content = '#151412';
  }
})();
