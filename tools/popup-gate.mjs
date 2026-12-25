// 3.3.0: the real Edge headless check for the extension popup.
// It loads the userscript in Edge 159 headless on a local fixture page (offline,
// no live Bing or Rewards calls), takes the real status payload from
// window.__RA_EXT_HOOK__.status() (warm-up, health, agent, appeal) and opens
// extension/popup.html with a small chrome shim that returns that payload.
// It checks the popup DOM and writes popup-gate.json.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const source = fs.readFileSync(path.join(root, 'rewards-automator.user.js'), 'utf8');
const popupPath = path.join(root, 'extension', 'popup.html');
const popupUrl = 'file:///' + popupPath.replace(/\\/g, '/');
const playwrightPath = process.env.PLAYWRIGHT_PATH || 'playwright';
const { chromium } = require(playwrightPath);
const exe = process.env.EDGE_PATH || 'C:/Program Files (x86)/Microsoft/EdgeCore/159.0.4402.78/msedge.exe';
const edgeVer = path.basename(path.dirname(exe));
const outFile = path.join(root, 'popup-gate.json');

const fixture = `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><title>Bing</title></head>
<body>
<main>
  <section id="dailyset" aria-label="Daily set">
    <h2>Daily set</h2>
    <a href="/earn/quiz1"><p>Daily poll</p><span class="text-metadata">10</span></a>
    <a href="/earn/quiz2"><p>Warpspeed quiz</p><span class="text-metadata">30</span></a>
  </section>
  <section id="moreactivities" aria-label="More activities">
    <h2>More activities</h2>
    <div class="card">Read to earn <span>10 pts</span></div>
  </section>
  <div id="claimbox"><button type="button">Claim points</button></div>
</main>
</body></html>`;

