import test from 'node:test';
import assert from 'node:assert/strict';
import demo from '../src/demo.json' with { type: 'json' };
import copy from '../src/preview-copy.json' with { type: 'json' };
import { renderPreview, renderOverview, renderDetail, buildTokenSeries, quotaEfficiencyPoints } from '../src/preview.mjs';
import { providerBrandIcon, clientIcon, rankingClientMark, uiIcon } from '../src/icons.mjs';
test('icons render self-contained SVGs for all Keeper providers, clients, and ranking marks', () => {
  for (const provider of ['codex','claude','antigravity','gemini','openai','deepseek','qwen']) {
    const svg = providerBrandIcon(provider, provider, `t-${provider}`);
    assert.match(svg, new RegExp(`data-provider="${provider}"`));
    assert.match(svg, /<svg viewBox="0 0 24 24"/);
    assert.doesNotMatch(svg, /<img|http|undefined/);
  }
  const agA = providerBrandIcon('antigravity', 'Antigravity', 'scope-a');
  const agB = providerBrandIcon('antigravity', 'Antigravity', 'scope-b');
  assert.match(agA, /<mask id="ag-m-scope-a"/);
  assert.equal((agA.match(/<filter /g) || []).length, 10);
  assert.match(agA, /id="ag-f10-scope-a"/);
  assert.doesNotMatch(agA, /<feFlood|<feBlend/);
  const agIds = [...(agA + agB).matchAll(/\sid="([^"]+)"/g)].map(m => m[1]);
  assert.equal(new Set(agIds).size, agIds.length, 'Antigravity SVG IDs are unique across instances');
  const gemA = providerBrandIcon('gemini', 'Gemini', 'scope-a');
  const gemB = providerBrandIcon('gemini', 'Gemini', 'scope-b');
  assert.equal((gemA.match(/<path /g) || []).length, 4);
  assert.equal((gemA.match(/<linearGradient /g) || []).length, 3);
  assert.match(gemA, /id="gem-2-scope-a"/);
  const gemIds = [...(gemA + gemB).matchAll(/\sid="([^"]+)"/g)].map(m => m[1]);
  assert.equal(new Set(gemIds).size, gemIds.length, 'Gemini SVG IDs are unique across instances');
  assert.match(clientIcon('claude-code', 'Claude Code', '1'), /data-provider="claude"/);
  assert.match(clientIcon('codex-cli', 'Codex CLI', '2'), /data-provider="codex"/);
  assert.match(clientIcon('t3-code', 'T3 Code', '4'), /data-provider="t3-code"/);
  assert.match(rankingClientMark('keeper'), /data-client="keeper"/);
  assert.match(rankingClientMark('oh-my-cpa'), /data-client="oh-my-cpa"/);
  for (const name of ['cache','alert','stream','subagent','edit','reset','refresh','clock','log','back']) {
    assert.match(uiIcon(name), /<svg class="ui-micro-icon"/);
  }
});
test('Token Trends preserves model totals and supports independently hidden series', () => {
  const data = demo.day, series = buildTokenSeries(data);
  assert.deepEqual(series,buildTokenSeries(data),'fictional series are deterministic');
  series.forEach((values,index) => {
    assert.equal(values.length,data.requests.length);
    assert.equal(values.reduce((a,b) => a+b,0),data.tokens[index]);
    assert.ok(values.every(value => Number.isInteger(value) && value >= 0));
  });
  for (const language of ['en','zh-cn','zh-tw']) {
    const markup = renderOverview('day',language);
    assert.equal((markup.match(/data-token-area=/g) || []).length,3);
    assert.equal((markup.match(/data-token-series=/g) || []).length,3);
    for (const color of ['#cfe3fc','#387ff5','#234f91']) assert.ok(markup.includes(color));
    assert.match(markup,/role="img" aria-label=/);
    assert.doesNotMatch(markup,/NaN|undefined|keeper-stat|<img/);
    assert.doesNotMatch(renderOverview('day',language,[1]),/data-token-area="1"/);
    const empty = renderOverview('day',language,[0,1,2]);
    assert.doesNotMatch(empty,/data-token-area=|NaN|undefined|>0\.5<|>1\.5</);
    assert.equal((empty.match(/aria-pressed="false"/g) || []).length,3);
    assert.match(renderPreview('overview','day',language).accent,/token-activity-heatmap/);
  }
});
const views = ['overview','realtime','analysis','ranking','request-events','credentials','quota-history'];

