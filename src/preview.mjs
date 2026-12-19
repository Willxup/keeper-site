import demo from './demo.json' with { type: 'json' };
import previewCopy from './preview-copy.json' with { type: 'json' };
import { providerBrandIcon, uiIcon } from './icons.mjs';

const escape = value => String(value).replace(/[&<>"']/g, char => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));
const sum = values => values.reduce((total, value) => total + value, 0);
const median = values => {
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
};
const compact = value => value >= 1e9 ? (value / 1e9).toFixed(2) + 'B' : value >= 1e6 ? (value / 1e6).toFixed(2) + 'M' : value >= 1e3 ? (value / 1e3).toFixed(2) + 'K' : String(value);
const color = name => `var(--demo-${name})`;
const svg = (body, label, viewBox = '0 0 400 140') => `<svg viewBox="${viewBox}" role="img" aria-label="${escape(label)}">${body}</svg>`;
const grid = () => [20, 60, 100].map(y => `<path d="M10 ${y}H390" class="plot-grid"/>`).join('');
const axis = (t, period) => `<div class="plot-axis"><span>${t[period === 'day' ? 'axisDayStart' : 'axisWeekStart']}</span><span>${t[period === 'day' ? 'axisDayEnd' : 'axisWeekEnd']}</span></div>`;
const pill = (text, tone = 'neutral') => `<span class="meta-pill" data-tone="${tone}">${text}</span>`;
const header = (title, meta = '', tint = 'neutral') => {
  if (!meta || (Array.isArray(meta) && !meta.length)) return `<div class="demo-card-heading">${title}</div>`;
  const items = Array.isArray(meta) ? meta : [{text: meta, tone: tint}];
  const badges = items.filter(Boolean).map(item => typeof item === 'string' ? pill(item, tint) : pill(item.label ? `<span>${item.label}</span><strong>${item.value}</strong>` : item.text, item.tone || tint)).join('');
  return `<div class="demo-card-head"><div class="demo-card-heading">${title}</div><div class="card-meta-pills">${badges}</div></div>`;
};
const metric = (label, value, tint = '') => `<div class="mini-metric"><span>${label}</span><strong${tint ? ` style="color:${color(tint)}"` : ''}>${value}</strong></div>`;
function lineChart(values, tint, label, fixedMax) {
  const max = fixedMax || Math.max(...values) * 1.12;
  const points = values.map((value, index) => [10 + index * 380 / (values.length - 1), 120 - value / max * 108]);
  const path = points.map(([x,y], index) => {
    if (!index) return `M${x.toFixed(1)} ${y.toFixed(1)}`;
    const [previousX,previousY] = points[index-1];
    const middle = ((previousX+x)/2).toFixed(1);
    return `C${middle} ${previousY.toFixed(1)} ${middle} ${y.toFixed(1)} ${x.toFixed(1)} ${y.toFixed(1)}`;
  }).join(' ');
  return svg(`${grid()}<path d="${path} L390 125H10Z" fill="${color(tint)}" opacity=".18"/><path d="${path}" fill="none" stroke="${color(tint)}" stroke-width="2.5" stroke-linejoin="round"/>${points.map(([x,y], index) => `<circle cx="${x}" cy="${y}" r="3" fill="${color(tint)}"><title>${index + 1}: ${values[index]}</title></circle>`).join('')}`, label).replace('<svg ', '<svg preserveAspectRatio="none" ');
}
function scatter(data, t) {
  const xPos = v => +(38 + Math.min(4, v) / 4 * 364).toFixed(1);
  const yPos = v => +(132 - Math.min(12, v) / 12 * 110).toFixed(1);
  const hGrid = [0, 4, 8, 12].map(sec => `<path d="M38 ${yPos(sec)}H402" class="plot-grid"/><text x="32" y="${yPos(sec) + 3.5}" text-anchor="end" class="plot-label">${sec}s</text>`).join('');
  const vGrid = [0, 1, 2, 3, 4].map(sec => `<path d="M${xPos(sec)} 22V132" class="plot-grid plot-grid-v"/><text x="${xPos(sec)}" y="147" text-anchor="middle" class="plot-label">${sec}s</text>`).join('');
  const ttftX = xPos(data.p95TTFT);
  const latY = yPos(data.p95Latency);
  const plot = data.scatter.map(([x, y]) => `<circle cx="${xPos(x)}" cy="${yPos(y)}" r="4" fill="rgba(20,184,166,.52)" stroke="#0d9488" stroke-width="1"><title>TTFT ${x}s · ${t.duration} ${y}s</title></circle>`).join('');
  const refs = `<path data-scatter-ref="latency" d="M38 ${latY}H402" stroke="#fb7185" stroke-width="1.5" stroke-dasharray="5 4"/><text x="398" y="${latY - 5}" text-anchor="end" class="scatter-ref-label rose">p95 ${data.p95Latency}s</text><path data-scatter-ref="ttft" d="M${ttftX} 18V132" stroke="#0ea5e9" stroke-width="1.5" stroke-dasharray="5 4"/><text x="${ttftX - 5}" y="15" text-anchor="end" class="scatter-ref-label sky">p95 TTFT ${data.p95TTFT}s</text>`;
  return svg(`${hGrid}${vGrid}${refs}${plot}<text x="38" y="13" class="plot-label">${t.duration}</text><text x="220" y="160" text-anchor="middle" class="plot-label">TTFT →</text>`, t.latency, '0 0 420 164');
}
function speeds(data, t, scope = 'stage') {
  const maximum = Math.max(1, ...data.speeds, ...(data.speedEarlier || []));
  const rows = demo.models.map((model, index) => {
    const recent = data.speeds[index];
    const earlier = data.speedEarlier ? data.speedEarlier[index] : recent * 0.92;
    const barMax = Math.max(1, ...data.speeds);
    const pct = +(recent / barMax * 100).toFixed(2);
    const p1 = +(earlier / maximum * 100).toFixed(2);
    const p2 = +(recent / maximum * 100).toFixed(2);
    const left = Math.min(p1, p2), span = Math.abs(p2 - p1);
    const c = color(model.color);
    return `<div class="speed-row" title="${escape(model.name)} · ${t.speedEarlier} ${earlier.toFixed(1)} t/s → ${t.speedRecent} ${recent.toFixed(model.speedDecimals)} t/s"><div class="speed-model">${providerBrandIcon(model.provider, model.name, `${scope}-spd-${index}`)}<span>${model.name}</span></div><div class="speed-visual"><div class="speed-track"><i style="width:${pct}%;background:${c}"></i></div><div class="speed-dumbbell" aria-hidden="true" style="--tone:${c}"><span class="speed-bridge" style="left:${left}%;width:${span}%"></span><span class="speed-node earlier" style="left:${p1}%"></span><span class="speed-node recent" style="left:${p2}%"></span></div></div><div class="speed-readout"><strong>${recent.toFixed(model.speedDecimals)} <small>t/s</small></strong><span class="speed-shift">${earlier.toFixed(1)} → ${recent.toFixed(1)}</span></div></div>`;
  }).join('');
  const topTick = Math.ceil(maximum / 10) * 10;
  return `<div class="speed-list">${rows}<div class="speed-scale" aria-hidden="true"><span></span><div><span>0</span><span>${Math.round(topTick / 2)}</span><span>${topTick} t/s</span></div><span></span></div></div>`;
}
function donut(data, t, selected, scope = 'analysis') {
  const total = sum(data.tokens), totalCost = sum(data.costs);
  let offset = 0;
  const rings = demo.models.map((model, index) => {
    const fraction = data.tokens[index] / total;
    const active = selected < 0 || selected === index;
    const html = `<circle cx="70" cy="70" r="50" fill="none" stroke="${color(model.color)}" stroke-width="${selected === index ? 18 : 15}" pathLength="100" stroke-dasharray="${Math.max(0, fraction * 100 - 1.6)} ${100 - fraction * 100 + 1.6}" stroke-dashoffset="${-offset}" transform="rotate(-90 70 70)" opacity="${active ? 1 : .18}"><title>${model.name}: ${compact(data.tokens[index])} (${(fraction * 100).toFixed(1)}%) · $${data.costs[index].toFixed(2)}</title></circle>`;
    offset += fraction * 100;
    return html;
  }).join('');
  const centerTokens = selected < 0 ? total : data.tokens[selected];
  const centerSub = selected < 0 ? `$${totalCost.toFixed(2)}` : `$${data.costs[selected].toFixed(2)} · ${(data.tokens[selected] / total * 100).toFixed(1)}%`;
  const legend = demo.models.map((model, index) => {
    const share = (data.tokens[index] / total * 100).toFixed(1);
    return `<button type="button" data-model="${index}" aria-pressed="${selected === index}" style="--series:${color(model.color)}"><div class="model-rank-top"><span class="model-rank-num">${index + 1}</span>${providerBrandIcon(model.provider, model.name, `${scope}-mdl-${index}`)}<span class="model-rank-name">${model.name}</span><strong>${share}%</strong></div><div class="model-rank-bar"><i style="width:${share}%"></i></div><div class="model-rank-meta"><span>${compact(data.tokens[index])} Tokens</span><span>$${data.costs[index].toFixed(2)}</span></div></button>`;
  }).join('');
  return `<div class="distribution-layout">${svg(`<circle cx="70" cy="70" r="50" fill="none" stroke="var(--soft)" stroke-width="15"/>${rings}<text x="70" y="67" text-anchor="middle" class="donut-value">${compact(centerTokens)}</text><text x="70" y="83" text-anchor="middle" class="plot-label">${centerSub}</text>`, t.distribution, '0 0 140 140')}<div class="model-legend">${legend}</div></div>`;
}
function stackedBars(data, t, selected) {
  const series = buildTokenSeries(data);
  const bucketTotals = data.requests.map((_, i) => sum(series.map(vals => vals[i])));
  const peak = Math.max(1, ...bucketTotals);
  const unit = Math.max(500000, 10 ** Math.floor(Math.log10(peak)) / 2);
  const ceiling = Math.ceil(peak * 1.1 / unit) * unit;
  const step = 348 / data.requests.length;
  const gridLines = [0, 0.5, 1].map(frac => {
    const y = +(124 - frac * 102).toFixed(1);
    return `<path d="M44 ${y}H394" class="plot-grid"/><text x="38" y="${y + 3.5}" text-anchor="end" class="plot-label">${frac === 0 ? '0' : compact(ceiling * frac)}</text>`;
  }).join('');
  const bars = data.requests.map((_, index) => {
    let base = 124;
    return demo.models.map((model, m) => {
      const val = series[m][index];
      const height = Math.max(1.5, val / ceiling * 102);
      base -= height;
      const y = base;
      base -= 0.9;
      return `<rect x="${(48 + index * step).toFixed(1)}" y="${y.toFixed(1)}" width="${(step * 0.62).toFixed(1)}" height="${height.toFixed(1)}" rx="2" fill="${color(model.color)}" opacity="${selected < 0 || selected === m ? .92 : .16}"><title>${model.name} · ${compact(val)} Tokens</title></rect>`;
    }).join('');
  }).join('');
  return svg(gridLines + bars, t.tokenTrend, '0 0 400 136');
}
function requestTable(data, t, selected, scope = 'req') {
  const head = `<div class="request-head" aria-hidden="true"><span>${t.time}</span><span>${t.model}</span><span>${t.status}</span><span>Tokens</span></div>`;
  const rows = data.events.map((event, index) => {
    const model = demo.models[event.model];
    return `<button type="button" class="request-row${selected === index ? ' record-selected' : ''}" data-record="${index}" aria-pressed="${selected === index}" aria-label="${escape(t.viewRecord)} ${event.time} · ${escape(model.name)}"><span class="req-time">${event.time}</span><span class="req-model">${providerBrandIcon(model.provider, model.name, `${scope}-row-${index}`)}<span class="req-model-text"><strong>${model.name}</strong><small>${event.protocol} · ${event.endpoint}</small></span></span><span class="status-pill ${event.ok ? 'ok' : 'error'}">${event.ok ? t.success : t.failed}</span><span class="req-tokens"><strong>${event.ok ? compact(event.tokens) : '—'}</strong><small>${event.latency.toFixed(2)}s</small></span></button>`;
  }).join('');
  return `<div class="request-log-list">${head}${rows}</div>`;
}
function requestInspector(event, t, number, scope = 'req') {
  const model = demo.models[event.model];
  const method = event.protocol === 'WS' ? 'GET' : 'POST';
  const banner = `<div class="inspector-banner"><div class="inspector-model">${providerBrandIcon(model.provider, model.name, `${scope}-insp`)}<div><strong>${model.name}</strong><span>${method} ${event.endpoint} · ${event.time}</span></div></div><span class="status-pill ${event.ok ? 'ok' : 'error'}">${event.ok ? t.success : t.failed}</span></div>`;
  const stats = `<div class="inspector-grid">${metric(t.duration, event.latency.toFixed(2) + 's')}${metric('TTFT', event.ok ? event.ttft.toFixed(2) + 's' : '—')}${metric(t.streamSpeed, event.ok ? event.speed.toFixed(1) + ' t/s' : 'HTTP ' + event.code)}${metric('Tokens', number(event.tokens), event.ok ? 'blue' : '')}</div>`;
  if (!event.ok) {
    return `${banner}${stats}<div class="inspector-alert">${uiIcon('alert')}<span>HTTP ${event.code} · ${t.upstreamTimeout}</span></div>`;
  }
  const cachePct = Math.round(event.cached / Math.max(1, event.input) * 1000) / 10;
  const cachedWidth = +(event.cached / event.tokens * 100).toFixed(1);
  const uncachedWidth = +((event.input - event.cached) / event.tokens * 100).toFixed(1);
  const outWidth = Math.max(4, +(100 - cachedWidth - uncachedWidth).toFixed(1));
  return `${banner}${stats}<div class="inspector-cache"><div class="inspector-cache-top"><span>${uiIcon('cache')} ${t.cacheHit} <strong>${cachePct}%</strong></span><span>↑ ${number(event.input)} · ↓ ${number(event.output)} · $${event.cost.toFixed(4)}</span></div><div class="inspector-cache-bar" aria-hidden="true"><i class="seg-cached" style="width:${cachedWidth}%"></i><i class="seg-input" style="width:${uncachedWidth}%"></i><i class="seg-output" style="width:${outWidth}%"></i></div></div>`;
}
function credential(item, t, data, scope = 'cred') {
  const bar = (label, value, reset) => `<div class="quota-meter"><div><span>${label}</span><span class="quota-meter-right">${reset ? `<small>${reset}</small>` : ''}<strong>${value}%</strong></span></div><div class="quota-track"><i style="width:${value}%;background:${value < 50 ? '#f59e0b' : '#10b981'}"></i></div></div>`;
  const cells = Array.from({length: 20}, (_, idx) => `<i class="${idx === item.quietSlot ? 'quiet' : 'ok'}"></i>`).join('');
  const health = `<div class="cred-health-strip" aria-label="5h ${item.health}%"><span class="cred-health-window">5h</span><div class="cred-health-cells" aria-hidden="true">${cells}</div><strong>${item.health.toFixed(1)}%</strong></div>`;
  const meters = item.groups
    ? item.groups.map(group => bar(t[group.label], group.remaining, group.reset)).join('')
    : bar(t.fiveHour, item.remaining, item.reset5h) + bar(t.weekly, item.weekly, item.resetWeek);
  const footer = item.cache ? `<div class="cred-footer"><span>${uiIcon('cache')} ${t.tokenCache} <strong>${item.cache}%</strong></span><span>${sum(data.quotaTokens).toFixed(2)}M · $${data.quotaCost.toFixed(2)}</span></div>` : '';
  return `<div class="credential-title"><div class="credential-brand">${providerBrandIcon(item.provider, item.name, `${scope}-${item.provider}`)}<strong>${item.name}</strong><span class="meta-pill" data-tone="${item.planTone}">${item.plan}</span><span class="meta-pill" data-tone="purple">• ${item.priority}</span></div><div class="credential-state"><span class="status-pill ok">${t.healthy}</span><span class="cred-toggle" aria-hidden="true"><i></i></span></div></div>${health}${meters}${footer}`;
}
// 与 Keeper 配额历史一致：每 1% 配额的 Token 柱、费用虚线、剩余比例折线。
export function quotaEfficiencyPoints(data) {
  // 观测点与按时间汇总的采样分开：只有明确缺失的观测区间才均摊成黄色柱。
  const observations = data.quotaObservations;
  const consumed = observations[0]-observations.at(-1);
  const weights = observations.slice(1).map((remaining,index) => {
    const change = observations[index]-remaining;
    const progress = (observations[0]-(observations[index]+remaining)/2)/consumed;
    const bucket = Math.min(data.quotaTokens.length-1,Math.floor(progress*data.quotaTokens.length));
    return data.quotaTokens[bucket]*change;
  });
  const totalTokens = Math.round(sum(data.quotaTokens)*1e6);
  const tokens = weights.map(value => Math.floor(value/sum(weights)*totalTokens));
  tokens[tokens.length-1] += totalTokens-sum(tokens);
  const costWeights = weights.map((value,index) => value*(1+.18*Math.sin(index*.45+1)));
  const costTotal = Math.round(data.quotaCost*100);
  const exactCents = costWeights.map(value => value/sum(costWeights)*costTotal);
  const cents = exactCents.map(Math.floor);
  const fractions = exactCents.map((value,index) => ({index,fraction:value-cents[index]})).sort((a,b) => b.fraction-a.fraction);
  for (let remainder = costTotal-sum(cents), index = 0; index < remainder; index++) cents[fractions[index].index]++;
  return weights.flatMap((_,index) => {
    const change = observations[index]-observations[index+1];
    return Array.from({length:change},(_,offset) => ({tokens:tokens[index]/change,cost:cents[index]/100/change,remaining:observations[index]-offset-1,direct:change===1}));
  });
}
function quotaCombo(data,t) {
  const points = quotaEfficiencyPoints(data);
  const tokenMax = Math.ceil(Math.max(1,...points.map(point => point.tokens))*1.12/100000)*100000;
  const costMax = Math.ceil(Math.max(.01,...points.map(point => point.cost))*1.12*10)/10;
  const barCount = Math.min(16,points.length);
  const visibleBars = new Set();
  const minimumGap = Math.max(1,Math.floor((points.length-1)/Math.max(1,barCount-1)));
  let previous = -minimumGap;
  for (let bucket = 0; bucket < barCount; bucket++) {
    const start = Math.floor(bucket*points.length/barCount), end = Math.floor((bucket+1)*points.length/barCount);
    const averaged = Array.from({length:end-start},(_,offset) => start+offset).filter(index => !points[index].direct);
    const preferred = bucket === 0 ? 0 : bucket === barCount-1 ? points.length-1 : averaged.length ? averaged[Math.floor(averaged.length/2)] : Math.floor((start+end-1)/2);
    const lastAllowed = points.length-1-(barCount-1-bucket)*minimumGap;
    const index = Math.max(previous+minimumGap,Math.min(lastAllowed,preferred));
    visibleBars.add(index);
    previous = index;
  }
  const displayedPoints = [...visibleBars].map(index => points[index]);
  const step = 298/displayedPoints.length;
  const x = index => 42+(index+.5)*step;
  const barWidth = step*.62;
  const bars = displayedPoints.map((point,index) => {
    const height = point.tokens/tokenMax*88;
    const color = point.direct ? '#2563eb' : '#d97706';
    const fill = point.direct ? '#93c5fd' : '#fde68a';
    return `<rect data-quota-series="tokens" data-observation="${point.direct ? 'direct' : 'averaged'}" x="${x(index)-barWidth/2}" y="${130-height}" width="${barWidth}" height="${height}" rx="1" fill="${fill}" stroke="${color}" stroke-width=".5"><title>${point.direct ? t.quotaDirect : t.quotaAveraged} · ${compact(point.tokens)} Token/1% · $${point.cost.toFixed(2)}/1% · ${point.remaining}%</title></rect>`;
  }).join('');
  const costs = smoothCurve(displayedPoints.map((point,index) => [x(index),130-point.cost/costMax*88]));
  const startRemaining = data.quotaObservations[0], endRemaining = data.quotaObservations.at(-1);
  const remaining = `M38 ${(130-startRemaining/100*110).toFixed(2)} ` + displayedPoints.map((point,index) => `L${x(index).toFixed(2)} ${(130-point.remaining/100*110).toFixed(2)}`).join(' ') + ` L382 ${(130-endRemaining/100*110).toFixed(2)}`;
  const chart = svg(`${bars}<path data-quota-series="cost" d="${costs}" fill="none" stroke="#ff5a40" stroke-width="2" stroke-dasharray="6 4" vector-effect="non-scaling-stroke"/><path data-quota-series="remaining" data-start="${startRemaining}" data-end="${endRemaining}" d="${remaining}" fill="none" stroke="rgba(120,113,108,.68)" stroke-width="2" vector-effect="non-scaling-stroke"/>`,t.quotaTrend,'38 20 344 110').replace('<svg ','<svg preserveAspectRatio="none" ');
  return `<div class="quota-combo"><div class="quota-combo-body">${chart}<div class="quota-remaining-labels"><span style="top:${100-startRemaining}%">${startRemaining}%</span><span style="top:${100-endRemaining}%">${endRemaining}%</span></div></div></div>`;
}
function quotaLegend(t) {
  return `<div class="quota-combo-legend"><span><i class="quota-direct"></i>${t.quotaDirect}</span><span><i class="quota-averaged"></i>${t.quotaAveraged}</span><span><i class="quota-cost-line"></i>USD/1%</span><span><i class="quota-remaining-line"></i>${t.remaining}</span></div>`;
}
// Keeper UsageComparisonCharts 的原始堆叠面积配色；图形与图例共用同一组系列。
const tokenColors = ['#cfe3fc','#387ff5','#234f91'];
const tokenStrokes = ['#93c5fd','#2563eb','#173768'];
export function buildTokenSeries(data) {
  return data.tokens.map((total,model) => {
    const weights = data.requests.map((value,index) => value*(1+.32*Math.sin(index*.8+model*1.9)));
    const weight = sum(weights);
    const values = weights.map(value => Math.floor(value/weight*total));
    values[values.length-1] += total-sum(values);
    return values;
  });
}
function smoothCurve(points, command = 'M') {
  return points.map(([x,y],index) => {
    if (!index) return `${command}${x.toFixed(2)} ${y.toFixed(2)}`;
    const [px,py] = points[index-1], middle = ((px+x)/2).toFixed(2);
    return `C${middle} ${py.toFixed(2)} ${middle} ${y.toFixed(2)} ${x.toFixed(2)} ${y.toFixed(2)}`;
  }).join(' ');
}
export function renderOverview(period = 'day', language = 'en', hidden = []) {
  const data = demo[period] || demo.day;
  const t = previewCopy[language] || previewCopy.en;
  const series = buildTokenSeries(data), total = sum(data.tokens);
  const visible = series.map((values,index) => values.map(value => hidden.includes(index) ? 0 : value));
  const visibleTotal = sum(data.tokens.filter((_, index) => !hidden.includes(index)));
  const peak = Math.max(1,...data.requests.map((_,index) => sum(visible.map(values => values[index]))));
  const scale = 10**Math.floor(Math.log10(peak));
  const ceiling = Math.ceil(peak*1.08/scale)*scale;
  let lower = data.requests.map(() => 0);
  const project = values => values.map((value,index) => [index/(values.length-1)*800,240-value/ceiling*240]);
  const areas = visible.map((values,index) => {
    const upper = lower.map((value,bucket) => value+values[bucket]);
    const topLine = smoothCurve(project(upper));
    const path = topLine+' '+smoothCurve(project(lower).reverse(),'L')+' Z';
    lower = upper;
    return hidden.includes(index) ? '' : `<g><path data-token-area="${index}" d="${path}" fill="${tokenColors[index]}"><title>${escape(demo.models[index].name)}: ${compact(data.tokens[index])}</title></path><path d="${topLine}" fill="none" stroke="${tokenStrokes[index]}" stroke-width="1.4" vector-effect="non-scaling-stroke"/></g>`;
  }).join('');
  const gridLines = [0,60,120,180,240].map(y => `<path d="M0 ${y}H800" class="plot-grid" vector-effect="non-scaling-stroke"/>`).join('');
  const ticks = period === 'week' ? [0,data.requests.length-1] : [0,3,6,9,data.requests.length-1];
  const labels = ticks.map((index,tick) => `<span style="left:${index/(data.requests.length-1)*100}%">${period === 'week' ? (tick === 0 ? t.axisWeekStart : t.axisWeekEnd) : String(Math.round(index*24/data.requests.length)).padStart(2,'0')+':00'}</span>`).join('');
  const legend = demo.models.map((model,index) => `<button type="button" data-token-series="${index}" aria-pressed="${!hidden.includes(index)}" aria-label="${escape(model.name)} · ${compact(data.tokens[index])} Tokens · ${(data.tokens[index]/total*100).toFixed(1)}%"><span class="token-series-name"><i style="background:${tokenColors[index]}"></i>${escape(model.name)}</span><span class="token-series-value">${compact(data.tokens[index])}<small>${(data.tokens[index]/total*100).toFixed(1)}%</small></span></button>`).join('');
  return `<div class="token-trend-heading">${header(t.tokenTrends)}<div class="token-total"><strong data-metric="tokens">${compact(visibleTotal)}</strong><span>Tokens</span></div></div><div class="token-chart" role="img" aria-label="${escape(t.tokenTrends)}"><div class="token-y-axis">${[1,.75,.5,.25,0].map(value => `<span style="top:${(1-value)*100}%">${compact(ceiling*value)}</span>`).join('')}</div><svg viewBox="0 0 800 240" preserveAspectRatio="none" aria-hidden="true">${gridLines}${areas}</svg><div class="token-x-axis">${labels}</div></div><div class="token-series-wrap"><div class="token-series-list">${legend}</div></div>`;
}
function tokenActivity(data,t) {
  const total = sum(data.tokens);
  const weights = Array.from({length:364},(_,index) => index%13 === 0 || index%19 === 0 ? 0 : data.requests[Math.floor(index*data.requests.length/364)]*(.4+(Math.sin(index*1.7)+1)/2));
  const weight = sum(weights);
  const values = weights.map(value => Math.floor(value/weight*total));
  values[values.length-1] += total-sum(values);
  const positive = values.filter(value => value > 0).sort((a,b) => a-b);
  const low = positive[Math.ceil(positive.length*.05)-1], high = positive[Math.ceil(positive.length*.95)-1];
  const colors = ['#ebedf2','#dbeafe','#93c5fd','#60a5fa','#3b82f6','#1d4ed8'];
  const cells = values.map((value,index) => {
    const level = value === 0 ? 0 : Math.min(5,Math.max(1,1+Math.floor((Math.log1p(Math.min(high,Math.max(low,value)))-Math.log1p(low))/(Math.log1p(high)-Math.log1p(low))*5)));
    return `<rect x="${Math.floor(index/7)*12}" y="${index%7*12}" width="9" height="9" rx="1.8" fill="${colors[level]}"><title>${index+1} · ${compact(value)} Tokens</title></rect>`;
  }).join('');
  const input = Math.round(total*.72);
  return `<div class="token-activity-heading">${header(t.tokenActivity)}<div class="token-activity-summary"><span class="token-activity-label">${t.activityTotal}</span><strong class="token-activity-value">${compact(total)}</strong><span class="token-activity-details"><span>${t.tokenInput} ${compact(input)}</span><span>${t.tokenOutput} ${compact(total-input)}</span><span class="activity-cache-chip">${t.tokenCache} ${data.cacheRate}%</span></span></div></div><svg class="token-activity-heatmap" viewBox="0 0 621 81" role="img" aria-label="${escape(t.tokenActivity)} · ${compact(total)} Tokens">${cells}</svg><div class="token-activity-legend"><span>${t.tokenLess}</span>${colors.map(color => `<i style="background:${color}"></i>`).join('')}<span>${t.tokenMore}</span></div>`;
}
export function renderPreview(view = 'overview', period = 'day', language = 'en', selection = {}) {
  const data = demo[period] || demo.day;
  const t = previewCopy[language] || previewCopy.en;
  const selectedModel = selection.model ?? -1;
  const selectedRecord = Math.min(Math.max(selection.record ?? 0,0),data.events.length-1);
  const number = value => new Intl.NumberFormat(language === 'zh-cn' ? 'zh-CN' : language === 'zh-tw' ? 'zh-TW' : 'en-US').format(value);
  let main, accent;
  switch (view) {
    case 'realtime':
      main = header(t.latency, [{label:'TTFT',value:data.p95TTFT+'s',tone:'blue'},{label:'p95',value:`${data.p95Latency}s · ${data.scatterSamples}`}]) + `<div class="demo-plot scatter-plot">${scatter(data,t)}</div>`;
      accent = header(t.speed,[{text:`○ ${t.speedEarlier}`},{text:`● ${t.speedRecent}`,tone:'purple'}]) + speeds(data,t,selection.scope || 'stage');
      break;
    case 'analysis': {
      const activeLabel = selectedModel >= 0 ? demo.models[selectedModel].name : compact(sum(data.tokens)) + ' Tokens';
      main = header(t.distribution, activeLabel, 'purple') + donut(data, t, selectedModel, selection.scope || 'stage');
      accent = header(t.tokenTrend, [{label:t.totalCost,value:'$'+sum(data.costs).toFixed(2),tone:'teal'}]) + `<div class="demo-plot compact-plot">${stackedBars(data,t,selectedModel)}</div>` + `<div class="plot-axis"><span>00:00</span><span>06:00</span><span>12:00</span><span>18:00</span><span>24:00</span></div>`;
      break;
    }
    case 'request-events': {
      const event = data.events[selectedRecord];
      const sc = selection.scope || 'stage';
      main = header(t.requestLog, [{text: `${number(sum(data.requests))} ${t.eventsCount}`, tone: 'blue'}]) + requestTable(data, t, selectedRecord, sc);
      accent = header(t.requestDetail, [{text: `${event.protocol} · HTTP ${event.code}`, tone: event.ok ? 'teal' : 'orange'}]) + requestInspector(event, t, number, sc);
      break;
    }
    case 'credentials': {
      const sc = selection.scope || 'stage';
      return {main:credential(demo.credentials[0],t,data,sc),accent:credential(demo.credentials[1],t,data,sc),third:credential(demo.credentials[2],t,data,sc)};
    }
    case 'quota-history': {
      const consumed = data.quota[0] - data.quota.at(-1);
      const totalQuotaTokens = sum(data.quotaTokens);
      const pts = quotaEfficiencyPoints(data);
      const medianTokens = compact(Math.round(median(pts.map(p => p.tokens))));
      const medianCost = median(pts.map(p => p.cost)).toFixed(2);
      const fullTokens = (totalQuotaTokens / consumed * 100).toFixed(2) + 'M';
      const fullCost = (data.quotaCost / consumed * 100).toFixed(2);
      main = header(t.quotaTrend, [{text: t.cycleInProgress, tone: 'blue'}, {text: t.fiveHour}]) + `<div class="quota-chart-value"><div><strong>${data.quota.at(-1)}<small>%</small></strong><span>${t.remaining}</span></div><span class="meta-pill" data-tone="orange">${medianTokens} · $${medianCost} / 1%</span></div><div class="demo-plot quota-plot">${quotaCombo(data,t)}</div>` + quotaLegend(t);
      accent = header(t.cycleSummary, [{text: `${consumed}% / 100%`, tone: 'blue'}]) + `<div class="mini-metrics">${metric(t.tokensUsed,totalQuotaTokens.toFixed(2)+'M','blue')}${metric(t.totalCost,'$'+data.quotaCost.toFixed(2))}${metric(t.quotaUsed,consumed+'%')}</div><div class="cycle-efficiency-grid"><div class="cycle-efficiency-box"><span>${t.medianPerPoint}</span><strong>${medianTokens} · $${medianCost}</strong></div><div class="cycle-efficiency-box"><span>${t.fullQuotaEst}</span><strong>${fullTokens} · $${fullCost}</strong></div></div>`;
      break;
    }
    default: {
      return {main:renderOverview(period,language,selection.hiddenTokens || []),accent:tokenActivity(data,t)};
    }
  }
  return {main, accent};
}
export function renderDetail(view, period = 'day', language = 'en') {
  const cards = renderPreview(view,period,language,{scope:'detail-'+view});
  return `<div class="detail-main">${cards.main}</div><div class="detail-accent">${cards.accent}</div>`;
}