const init = ({ source }) => {
  const P = 'gm:';
  const get = (k, d) => { try { const v = localStorage.getItem(P + k); return v === null ? d : JSON.parse(v); } catch (e) { return d; } };
  const set = (k, v) => { try { localStorage.setItem(P + k, JSON.stringify(v)); } catch (e) {} };
  const now = Date.now();
  const y = new Date(now);
  y.setDate(y.getDate() - 1);
  y.setHours(9, 0, 0, 0);
  const items = [];
  for (let i = 0; i < 5; i += 1) {
    items.push({ at: y.getTime() + i * 3600000, t: 'search', ok: true, pts: 5, via: 'http', err: '' });
    items.push({ at: y.getTime() + i * 3600000 + 5000, t: 'search', ok: true, pts: 5, via: 'http', err: '' });
  }
  set('ra_journal_v1', { v: 1, items: items });
  set('ra_warmup_v1', { at: now, where: 'button' });
  set('ra_agent_cfg_v1', { v: 1, version: 2, via: {}, gapMs: 1200, earn: { keep: false, secondPass: -1 } });
  set('ra_agent_mem_v1', {
    v: 1, round: 1, at: now, version: 2, attempts: [],
    learned: [{ id: 'fix:more:flyout', kind: 'fix', title: 'More activities: use the flyout report', why: 'max changes this round', at: now }],
    applied: [], history: [],
    last: { round: 1, at: now, entered: 2, learned: 2, rolled: 0, proposals: [
      { id: 'fix:search:frame', kind: 'fix', title: 'Search: use the hidden frame', result: 'entered', why: '' },
      { id: 'fix:daily:dom', kind: 'fix', title: 'Daily set: use the page cards', result: 'entered', why: '' },
      { id: 'fix:more:flyout', kind: 'fix', title: 'More activities: use the flyout report', result: 'learned', why: 'max changes this round' },
      { id: 'earn:keep', kind: 'earn', title: 'Keep earning: claim in the daily pass', result: 'learned', why: 'max changes this round' }
    ] }
  });
  window.__gmLog = [];
  window.__RA_EXT__ = '3.3.0';
  window.GM_getValue = get;
  window.GM_setValue = set;
  window.GM_deleteValue = (k) => { try { localStorage.removeItem(P + k); } catch (e) {} };
  window.GM_registerMenuCommand = () => {};
  window.GM_notification = () => {};
  window.GM_addStyle = () => {};
  window.GM_openInTab = () => ({ close() {} });
  window.GM_xmlhttpRequest = (o) => {
    const url = String(o.url || '');
    window.__gmLog.push(url);
    let status = 200;
    let text = '{}';
    if (/api\.github\.com/i.test(url)) { status = 404; text = '{}'; }
    else if (/rewards\.bing\.com\/api\/getuserinfo/i.test(url)) { text = JSON.stringify({ activity: { pcs: 0, dcs: 0 }, status: 200 }); }
    else if (/rewards\.bing\.com/i.test(url)) { text = '{}'; }
    else if (/bing\.com\/search/i.test(url)) { text = '<html><body><ol id="b_results"></ol></body></html>'; }
    setTimeout(() => {
      try { if (o.onload) o.onload({ status, responseText: text, response: text, finalUrl: url }); } catch (e) {}
    }, 0);
  };
  const inject = () => {
    if (window.top !== window) return;
    try { const s = document.createElement('script'); s.textContent = source; (document.head || document.documentElement).appendChild(s); } catch (e) { window.__raInjectErr = String(e); }
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', inject); else inject();
};

const chromeShim = ({ payload, version, suspended }) => {
  window.__popupLog = [];
  const answer = (msg, cb) => {
    window.__popupLog.push(msg);
    let res = null;
    if (msg.t === 'ra-version') res = { version: version };
    else if (msg.t === 'ra-status') res = { ok: true, status: payload, injected: true, href: 'https://www.bing.com/' };
    else if (msg.t === 'ra-suspend-check') res = { suspended: !!suspended, rec: null };
    else if (msg.t === 'ra-menu-list') res = { ok: true, list: [{ id: 1, name: 'Run daily tasks now' }, { id: 2, name: 'Run AI agent round now' }] };
    else if (msg.t === 'ra-cmd') res = { ok: true };
    else if (msg.t === 'ra-update-check') res = { state: 'same' };
    if (typeof cb === 'function') setTimeout(() => cb(res), 0);
    return Promise.resolve(res);
  };
  window.chrome = {
    runtime: { lastError: null, sendMessage: (m, cb) => answer(m, cb), getManifest: () => ({ version: version }), getURL: (p) => 'chrome-extension://test/' + p, onMessage: { addListener: () => {} } },
    tabs: {
      query: (q, cb) => { const tabs = [{ id: 1, url: 'https://www.bing.com/', active: true }]; if (typeof cb === 'function') setTimeout(() => cb(tabs), 0); return Promise.resolve(tabs); },
      sendMessage: (id, m, cb) => answer(m, cb),
      create: (o) => { window.__popupLog.push({ t: 'tabs.create', url: o && o.url }); return Promise.resolve({}); },
      update: () => Promise.resolve({}),
      reload: () => Promise.resolve({})
    },
    storage: { local: { get: (keys, cb) => { const all = {}; if (typeof cb === 'function') setTimeout(() => cb(all), 0); return Promise.resolve(all); } } }
  };
};

const readPopup = () => {
  const $ = (id) => document.getElementById(id);
  const shown = (id) => { const n = $(id); return !!n && !n.hidden && n.getClientRects().length > 0; };
  const txt = (id) => { const n = $(id); return n ? n.textContent : ''; };
  const pips = Array.from(document.querySelectorAll('#warmupDays .warmup-pip')).map((n) => n.textContent + ':' + n.className);
  const parts = Array.from(document.querySelectorAll('#healthParts .health-part')).map((n) => n.getAttribute('data-part') + ':' + n.querySelector('.health-part-val').textContent);
  return {
    ver: txt('ver'), upd: txt('upd'), pill: txt('pill'), pillState: $('pill') ? $('pill').getAttribute('data-state') : '',
    today: txt('today'), left: txt('left'), dset: txt('dset'), claim: txt('claim'),
    railShown: shown('rail'), railWidth: $('railFill') ? $('railFill').style.width : '', railTitle: $('rail') ? $('rail').title : '',
    metaShown: shown('meta'), meta: txt('meta'),
    warmupShown: shown('warmup'), warmupDay: txt('warmupDay'), warmupLine: txt('warmupLine'), warmupFill: $('warmupFill') ? $('warmupFill').style.width : '', warmupTitle: $('warmupRail') ? $('warmupRail').title : '', warmupPips: pips,
    healthShown: shown('health'), healthScore: txt('healthScore'), healthLevel: txt('healthLevel'), healthFill: $('healthFill') ? $('healthFill').style.width : '', healthParts: parts, healthWarnShown: shown('healthWarn'), healthWarn: txt('healthWarn'),
    agentShown: shown('agent'), agentRound: txt('agentRound'), agentLearned: txt('agentLearned'), agentInsight: txt('agentInsight'), agentLast: txt('agentLast'),
    suspShown: shown('susp'), appealShown: shown('appeal'), suspBackShown: shown('suspBack'), status: txt('status'), statusTone: $('status') ? $('status').getAttribute('data-tone') : '',
    menuCount: document.querySelectorAll('#menu button').length
  };
};

const browser = await chromium.launch({ headless: true, executablePath: exe, args: ['--disable-gpu'] });
const version = browser.version();
const edgeUa = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/' + version + ' Safari/537.36 Edg/' + version;
const errors = [];
const checks = [];
const add = (name, ok, detail) => checks.push({ name: name, ok: !!ok, detail: String(detail == null ? '' : detail).slice(0, 400) });

// 1. the real status payload from the userscript in Edge
const context = await browser.newContext({ bypassCSP: true, viewport: { width: 1440, height: 1000 }, userAgent: edgeUa });
const page = await context.newPage();
page.on('pageerror', (e) => errors.push('page: ' + String(e).slice(0, 200)));
await page.route('**/*', (route) => {
  const url = route.request().url();
  if (/^https:\/\/www\.bing\.com\/?(\?.*)?$/.test(url)) return route.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: fixture });
  if (/\.(png|jpg|jpeg|gif|svg|ico|woff2?|css|js)(\?.*)?$/i.test(url)) return route.fulfill({ status: 200, contentType: 'text/plain', body: '' });
  return route.fulfill({ status: 200, contentType: 'application/json', body: '{}' });
});
await page.addInitScript(init, { source });
await page.goto('https://www.bing.com/', { waitUntil: 'domcontentloaded', timeout: 60000 });
await page.waitForFunction(() => !!window.__RA_AGENT__ && !!window.__RA_EXT_HOOK__, null, { timeout: 20000 });
await page.waitForTimeout(600);
const payload = await page.evaluate(() => {
  const A = window.__RA_AGENT__;
  A.stats.today = 120; A.stats.points = 9346; A.stats.desktop = 40; A.stats.desktopMax = 200; A.stats.mobile = 0; A.stats.mobileMax = 0;
  A.stats.claimable = 423; A.stats.dailySetDone = 1; A.stats.dailySetMax = 3; A.stats.streak = 111; A.stats.signedIn = true;
  return window.__RA_EXT_HOOK__.status();
});
add('payload', !!payload && payload.version === '3.3.0' && payload.today === 120 && payload.points === 9346 && payload.left === 32 && payload.leftPoints === 160 && payload.claimable === 423 && payload.dailySetDone === 1 && payload.dailySetMax === 3 && payload.streak === 111 && payload.suspended === false && !!payload.warmup && payload.warmup.day === 1 && payload.warmup.maxSearches === 10 && payload.daySearches === 0 && !!payload.health && payload.health.score === 75 && payload.health.level === 'ok' && /^too fast: searches 5 s apart/.test(payload.health.warn) && !!payload.agent && payload.agent.round === 1 && payload.agent.version === 2 && /^learned: More activities/.test(payload.agent.learnedLine) && /^Search pays most: 5 pts a task · http works 100% \(10 runs\) · best hour: 09:00$/.test(payload.agent.insightLine),
  JSON.stringify({ version: payload && payload.version, today: payload && payload.today, left: payload && payload.left, leftPoints: payload && payload.leftPoints, warmup: payload && payload.warmup, daySearches: payload && payload.daySearches, health: payload && payload.health && { score: payload.health.score, level: payload.health.level, warn: payload.health.warn }, agent: payload && payload.agent && { round: payload.agent.round, learned: payload.agent.learnedLine, insight: payload.agent.insightLine } }));