test('credentials expose three providers and quota history uses the actual per-point chart series', () => {
  for (const language of ['en','zh-cn','zh-tw']) {
    const cards = renderPreview('credentials','day',language);
    assert.match(cards.main,/Codex/);
    assert.match(cards.accent,/Claude/);
    assert.match(cards.third,/Antigravity/);
    assert.doesNotMatch(cards.main+cards.accent+cards.third,/undefined|NaN/);
    const data = demo.quotaHistory.fiveHour, points = quotaEfficiencyPoints(data);
    assert.equal(data.quotaObservations[0],100);
    assert.equal(data.quotaObservations.at(-1),41);
    assert.equal(points.length,59);
    assert.equal(points[0].remaining,99);
    assert.equal(points.at(-1).remaining,41);
    assert.equal(points.filter(point=>!point.direct).length,5);
    assert.ok(points.filter(point=>point.direct).length/points.length>.8);
    assert.ok(points.every((point,index)=>index===0||point.remaining===points[index-1].remaining-1));
    assert.ok(Math.abs(points.reduce((sum,point)=>sum+point.tokens,0)-data.quotaTokens.reduce((a,b)=>a+b,0)*1e6)<.001);
    assert.ok(Math.abs(points.reduce((sum,point)=>sum+point.cost,0)-data.quotaCost)<.000001);
    const chart = renderPreview('quota-history','day',language).main;
    assert.match(chart,/data-quota-series="tokens"/);
    assert.match(chart,/data-quota-series="cost"/);
    assert.match(chart,/data-quota-series="remaining" data-start="100" data-end="41" d="M38 20\.00 /);
    assert.match(chart,/L382 84\.90/);
    assert.equal((chart.match(/data-quota-series="tokens"/g)||[]).length,16);
    assert.equal((chart.match(/data-observation="direct"/g)||[]).length,14);
    assert.equal((chart.match(/data-observation="averaged"/g)||[]).length,2);
    const bars = [...chart.matchAll(/<rect data-quota-series="tokens"[^>]*>/g)].map(([tag]) => ({x:Number(tag.match(/\sx="([^"]+)"/)[1]),width:Number(tag.match(/\swidth="([^"]+)"/)[1])}));
    const step = bars[1].x-bars[0].x;
    assert.ok(bars.every((bar,index)=>Math.abs(bar.width-bars[0].width)<1e-8 && (index===0 || Math.abs(bar.x-bars[index-1].x-step)<1e-8)),'all 16 bars have equal width and spacing');
    const costPath = chart.match(/data-quota-series="cost" d="([^"]+)"/)[1];
    assert.equal((costPath.match(/C/g)||[]).length,15,'cost curve follows the same 16 displayed positions');
    const centers = bars.map(bar=>(bar.x+bar.width/2).toFixed(2));
    const costCenters = [...costPath.matchAll(/[MC]([^MC]+)/g)].map(([,coordinates])=>Number(coordinates.trim().split(/\s+/).at(-2)).toFixed(2));
    const remainingPath = chart.match(/data-quota-series="remaining"[^>]* d="([^"]+)"/)[1];
    const remainingCenters = [...remainingPath.matchAll(/[ML]([^ML]+)/g)].slice(1,-1).map(([,coordinates])=>Number(coordinates.trim().split(/\s+/)[0]).toFixed(2));
    assert.deepEqual(costCenters,centers,'cost samples align with bar centers');
    assert.deepEqual(remainingCenters,centers,'remaining samples align with bar centers');
    assert.match(renderPreview('quota-history','day',language).accent,/59%/);
    assert.doesNotMatch(chart,/NaN|undefined/);
  }
});
test('both model-speed charts use the requested names, precision and aligned dual-track bar and dumbbell positions', () => {
  for (const language of ['en','zh-cn','zh-tw']) {
    for (const markup of [renderPreview('realtime','day',language).accent,renderDetail('realtime','day',language)]) {
      for (const name of ['GPT 6 Astra','Claude Opus 5.5','Gemini 4 Carbon']) assert.ok(markup.includes(name));
      for (const speed of ['23.9','51.63','50.96']) assert.ok(markup.includes(`${speed} <small>t/s</small>`));
      const bars = [...markup.matchAll(/speed-track"><i style="width:([\d.]+)%/g)].map(match => Number(match[1]));
      const earliers = [...markup.matchAll(/speed-node earlier" style="left:([\d.]+)%"/g)].map(match => Number(match[1]));
      const recents = [...markup.matchAll(/speed-node recent" style="left:([\d.]+)%"/g)].map(match => Number(match[1]));
      assert.equal(bars.length,3);
      assert.equal(earliers.length,3);
      assert.equal(recents.length,3);
      assert.ok(recents.every(pos => pos > 0 && pos <= 100));
      assert.deepEqual(bars, recents);
      assert.deepEqual(earliers, [20.8, 47.9, 52.4].map(v => +(v / 60 * 100).toFixed(2)));
      assert.deepEqual(recents, [23.9, 51.63, 50.96].map(v => +(v / 60 * 100).toFixed(2)));
      assert.match(markup, /speed-scale" aria-hidden="true"><span><\/span><div><span>0<\/span><span>30<\/span><span>60 t\/s<\/span><\/div><span><\/span>/);
    }
  }
});
test('demo fixtures keep account usage within the aggregate and current quotas consistent', () => {
  assert.equal(demo.week, undefined, 'unused week fixture is pruned');
  const data = demo.day;
  const q5 = demo.quotaHistory.fiveHour;
  const qw = demo.quotaHistory.weekly;
  const qwPoints = quotaEfficiencyPoints(qw);
  assert.equal(qwPoints.length, 32);
  assert.ok(Math.abs(qwPoints.reduce((s, p) => s + p.tokens, 0) - qw.quotaTokens.reduce((a, b) => a + b, 0) * 1e6) < 0.001);
  assert.ok(Math.abs(qwPoints.reduce((s, p) => s + p.cost, 0) - qw.quotaCost) < 0.000001);
  assert.equal(data.tokens.length,demo.models.length);
  assert.equal(data.costs.length,demo.models.length);
  assert.equal(q5.quotaObservations.at(-1),demo.credentials[0].remaining);
  assert.equal(qw.quotaObservations.at(-1),demo.credentials[0].weekly);
  assert.ok(q5.quotaTokens.reduce((a,b) => a+b,0)*1e6 <= data.tokens[0]);
  assert.ok(q5.quotaCost <= data.costs[0]);
  assert.ok(data.scatter.length >= 36 && data.scatter.length <= 40);
  assert.ok(data.scatter.every(([ttft, duration]) => ttft > 0 && duration > ttft));
  const sortedTtft = data.scatter.map(([x]) => x).sort((a, b) => a - b);
  const sortedLat = data.scatter.map(([, y]) => y).sort((a, b) => a - b);
  const p95Idx = Math.ceil(0.95 * data.scatter.length) - 1;
  assert.equal(sortedTtft[p95Idx], data.p95TTFT);
  assert.equal(sortedLat[p95Idx], data.p95Latency);
  assert.ok(data.events.every(event => event.model < demo.models.length && event.tokens >= 0 && event.input + event.output === event.tokens && event.cached <= event.input && event.ttft <= event.latency && (!event.ok || Math.abs(event.output / event.latency - event.speed) < 0.05)));
});
test('every demo renders accessible, localized markup without raster imagery', () => {
  for (const language of Object.keys(copy)) {
    assert.deepEqual(Object.keys(copy[language]).sort(),Object.keys(copy.en).sort());
    for (const view of views) {
      const { main,accent } = renderPreview(view,'day',language);
      assert.ok(main.length > 100 && accent.length > 100);
      assert.doesNotMatch(main+accent, /<img|data:image|NaN|undefined/);
      if ((main+accent).includes('<svg')) assert.match(main+accent,/role="img" aria-label="[^"]+"/);
    }
  }
});
test('keeper cards render authentic headers, provider avatars, dual scatter refs, and telemetry details', () => {
  for (const language of ['en','zh-cn','zh-tw']) {
    const rt = renderPreview('realtime','day',language);
    assert.match(rt.main, /data-scatter-ref="latency"[^>]*stroke="var\(--scatter-latency\)"/);
    assert.match(rt.main, /data-scatter-ref="ttft"[^>]*stroke="var\(--scatter-ttft\)"/);
    const scatterDots = [...rt.main.matchAll(/<circle class="scatter-dot"[^>]*>/g)].map(m => m[0]);
    assert.equal(scatterDots.length, demo.day.scatter.length);
    assert.ok(scatterDots.every(tag => tag.includes('r="3.2"') && tag.includes('stroke="none"') && !tag.includes('stroke-width')));
    assert.match(rt.accent, /speed-track/);
    assert.match(rt.accent, /speed-dumbbell/);
    assert.match(rt.accent, /data-provider="openai"/);
    assert.match(rt.accent, /data-provider="claude"/);
    assert.match(rt.accent, /data-provider="gemini"/);
    const reqOk = renderPreview('request-events','day',language,{record:0});
    assert.match(reqOk.main, /data-req-mode="details" aria-pressed="true"/);
    assert.match(reqOk.main, /data-req-mode="sessions" aria-pressed="false"/);
    assert.match(reqOk.main, /client-mini/);
    assert.match(reqOk.accent, /GET \/v1\/responses/);
    assert.match(reqOk.accent, /inspector-cache-bar/);
    assert.match(reqOk.accent, /raw-log-code/);
    assert.match(reqOk.accent, /reasoning_tokens/);
    const reqHeaders = renderPreview('request-events','day',language,{record:0,logSection:'headers'});
    assert.match(reqHeaders.accent, /x-session-id/);
    const reqSse = renderPreview('request-events','day',language,{record:1});
    assert.match(reqSse.accent, /POST \/v1\/messages/);
    const reqFail = renderPreview('request-events','day',language,{record:3});
    assert.match(reqFail.accent, /inspector-alert/);
    assert.match(reqFail.accent, /HTTP 504/);
    assert.match(reqFail.accent, /upstream_timeout/);
    const reqSessions = renderPreview('request-events','day',language,{reqMode:'sessions',session:0});
    assert.match(reqSessions.main, /data-req-mode="sessions" aria-pressed="true"/);
    assert.match(reqSessions.main, /Claude Code/);
    assert.match(reqSessions.main, /Codex CLI/);
    assert.match(reqSessions.main, /T3 Code/);
    assert.equal((reqSessions.main.match(/class="lv-\d"/g) || []).length, 48);
    assert.match(reqSessions.accent, /7f4a…a81f/);
    assert.match(reqSessions.accent, /session-share-list/);
    const creds = renderPreview('credentials','day',language);
    assert.match(creds.main, /data-provider="codex"/);
    assert.match(creds.main, /plan-badge-flow/);
    assert.match(creds.main, /plan-badge-corona/);
    assert.match(creds.main, /plan-badge" data-tone="enterprise">.*plan-badge-label">Pro 20x/);
    assert.match(creds.main, /cred-metrics/);
    assert.match(creds.main, /cred-health-strip" aria-label="5h 99\.8%"><span class="cred-health-window">5h<\/span><div class="cred-health-cells"/);
    assert.doesNotMatch(creds.main + creds.accent + creds.third, /cred-health-head/);
    assert.equal((creds.main.match(/<i class="(?:ok|warn|fail|quiet)"><\/i>/g) || []).length, 30);
    assert.doesNotMatch(creds.main, /status-pill ok/);
    assert.match(creds.main, /sub-countdown/);
    assert.match(creds.accent, /data-provider="claude"/);
    assert.match(creds.accent, /plan-badge" data-tone="gold">.*plan-badge-label">Max</);
    assert.doesNotMatch(creds.accent, /Max 5x/);
    assert.match(creds.third, /data-provider="antigravity"/);
    assert.match(creds.third, /plan-badge" data-tone="blue">.*plan-badge-label">Pro</);
    const quota = renderPreview('quota-history','day',language);
    assert.match(quota.main, /data-quota-window="fiveHour" aria-pressed="true"/);
    assert.match(quota.main, /data-quota-window="weekly" aria-pressed="false"/);
    assert.match(quota.main, /#5eead4/);
    assert.match(quota.main, /data-quota-series="remaining-area"/);
    assert.match(quota.accent, /7\.01M/);
    assert.match(quota.accent, /111\.66K/);
    assert.match(quota.accent, /cycle-efficiency-grid/);
    assert.match(quota.accent, /11\.88M/);
    assert.match(quota.accent, /1,800/);
    const quotaWeekly = renderPreview('quota-history','day',language,{quotaWindow:'weekly'});
    assert.match(quotaWeekly.main, /data-quota-window="weekly" aria-pressed="true"/);
    assert.match(quotaWeekly.main, /data-end="68"/);
    assert.match(quotaWeekly.accent, /70\.40M/);
    assert.match(quotaWeekly.accent, /220\.00M/);
    assert.match(quotaWeekly.accent, /29,000/);
    const rankUsage = renderPreview('ranking','day',language);
    assert.match(rankUsage.main, /data-ranking-board="usage" aria-pressed="true"/);
    assert.match(rankUsage.main, /podium-card" data-rank="1"/);
    assert.match(rankUsage.main, /my-rank-badge/);
    assert.match(rankUsage.main, /689\.42M/);
    assert.match(rankUsage.accent, /data-ranking-granularity="daily" aria-pressed="true"/);
    assert.match(rankUsage.accent, /data-live-bar="true"/);
    assert.match(rankUsage.accent, /DeepSeek V4/);
    assert.match(rankUsage.accent, /Qwen 3\.5 Coder/);
    const rankTtft = renderPreview('ranking','day',language,{rankingBoard:'ttft'});
    assert.match(rankTtft.main, /ttft-ruler/);
    assert.match(rankTtft.main, /186ms/);
    const rankWeekly = renderPreview('ranking','day',language,{rankingGranularity:'weekly',rankingModel:0,rankingMetric:'ttftMs'});
    assert.match(rankWeekly.accent, /data-ranking-granularity="weekly" aria-pressed="true"/);
    assert.match(rankWeekly.accent, /data-ranking-metric="ttftMs" aria-pressed="true"/);
    assert.match(rankWeekly.accent, /410ms/);
    assert.match(rankWeekly.accent, /token-mix-bar/);
    const mixSum = Object.values(demo.ranking.insights.models[0].tokenMix).reduce((a,b) => a+b, 0);
    assert.ok(Math.abs(mixSum - 100) < 0.01);
    const edDiag = renderDetail('diagnostics','day',language);
    assert.match(edDiag, /ribbon-canvas-wrap/);
    assert.match(edDiag, /ribbon-total[^>]*>100%</);
    assert.match(edDiag, /ribbon-topline/);
    assert.match(edDiag, /ribbon-subline/);
    assert.match(edDiag, /data-ribbon-flow="0"/);
    assert.match(edDiag, /data-ribbon-flow="3"/);
    assert.match(edDiag, /DeepSeek V4/);
    assert.match(edDiag, /88\.0%/);
    assert.match(edDiag, /data-comp-seg="cacheRead"/);
    assert.ok(Math.abs(demo.editorial.tokenShare.flows.reduce((s,f) => s + f.share, 0) - 100) < 0.01);
    assert.ok(Math.abs(demo.editorial.tokenComposition.segments.reduce((s,sg) => s + sg.share, 0) - 100) < 0.01);
    const edQuota = renderDetail('quota-roi','day',language);
    assert.match(edQuota, /plan-badge" data-tone="gold">.*plan-badge-label">Max</);
    assert.doesNotMatch(edQuota, /Max 5x/);
    assert.match(edQuota, /\$319\.99/);
    assert.match(edQuota, /\$1,781/);
    assert.match(edQuota, /\$1,216\.80/);
    assert.match(edQuota, /3\.8x/);
    assert.match(edQuota, /×4\.1/);
    assert.match(edQuota, /data-quota-series="remaining" data-start="100" data-end="41"/);
  }
});
test('record, model, and quota window selection change the rendered data', () => {
  const day = renderPreview('overview','day');
  assert.match(day.main, /689\.42M/);
  assert.match(day.accent, /class="hm-[1-5]"/);
  assert.doesNotMatch(day.accent, /width="9" height="9"/);
  assert.notEqual(renderPreview('quota-history','day','en',{quotaWindow:'fiveHour'}).main, renderPreview('quota-history','day','en',{quotaWindow:'weekly'}).main);
  assert.match(renderPreview('request-events','day','en',{record:2}).accent,/4,102/);
  assert.match(renderPreview('analysis','day','en',{model:1}).main,/data-model="1" aria-pressed="true"/);
});
