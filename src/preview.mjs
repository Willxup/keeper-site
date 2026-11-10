import demo from './demo.json' with { type: 'json' };
import previewCopy from './preview-copy.json' with { type: 'json' };

const escape = value => String(value).replace(/[&<>"']/g, char => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));
const sum = values => values.reduce((total, value) => total + value, 0);
const compact = value => value >= 1e6 ? (value / 1e6).toFixed(2) + 'M' : value >= 1e3 ? (value / 1e3).toFixed(2) + 'K' : String(value);
const color = name => `var(--demo-${name})`;
const svg = (body, label, viewBox = '0 0 400 140') => `<svg viewBox="${viewBox}" role="img" aria-label="${escape(label)}">${body}</svg>`;
const grid = () => [20, 60, 100].map(y => `<path d="M10 ${y}H390" class="plot-grid"/>`).join('');
const axis = (t, period) => `<div class="plot-axis"><span>${t[period === 'day' ? 'axisDayStart' : 'axisWeekStart']}</span><span>${t[period === 'day' ? 'axisDayEnd' : 'axisWeekEnd']}</span></div>`;
const header = title => `<div class="demo-card-heading">${title}</div>`;
// 图标路径与 Keeper 的 IconSatellite / IconDiamond 保持一致。
const statIcons = {
  requests: '<path d="m13.5 6.5-3.148-3.148a1.205 1.205 0 0 0-1.704 0L6.352 5.648a1.205 1.205 0 0 0 0 1.704L9.5 10.5"/><path d="M16.5 7.5 19 5"/><path d="m17.5 10.5 3.148 3.148a1.205 1.205 0 0 1 0 1.704l-2.296 2.296a1.205 1.205 0 0 1-1.704 0L13.5 14.5"/><path d="M9 21a6 6 0 0 0-6-6"/><path d="M9.352 10.648a1.205 1.205 0 0 0 0 1.704l2.296 2.296a1.205 1.205 0 0 0 1.704 0l4.296-4.296a1.205 1.205 0 0 0 0-1.704l-2.296-2.296a1.205 1.205 0 0 0-1.704 0z"/>',
  tokens: '<path d="M2.7 10.3a2.41 2.41 0 0 0 0 3.41l7.59 7.59a2.41 2.41 0 0 0 3.41 0l7.59-7.59a2.41 2.41 0 0 0 0-3.41l-7.59-7.59a2.41 2.41 0 0 0-3.41 0Z"/>',
  rpm: '<path d="M10 2h4m-2 12 3-3"/><circle cx="12" cy="14" r="8"/>',
  tpm: '<path d="M16 7h6v6m0-6-8.5 8.5-5-5L2 17"/>',
  cache: '<path d="m19 5-14 14"/><circle cx="6.5" cy="6.5" r="2.5"/><circle cx="17.5" cy="17.5" r="2.5"/>',
  cost: '<path d="M12 2v20m5-17H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6"/>'
};
const statHeader = (title,icon) => `<div class="stat-heading"><span>${title}</span><span class="stat-icon"><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${statIcons[icon]}</svg></span></div>`;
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
  const plot = data.scatter.map(([x,y]) => `<circle cx="${24+x/4*350}" cy="${116-y/13*100}" r="4" fill="${color('teal')}" opacity=".72"><title>TTFT ${x}s · ${t.duration} ${y}s</title></circle>`).join('');
  const threshold = 24 + data.p95TTFT / 4 * 350;
  return svg(`${grid()}<path d="M${threshold} 12V120" stroke="${color('blue')}" stroke-dasharray="4 4"/><text x="${threshold-4}" y="12" text-anchor="end" class="plot-label">p95 ${data.p95TTFT}s</text>${plot}<text x="15" y="135" class="plot-label">0s</text><text x="195" y="135" text-anchor="middle" class="plot-label">TTFT →</text><text x="380" y="135" class="plot-label">4s</text><text x="12" y="10" class="plot-label">${t.duration} (s)</text>`,t.latency);
}
function speeds(data, t) {
  const maximum = Math.max(1,...data.speeds);
  return `<div class="speed-list">${demo.models.map((model,index) => `<div><span>${model.name}</span><div class="speed-track"><i style="width:${data.speeds[index]/maximum*100}%;background:${color(model.color)}"></i></div><strong>${data.speeds[index].toFixed(model.speedDecimals)} <small>t/s</small></strong></div>`).join('')}</div>`;
}
function donut(data, t, selected) {
  const total = sum(data.tokens);
  let offset = 0;
  const rings = demo.models.map((model,index) => {
    const fraction = data.tokens[index] / total;
    const html = `<circle cx="70" cy="70" r="50" fill="none" stroke="${color(model.color)}" stroke-width="16" pathLength="100" stroke-dasharray="${Math.max(0,fraction*100-1.5)} ${100-fraction*100+1.5}" stroke-dashoffset="${-offset}" transform="rotate(-90 70 70)" opacity="${selected < 0 || selected === index ? 1 : .17}"><title>${model.name}: ${(fraction*100).toFixed(1)}%</title></circle>`;
    offset += fraction*100;
    return html;
  }).join('');
  const center = selected < 0 ? total : data.tokens[selected];
  return `<div class="distribution-layout">${svg(`${rings}<text x="70" y="69" text-anchor="middle" class="donut-value">${compact(center)}</text><text x="70" y="85" text-anchor="middle" class="plot-label">TOKENS</text>`,t.distribution,'0 0 140 140')}<div class="model-legend">${demo.models.map((model,index) => `<button data-model="${index}" aria-pressed="${selected === index}"><i class="demo-dot" style="--series:${color(model.color)}"></i><span>${model.name}</span><strong>${(data.tokens[index]/total*100).toFixed(1)}%</strong></button>`).join('')}</div></div>`;
}
function stackedBars(data,t,selected) {
  const max = Math.max(...data.requests);
  const total = sum(data.tokens);
  const width = 350 / data.requests.length;
  const bars = data.requests.map((value,index) => {
    let base = 120;
    return demo.models.map((model,m) => {
      const height = value/max*105*data.tokens[m]/total;
      base -= height;
      return `<rect x="${25+index*width}" y="${base}" width="${width*.6}" height="${height}" rx="1.5" fill="${color(model.color)}" opacity="${selected < 0 || selected === m ? .9 : .15}"><title>${model.name} · ${index+1}: ${compact(Math.round(data.tokens[m]*value/sum(data.requests)))}</title></rect>`;
    }).join('');
  }).join('');
  return svg(grid()+bars,t.tokenTrend);
}
function requestTable(data,t,selected) {
  return `<div class="demo-table-wrap"><table class="demo-table"><thead><tr><th>${t.time}</th><th>${t.model}</th><th>${t.status}</th><th>Tokens</th></tr></thead><tbody>${data.events.map((event,index) => `<tr class="${selected === index ? 'record-selected' : ''}"><td><button data-record="${index}" aria-pressed="${selected === index}" aria-label="${t.viewRecord} ${event.time}">${event.time}</button></td><td>${demo.models[event.model].name}</td><td><span class="status-pill ${event.ok ? 'ok' : 'error'}">${event.ok ? t.success : t.failed}</span></td><td>${compact(event.tokens)}</td></tr>`).join('')}</tbody></table></div>`;
}
function credential(item,t) {
  const bar = (label,value) => `<div class="quota-meter"><div><span>${label}</span><strong>${value}%</strong></div><div class="quota-track"><i style="width:${value}%;background:${color(value < 50 ? 'orange' : 'teal')}"></i></div></div>`;
  return `<div class="credential-title"><strong>${item.name}</strong><span class="status-pill ok">${t.healthy}</span></div>${item.groups ? item.groups.map(group => bar(t[group.label],group.remaining)).join('') : bar(t.fiveHour,item.remaining)+bar(t.weekly,item.weekly)}`;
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
  const step = 344/displayedPoints.length;
  const x = index => 38+(index+.5)*step;
  const barWidth = step*.6;
  const bars = displayedPoints.map((point,index) => {
    const height = point.tokens/tokenMax*110;
    const color = point.direct ? '#2563eb' : '#d97706';
    const fill = point.direct ? '#93c5fd' : '#fde68a';
    return `<rect data-quota-series="tokens" data-observation="${point.direct ? 'direct' : 'averaged'}" x="${x(index)-barWidth/2}" y="${130-height}" width="${barWidth}" height="${height}" rx="1" fill="${fill}" stroke="${color}" stroke-width=".5"><title>${point.direct ? t.quotaDirect : t.quotaAveraged} · ${compact(point.tokens)} Token/1% · $${point.cost.toFixed(2)}/1% · ${point.remaining}%</title></rect>`;
  }).join('');
  const costs = smoothCurve(displayedPoints.map((point,index) => [x(index),130-point.cost/costMax*110]));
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
  const peak = Math.max(1,...data.requests.map((_,index) => sum(visible.map(values => values[index]))));
  const scale = 10**Math.floor(Math.log10(peak));
  const ceiling = Math.ceil(peak*1.08/scale)*scale;
  let lower = data.requests.map(() => 0);
  const project = values => values.map((value,index) => [index/(values.length-1)*800,240-value/ceiling*240]);
  const areas = visible.map((values,index) => {
    const upper = lower.map((value,bucket) => value+values[bucket]);
    const path = smoothCurve(project(upper))+' '+smoothCurve(project(lower).reverse(),'L')+' Z';
    lower = upper;
    return hidden.includes(index) ? '' : `<path data-token-area="${index}" d="${path}" fill="${tokenColors[index]}"><title>${escape(demo.models[index].name)}: ${compact(data.tokens[index])}</title></path>`;
  }).join('');
  const gridLines = [0,60,120,180,240].map(y => `<path d="M0 ${y}H800" class="plot-grid" vector-effect="non-scaling-stroke"/>`).join('');
  const ticks = period === 'week' ? [0,data.requests.length-1] : [0,3,6,9,data.requests.length-1];
  const labels = ticks.map((index,tick) => `<span style="left:${index/(data.requests.length-1)*100}%">${period === 'week' ? (tick === 0 ? t.axisWeekStart : t.axisWeekEnd) : String(Math.round(index*24/data.requests.length)).padStart(2,'0')+':00'}</span>`).join('');
  const legend = demo.models.map((model,index) => `<button type="button" data-token-series="${index}" aria-pressed="${!hidden.includes(index)}" aria-label="${escape(model.name)} · ${compact(data.tokens[index])} Tokens · ${(data.tokens[index]/total*100).toFixed(1)}%"><span class="token-series-name"><i style="background:${tokenColors[index]}"></i>${escape(model.name)}</span><span class="token-series-value">${compact(data.tokens[index])}<small>${(data.tokens[index]/total*100).toFixed(1)}%</small></span></button>`).join('');
  return `<div class="token-trend-heading">${header(t.tokenTrends)}<div class="token-total"><strong data-metric="tokens">${compact(total)}</strong><span>Tokens</span></div></div><div class="token-chart" role="img" aria-label="${escape(t.tokenTrends)}"><div class="token-y-axis">${[1,.75,.5,.25,0].map(value => `<span style="top:${(1-value)*100}%">${compact(ceiling*value)}</span>`).join('')}</div><svg viewBox="0 0 800 240" preserveAspectRatio="none" aria-hidden="true">${gridLines}${areas}</svg><div class="token-x-axis">${labels}</div></div><div class="token-series-wrap"><div class="token-series-list">${legend}</div></div>`;
}
function tokenActivity(data,t) {
  const total = sum(data.tokens);
  const weights = Array.from({length:364},(_,index) => index%13 === 0 || index%19 === 0 ? 0 : data.requests[Math.floor(index*data.requests.length/364)]*(.4+(Math.sin(index*1.7)+1)/2));
  const weight = sum(weights);
  const values = weights.map(value => Math.floor(value/weight*total));
  values[values.length-1] += total-sum(values);
  const positive = values.filter(value => value > 0).sort((a,b) => a-b);
  const low = positive[Math.ceil(positive.length*.05)-1], high = positive[Math.ceil(positive.length*.95)-1];
  const colors = ['var(--soft)','#dbeafe','#93c5fd','#60a5fa','#3b82f6','#1d4ed8'];
  const cells = values.map((value,index) => {
    const level = value === 0 ? 0 : Math.min(5,Math.max(1,1+Math.floor((Math.log1p(Math.min(high,Math.max(low,value)))-Math.log1p(low))/(Math.log1p(high)-Math.log1p(low))*5)));
    return `<rect x="${Math.floor(index/7)*12}" y="${index%7*12}" width="9" height="9" rx="1.5" fill="${colors[level]}"><title>${index+1} · ${compact(value)} Tokens</title></rect>`;
  }).join('');
  const input = Math.round(total*.72);
  return `<div class="token-activity-heading">${header(t.tokenActivity)}<div class="token-activity-summary"><span class="token-activity-label">${t.activityTotal}</span><strong class="token-activity-value">${compact(total)}</strong><span class="token-activity-details"><span>${t.tokenInput} ${compact(input)}</span><span>${t.tokenOutput} ${compact(total-input)}</span></span></div></div><svg class="token-activity-heatmap" viewBox="0 0 621 81" role="img" aria-label="${escape(t.tokenActivity)} · ${compact(total)} Tokens">${cells}</svg><div class="token-activity-legend"><span>${t.tokenLess}</span>${colors.map(color => `<i style="background:${color}"></i>`).join('')}<span>${t.tokenMore}</span></div>`;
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
      main = header(t.latency, `${t.p95} ${data.p95TTFT}s`, 'teal') + `<div class="demo-plot scatter-plot">${scatter(data,t)}</div>`;
      accent = header(t.speed,'t/s','purple') + speeds(data,t);
      break;
    case 'analysis':
      main = header(t.distribution,t.sample,'purple') + donut(data,t,selectedModel);
      accent = header(t.tokenTrend,'','teal') + `<div class="demo-plot compact-plot">${stackedBars(data,t,selectedModel)}</div>` + axis(t,period);
      break;
    case 'request-events': {
      const event = data.events[selectedRecord];
      main = header(t.requestLog,t.recent) + requestTable(data,t,selectedRecord);
      accent = header(t.requestDetail, event.time, 'purple') + `<div class="mini-metrics">${metric(t.duration,event.latency.toFixed(2)+'s')}${metric('TTFT',event.ok ? event.ttft.toFixed(2)+'s' : '—')}${metric('Tokens',number(event.tokens),'blue')}</div>`;
      break;
    }
    case 'credentials':
      return {main:credential(demo.credentials[0],t),accent:credential(demo.credentials[1],t),third:credential(demo.credentials[2],t)};
    case 'quota-history':
      main = header(t.quotaTrend,`${t.current} ${data.quota.at(-1)}%`,'orange') + `<div class="quota-chart-value"><strong>${data.quota.at(-1)}<small>%</small></strong><span>${t.remaining}</span></div><div class="demo-plot quota-plot">${quotaCombo(data,t)}</div>` + quotaLegend(t);
      accent = header(t.cycleSummary,t.sample,'blue') + `<div class="mini-metrics">${metric(t.tokensUsed,sum(data.quotaTokens).toFixed(1)+'M','blue')}${metric(t.totalCost,'$'+data.quotaCost.toFixed(2))}${metric(t.quotaUsed,(data.quota[0]-data.quota.at(-1))+'%')}</div>`;
      break;
    default: {
      return {main:renderOverview(period,language,selection.hiddenTokens || []),accent:tokenActivity(data,t)};
    }
  }
  return {main, accent};
}
export function renderDetail(view, period = 'day', language = 'en') {
  const cards = renderPreview(view,period,language);
  return `<div class="detail-main">${cards.main}</div><div class="detail-accent">${cards.accent}</div>`;
}