// the suspended payload: no warm-up, the appeal helper and the I'm back button
const suspendedPayload = await page.evaluate(() => {
  window.GM_deleteValue('ra_warmup_v1');
  window.GM_setValue('ra_suspended_v1', { at: Date.now(), where: 'gate' });
  window.__RA_AGENT__.state.suspended = { at: Date.now(), where: 'gate' };
  window.__RA_AGENT__.render();
  const st = window.__RA_EXT_HOOK__.status();
  window.GM_deleteValue('ra_suspended_v1');
  window.__RA_AGENT__.state.suspended = null;
  window.GM_setValue('ra_warmup_v1', { at: Date.now(), where: 'button' });
  window.__RA_AGENT__.render();
  return st;
});
add('payloadSuspended', !!suspendedPayload && suspendedPayload.suspended === true && suspendedPayload.warmup === null && !!suspendedPayload.health && suspendedPayload.agent && suspendedPayload.agent.round === 1,
  JSON.stringify({ suspended: suspendedPayload && suspendedPayload.suspended, warmup: suspendedPayload && suspendedPayload.warmup, health: suspendedPayload && suspendedPayload.health && suspendedPayload.health.score }));
await context.close();

// 2. the popup with the real payload
const openPopup = async (pl, sus) => {
  const ctx = await browser.newContext({ bypassCSP: true, viewport: { width: 420, height: 760 }, userAgent: edgeUa });
  try { await ctx.grantPermissions(['clipboard-read', 'clipboard-write']); } catch (e) { /* optional */ }
  const p = await ctx.newPage();
  p.on('pageerror', (e) => errors.push('popup: ' + String(e).slice(0, 200)));
  await p.addInitScript(chromeShim, { payload: pl, version: '3.3.0', suspended: sus });
  await p.goto(popupUrl, { waitUntil: 'domcontentloaded', timeout: 60000 });
  await p.waitForFunction(() => document.getElementById('ver') && document.getElementById('ver').textContent === 'v3.3.0', null, { timeout: 15000 });
  await p.waitForTimeout(400);
  return { ctx: ctx, page: p };
};

