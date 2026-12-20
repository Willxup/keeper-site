import demo from './demo.json' with { type: 'json' };
import previewCopy from './preview-copy.json' with { type: 'json' };
import { providerBrandIcon, clientIcon, rankingClientMark, uiIcon } from './icons.mjs';

const escape = value => String(value).replace(/[&<>"']/g, char => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));
const numberFormatters = new Map();
const formatNumber = (language, value) => {
  let formatter = numberFormatters.get(language);
  if (!formatter) {
    formatter = new Intl.NumberFormat(language === 'zh-cn' ? 'zh-CN' : language === 'zh-tw' ? 'zh-TW' : 'en-US');
    numberFormatters.set(language, formatter);
  }
  return formatter.format(value);
};
const sum = values => values.reduce((total, value) => total + value, 0);
const median = values => {
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
};
const compact = value => value >= 1e9 ? (value / 1e9).toFixed(2) + 'B' : value >= 1e6 ? (value / 1e6).toFixed(2) + 'M' : value >= 1e3 ? (value / 1e3).toFixed(2) + 'K' : String(value);
const compactAxis = value => {
  if (value === 0) return '0';
  const format = (num, unit) => `${Number(num.toFixed(1))}${unit}`;
  return value >= 1e9 ? format(value / 1e9, 'B') : value >= 1e6 ? format(value / 1e6, 'M') : value >= 1e3 ? format(value / 1e3, 'K') : String(Math.round(value));
};
const realtimeHeader = (title, metrics) => `<div class="demo-card-head"><div class="demo-card-heading">${title}</div><div class="realtime-metrics">${metrics.map(m => `<div class="realtime-metric"><span class="realtime-metric-label"><i class="realtime-metric-dot" style="background:${m.dot}"></i>${m.label}</span><span class="realtime-metric-value">${m.value}${m.sub ? `<small>${m.sub}</small>` : ''}</span></div>`).join('')}</div></div>`;
const color = name => `var(--demo-${name})`;
const svg = (body, label, viewBox = '0 0 400 140') => `<svg viewBox="${viewBox}" role="img" aria-label="${escape(label)}">${body}</svg>`;
const pill = (text, tone = 'neutral') => `<span class="meta-pill" data-tone="${tone}">${text}</span>`;
const header = (title, meta = '', tint = 'neutral') => {
  if (!meta || (Array.isArray(meta) && !meta.length)) return `<div class="demo-card-heading">${title}</div>`;
  const items = Array.isArray(meta) ? meta : [{text: meta, tone: tint}];
  const badges = items.filter(Boolean).map(item => typeof item === 'string' ? pill(item, tint) : pill(item.label ? `<span>${item.label}</span><strong>${item.value}</strong>` : item.text, item.tone || tint)).join('');
  return `<div class="demo-card-head"><div class="demo-card-heading">${title}</div><div class="card-meta-pills">${badges}</div></div>`;
};
const metric = (label, value, tint = '') => `<div class="mini-metric"><span>${label}</span><strong${tint ? ` style="color:${color(tint)}"` : ''}>${value}</strong></div>`;
function scatter(data, t) {
  const xPos = v => +(38 + Math.min(4, v) / 4 * 364).toFixed(1);
  const yPos = v => +(136 - Math.min(12, v) / 12 * 110).toFixed(1);
  const hGrid = [0, 4, 8, 12].map(sec => `<path d="M38 ${yPos(sec)}H402" class="plot-grid"/><text x="32" y="${yPos(sec) + 3.5}" text-anchor="end" class="plot-label">${sec}s</text>`).join('');
  const vGrid = [0, 1, 2, 3, 4].map(sec => `<path d="M${xPos(sec)} 26V136" class="plot-grid plot-grid-v"/><text x="${xPos(sec)}" y="152" text-anchor="middle" class="plot-label">${sec}s</text>`).join('');
  const ttftX = xPos(data.p95TTFT);
  const latY = yPos(data.p95Latency);
  const ttftRight = ttftX < 300;
  const plot = data.scatter.map(([x, y]) => `<circle class="scatter-dot" cx="${xPos(x)}" cy="${yPos(y)}" r="3.2" fill="var(--scatter-dot)" stroke="none"><title>TTFT ${x}s · ${t.duration} ${y}s</title></circle>`).join('');
  const refs = `<path data-scatter-ref="latency" d="M38 ${latY}H402" stroke="var(--scatter-latency)" stroke-width="1.5" stroke-dasharray="5 4"/><text x="398" y="${latY - 6}" text-anchor="end" class="scatter-ref-label rose">p95 ${data.p95Latency}s</text><path data-scatter-ref="ttft" d="M${ttftX} 24V136" stroke="var(--scatter-ttft)" stroke-width="1.5" stroke-dasharray="5 4"/><text x="${ttftRight ? ttftX + 6 : ttftX - 6}" y="35" text-anchor="${ttftRight ? 'start' : 'end'}" class="scatter-ref-label sky">p95 TTFT ${data.p95TTFT}s</text>`;
  return svg(`${hGrid}${vGrid}${refs}${plot}<text x="38" y="14" class="plot-label">${t.duration}</text><text x="220" y="170" text-anchor="middle" class="plot-label">TTFT →</text>`, t.latency, '0 0 420 176');
}
function speeds(data, t, scope = 'stage') {
  const rawMax = Math.max(1, ...data.speeds, ...(data.speedEarlier || []));
  const topTick = Math.ceil(rawMax / 10) * 10;
  const rows = demo.models.map((model, index) => {
    const recent = data.speeds[index];
    const earlier = data.speedEarlier ? data.speedEarlier[index] : recent * 0.92;
    const p1 = +(earlier / topTick * 100).toFixed(2);
    const p2 = +(recent / topTick * 100).toFixed(2);
    const left = Math.min(p1, p2), span = +(Math.abs(p2 - p1)).toFixed(2);
    const c = color(model.color);
    return `<div class="speed-row" title="${escape(model.name)} · ${t.speedEarlier} ${earlier.toFixed(1)} t/s → ${t.speedRecent} ${recent.toFixed(model.speedDecimals)} t/s"><div class="speed-model">${providerBrandIcon(model.provider, model.name, `${scope}-spd-${index}`)}<span>${model.name}</span></div><div class="speed-visual"><div class="speed-track"><i style="width:${p2}%;background:${c}"></i></div><div class="speed-dumbbell" aria-hidden="true" style="--tone:${c}"><span class="speed-bridge" style="left:${left}%;width:${span}%"></span><span class="speed-node earlier" style="left:${p1}%"></span><span class="speed-node recent" style="left:${p2}%"></span></div></div><div class="speed-readout"><strong>${recent.toFixed(model.speedDecimals)} <small>t/s</small></strong><span class="speed-shift">${earlier.toFixed(1)} → ${recent.toFixed(1)}</span></div></div>`;
  }).join('');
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
    const cli = event.client ? `<span class="client-mini" title="${escape(event.clientName || event.client)}">${clientIcon(event.client, '', `${scope}-rc-${index}`)}</span>` : '';
    const streamBadge = event.stream ? `${uiIcon('stream')} ` : '';
    return `<button type="button" class="request-row${selected === index ? ' record-selected' : ''}" data-record="${index}" aria-pressed="${selected === index}" aria-label="${escape(t.viewRecord)} ${event.time} · ${escape(model.name)}"><span class="req-time">${cli}<span>${event.time}</span></span><span class="req-model">${providerBrandIcon(model.provider, model.name, `${scope}-row-${index}`)}<span class="req-model-text"><strong>${model.name}</strong><small>${streamBadge}${event.protocol} · ${event.endpoint}</small></span></span><span class="status-pill ${event.ok ? 'ok' : 'error'}">${event.ok ? t.success : t.failed}</span><span class="req-tokens"><strong>${event.ok ? compact(event.tokens) : '—'}</strong><small>${event.latency.toFixed(2)}s</small></span></button>`;
  }).join('');
  return `<div class="request-log-list">${head}${rows}</div>`;
}
function requestInspector(event, t, number, logSection = 'response', scope = 'req') {
  const model = demo.models[event.model];
  const method = event.protocol === 'WS' ? 'GET' : 'POST';
  const clientTag = event.clientName ? ` · ${escape(event.clientName)}` : '';
  const banner = `<div class="inspector-banner"><div class="inspector-model">${providerBrandIcon(model.provider, model.name, `${scope}-insp`)}<div><strong>${model.name}</strong><span>${method} ${event.endpoint}${clientTag}</span></div></div><span class="status-pill ${event.ok ? 'ok' : 'error'}">${event.ok ? t.success : t.failed}</span></div>`;
  const stats = `<div class="inspector-grid">${metric(t.duration, event.latency.toFixed(2) + 's')}${metric('TTFT', event.ok ? event.ttft.toFixed(2) + 's' : '—')}${metric(t.streamSpeed, event.ok ? event.speed.toFixed(1) + ' t/s' : 'HTTP ' + event.code)}${metric('Tokens', number(event.tokens), event.ok ? 'blue' : '')}</div>`;
  let middle;
  if (!event.ok) {
    middle = `<div class="inspector-alert">${uiIcon('alert')}<span>HTTP ${event.code} · ${t.upstreamTimeout}</span></div>`;
  } else {
    const cachePct = Math.round(event.cached / Math.max(1, event.input) * 1000) / 10;
    const cachedWidth = +(event.cached / event.tokens * 100).toFixed(1);
    const uncachedWidth = +((event.input - event.cached) / event.tokens * 100).toFixed(1);
    const outWidth = Math.max(4, +(100 - cachedWidth - uncachedWidth).toFixed(1));
    const extras = `<span>${t.tokenCacheWrite} ${number(event.cacheWrite || 0)}</span><span>${t.tokenReasoning} ${number(event.reasoning || 0)}</span><span>$${event.cost.toFixed(4)}</span>`;
    middle = `<div class="inspector-cache"><div class="inspector-cache-top"><span>${uiIcon('cache')} ${t.cacheHit} <strong>${cachePct}%</strong></span><span>↑ ${number(event.input)} · ↓ ${number(event.output)}</span></div><div class="inspector-cache-bar" aria-hidden="true"><i class="seg-cached" style="width:${cachedWidth}%"></i><i class="seg-input" style="width:${uncachedWidth}%"></i><i class="seg-output" style="width:${outWidth}%"></i></div><div class="inspector-sub-metrics">${extras}</div></div>`;
  }
  const raw = event.rawLog;
  const activeKey = ['requestInfo', 'headers', 'response'].includes(logSection) ? logSection : 'response';
  const respLabel = t[raw?.responseKey || (event.ok ? 'logApiResponse' : 'logApiResponseError')];
  const rawBody = raw ? (activeKey === 'requestInfo' ? raw.requestInfo : activeKey === 'headers' ? raw.headers : raw.response) : '';
  const logPreview = raw ? `<div class="raw-log-box"><div class="raw-log-head"><span class="raw-log-label">${uiIcon('log')} ${t.rawLogTitle}</span><div class="raw-log-tabs" role="group" aria-label="${escape(t.rawLogTitle)}"><button type="button" data-log-section="requestInfo" aria-pressed="${activeKey === 'requestInfo'}">${t.logRequestInfo}</button><button type="button" data-log-section="headers" aria-pressed="${activeKey === 'headers'}">${t.logHeaders}</button><button type="button" data-log-section="response" aria-pressed="${activeKey === 'response'}">${respLabel}</button></div></div><pre class="raw-log-code">${escape(rawBody)}</pre></div>` : '';
  return `${banner}${stats}${middle}${logPreview}`;
}
function requestSessionsList(t, selected, scope = 'sess') {
  const rows = demo.sessions.map((s, index) => {
    const cells = s.healthBuckets.map(lvl => `<i class="lv-${lvl}"></i>`).join('');
    const extraBadge = s.extraModels ? `<span class="session-more">+${s.extraModels}</span>` : '';
    return `<button type="button" class="session-row${selected === index ? ' record-selected' : ''}" data-session="${index}" aria-pressed="${selected === index}" aria-label="${escape(s.clientName)} · ${escape(s.shortId)}"><div class="session-row-top"><div class="session-client">${clientIcon(s.client, s.clientName, `${scope}-sc-${index}`)}<div class="session-client-meta"><strong>${s.clientName}</strong><span><code>${s.shortId}</code> · ${s.timeRange}</span></div></div><div class="session-tokens"><strong>${compact(s.tokens)}</strong><small>$${s.cost.toFixed(2)}</small></div></div><div class="session-row-bottom"><span class="session-model-chip">${providerBrandIcon(s.primaryProvider, s.primaryModel, `${scope}-sm-${index}`)}<span>${s.primaryModel}</span>${extraBadge}</span><div class="session-health-cells" aria-label="${t.successRate} ${s.successRate}%">${cells}</div><span class="session-subagents" title="${escape(t.subagents)}">${uiIcon('subagent')} ${s.subagents}</span></div></button>`;
  }).join('');
  return `<div class="session-list">${rows}</div>`;
}
function requestSessionDetail(s, t, number, scope = 'sess') {
  const banner = `<div class="inspector-banner"><div class="inspector-model">${clientIcon(s.client, s.clientName, `${scope}-sd`)}<div><strong>${s.clientName} · <code>${s.shortId}</code></strong><span>${s.timeRange} · ${number(s.requests)} ${t.requests}</span></div></div><span class="status-pill ok">${s.successRate.toFixed(s.successRate === 100 ? 0 : 2)}%</span></div>`;
  const stats = `<div class="inspector-grid">${metric(t.requests, number(s.requests))}${metric(t.subagents, String(s.subagents))}${metric(t.avgTtft, s.avgTtft.toFixed(2) + 's')}${metric(t.avgLatency, s.avgLatency.toFixed(2) + 's')}</div>`;
  const shares = s.modelShares.map((m, idx) => `<div class="session-share-row">${providerBrandIcon(m.provider, m.name, `${scope}-ms-${idx}`)}<span class="session-share-name">${m.name}</span><span class="session-share-bar" aria-hidden="true"><i style="width:${m.share}%"></i></span><strong>${m.share}%</strong></div>`).join('');
  const footer = `<div class="inspector-cache"><div class="inspector-cache-top"><span>${uiIcon('cache')} ${t.cacheHit} <strong>${s.cacheRate}%</strong></span><span>${compact(s.tokens)} Tokens · $${s.cost.toFixed(2)}</span></div><div class="inspector-sub-metrics"><span>${t.tokenCacheWrite} ${compact(s.cacheWrite)}</span><span>${t.tokenReasoning} ${compact(s.reasoning)}</span><span>↓ ${compact(s.output)}</span></div></div>`;
  return `${banner}${stats}<div class="session-share-list">${shares}</div>${footer}`;
}
const planBadge = (plan, tone) => `<span class="plan-badge" data-tone="${tone}"><span class="plan-badge-flow" aria-hidden="true"></span><span class="plan-badge-corona" aria-hidden="true"></span><span class="plan-badge-label">${escape(plan)}</span></span>`;
function credential(item, t, scope = 'cred') {
  const toneFor = value => value >= 50 ? 'ok' : value >= 20 ? 'warn' : 'danger';
  const bar = (label, value, reset, tokens, cost) => {
    const tone = toneFor(value);
    return `<div class="quota-meter"><div><span>${label}</span><span class="quota-meter-right"><strong data-tone="${tone}">${value}%</strong></span></div><div class="quota-track"><i data-tone="${tone}" style="width:${value}%"></i></div><div class="quota-meter-meta"><span>${tokens.toFixed(2)}M · $${cost.toFixed(2)}</span><span>${reset}</span></div></div>`;
  };
  const stats = `<div class="cred-metrics"><div><span>${t.requests}</span><strong>${compact(item.requests)}</strong></div><div><span>${t.successRate}</span><strong class="cred-metric-ok">${item.successRate.toFixed(2)}%</strong></div><div><span>Tokens</span><strong>${compact(item.tokens)}</strong></div><div><span>${t.tokenCache}</span><strong>${item.cache.toFixed(1)}%</strong></div></div>`;
  const buckets = item.healthBuckets || Array.from({length: 30}, (_, idx) => idx === item.quietSlot ? 'quiet' : 'ok');
  const cells = buckets.map(state => `<i class="${state}"></i>`).join('');
  const health = `<div class="cred-health-strip" aria-label="5h ${item.health.toFixed(1)}%"><span class="cred-health-window">5h</span><div class="cred-health-cells" aria-hidden="true">${cells}</div><strong>${item.health.toFixed(1)}%</strong></div>`;
  const meters = item.groups
    ? item.groups.map(group => bar(t[group.label], group.remaining, group.reset, group.tokens, group.cost)).join('')
    : bar(t.window5h, item.remaining, item.reset5h, item.window5hTokens, item.window5hCost) + bar(t.windowWeekly, item.weekly, item.resetWeek, item.windowWeekTokens, item.windowWeekCost);
  const daysPct = Math.max(8, Math.min(100, Math.round(item.subscriptionDaysLeft / item.subscriptionCycleDays * 100)));
  const subLabel = t.daysLeft.replace('{n}', item.subscriptionDaysLeft);
  const footer = `<div class="cred-footer"><span class="sub-countdown">${uiIcon('clock')}<span>${subLabel}</span><span class="sub-progress" aria-hidden="true"><i style="width:${daysPct}%"></i></span></span><span class="cred-actions" aria-hidden="true"><span>${uiIcon('edit')}</span><span>${uiIcon('reset')}</span><span>${uiIcon('refresh')}</span></span></div>`;
  return `<div class="credential-title"><div class="credential-brand">${providerBrandIcon(item.provider, item.name, `${scope}-${item.provider}`)}<div class="credential-identity"><strong class="credential-name">${item.name}</strong><div class="credential-badges">${planBadge(item.plan, item.planTone)}<span class="cred-priority">${item.priority}</span></div></div></div><div class="credential-state"><span class="cred-toggle" aria-hidden="true"><i></i></span></div></div>${stats}${health}<div class="cred-quota-grid">${meters}</div>${footer}`;
}
// 与 Keeper 配额历史一致：每 1% 配额的 Token 柱、费用虚线、剩余比例折线。
export function quotaEfficiencyPoints(data) {
  // 观测点与按时间汇总的采样分开：只有明确缺失的观测区间才均摊成青色柱。
  const observations = data.quotaObservations;
  const consumed = observations[0]-observations.at(-1);
  const weights = observations.slice(1).map((remaining,index) => {
    const change = observations[index]-remaining;
    const progress = (observations[0]-(observations[index]+remaining)/2)/consumed;
    const bucket = Math.min(data.quotaTokens.length-1,Math.floor(progress*data.quotaTokens.length));
    return data.quotaTokens[bucket]*change;
  });
  const totalTokens = Math.round(sum(data.quotaTokens)*1e6);
  const totalWeight = sum(weights);
  const tokens = weights.map(value => Math.floor(value/totalWeight*totalTokens));
  tokens[tokens.length-1] += totalTokens-sum(tokens);
  const totalReqs = data.quotaRequests ? sum(data.quotaRequests) : 0;
  const reqWeights = data.quotaRequests ? observations.slice(1).map((remaining,index) => {
    const change = observations[index]-remaining;
    const progress = (observations[0]-(observations[index]+remaining)/2)/consumed;
    const bucket = Math.min(data.quotaRequests.length-1,Math.floor(progress*data.quotaRequests.length));
    return data.quotaRequests[bucket]*change;
  }) : weights;
  const totalReqWeight = totalReqs ? sum(reqWeights) : 0;
  const reqs = totalReqs ? reqWeights.map(value => Math.floor(value/totalReqWeight*totalReqs)) : weights.map(() => 0);
  if (totalReqs) reqs[reqs.length-1] += totalReqs-sum(reqs);
  const costWeights = weights.map((value,index) => value*(1+.18*Math.sin(index*.45+1)));
  const costTotal = Math.round(data.quotaCost*100);
  const totalCostWeight = sum(costWeights);
  const exactCents = costWeights.map(value => value/totalCostWeight*costTotal);
  const cents = exactCents.map(Math.floor);
  const fractions = exactCents.map((value,index) => ({index,fraction:value-cents[index]})).sort((a,b) => b.fraction-a.fraction);
  for (let remainder = costTotal-sum(cents), index = 0; index < remainder; index++) cents[fractions[index].index]++;
  return weights.flatMap((_,index) => {
    const change = observations[index]-observations[index+1];
    return Array.from({length:change},(_,offset) => ({tokens:tokens[index]/change,cost:cents[index]/100/change,requests:reqs[index]/change,remaining:observations[index]-offset-1,direct:change===1}));
  });
}
function quotaCombo(data, t, scope = 'qh', points = quotaEfficiencyPoints(data)) {
  const safeId = String(scope).replace(/[^a-zA-Z0-9_-]/g, '-');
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
  const defs = `<defs><linearGradient id="qd-${safeId}" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#93c5fd"/><stop offset="100%" stop-color="#3b82f6"/></linearGradient><linearGradient id="qa-${safeId}" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#5eead4"/><stop offset="100%" stop-color="#0d9488"/></linearGradient><linearGradient id="qr-${safeId}" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="rgba(100,116,139,.14)"/><stop offset="100%" stop-color="rgba(148,163,184,0)"/></linearGradient></defs>`;
  const bars = displayedPoints.map((point,index) => {
    const height = point.tokens/tokenMax*88;
    const fill = point.direct ? `url(#qd-${safeId})` : `url(#qa-${safeId})`;
    const reqInfo = point.requests ? ` · ${Math.round(point.requests)} ${t.requests}` : '';
    return `<rect data-quota-series="tokens" data-observation="${point.direct ? 'direct' : 'averaged'}" x="${x(index)-barWidth/2}" y="${130-height}" width="${barWidth}" height="${height}" rx="2" fill="${fill}"><title>${point.direct ? t.quotaDirect : t.quotaAveraged} · ${compact(point.tokens)} Token/1%${reqInfo} · $${point.cost.toFixed(2)}/1% · ${point.remaining}%</title></rect>`;
  }).join('');
  const costs = smoothCurve(displayedPoints.map((point,index) => [x(index),130-point.cost/costMax*88]));
  const startRemaining = data.quotaObservations[0], endRemaining = data.quotaObservations.at(-1);
  const remaining = `M38 ${(130-startRemaining/100*110).toFixed(2)} ` + displayedPoints.map((point,index) => `L${x(index).toFixed(2)} ${(130-point.remaining/100*110).toFixed(2)}`).join(' ') + ` L382 ${(130-endRemaining/100*110).toFixed(2)}`;
  const remainingArea = `${remaining} L382 130 L38 130 Z`;
  const chart = svg(`${defs}<path data-quota-series="remaining-area" d="${remainingArea}" fill="url(#qr-${safeId})"/>${bars}<path data-quota-series="cost" d="${costs}" fill="none" stroke="var(--quota-cost-stroke,#d97706)" stroke-width="2" stroke-dasharray="5 4" vector-effect="non-scaling-stroke"/><path data-quota-series="remaining" data-start="${startRemaining}" data-end="${endRemaining}" d="${remaining}" fill="none" stroke="var(--quota-rem-stroke,rgba(100,116,139,.72))" stroke-width="1.6" vector-effect="non-scaling-stroke"/>`,t.quotaTrend,'38 20 344 110').replace('<svg ','<svg preserveAspectRatio="none" ');
  return `<div class="quota-combo"><div class="quota-combo-body">${chart}<div class="quota-remaining-labels"><span style="top:${100-startRemaining}%">${startRemaining}%</span><span style="top:${100-endRemaining}%">${endRemaining}%</span></div></div></div>`;
}
function quotaLegend(t) {
  return `<div class="quota-combo-legend"><span><i class="quota-direct"></i>${t.quotaDirect}</span><span><i class="quota-averaged"></i>${t.quotaAveraged}</span><span><i class="quota-cost-line"></i>USD/1%</span><span><i class="quota-remaining-line"></i>${t.remaining}</span></div>`;
}
const RANKING_BOARDS = [
  { key: 'usage', labelKey: 'rankingBoardUsage', accent: '#8b5cf6' },
  { key: 'cost', labelKey: 'rankingBoardCost', accent: '#f43f5e' },
  { key: 'cache', labelKey: 'rankingBoardCache', accent: '#0ea5e9' },
  { key: 'success', labelKey: 'rankingBoardSuccess', accent: '#10b981' },
  { key: 'ttft', labelKey: 'rankingBoardTtft', accent: '#f59e0b' }
];
const RANKING_METRICS = [
  { key: 'usage', labelKey: 'rankingMetricUsage', fmt: v => `${v.toFixed(1)}B` },
  { key: 'cost', labelKey: 'rankingMetricCost', fmt: v => `$${Math.round(v / 1000)}K` },
  { key: 'cache', labelKey: 'rankingMetricCache', fmt: v => `${v.toFixed(1)}%` },
  { key: 'requests', labelKey: 'rankingMetricReqs', fmt: v => `${v.toFixed(1)}M` },
  { key: 'okRate', labelKey: 'rankingMetricOk', fmt: v => `${v.toFixed(2)}%` },
  { key: 'ttftMs', labelKey: 'rankingMetricTtft', fmt: v => `${v}ms` },
  { key: 'latencyS', labelKey: 'rankingMetricLatency', fmt: v => `${v.toFixed(2)}s` }
];
function sparklineSvg(values, stroke, w = 52, h = 16) {
  const min = Math.min(...values), max = Math.max(...values), span = Math.max(1e-6, max - min);
  const pts = values.map((v, i) => `${(i / Math.max(1, values.length - 1) * (w - 2) + 1).toFixed(1)},${(h - 2 - (v - min) / span * (h - 4)).toFixed(1)}`).join(' ');
  return `<svg class="spark-svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" aria-hidden="true"><polyline points="${pts}" fill="none" stroke="${stroke}" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
}
function ttftRuler(entry, t, compactMode = false) {
  const zones = ['fast', 'moderate', 'slow'];
  const segs = zones.map(z => `<i class="ttft-seg ${z}${entry.zone === z ? ' active' : ''}"></i>`).join('');
  const delta = entry.deltaMs === 0 ? `<span class="ttft-delta fastest">${t.rankingFastest}</span>` : `<span class="ttft-delta">+${entry.deltaMs}ms</span>`;
  return `<div class="ttft-ruler${compactMode ? ' compact' : ''}" data-zone="${entry.zone}"><div class="ttft-track" aria-hidden="true">${segs}<span class="ttft-pin" style="left:${entry.posPct}%"></span></div>${delta}</div>`;
}
function rankingBoardCard(t, activeBoard = 'usage') {
  const boardKey = RANKING_BOARDS.some(b => b.key === activeBoard) ? activeBoard : 'usage';
  const board = demo.ranking.boards[boardKey];
  const isTtft = boardKey === 'ttft';
  const isSuccess = boardKey === 'success';
  const kpis = RANKING_BOARDS.map(b => {
    const bd = demo.ranking.boards[b.key];
    return `<button type="button" class="rank-kpi" data-ranking-board="${b.key}" aria-pressed="${boardKey === b.key}" style="--accent:${b.accent}"><span class="rank-kpi-label">${t[b.labelKey]}</span><strong>${bd.total30d}</strong>${sparklineSvg(bd.sparkline, b.accent, 46, 13)}</button>`;
  }).join('');
  const orderedPodium = [board.podium[1], board.podium[0], board.podium[2]];
  const podiumHtml = orderedPodium.map(entry => {
    const marks = entry.clients.map(c => rankingClientMark(c)).join('');
    const val = isSuccess ? `${entry.display} <small>${t.rankingPts}</small>` : entry.display;
    const visual = isTtft
      ? ttftRuler(entry, t, false)
      : `<div class="podium-gauge" aria-hidden="true"><i style="width:${entry.pct}%"></i></div>`;
    return `<div class="podium-card" data-rank="${entry.rank}"><div class="podium-top"><span class="podium-crest">#${entry.rank}</span><span class="podium-clients">${marks}</span></div><div class="podium-user"><span class="rank-avatar" style="--hue:${entry.hue}">${entry.initials}</span><span class="podium-handle">${escape(entry.handle)}</span></div><strong class="podium-value">${val}</strong>${visual}</div>`;
  }).join('');
  const rowsHtml = board.rows.map(entry => {
    const marks = entry.clients.map(c => rankingClientMark(c)).join('');
    const val = isSuccess ? `${entry.display} ${t.rankingPts}` : entry.display;
    const selfBadge = entry.isSelf ? `<span class="my-rank-badge"><i aria-hidden="true"></i>${t.rankingMyRank}</span>` : '';
    const bar = isTtft
      ? ttftRuler(entry, t, true)
      : `<div class="rank-row-bar" aria-hidden="true"><i style="width:${entry.pct}%"></i></div>`;
    return `<div class="rank-row${entry.isSelf ? ' is-self' : ''}"><span class="rank-pos">#${entry.rank}</span><span class="rank-avatar sm" style="--hue:${entry.hue}">${entry.initials}</span><span class="rank-handle">${escape(entry.handle)}${marks}${selfBadge}</span>${bar}<strong class="rank-val">${val}</strong></div>`;
  }).join('');
  return header(t.rankingOverview, [{label: t.rankingToday, value: board.today, tone: 'blue'}]) + `<div class="rank-kpi-strip" role="group" aria-label="${escape(t.rankingOverview)}">${kpis}</div><div class="podium-stage">${podiumHtml}</div><div class="rank-rows">${rowsHtml}</div>`;
}
function rankingInsightsCard(t, granularity = 'daily', selectedModel = -1, activeMetric = 'usage', scope = 'rank') {
  const safeId = String(scope).replace(/[^a-zA-Z0-9_-]/g, '-');
  const gran = granularity === 'weekly' ? 'weekly' : 'daily';
  const buckets = demo.ranking.insights[gran];
  const models = demo.ranking.insights.models;
  const switcher = `<div class="mini-switcher" role="group" aria-label="${escape(t.rankingInsights)}"><button type="button" data-ranking-granularity="daily" aria-pressed="${gran === 'daily'}">${t.rankingDaily}</button><button type="button" data-ranking-granularity="weekly" aria-pressed="${gran === 'weekly'}">${t.rankingWeekly}</button></div>`;
  const totals = buckets.map(b => sum(b));
  const peak = Math.max(1, ...totals);
  const w = 360, h = 92, gap = gran === 'weekly' ? 1.4 : 2.2;
  const step = w / buckets.length;
  const barW = Math.max(2, step - gap);
  const hatch = `<defs><pattern id="rh-${safeId}" width="5" height="5" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><line x1="0" y1="0" x2="0" y2="5" stroke="rgba(255,255,255,.72)" stroke-width="1.6"/></pattern></defs>`;
  const bars = buckets.map((bucket, idx) => {
    const isLast = idx === buckets.length - 1;
    let base = h - 4;
    const x = +(idx * step + gap / 2).toFixed(2);
    const totalB = totals[idx].toFixed(1);
    const segs = bucket.map((val, m) => {
      const segH = Math.max(1, val / peak * (h - 10));
      base -= segH;
      const op = selectedModel < 0 || selectedModel === m ? 0.92 : 0.16;
      return `<rect x="${x}" y="${base.toFixed(2)}" width="${barW.toFixed(2)}" height="${segH.toFixed(2)}" rx="1" fill="${models[m].color}" opacity="${op}"><title>${models[m].name} · ${val.toFixed(1)}B (${totalB}B)</title></rect>`;
    }).join('');
    const totalH = totals[idx] / peak * (h - 10);
    const liveOverlay = isLast ? `<rect data-live-bar="true" x="${x}" y="${(h - 4 - totalH).toFixed(2)}" width="${barW.toFixed(2)}" height="${totalH.toFixed(2)}" rx="1" fill="url(#rh-${safeId})" pointer-events="none"/>` : '';
    return segs + liveOverlay;
  }).join('');
  const liveText = gran === 'weekly' ? t.rankingLiveWeek : t.rankingLiveToday;
  const chart = `<div class="insights-chart-wrap">${svg(hatch + bars, t.rankingInsights, `0 0 ${w} ${h}`).replace('<svg ', '<svg preserveAspectRatio="none" ')}<div class="insights-axis"><span>${gran === 'weekly' ? 'W01' : 'D01'}</span><span class="insights-live-label"><i aria-hidden="true"></i>${liveText}</span></div></div>`;
  let body;
  if (selectedModel >= 0 && selectedModel < models.length) {
    const m = models[selectedModel];
    const mKey = RANKING_METRICS.some(item => item.key === activeMetric) ? activeMetric : 'usage';
    const currentDef = RANKING_METRICS.find(item => item.key === mKey);
    const pills = RANKING_METRICS.map(item => `<button type="button" data-ranking-metric="${item.key}" aria-pressed="${mKey === item.key}">${t[item.labelKey]}</button>`).join('');
    const mix = m.tokenMix;
    const segments = [
      { key: 'tokenCacheRead', val: mix.cacheRead, color: '#11b48d' },
      { key: 'tokenUncached', val: mix.input, color: '#397cf5' },
      { key: 'tokenCacheWrite', val: mix.cacheWrite, color: '#f2a023' },
      { key: 'tokenOutput', val: mix.output, color: '#9265ed' },
      { key: 'tokenReasoning', val: mix.reasoning, color: '#f35a7c' }
    ];
    const mixBar = segments.map(s => `<i style="width:${s.val}%;background:${s.color}" title="${escape(t[s.key])} · ${s.val}%"></i>`).join('');
    const mixLegend = segments.map(s => `<span><i style="background:${s.color}"></i>${t[s.key]} <strong>${s.val}%</strong></span>`).join('');
    body = `<div class="model-detail-panel"><div class="model-detail-head"><button type="button" class="rank-back-btn" data-ranking-model="-1">${uiIcon('back')}<span>${t.rankingBack}</span></button><div class="model-detail-title">${providerBrandIcon(m.provider, m.name, `${scope}-md-${selectedModel}`)}<strong>${m.name}</strong><span class="meta-pill" data-tone="blue">${m.share.toFixed(1)}%</span></div></div><div class="metric-pill-bar" role="group" aria-label="${escape(m.name)}">${pills}</div><div class="model-detail-hero"><div><span>${t[currentDef.labelKey]}</span><strong>${currentDef.fmt(m.metrics[mKey])}</strong></div><span class="delta-pill">${m.deltas[mKey]} <small>${t.rankingDelta30d}</small></span></div><div class="token-mix-block"><div class="token-mix-head"><span>${t.rankingTokenMix}</span><strong>100%</strong></div><div class="token-mix-bar" aria-label="${escape(t.rankingTokenMix)}">${mixBar}</div><div class="token-mix-legend">${mixLegend}</div></div></div>`;
  } else {
    const rows = models.map((m, idx) => `<button type="button" class="insight-model-row" data-ranking-model="${idx}">${providerBrandIcon(m.provider, m.name, `${scope}-im-${idx}`)}<span class="insight-model-name">${m.name}</span>${sparklineSvg(m.sparkline, m.color, 44, 14)}<span class="insight-model-share">${m.share.toFixed(1)}%</span><strong>${m.metrics.usage.toFixed(1)}B</strong></button>`).join('');
    body = `<div class="insight-model-list">${rows}</div>`;
  }
  return `<div class="demo-card-head"><div class="demo-card-heading">${t.rankingInsights}</div>${switcher}</div>${chart}${body}`;
}
// Keeper UsageComparisonCharts 的原始堆叠面积配色；图形与图例共用同一组系列。
const tokenColors = ['#cfe3fc','#387ff5','#234f91'];
const tokenStrokes = ['#3b82f6','#2563eb','#173768'];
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
  const rawPeak = Math.max(0,...data.requests.map((_,index) => sum(visible.map(values => values[index]))));
  const peak = rawPeak > 0 ? rawPeak : Math.max(1,...data.requests.map((_,index) => sum(series.map(values => values[index]))));
  const scale = 10**Math.floor(Math.log10(peak));
  const step = scale / 5;
  const ceiling = Math.ceil(peak*1.08/step)*step;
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
  const labels = (period === 'week' ? [[0, t.axisWeekStart], [1, t.axisWeekEnd]] : [[0, '00:00'], [0.25, '06:00'], [0.5, '12:00'], [0.75, '18:00'], [1, '24:00']]).map(([pos, text]) => `<span style="left:${pos * 100}%">${text}</span>`).join('');
  const legend = demo.models.map((model,index) => `<button type="button" data-token-series="${index}" aria-pressed="${!hidden.includes(index)}" aria-label="${escape(model.name)} · ${compact(data.tokens[index])} Tokens · ${(data.tokens[index]/total*100).toFixed(1)}%"><span class="token-series-name"><i style="background:${tokenColors[index]};box-shadow:inset 0 0 0 1.25px ${tokenStrokes[index]}"></i>${escape(model.name)}</span><span class="token-series-value">${compact(data.tokens[index])}<small>${(data.tokens[index]/total*100).toFixed(1)}%</small></span></button>`).join('');
  return `<div class="token-trend-heading">${header(t.tokenTrends)}<div class="token-total"><strong data-metric="tokens">${compact(visibleTotal)}</strong><span>Tokens</span></div></div><div class="token-chart" role="img" aria-label="${escape(t.tokenTrends)}"><div class="token-y-axis">${[1,.75,.5,.25,0].map(value => `<span style="top:${(1-value)*100}%">${compactAxis(ceiling*value)}</span>`).join('')}</div><svg viewBox="0 0 800 240" preserveAspectRatio="none" aria-hidden="true">${gridLines}${areas}</svg><div class="token-x-axis">${labels}</div></div><div class="token-series-wrap"><div class="token-series-list">${legend}</div></div>`;
}
function tokenActivity(data,t) {
  const total = sum(data.tokens);
  const weights = Array.from({length:364},(_,index) => index%13 === 0 || index%19 === 0 ? 0 : data.requests[Math.floor(index*data.requests.length/364)]*(.4+(Math.sin(index*1.7)+1)/2));
  const weight = sum(weights);
  const values = weights.map(value => Math.floor(value/weight*total));
  values[values.length-1] += total-sum(values);
  const positive = values.filter(value => value > 0).sort((a,b) => a-b);
  const low = positive[Math.ceil(positive.length*.05)-1], high = positive[Math.ceil(positive.length*.95)-1];
  const colors = ['var(--heat-0,#ebedf2)','var(--heat-1,#dbeafe)','#93c5fd','#60a5fa','#3b82f6','#1d4ed8'];
  const cells = values.map((value,index) => {
    const level = value === 0 ? 0 : Math.min(5,Math.max(1,1+Math.floor((Math.log1p(Math.min(high,Math.max(low,value)))-Math.log1p(low))/(Math.log1p(high)-Math.log1p(low))*5)));
    return `<rect x="${Math.floor(index/7)*12}" y="${index%7*12}" width="9" height="9" rx="1.8" fill="${colors[level]}"><title>${index+1} · ${compact(value)} Tokens</title></rect>`;
  }).join('');
  const input = Math.round(total*.72);
  return `<div class="token-activity-heading">${header(t.tokenActivity)}<div class="token-activity-summary"><span class="token-activity-label">${t.activityTotal}</span><strong class="token-activity-value">${compact(total)}</strong><span class="token-activity-details"><span>${t.tokenInput} ${compact(input)}</span><span>${t.tokenOutput} ${compact(total-input)}</span></span></div></div><svg class="token-activity-heatmap" viewBox="0 0 621 81" role="img" aria-label="${escape(t.tokenActivity)} · ${compact(total)} Tokens">${cells}</svg><div class="token-activity-legend"><span>${t.tokenLess}</span>${colors.map(color => `<i style="background:${color}"></i>`).join('')}<span>${t.tokenMore}</span></div>`;
}
export function renderPreview(view = 'overview', period = 'day', language = 'en', selection = {}) {
  const data = demo[period] || demo.day;
  const t = previewCopy[language] || previewCopy.en;
  const selectedModel = selection.model ?? -1;
  const selectedRecord = Math.min(Math.max(selection.record ?? 0,0),data.events.length-1);
  const number = value => formatNumber(language, value);
  let main, accent;
  switch (view) {
    case 'realtime':
      main = realtimeHeader(t.latency, [{label:'TTFT',value:data.p95TTFT+'s',dot:'var(--scatter-ttft)'},{label:'p95',value:data.p95Latency+'s',sub:`· ${data.scatter.length}`,dot:'var(--scatter-latency)'}]) + `<div class="demo-plot scatter-plot">${scatter(data,t)}</div>`;
      accent = `<div class="demo-card-head"><div class="demo-card-heading">${t.speed}</div><div class="speed-legend" aria-hidden="true"><span><i></i>${t.speedEarlier}</span><span><i class="recent"></i>${t.speedRecent}</span></div></div>` + speeds(data,t,selection.scope || 'stage');
      break;
    case 'analysis': {
      const activeLabel = selectedModel >= 0 ? demo.models[selectedModel].name : compact(sum(data.tokens)) + ' Tokens';
      main = header(t.distribution, activeLabel, 'purple') + donut(data, t, selectedModel, selection.scope || 'stage');
      accent = header(t.tokenTrend, [{label:t.totalCost,value:'$'+sum(data.costs).toFixed(2),tone:'teal'}]) + `<div class="demo-plot compact-plot">${stackedBars(data,t,selectedModel)}</div>` + `<div class="plot-axis"><span>00:00</span><span>06:00</span><span>12:00</span><span>18:00</span><span>24:00</span></div>`;
      break;
    }
    case 'ranking': {
      const sc = selection.scope || 'stage';
      main = rankingBoardCard(t, selection.rankingBoard || 'usage');
      accent = rankingInsightsCard(t, selection.rankingGranularity || 'daily', selection.rankingModel ?? -1, selection.rankingMetric || 'usage', sc);
      break;
    }
    case 'request-events': {
      const sc = selection.scope || 'stage';
      const reqMode = selection.reqMode === 'sessions' ? 'sessions' : 'details';
      const switcher = `<div class="mini-switcher" role="group" aria-label="${escape(t.requestLog)}"><button type="button" data-req-mode="details" aria-pressed="${reqMode === 'details'}">${t.reqViewDetails}</button><button type="button" data-req-mode="sessions" aria-pressed="${reqMode === 'sessions'}">${t.reqViewSessions}</button></div>`;
      if (reqMode === 'sessions') {
        const selectedSession = Math.min(Math.max(selection.session ?? 0, 0), demo.sessions.length - 1);
        const sess = demo.sessions[selectedSession];
        main = `<div class="demo-card-head"><div class="demo-card-heading">${t.sessionsTitle}</div>${switcher}</div>` + requestSessionsList(t, selectedSession, sc);
        accent = header(t.sessionsTitle, [{text: `${demo.sessions.length} ${t.sessionsCount}`, tone: 'blue'}]) + requestSessionDetail(sess, t, number, sc);
      } else {
        const event = data.events[selectedRecord];
        main = `<div class="demo-card-head"><div class="demo-card-heading">${t.requestLog}</div>${switcher}</div>` + requestTable(data, t, selectedRecord, sc);
        accent = header(t.requestDetail, [{text: `${event.protocol} · HTTP ${event.code}`, tone: event.ok ? 'teal' : 'orange'}]) + requestInspector(event, t, number, selection.logSection || 'response', sc);
      }
      break;
    }
    case 'credentials': {
      const sc = selection.scope || 'stage';
      return {main:credential(demo.credentials[0],t,sc),accent:credential(demo.credentials[1],t,sc),third:credential(demo.credentials[2],t,sc)};
    }
    case 'quota-history': {
      const win = selection.quotaWindow === 'weekly' ? 'weekly' : 'fiveHour';
      const qData = period === 'day' && demo.quotaHistory?.[win] ? demo.quotaHistory[win] : data;
      const sc = `${selection.scope || 'stage'}-${win}`;
      const startRem = qData.quotaObservations[0];
      const endRem = qData.quotaObservations.at(-1);
      const consumed = startRem - endRem;
      const totalQuotaTokens = sum(qData.quotaTokens);
      const totalQuotaReqs = qData.quotaRequests ? sum(qData.quotaRequests) : 0;
      const pts = quotaEfficiencyPoints(qData);
      const medianTokens = compact(Math.round(median(pts.map(p => p.tokens))));
      const medianCost = median(pts.map(p => p.cost)).toFixed(2);
      const medianReqs = Math.round(median(pts.map(p => p.requests)));
      const fullTokens = (totalQuotaTokens / consumed * 100).toFixed(2) + 'M';
      const fullCost = (qData.quotaCost / consumed * 100).toFixed(2);
      const fullReqs = Math.round(totalQuotaReqs / consumed * 100);
      const switcher = `<div class="mini-switcher" role="group" aria-label="${escape(t.quotaTrend)}"><button type="button" data-quota-window="fiveHour" aria-pressed="${win === 'fiveHour'}">${t.window5h}</button><button type="button" data-quota-window="weekly" aria-pressed="${win === 'weekly'}">${t.windowWeekly}</button></div>`;
      main = `<div class="demo-card-head"><div class="demo-card-heading">${t.quotaTrend}</div>${switcher}</div><div class="quota-chart-value"><div><strong>${endRem}<small>%</small></strong><span>${t.remaining}</span></div><span class="meta-pill" data-tone="blue">${medianTokens} · $${medianCost} / 1%</span></div><div class="demo-plot quota-plot">${quotaCombo(qData,t,sc,pts)}</div>` + quotaLegend(t);
      accent = header(t.cycleSummary, [{text: t.cycleInProgress, tone: 'blue'}, {text: `${consumed}% / 100%`}]) + `<div class="mini-metrics">${metric(t.tokensUsed,totalQuotaTokens.toFixed(2)+'M','blue')}${metric(t.totalCost,'$'+qData.quotaCost.toFixed(2))}${metric(t.quotaUsed,consumed+'%')}</div><div class="cycle-efficiency-grid"><div class="cycle-efficiency-box"><span>${t.medianPerPoint}</span><strong>${medianTokens} · $${medianCost}</strong><small>${number(medianReqs)} ${t.requests}</small></div><div class="cycle-efficiency-box estimate"><span>${t.fullQuotaEst}</span><strong>${fullTokens} · $${fullCost}</strong><small>${number(fullReqs)} ${t.requests}</small></div></div>`;
      break;
    }
    default: {
      return {main:renderOverview(period,language,selection.hiddenTokens || []),accent:tokenActivity(data,t)};
    }
  }
  return {main, accent};
}
const RIBBON_PALETTE = [
  { base: '#3b82f6', light: '#60a5fa', ink: '#235ee7' },
  { base: '#0d9488', light: '#2dd4bf', ink: '#0f766e' },
  { base: '#8b5cf6', light: '#a78bfa', ink: '#7c3aed' },
  { base: '#f59e0b', light: '#fbbf24', ink: '#a84d08' }
];
const COMP_GRADIENTS = {
  cacheRead: ['#5eead4', '#0d9488'],
  input: ['#93c5fd', '#3b82f6'],
  cacheWrite: ['#fcd34d', '#f59e0b'],
  output: ['#a5b4fc', '#6366f1']
};
function tokenShareRibbons(t, scope = 'ed-ts') {
  const safeId = String(scope).replace(/[^a-zA-Z0-9_-]/g, '-');
  const ts = demo.editorial.tokenShare;
  const flows = ts.flows;
  const w = 200, h = 220, leftX = 2, leftW = 7, startX = leftX + leftW, rightW = 3, endX = w - rightW;
  const rowH = h / flows.length;
  const sourceHeight = Math.max(0, Math.min((h - 32) * 0.7, ...flows.map(f => f.share > 0 ? rowH * 0.78 * 100 / f.share : Infinity)));
  const sourceY = (h - sourceHeight) / 2;
  const labelBottomPct = +((1 - sourceY / h) * 100).toFixed(2);
  const curveA = +(w * 0.43).toFixed(1), curveB = +(w * 0.57).toFixed(1);
  const defs = flows.map((_, i) => {
    const pal = RIBBON_PALETTE[i % RIBBON_PALETTE.length];
    return `<linearGradient id="rib-${safeId}-${i}" gradientUnits="userSpaceOnUse" x1="${startX}" y1="0" x2="${endX}" y2="0"><stop offset="0%" stop-color="${pal.base}" style="stop-opacity:var(--rib-stop-a,.38)"/><stop offset="100%" stop-color="${pal.light}" style="stop-opacity:var(--rib-stop-b,.22)"/></linearGradient>`;
  }).join('');
  let cumShare = 0;
  const paths = flows.map((flow, i) => {
    const pal = RIBBON_PALETTE[i % RIBBON_PALETTE.length];
    const thickness = sourceHeight * flow.share / 100;
    const ly0 = sourceY + sourceHeight * cumShare / 100;
    cumShare += flow.share;
    const ly1 = ly0 + thickness;
    const ry0 = rowH * i + (rowH - thickness) / 2;
    const ry1 = ry0 + thickness;
    const d = `M${startX} ${ly0.toFixed(1)} C${curveA} ${ly0.toFixed(1)} ${curveB} ${ry0.toFixed(1)} ${endX} ${ry0.toFixed(1)} L${endX} ${ry1.toFixed(1)} C${curveB} ${ry1.toFixed(1)} ${curveA} ${ly1.toFixed(1)} ${startX} ${ly1.toFixed(1)} Z`;
    const tip = `${escape(flow.name)} · ${flow.share.toFixed(1)}% · ${compact(flow.tokens)} Tokens · ${t.editorialCacheRate} ${flow.cacheRate.toFixed(1)}% · $${flow.cost.toFixed(2)}`;
    return `<g data-ribbon-flow="${i}"><path d="${d}" fill="url(#rib-${safeId}-${i})"><title>${tip}</title></path><rect x="${leftX}" y="${ly0.toFixed(1)}" width="${leftW}" height="${thickness.toFixed(1)}" fill="${pal.base}"/><rect x="${endX}" y="${ry0.toFixed(1)}" width="${rightW}" height="${thickness.toFixed(1)}" fill="${pal.base}"/></g>`;
  }).join('');
  const rows = flows.map((flow, i) => {
    const pal = RIBBON_PALETTE[i % RIBBON_PALETTE.length];
    return `<div class="ribbon-row" style="--rib-ink:${pal.ink};--rib-dark:${pal.light};--rib-dot:${pal.base}"><div class="ribbon-topline">${providerBrandIcon(flow.provider, flow.name, `${scope}-rf-${i}`)}<span class="ribbon-name">${flow.name}</span><strong class="ribbon-share">${flow.share.toFixed(1)}%</strong></div><div class="ribbon-subline"><span>${compact(flow.tokens)}</span><span class="ribbon-cache">${t.editorialCacheRate}<strong>${flow.cacheRate.toFixed(1)}%</strong></span><span>$${flow.cost.toFixed(2)}</span></div></div>`;
  }).join('');
  return header(t.editorialTokenShare, [{text: t.editorialWindow30m, tone: 'blue'}, {text: `${compact(ts.totalTokens)} · $${ts.totalCost.toFixed(2)}`}]) + `<div class="ribbon-stage"><div class="ribbon-canvas-wrap"><span class="ribbon-total" style="bottom:calc(${labelBottomPct}% + 6px)" aria-hidden="true">100%</span>${svg(`<defs>${defs}</defs>${paths}`, t.editorialTokenShare, `0 0 ${w} ${h}`).replace('<svg ', '<svg class="ribbon-svg" preserveAspectRatio="none" ')}</div><div class="ribbon-rows">${rows}</div></div>`;
}
function tokenCompositionRing(t, number, scope = 'ed-comp') {
  const safeId = String(scope).replace(/[^a-zA-Z0-9_-]/g, '-');
  const comp = demo.editorial.tokenComposition;
  const defs = comp.segments.map((seg, i) => {
    const [light, base] = COMP_GRADIENTS[seg.tone];
    return `<linearGradient id="cg-${safeId}-${i}" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="${light}"/><stop offset="100%" stop-color="${base}"/></linearGradient>`;
  }).join('');
  let offset = 0;
  const arcs = comp.segments.map((seg, i) => {
    const len = Math.max(1.2, seg.share - 1.4);
    const html = `<circle data-comp-seg="${seg.tone}" cx="70" cy="70" r="49" fill="none" stroke="url(#cg-${safeId}-${i})" stroke-width="15" stroke-linecap="round" pathLength="100" stroke-dasharray="${len.toFixed(2)} ${(100 - len).toFixed(2)}" stroke-dashoffset="${(-offset - 0.7).toFixed(2)}" transform="rotate(-90 70 70)"><title>${escape(t[seg.key])} · ${seg.share.toFixed(1)}% · ${compact(seg.tokens)} Tokens</title></circle>`;
    offset += seg.share;
    return html;
  }).join('');
  const ring = svg(`<defs>${defs}</defs><circle cx="70" cy="70" r="49" fill="none" stroke="var(--soft)" stroke-width="15"/>${arcs}<text x="70" y="68" text-anchor="middle" class="comp-center-val">${comp.cacheShare.toFixed(1)}%</text><text x="70" y="83" text-anchor="middle" class="plot-label">${t.editorialCacheShare}</text>`, t.editorialComposition, '0 0 140 140');
  const rows = comp.segments.map(seg => {
    const [light, base] = COMP_GRADIENTS[seg.tone];
    return `<div class="comp-row"><div class="comp-row-top"><span><i style="background:${base}"></i>${t[seg.key]}</span><strong>${seg.share.toFixed(1)}% <small>${compact(seg.tokens)}</small></strong></div><div class="comp-track" aria-hidden="true"><i style="width:${Math.max(3, seg.share)}%;background:linear-gradient(90deg,${base},${light})"></i></div></div>`;
  }).join('');
  return header(t.editorialComposition, [{text: `${number(comp.tokenRequests)} ${t.requests}`, tone: 'teal'}]) + `<div class="comp-layout">${ring}<div class="comp-list">${rows}</div></div>`;
}
function subscriptionRoiCard(t, scope = 'ed-roi') {
  const roi = demo.editorial.subscriptionRoi;
  const s = roi.summary;
  const summary = `<dl class="roi-summary"><div><dt>${t.editorialMonthlySpend}</dt><dd>$${s.monthlySpend.toFixed(2)}</dd></div><div><dt>${t.editorialFullValue}</dt><dd class="roi-full">$${s.fullQuotaValue.toLocaleString('en-US', {maximumFractionDigits: 0})}</dd></div><div><dt>${t.editorialActualValue}</dt><dd>$${s.actualValue.toLocaleString('en-US', {minimumFractionDigits: 2, maximumFractionDigits: 2})}</dd></div><div><dt>${t.editorialBlendedReturn}</dt><dd class="roi-return">${s.blendedReturn.toFixed(1)}x</dd></div></dl>`;
  const rows = roi.accounts.map((acc, i) => {
    const barColor = acc.avgWeeklyUsage >= 70 ? '#10b981' : acc.avgWeeklyUsage >= 35 ? '#3b82f6' : '#94a3b8';
    const tier = acc.returnMultiple >= 10 ? 'high' : acc.returnMultiple >= 1 ? 'mid' : 'low';
    return `<div class="roi-row"><div class="roi-account">${providerBrandIcon(acc.provider, acc.name, `${scope}-ra-${i}`)}<div class="roi-account-meta"><div><strong>${acc.name}</strong>${planBadge(acc.plan, acc.planTone)}</div><span>$${acc.monthlySpend}${t.editorialPerMonth}</span></div></div><div class="roi-usage" title="${escape(t.editorialAvgUsage)} ${acc.avgWeeklyUsage}%"><span class="roi-usage-bar" aria-hidden="true"><i style="width:${acc.avgWeeklyUsage}%;background:${barColor}"></i></span><span>${acc.avgWeeklyUsage}%</span></div><div class="roi-val"><strong>$${acc.actualMonthlyValue.toFixed(0)}</strong><span>${t.editorialActualShort}</span></div><span class="roi-pill" data-tier="${tier}">×${acc.returnMultiple.toFixed(1)}</span></div>`;
  }).join('');
  return header(t.editorialRoiTitle, [{text: t.editorialRoiSubtitle, tone: 'teal'}]) + summary + `<div class="roi-list">${rows}</div>`;
}
export function renderDetail(view, period = 'day', language = 'en') {
  const t = previewCopy[language] || previewCopy.en;
  const number = value => formatNumber(language, value);
  if (view === 'diagnostics') {
    return `<div class="detail-main">${tokenShareRibbons(t, 'detail-ts')}</div><div class="detail-accent">${tokenCompositionRing(t, number, 'detail-comp')}</div>`;
  }
  if (view === 'quota-roi') {
    const qData = demo.quotaHistory?.fiveHour || demo.day;
    const pts = quotaEfficiencyPoints(qData);
    const medianTokens = compact(Math.round(median(pts.map(p => p.tokens))));
    const medianCost = median(pts.map(p => p.cost)).toFixed(2);
    const efficiency = header(t.quotaTrend, [{text: `Codex · ${t.window5h}`, tone: 'blue'}, {text: `${medianTokens} · $${medianCost} / 1%`}]) + `<div class="demo-plot quota-plot">${quotaCombo(qData, t, 'detail-roi-qh', pts)}</div>` + quotaLegend(t);
    return `<div class="detail-main">${subscriptionRoiCard(t, 'detail-roi')}</div><div class="detail-accent">${efficiency}</div>`;
  }
  const cards = renderPreview(view,period,language,{scope:'detail-'+view});
  return `<div class="detail-main">${cards.main}</div><div class="detail-accent">${cards.accent}</div>`;
}
