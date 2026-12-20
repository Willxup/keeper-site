import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { renderPreview, renderDetail } from './src/preview.mjs';
const root = new URL('./', import.meta.url);
const read = path => readFile(new URL(path, root), 'utf8');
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
const backdrop = (await read('src/backdrop.js')).replace('export function mountLoginBackdrop', 'function mountLoginBackdrop');
const icons = (await read('src/icons.mjs')).replaceAll('export function ', 'function ');
let renderer = await read('src/preview.mjs');
renderer = renderer.replace(/^import demo .*;$/m, () => `const demo = ${JSON.stringify(demo)};`)
  .replace(/^import previewCopy .*;$/m, () => `const previewCopy = ${JSON.stringify(previewCopy)};`)
  .replace(/^import \{.*\} from '\.\/icons\.mjs';$/m, () => icons)
  .replaceAll('export function ', 'function ');
let app = await read('src/app.js');
app = app.replace('/* COPY */', () => JSON.stringify(copy)).replace('/* PREVIEW_RENDERER */', () => renderer).replace('/* LOGIN_BACKDROP */', () => backdrop);
let html = (await read('src/index.html')).replace('asset:favicon', () => 'data:image/svg+xml,' + encodeURIComponent(favicon));
const previewStyle = await read('src/preview.css');
const backdropStyle = (await read('src/backdrop.css')).trimEnd();
const css = await read('src/style.css') + '\n' + backdropStyle + '\n' + previewStyle;
html = html.replace('/* STYLES */', () => css).replace('/* APP */', () => app);
html = html.replace(/<img src="asset:logo" width="(\d+)" height="(\d+)" alt="KEEPER">/g, (_, width, height) => logo.replace('viewBox=', `width="${width}" height="${height}" viewBox=`).replace('aria-labelledby="keeper-logo-title"', 'aria-label="KEEPER"').replace('<title id="keeper-logo-title">Keeper</title>', '').replace('fill="#111111"', 'fill="var(--ink)"'));
// 无脚本时保留同样的英文可视化，不留空占位或依赖截图兜底。
const initial = renderPreview();
html = html.replace('<!-- PREVIEW_MAIN -->', () => initial.main)
  .replace('<!-- PREVIEW_ACCENT -->', () => initial.accent)
  .replace('<!-- DETAIL_DIAGNOSTICS -->', () => renderDetail('realtime'))
  .replace('<!-- DETAIL_QUOTA -->', () => renderDetail('quota-history'));
const escapeHtml = value => String(value).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/\n/g, '&#10;');
html = html.replace(/(data-t="([^"]+)"[^>]*>)([^<]*)(<\/)/g, (full, open, key, _old, close) => Object.hasOwn(copy.en, key) ? `${open}${escapeHtml(copy.en[key])}${close}` : full);
for (const [id, value] of Object.entries({ 'view-title': copy.en['view-overview'] })) html = html.replace(new RegExp(`(id="${id}">)(</)`), (_, open, close) => `${open}${escapeHtml(value)}${close}`);
const licenseNotice = await read('LICENSE');
html = html.replace('<!doctype html>', () => `<!doctype html>\n<!--\n${licenseNotice}\n-->`);
await mkdir(new URL('dist/', root), { recursive: true });
await writeFile(new URL('dist/index.html', root), html);
console.log(`Built dist/index.html (${Math.round(Buffer.byteLength(html) / 1024)} KiB); original Keeper logo, 7 live-rendered demos, 3 locales, zero screenshots.`);