const a = await openPopup(payload, false);
const pa = await a.page.evaluate(readPopup);
add('popup', pa.ver === 'v3.3.0' && pa.upd === 'v3.3.0 · up to date' && pa.pill === 'idle' && pa.pillState === 'idle' && pa.today === '120' && pa.left === '160 pts' && pa.dset === '1/3' && pa.claim === '423 pts' && pa.railShown === true && pa.railWidth === '43%' && pa.railTitle === 'today 120 of 280 pts' && pa.metaShown === true && pa.meta === 'streak 111 days · 9,346 pts' && pa.suspShown === false && pa.appealShown === false && pa.suspBackShown === false && pa.menuCount === 2,
  JSON.stringify({ ver: pa.ver, upd: pa.upd, pill: pa.pill, today: pa.today, left: pa.left, dset: pa.dset, claim: pa.claim, rail: [pa.railShown, pa.railWidth, pa.railTitle], meta: pa.meta, menu: pa.menuCount }));
add('popupWarmup', pa.warmupShown === true && pa.warmupDay === 'day 1 of 3' && pa.warmupLine === '10 searches today · gaps 2–4 min · daily set and claim only' && pa.warmupFill === '0%' && pa.warmupTitle === 'today 0 of 10 searches' && pa.warmupPips.length === 3 && /^day 1:.*\bon\b/.test(pa.warmupPips[0]) && /^day 2:/.test(pa.warmupPips[1]),
  JSON.stringify({ shown: pa.warmupShown, day: pa.warmupDay, line: pa.warmupLine, fill: pa.warmupFill, title: pa.warmupTitle, pips: pa.warmupPips }));
