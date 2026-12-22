import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import vm from 'node:vm';
import { renderPreview, renderDetail } from './src/preview.mjs';
const root = new URL('./', import.meta.url);
const read = path => readFile(new URL(path, root), 'utf8');
// 分享图必须是绝对地址：正式域名用 SITE_URL 指定，未指定时使用 Cloudflare Pages 注入的部署地址。
const originOf = value => value ? new URL(value).origin : '';
const siteOrigin = originOf(process.env.SITE_URL);
const assetOrigin = siteOrigin || originOf(process.env.CF_PAGES_URL);
const compactSvg = svg => svg
  .replace(/>\s+</g, '><')
  .replace(/\s+\/>/g, '/>')
  .replace(/\s+/g, ' ')
  .trim();
const encodeSvgDataUri = svg => 'data:image/svg+xml,' + compactSvg(svg)
  .replace(/"/g, "'")
  .replace(/%/g, '%25')
  .replace(/#/g, '%23')
  .replace(/</g, '%3C')
  .replace(/>/g, '%3E')
  .replace(/\s+/g, '%20');
const trimCss = css => css
  .replace(/\/\*[\s\S]*?\*\//g, '')
  .replace(/\s*\n\s*/g, '')
  .replace(/\s{2,}/g, ' ')
  .replace(/\s*([{}:;,>])\s*/g, (match, token) => token === ':' && match.startsWith(' ') ? ' :' : token)
  .replace(/;}/g, '}')
  .trim();
const trimLines = source => source
  .split('\n')
  .map(line => line.trim())
  .filter(line => line && !line.startsWith('//'))
  .join('\n');
const copy = JSON.parse(await read('src/copy.json'));
const viewCopy = JSON.parse(await read('src/views.json'));
const previewCopy = JSON.parse(await read('src/preview-copy.json'));
const demo = JSON.parse(await read('src/demo.json'));
for (const language of Object.keys(copy)) {
  for (const extra of [viewCopy[language], previewCopy[language]]) {
    for (const key of Object.keys(extra)) {
      if (Object.hasOwn(copy[language], key)) throw new Error(`Duplicate translation key across files: ${language}.${key}`);
      copy[language][key] = extra[key];
    }
  }
}
const keys = Object.keys(copy.en).sort().join('|');
for (const [language, text] of Object.entries(copy)) {
  if (Object.keys(text).sort().join('|') !== keys) throw new Error(`Translation keys differ: ${language}`);
}
// 保留原始品牌资产与登录页 shader，演示组件单独用 HTML/SVG 绘制。
const logo = await read('assets/keeper-logo-light.svg');
const favicon = await read('assets/keeper-icon.svg');
const backdrop = (await read('src/backdrop.js'))
  .replace('export function mountLoginBackdrop', 'function mountLoginBackdrop')
  .replace(/(const (?:vertexSource|fragmentSource) = `)([\s\S]*?)(`;)/g, (_, pre, body, post) => `${pre}${trimLines(body)}${post}`);
const icons = (await read('src/icons.mjs')).replaceAll('export function ', 'function ');
let renderer = await read('src/preview.mjs');
renderer = renderer.replace(/^import demo .*;$/m, () => `const demo = ${JSON.stringify(demo)};`)
  .replace(/^import previewCopy .*;$/m, () => 'const previewCopy = copy;')
  .replace(/^import \{.*\} from '\.\/icons\.mjs';$/m, () => icons)
  .replaceAll('export function ', 'function ');
const boot = await read('src/boot.js');
let app = await read('src/app.js');
app = app.replace('/* COPY */', () => JSON.stringify(copy)).replace('/* PREVIEW_RENDERER */', () => renderer).replace('/* LOGIN_BACKDROP */', () => backdrop);
for (const script of [boot, app]) new vm.Script(script);
const baseCss = await read('src/style.css') + '\n' + await read('src/backdrop.css');
const css = trimCss(baseCss + '\n' + await read('src/preview.css'));
const logoSvg = compactSvg(logo)
  .replace(/<title id="keeper-logo-title">Keeper<\/title>/, '')
  .replace('fill="#111111"', 'fill="var(--ink)"');
const logoViewBox = logoSvg.match(/viewBox="([^"]+)"/)?.[1] || '0 0 700 170';
const logoInner = logoSvg.replace(/^<svg[^>]*>/, '').replace(/<\/svg>$/, '');
const fillShell = (page, styles) => page.replace('asset:favicon', () => encodeSvgDataUri(favicon))
  .replace('/* BOOT */', () => trimLines(boot))
  .replace('/* STYLES */', () => styles)
  .replace(/<img src="asset:logo" width="(\d+)" height="(\d+)" alt="KEEPER">/g, (_, width, height) =>
  width === '560'
    ? `<svg width="${width}" height="${height}" viewBox="${logoViewBox}" role="img" aria-label="KEEPER"><g id="keeper-wordmark">${logoInner}</g></svg>`
    : `<svg width="${width}" height="${height}" viewBox="${logoViewBox}" role="img" aria-label="KEEPER"><use href="#keeper-wordmark"/></svg>`
);
let html = fillShell(await read('src/index.html'), css).replace('/* APP */', () => app);
// 无脚本时保留同样的英文可视化，不留空占位或依赖截图兜底。
const initial = renderPreview();
html = html.replace('<!-- PREVIEW_MAIN -->', () => initial.main)
  .replace('<!-- PREVIEW_ACCENT -->', () => initial.accent)
  .replace('<!-- DETAIL_DIAGNOSTICS -->', () => renderDetail('diagnostics'))
  .replace('<!-- DETAIL_QUOTA -->', () => renderDetail('quota-roi'));
const escapeHtml = value => String(value).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/\n/g, '&#10;');
html = html.replace(/(data-t="([^"]+)"[^>]*>)([^<]*)(<\/)/g, (full, open, key, _old, close) => Object.hasOwn(copy.en, key) ? `${open}${escapeHtml(copy.en[key])}${close}` : full);
for (const [id, value] of Object.entries({ 'view-title': copy.en['view-overview'] })) html = html.replace(new RegExp(`(id="${id}">)(</)`), (_, open, close) => `${open}${escapeHtml(value)}${close}`);
const licenseNotice = await read('LICENSE');
const withLicense = page => page.replace('<!doctype html>', () => `<!doctype html>\n<!--\n${licenseNotice}\n-->`);
// 只有正式域名才写 canonical，避免把临时部署地址交给搜索引擎。
html = withLicense(html)
  .replace('<!-- CANONICAL -->', () => siteOrigin ? `<link rel="canonical" href="${siteOrigin}/"><meta property="og:url" content="${siteOrigin}/">` : '')
  .replace('site:share-card.jpg', () => `${assetOrigin}/share-card.jpg`);
// 没有 404.html 时 Cloudflare Pages 会把所有未知地址当成首页返回 200。
const outputs = {
  'index.html': html,
  '404.html': withLicense(fillShell(await read('src/404.html'), trimCss(baseCss))),
  'robots.txt': await read('src/robots.txt'),
  'share-card.jpg': await readFile(new URL('assets/share-card.jpg', root))
};
await rm(new URL('dist/', root), { recursive: true, force: true });
await mkdir(new URL('dist/', root), { recursive: true });
for (const [name, content] of Object.entries(outputs)) await writeFile(new URL('dist/' + name, root), content);
console.log(`Built dist/index.html (${Math.round(Buffer.byteLength(html) / 1024)} KiB); original Keeper logo, 7 live-rendered demos, 3 locales, zero screenshots.`);
