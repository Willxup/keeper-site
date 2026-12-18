import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { stripTypeScriptTypes } from 'node:module';
import { renderPreview, renderDetail } from './src/preview.mjs';
const root = new URL('./', import.meta.url);
const read = path => readFile(new URL(path, root), 'utf8');
const copy = JSON.parse(await read('src/copy.json'));
const viewCopy = JSON.parse(await read('src/views.json'));
const previewCopy = JSON.parse(await read('src/preview-copy.json'));
const demo = JSON.parse(await read('src/demo.json'));
for (const language of Object.keys(copy)) Object.assign(copy[language], viewCopy[language], previewCopy[language]);
const keys = Object.keys(copy.en).sort().join('|');
for (const [language, text] of Object.entries(copy)) {
  if (Object.keys(text).sort().join('|') !== keys) throw new Error(`Translation keys differ: ${language}`);
}
// 保留原始品牌资产与登录页 shader，演示组件单独用 HTML/SVG 绘制。
const logo = await read('keeper-source/assets/keeper-logo-light.svg');
const favicon = await read('keeper-source/web/src/assets/keeper-icon.svg');
const backdrop = stripTypeScriptTypes(await read('keeper-source/web/src/pages/loginBackdrop.ts')).replace('export function mountLoginBackdrop', 'function mountLoginBackdrop');
let renderer = await read('src/preview.mjs');
renderer = renderer.replace(/^import demo .*;$/m, () => `const demo = ${JSON.stringify(demo)};`)
  .replace(/^import previewCopy .*;$/m, () => `const previewCopy = ${JSON.stringify(previewCopy)};`)
  .replaceAll('export function ', 'function ');
let app = await read('src/app.js');
app = app.replace('/* COPY */', () => JSON.stringify(copy)).replace('/* PREVIEW_RENDERER */', () => renderer).replace('/* LOGIN_BACKDROP */', () => backdrop);
let html = (await read('src/index.html')).replace('asset:favicon', () => 'data:image/svg+xml,' + encodeURIComponent(favicon));
// 提取真实统计卡的 CSS，避免官网的渐变、描边、阴影和源组件各自漂移。
const statSource = await read('keeper-source/web/src/pages/UsagePage.module.scss');
const statStart = statSource.search(/^\.statCard \{/m);
if (statStart < 0) throw new Error('Keeper stat card style not found');
let cursor = statSource.indexOf('{',statStart), depth = 1;
for (cursor++; depth > 0 && cursor < statSource.length; cursor++) {
  if (statSource[cursor] === '{') depth++;
  if (statSource[cursor] === '}') depth--;
}
if (depth) throw new Error('Unclosed Keeper stat style');
const statStyle = statSource.slice(statStart,cursor).replace('.statCard {','.keeper-stat {')
  .replace(/\/\/[^\n]*/g,'').replaceAll('$transition-fast','150ms ease')
  .replaceAll('@include mobile','@media (max-width: 540px)')
  .replace(/rgba\(\$primary-color,\s*([\d.]+)\)/g,(_,alpha) => `color-mix(in srgb,var(--primary-color) ${Number(alpha)*100}%,transparent)`);
if (/\$|@include/.test(statStyle)) throw new Error('Unconverted Keeper SCSS');
const cardSource = await read('keeper-source/web/src/components/usage/StatCards.tsx');
const roles = {requests:'requests',tokens:'tokens',rpm:'rpm',tpm:'tpm',cache:'cache-read-rate',cost:'cost'};
const colors = Object.entries(roles).map(([role,key]) => {
  const match = cardSource.match(new RegExp(`key: '${key}'[\\s\\S]*?accent: '(#[0-9a-f]+)'`));
  if (!match) throw new Error(`Keeper accent missing: ${key}`);
  return `--keeper-${role}:${match[1]};`;
}).join('') + '--keeper-error:#c65746;';
const previewStyle = (await read('src/preview.css')).replace('/* KEEPER_COLORS */',colors).replace('/* KEEPER_STAT_STYLE */',() => statStyle);
// 背景直接取登录页的光层、网格、深色配色与降级动画，不再独立调色或加遮罩。
const loginStyle = await read('keeper-source/web/src/pages/LoginPage.module.scss');
const backdropStart = loginStyle.search(/^\.backdrop \{/m);
const backdropEnd = loginStyle.indexOf('\n.frame {',backdropStart);
if (backdropStart < 0 || backdropEnd < 0) throw new Error('Login backdrop styles not found');
const backdropStyle = loginStyle.slice(backdropStart,backdropEnd)
  .replace(/\/\/[^\n]*/g,'')
  .replaceAll('@include mobile','@media (max-width: 768px)')
  .replace(":global([data-theme='dark'])","[data-theme='dark']")
  + '\n@media (prefers-reduced-motion: reduce) { .backdrop > span { animation: none; } }';
if (/\$|@include|:global/.test(backdropStyle)) throw new Error('Unconverted backdrop SCSS');
const css = await read('src/style.css') + '\n' + backdropStyle + '\n' + previewStyle;
html = html.replace('/* STYLES */', () => css).replace('/* APP */', () => app);
html = html.replace(/<img src="asset:logo" width="(\d+)" height="(\d+)" alt="KEEPER">/g, (_, width, height) => logo.replace('viewBox=', `width="${width}" height="${height}" viewBox=`).replace('aria-labelledby="keeper-logo-title"', 'aria-label="KEEPER"').replace('<title id="keeper-logo-title">Keeper</title>', '').replace('fill="#111111"', 'fill="var(--ink)"'));
// 无脚本时保留同样的英文可视化，不留空占位或依赖截图兜底。
const initial = renderPreview();
html = html.replace('<!-- PREVIEW_MAIN -->', () => initial.main)
  .replace('<!-- PREVIEW_ACCENT -->', () => initial.accent)
  .replace('<!-- DETAIL_DIAGNOSTICS -->', () => renderDetail('realtime'))
  .replace('<!-- DETAIL_QUOTA -->', () => renderDetail('quota-history'));
for (const [id, value] of Object.entries({ 'view-title': copy.en['view-overview'] })) html = html.replace(new RegExp(`(id="${id}">)(</)`), '$1' + value + '$2');
const licenseNotice = await read('LICENSE');
html = html.replace('<!doctype html>', () => `<!doctype html>\n<!--\n${licenseNotice}\n-->`);
await mkdir(new URL('dist/', root), { recursive: true });
await writeFile(new URL('dist/index.html', root), html);
console.log(`Built dist/index.html (${Math.round(Buffer.byteLength(html) / 1024)} KiB); original Keeper logo, 6 live-rendered demos, 3 locales, zero screenshots.`);