add('popupHealth', pa.healthShown === true && pa.healthScore === '75' && pa.healthLevel === 'ok' && pa.healthFill === '75%' && pa.healthParts.join('|') === 'gaps:0|fails:25|speed:25|hours:25' && pa.healthWarnShown === true && pa.healthWarn === 'too fast: searches 5 s apart (safe 45 s or more)',
  JSON.stringify({ shown: pa.healthShown, score: pa.healthScore, level: pa.healthLevel, fill: pa.healthFill, parts: pa.healthParts, warn: pa.healthWarn }));
add('popupAgent', pa.agentShown === true && pa.agentRound === 'round 1 · v2' && pa.agentLearned === 'learned: More activities: use the flyout report (max changes this round)' && pa.agentInsight === 'Search pays most: 5 pts a task · http works 100% (10 runs) · best hour: 09:00' && /^2 in · 2 learned · Search: use the hidden frame \(entered\)/.test(pa.agentLast),
  JSON.stringify({ shown: pa.agentShown, round: pa.agentRound, learned: pa.agentLearned, insight: pa.agentInsight, last: pa.agentLast.slice(0, 120) }));
await a.ctx.close();

// 3. the suspended popup: the appeal helper, the I'm back button and the copy button
const b = await openPopup(suspendedPayload, true);
const pb = await b.page.evaluate(readPopup);
add('popupSuspended', pb.pill === 'suspended' && pb.pillState === 'suspended' && pb.suspShown === true && pb.appealShown === true && pb.suspBackShown === true && pb.warmupShown === false && pb.status === 'Account suspended — automation stopped' && pb.statusTone === 'bad',
  JSON.stringify({ pill: pb.pill, susp: pb.suspShown, appeal: pb.appealShown, back: pb.suspBackShown, warmup: pb.warmupShown, status: pb.status }));
await b.page.click('#appealCopy');
await b.page.waitForTimeout(300);
const copyRes = await b.page.evaluate(async () => {
  let clip = '';
  try { clip = await navigator.clipboard.readText(); } catch (e) { clip = 'ERR ' + e; }
  return { label: document.getElementById('appealCopy').textContent, clip: clip };
});
add('popupAppealCopy', copyRes.label === 'copied ✓' && /^Hello Microsoft Rewards Support,/.test(copyRes.clip) && /\[THE EMAIL OF THE ACCOUNT\]$/.test(copyRes.clip),
  JSON.stringify({ label: copyRes.label, clip: copyRes.clip.slice(0, 40) }));
await b.page.click('#suspBack');
await b.page.waitForTimeout(300);
const backLog = await b.page.evaluate(() => (window.__popupLog || []).filter((m) => m && m.t === 'ra-cmd'));
add('popupBack', backLog.length === 1 && backLog[0].cmd === 'back', JSON.stringify(backLog));
await b.ctx.close();

await browser.close();

const ok = checks.length >= 8 && checks.every((c) => c.ok === true) && errors.length === 0;
const out = { ok: ok, edge: edgeVer, at: '2026-12-25', browser: version, version: (payload && payload.version) || '', checks: checks, errors: errors };
fs.writeFileSync(outFile, JSON.stringify(out, null, 1) + '\n');
for (const c of checks) console.log((c.ok ? 'ok   ' : 'FAIL ') + c.name + (c.ok ? '' : '  ' + c.detail));
console.log('popup-gate: ' + (ok ? 'PASS' : 'FAIL') + ' edge=' + edgeVer + ' browser=' + version + ' checks=' + checks.filter((c) => c.ok).length + '/' + checks.length + ' errors=' + errors.length);
process.exitCode = ok ? 0 : 1;
