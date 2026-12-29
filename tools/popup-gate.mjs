// 3.4.0: the real Edge headless check for the extension popup.
// It loads the userscript in Edge 159 headless on a local fixture page (offline,
// no live Bing or Rewards calls), takes the real status payload from
// window.__RA_EXT_HOOK__.status() (warm-up, health, forecast, streak risk, goal,
// agent, appeal) and opens extension/popup.html with a small chrome shim that
// returns that payload. It checks the popup DOM, the 1-click onboarding and the
// streak risk button, and writes popup-gate.json.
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
  // 3.9.0: the gate runs on a fixed clock (Dec 25, 2026, noon local) so the
  // day counts and the dates in the checks never depend on when it runs.
  window.__RA_GATE__ = true;
  let fixedNow = new Date(2026, 11, 25, 12, 0, 0, 0).getTime();
  const RealDate = Date;
  class FakeDate extends RealDate {
    constructor(...args) { if (args.length === 0) super(fixedNow); else super(...args); }
    static now() { return fixedNow; }
  }
  window.Date = FakeDate;
  window.__raAdvance = (ms) => { fixedNow += Number(ms) || 0; };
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
  const pts = {};
  for (let b = 13; b >= 0; b -= 1) {
    const d = new Date(now);
    d.setDate(d.getDate() - b);
    const k = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
    pts[k] = { points: 9346 - b * 120, lifetime: 50120 - b * 120, today: 120 };
  }
  set('ra_pts_v1', pts);
  set('ra_goal_v1', { kind: 'reward', id: 'gp1', title: '1 month Game Pass Ultimate', points: 15000 });
  set('ra_catalog_v1', { at: now, items: [{ id: 'gc5', title: '$5 gift card', points: 6500 }, { id: 'xbox10', title: '$10 Xbox gift card', points: 12000 }] });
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
  window.__RA_EXT__ = '3.49.0';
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

const chromeShim = ({ payload, version, suspended, noTab, update }) => {
  window.__popupLog = [];
  window.close = () => { window.__popupLog.push({ t: 'close' }); };
  const answer = (msg, cb) => {
    window.__popupLog.push(msg);
    let res = null;
    if (msg.t === 'ra-version') res = { version: version };
    else if (msg.t === 'ra-status') res = noTab ? { ok: false } : { ok: true, status: payload, injected: true, href: 'https://www.bing.com/' };
    else if (msg.t === 'ra-suspend-check') res = { suspended: !!suspended, rec: null };
    else if (msg.t === 'ra-menu-list') res = { ok: true, list: [{ id: 1, name: 'Run daily tasks now' }, { id: 2, name: 'Run AI agent round now' }] };
    else if (msg.t === 'ra-cmd') res = { ok: true };
    else if (msg.t === 'ra-update-check') res = update || { state: 'same' };
    if (typeof cb === 'function') setTimeout(() => cb(res), 0);
    return Promise.resolve(res);
  };
  window.chrome = {
    runtime: { lastError: null, sendMessage: (m, cb) => answer(m, cb), getManifest: () => ({ version: version }), getURL: (p) => 'chrome-extension://test/' + p, onMessage: { addListener: () => {} } },
    tabs: {
      query: (q, cb) => { const tabs = noTab ? [] : [{ id: 1, url: 'https://www.bing.com/', active: true }]; if (typeof cb === 'function') setTimeout(() => cb(tabs), 0); return Promise.resolve(tabs); },
      sendMessage: (id, m, cb) => answer(m, cb),
      create: (o) => { window.__popupLog.push({ t: 'tabs.create', url: o && o.url }); return Promise.resolve({}); },
      update: () => Promise.resolve({}),
      reload: () => Promise.resolve({})
    },
    storage: { local: { get: (keys, cb) => { const all = {}; if (update) all.ra_update_v1 = update; if (typeof cb === 'function') setTimeout(() => cb(all), 0); return Promise.resolve(all); } } }
  };
};

const readPopup = () => {
  const $ = (id) => document.getElementById(id);
  const shown = (id) => { const n = $(id); return !!n && !n.hidden && n.getClientRects().length > 0; };
  const txt = (id) => { const n = $(id); return n ? n.textContent : ''; };
  const pips = Array.from(document.querySelectorAll('#warmupDays .warmup-pip')).map((n) => n.textContent + ':' + n.className);
  const parts = Array.from(document.querySelectorAll('#healthParts .health-part')).map((n) => n.getAttribute('data-part') + ':' + n.querySelector('.health-part-val').textContent);
  const bars = Array.from(document.querySelectorAll('#forecastBars .forecast-bar')).map((n) => n.className + '|' + (n.querySelector('i') ? n.querySelector('i').style.height : ''));
  return {
    ver: txt('ver'), upd: txt('upd'), pill: txt('pill'), pillState: $('pill') ? $('pill').getAttribute('data-state') : '', tier: txt('tier'), tierShown: shown('tier'), tierTitle: $('tier') ? $('tier').title : '',
    today: txt('today'), left: txt('left'), dset: txt('dset'), claim: txt('claim'),
    plan: txt('plan'), planShown: shown('plan'), planDone: $('plan') ? $('plan').getAttribute('data-done') : '',
    compact: $('wrap') ? $('wrap').classList.contains('compact') : false, miniPressed: $('mini') ? $('mini').getAttribute('aria-pressed') : '', trend: $('trendLine') ? $('trendLine').getAttribute('points') : '',
    tierBarShown: shown('tierBar'), tierBarWidth: $('tierBarFill') ? $('tierBarFill').style.width : '',
    railShown: shown('rail'), railWidth: $('railFill') ? $('railFill').style.width : '', railTitle: $('rail') ? $('rail').title : '', railHit: $('rail') ? $('rail').classList.contains('hit') : false,
    metaShown: shown('meta'), meta: txt('meta'),
    warmupShown: shown('warmup'), warmupDay: txt('warmupDay'), warmupLine: txt('warmupLine'), warmupFill: $('warmupFill') ? $('warmupFill').style.width : '', warmupTitle: $('warmupRail') ? $('warmupRail').title : '', warmupPips: pips,
    healthShown: shown('health'), healthScore: txt('healthScore'), healthLevel: txt('healthLevel'), healthFill: $('healthFill') ? $('healthFill').style.width : '', healthParts: parts, healthWarnShown: shown('healthWarn'), healthWarn: txt('healthWarn'),
    forecastShown: shown('forecast'), forecastAvg: txt('forecastAvg'), forecastLine: txt('forecastLine'), forecastBars: bars,
    goalShown: shown('goal'), goalTitle: txt('goalTitle'), goalPct: txt('goalPct'), goalFill: $('goalFill') ? $('goalFill').style.width : '', goalLine: txt('goalLine'),
    weekShown: shown('week'), weekTitle: txt('weekTitle'), weekRange: txt('weekRange'), weekDelta: txt('weekDelta'), weekDeltaKind: $('weekDelta') ? $('weekDelta').getAttribute('data-kind') : '',
    weekBars: Array.from(document.querySelectorAll('#weekBars .week-bar')).map((n) => n.className + '|' + (n.querySelector('i') ? n.querySelector('i').style.height : '')).concat(String($('weekBars') ? $('weekBars').hidden : '')), weekThis: txt('weekThis'), weekThisLabel: txt('weekThisLabel'), weekPrev: txt('weekPrev'), weekPrevLabel: txt('weekPrevLabel'), weekBest: txt('weekBest'), weekBestLabel: txt('weekBestLabel'), weekStreak: txt('weekStreak'), weekStreakRisk: $('weekStreak') ? $('weekStreak').getAttribute('data-risk') : '', weekView: txt('weekView'), weekCopy: txt('weekCopy'), weekSay: txt('weekSay'),
    weekGoalShown: shown('weekGoal'), weekGoalKind: $('weekGoal') ? $('weekGoal').getAttribute('data-kind') : '', weekGoalTitle: txt('weekGoalTitle'), weekGoalPct: txt('weekGoalPct'), weekGoalFill: $('weekGoalFill') ? $('weekGoalFill').style.width : '', weekGoalLine: txt('weekGoalLine'), weekGoalBtn: txt('weekGoalBtn'), weekGoalBtnShown: shown('weekGoalBtn'), weekTargetShown: shown('weekTarget'), weekTargetHit: $('weekTarget') ? $('weekTarget').getAttribute('data-hit') : '', weekTargetPct: txt('weekTargetPct'), weekTargetFill: $('weekTargetFill') ? $('weekTargetFill').style.width : '', weekTargetLine: txt('weekTargetLine'),
    moneyShown: shown('money'), moneyRate: txt('moneyRate'), moneyMonth: txt('moneyMonth'), moneyWeek: txt('moneyWeek'), moneyTotal: txt('moneyTotal'),
    quickPressed: $('quick') ? $('quick').getAttribute('aria-pressed') : '', quickOn: $('quick') ? $('quick').classList.contains('on') : false, quickDisabled: $('quick') ? $('quick').disabled : null,
    streakShown: shown('streakline'), streakText: txt('streakline'), streakLevel: $('streakline') ? $('streakline').getAttribute('data-level') : '',
    restoreShown: shown('restore'), restoreLine: txt('restoreLine'), restoreSteps: Array.from(document.querySelectorAll('#restoreSteps li')).map((n) => n.textContent), restoreLink: document.querySelector('.restore-link') ? document.querySelector('.restore-link').getAttribute('href') : '', restoreCopy: txt('restoreCopy'), restoreSay: txt('restoreSay'),
    projShown: shown('forecastProj'), projText: txt('forecastProj'),
    sourcesShown: shown('sources'), sourcesSum: txt('sourcesSum'), sourcesFoot: txt('sourcesFoot'), sourcesCopy: txt('sourcesCopy'), sourcesSay: txt('sourcesSay'), rateline: txt('rateline'),
    sourcesRows: Array.from(document.querySelectorAll('#sourcesList .sources-row')).map((n) => n.querySelector('.sources-label').textContent + '|' + n.querySelector('.sources-pts').textContent + '|' + (n.querySelector('.sources-bar i') ? n.querySelector('.sources-bar i').style.width : '')),
    updateShown: shown('update'), updateState: txt('updateState'), updateStateKind: $('updateState') ? $('updateState').getAttribute('data-state') : '', updateLine: txt('updateLine'), updateMeta: txt('updateMeta'), updateNowShown: shown('updateNow'), updateNow: txt('updateNow'), updateCheck: txt('updateCheck'), updateWhats: Array.from(document.querySelectorAll('#updateWhatsList li')).map((n) => n.textContent),
    riskShown: shown('risk'), riskLevel: $('risk') ? $('risk').getAttribute('data-level') : '', riskTitle: txt('riskTitle'), riskTime: txt('riskTime'), riskSub: txt('riskSub'), riskNoteShown: shown('riskNote'), riskNote: txt('riskNote'), riskCta: txt('riskCta'),
    onboardShown: shown('onboard'), onboardSub: txt('onboardSub'), ob1: $('ob1') ? $('ob1').className : '', ob2: $('ob2') ? $('ob2').className : '', ob2Text: txt('ob2Text'), ob3: $('ob3') ? $('ob3').className : '', obOpen: txt('obOpen'),
    agentShown: shown('agent'), agentRound: txt('agentRound'), agentLearned: txt('agentLearned'), agentInsight: txt('agentInsight'), agentLast: txt('agentLast'),
    repoLineShown: shown('repoLine'), repoLine: txt('repoLine'), repoLineTitle: $('repoLine') ? $('repoLine').title : '',
    suspShown: shown('susp'), appealShown: shown('appeal'), suspBackShown: shown('suspBack'), status: txt('status'), statusTone: $('status') ? $('status').getAttribute('data-tone') : '',
    menuCount: document.querySelectorAll('#menu button').length,
    badge: (window.__popupLog || []).filter((m) => m && m.t === 'ra-badge').map((m) => m.status)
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
  const pacKey = (ms) => { const p = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Los_Angeles', year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(new Date(ms)); const g = (t) => (p.find((x) => x.type === t) || {}).value || ''; return g('year') + '-' + g('month') + '-' + g('day'); };
  const resetAt = (ms) => { let lo = ms; let hi = ms + 26 * 3600000; const k = pacKey(ms); while (hi - lo > 1000) { const mid = Math.floor((lo + hi) / 2); if (pacKey(mid) === k) lo = mid; else hi = mid; } return hi; };
  const realNow = Date.now;
  const offset = resetAt(realNow()) - 12 * 3600000 - realNow();
  Date.now = () => realNow() + offset;
  A.stats.today = 120; A.stats.points = 9346; A.stats.desktop = 40; A.stats.desktopMax = 200; A.stats.mobile = 0; A.stats.mobileMax = 0;
  A.stats.claimable = 423; A.stats.dailySetDone = 1; A.stats.dailySetMax = 3; A.stats.streak = 111; A.stats.signedIn = true;
  const st = window.__RA_EXT_HOOK__.status();
  Date.now = realNow;
  return st;
});
add('payload', !!payload && payload.version === '3.49.0' && payload.today === 120 && payload.points === 9346 && payload.left === 32 && payload.leftPoints === 160 && payload.claimable === 423 && payload.dailySetDone === 1 && payload.dailySetMax === 3 && payload.streak === 111 && payload.suspended === false && !!payload.warmup && payload.warmup.day === 1 && payload.warmup.maxSearches === 10 && payload.daySearches === 0 && !!payload.health && payload.health.score === 75 && payload.health.level === 'ok' && /^too fast: searches 5 s apart/.test(payload.health.warn) && !!payload.agent && payload.agent.round === 1 && payload.agent.version === 2 && /^learned: More activities/.test(payload.agent.learnedLine) && /^Search pays most: 5 pts a task · http works 100% \(10 runs\) · best hour: 09:00$/.test(payload.agent.insightLine) && payload.guard === null && !!payload.forecast && payload.forecast.avg === 120 && payload.forecast.days.length === 14 && payload.forecast.gift.title === '$5 gift card' && payload.forecast.gift.points === 6500 && payload.forecast.gift.reached === true && payload.forecast.text === 'next gift card: $5 gift card (6,500 pts) — ready now' && !!payload.goal && payload.goal.title === '1 month Game Pass Ultimate' && payload.goal.missing === 5654 && payload.goal.need === 15000 && payload.goal.percent === 62.3 && payload.goal.reached === false && /^at this pace: 15,000 pts on (Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec) \d{1,2}(, \d{4})? · 48 days to go$/.test(payload.goal.forecast) && !!payload.week && payload.week.thisWeek === 840 && payload.week.lastWeek === 840 && payload.week.delta === 0 && payload.week.deltaKind === 'same' && payload.week.deltaText === 'same as last week' && payload.week.best.earned === 120 && payload.week.streakDays === 111 && !!payload.week.goal && payload.week.goal.title === '1 month Game Pass Ultimate' && payload.week.goal.percent === 62.3 && payload.week.goal.days === 48 && payload.week.goal.pctText === '62%' && payload.week.goal.line === '5,654 pts to go ≈ $4.71 · ~48 days at 120/day' && payload.week.goal.moneyText === '≈ $4.71' && !!payload.money && payload.money.rate.perDollar === 1200 && payload.money.rate.live === true && payload.money.rate.text === '1,200 pts ≈ $1' && payload.money.month.points === 1680 && payload.money.month.text === '≈ $1.40' && payload.money.week.points === 840 && payload.money.week.text === '≈ $0.70' && payload.money.total.points === 9346 && payload.money.total.text === '≈ $7.79' && payload.money.text === 'this month ≈ $1.40 · this week ≈ $0.70 · total ≈ $7.79 · 1,200 pts ≈ $1' && !!payload.month && payload.month.thisMonth === 1680 && payload.month.lastMonth === 0 && payload.month.deltaKind === 'first' && payload.month.deltaText === 'first month' && payload.month.monthDays.length === 25 && !!payload.month.goal && payload.month.goal.moneyText === '≈ $4.71' && payload.month.goal.line === '5,654 pts to go ≈ $4.71 · ~48 days at 120/day' && !!payload.weekDays && typeof payload.weekDays === 'object' && !!payload.year && payload.year.range === '2026' && payload.year.thisYear === 1680 && payload.year.lastYear === 0 && payload.year.days === 14 && payload.year.avg === 120 && payload.year.deltaKind === 'first' && payload.year.deltaText === 'first year' && payload.year.best.earned === 120 && payload.year.bestMonth.label === 'Dec' && payload.year.bestMonth.earned === 1680 && payload.year.yearMonths.length === 12 && payload.year.yearMonths[11].earned === 1680 && payload.year.yearMonths[11].current === true && payload.year.streakDays === 111 && !!payload.year.goal && payload.year.goal.moneyText === '≈ $4.71' && payload.year.goal.line === '5,654 pts to go ≈ $4.71 · ~48 days at 120/day' && payload.year.text === 'this year +1,680 pts · avg 120/day · first year · best month Dec 1,680 pts · streak 111 days' && payload.goal.moneyText === '≈ $4.71' && !!payload.quiet && payload.quiet.on === false && payload.quiet.from === 0 && payload.quiet.to === 7 && payload.quiet.active === false && payload.quiet.until === 0 && !!payload.target && payload.target.on === false && payload.target.points === 0 && payload.target.hit === false && !!payload.weekend && payload.weekend.on === false && payload.weekend.active === false && payload.weekend.until === 0 && payload.pausedUntil === 0 && payload.pausedKind === '' && payload.snoozeMin === 60 && !!payload.weekTarget && payload.weekTarget.on === false && payload.weekTarget.points === 0 && payload.weekTarget.hit === false && payload.weekTarget.weekPoints === 840 && !!payload.tier && payload.tier.on === false && Array.isArray(payload.whatsNew) && payload.whatsNew.length === 3 && payload.whatsNew[0].v === '3.49.0' && payload.whatsNew[0].text === 'repo agent: header fix, cooldown, context rates, explore' && payload.whatsNew[1].v === '3.48.0' && payload.whatsNew[1].text === 'repo agent: observe, decide, act, learn' && payload.whatsNew[2].v === '3.47.0' && payload.whatsNew[2].text === 'goal milestones, copy sources, small fixes',
  JSON.stringify({ version: payload && payload.version, today: payload && payload.today, left: payload && payload.left, leftPoints: payload && payload.leftPoints, warmup: payload && payload.warmup, daySearches: payload && payload.daySearches, health: payload && payload.health && { score: payload.health.score, level: payload.health.level, warn: payload.health.warn }, guard: payload && payload.guard, forecast: payload && payload.forecast && { avg: payload.forecast.avg, gift: payload.forecast.gift, text: payload.forecast.text }, goal: payload && payload.goal, week: payload && payload.week && { thisWeek: payload.week.thisWeek, lastWeek: payload.week.lastWeek, deltaText: payload.week.deltaText, best: payload.week.best, streak: payload.week.streakDays, goal: payload.week.goal }, whatsNew: payload && payload.whatsNew, quiet: payload && payload.quiet, agent: payload && payload.agent && { round: payload.agent.round, learned: payload.agent.learnedLine, insight: payload.agent.insightLine } }));

// the low balance payload: the forecast shows the date the next gift card is reached
const payloadLow = await page.evaluate(() => {
  const A = window.__RA_AGENT__;
  A.stats.points = 3200;
  A.render();
  const st = window.__RA_EXT_HOOK__.status();
  A.stats.points = 9346;
  A.render();
  return st;
});
add('payloadForecast', !!payloadLow && !!payloadLow.forecast && payloadLow.forecast.gift.missing === 3300 && payloadLow.forecast.gift.days === 28 && payloadLow.forecast.gift.reached === false && /^next gift card: \$5 gift card \(6,500 pts\) → (Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec) \d{1,2}(, \d{4})? · 28 days at \+120\/day$/.test(payloadLow.forecast.text) && payloadLow.forecast.gift.date.length === 10,
  JSON.stringify(payloadLow && payloadLow.forecast && { gift: payloadLow.forecast.gift, text: payloadLow.forecast.text }));

// the streak risk payload: late in the Bing day with 0 points today
const payloadRisk = await page.evaluate(() => {
  const A = window.__RA_AGENT__;
  const pacKey = (ms) => { const p = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Los_Angeles', year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(new Date(ms)); const g = (t) => (p.find((x) => x.type === t) || {}).value || ''; return g('year') + '-' + g('month') + '-' + g('day'); };
  const resetAt = (ms) => { let lo = ms; let hi = ms + 26 * 3600000; const k = pacKey(ms); while (hi - lo > 1000) { const mid = Math.floor((lo + hi) / 2); if (pacKey(mid) === k) lo = mid; else hi = mid; } return hi; };
  const realNow = Date.now;
  const offset = resetAt(realNow()) - 30 * 60000 - realNow();
  Date.now = () => realNow() + offset;
  const keep = { today: A.stats.today, streakProtection: A.stats.streakProtection };
  A.stats.today = 0;
  A.stats.streakProtection = { on: false, days: 0 };
  A.render();
  const st = window.__RA_EXT_HOOK__.status();
  A.stats.today = keep.today;
  A.stats.streakProtection = keep.streakProtection;
  Date.now = realNow;
  A.render();
  return st;
});
add('payloadRisk', !!payloadRisk && !!payloadRisk.guard && payloadRisk.guard.level === 'risk' && payloadRisk.guard.title === 'streak at risk' && payloadRisk.guard.sub === 'today 0 pts — do the daily set first' && payloadRisk.guard.zero === true && payloadRisk.guard.cards === 'daily set: 2 cards left' && payloadRisk.guard.prot === 'protection is off' && payloadRisk.guard.protWarn === true && /^resets in \d+m \d\ds$/.test(payloadRisk.guard.time || ''),
  JSON.stringify(payloadRisk && payloadRisk.guard));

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
const openPopup = async (pl, sus, noTab, upd) => {
  const ctx = await browser.newContext({ bypassCSP: true, viewport: { width: 420, height: 760 }, userAgent: edgeUa });
  try { await ctx.grantPermissions(['clipboard-read', 'clipboard-write']); } catch (e) { /* optional */ }
  const p = await ctx.newPage();
  p.on('pageerror', (e) => errors.push('popup: ' + String(e).slice(0, 200)));
  await p.addInitScript(chromeShim, { payload: pl, version: '3.49.0', suspended: sus, noTab: !!noTab, update: upd || null });
  await p.goto(popupUrl, { waitUntil: 'domcontentloaded', timeout: 60000 });
  await p.waitForFunction(() => document.getElementById('ver') && document.getElementById('ver').textContent === 'v3.49.0', null, { timeout: 15000 });
  await p.waitForTimeout(400);
  return { ctx: ctx, page: p };
};

const a = await openPopup(payload, false);
const pa = await a.page.evaluate(readPopup);
add('popup', pa.ver === 'v3.49.0' && pa.upd === 'v3.49.0 · up to date' && pa.pill === 'idle' && pa.pillState === 'idle' && pa.today === '120' && pa.left === '160 pts' && pa.dset === '1/3' && pa.claim === '423 pts' && pa.railShown === true && pa.railWidth === '43%' && pa.railTitle === 'today 120 of 280 pts' && pa.metaShown === true && pa.meta === 'streak 111 days · 9,346 pts' && pa.suspShown === false && pa.appealShown === false && pa.suspBackShown === false && pa.onboardShown === false && pa.riskShown === false && pa.menuCount === 2 && pa.weekTargetShown === false && pa.tierShown === false,
  JSON.stringify({ ver: pa.ver, upd: pa.upd, pill: pa.pill, today: pa.today, left: pa.left, dset: pa.dset, claim: pa.claim, rail: [pa.railShown, pa.railWidth, pa.railTitle], meta: pa.meta, onboard: pa.onboardShown, risk: pa.riskShown, menu: pa.menuCount }));
// 3.38.0: the popup shows the today plan from the hook payload
add('popupPlan', pa.planShown === true && !!payload.plan && pa.plan === payload.plan.text && payload.plan.left >= 1 && payload.plan.ready === true && pa.plan.length > 0 && pa.planDone === 'false',
  JSON.stringify({ plan: pa.plan, payloadPlan: payload.plan, planDone: pa.planDone }));
// 3.38.0: all done today: the plan line turns into a green tick
const pd = await openPopup(Object.assign({}, payload, { plan: { left: 0, text: 'all done for today', ready: true } }), false);
const pdRead = await pd.page.evaluate(readPopup);
add('popupDone', pdRead.planShown === true && pdRead.plan === '✓ all done today' && pdRead.planDone === 'true' && pdRead.tierBarShown === false,
  JSON.stringify({ plan: pdRead.plan, planDone: pdRead.planDone, tierBar: pdRead.tierBarShown }));
await pd.ctx.close();
// 3.38.0: the compact popup and the trend line
add('popupTrend', !!pa.trend && pa.trend.split(' ').length >= 10 && /^\d/.test(pa.trend),
  JSON.stringify(String(pa.trend).slice(0, 90)));
const cm = await openPopup(payload, false);
await cm.page.click('#mini');
await cm.page.waitForTimeout(250);
const cmOn = await cm.page.evaluate(readPopup);
await cm.page.click('#mini');
await cm.page.waitForTimeout(250);
const cmOff = await cm.page.evaluate(readPopup);
add('popupCompact', cmOn.compact === true && cmOn.miniPressed === 'true' && cmOff.compact === false && cmOff.miniPressed === 'false' && cmOn.trend.split(' ').length >= 10,
  JSON.stringify({ on: [cmOn.compact, cmOn.miniPressed], off: [cmOff.compact, cmOff.miniPressed] }));
// 3.39.0: the popup fits a small window (320 x 480): no sideways scroll, the head stays on top
const sctx = await browser.newContext({ bypassCSP: true, viewport: { width: 320, height: 480 }, userAgent: edgeUa });
const sp = await sctx.newPage();
sp.on('pageerror', (e) => errors.push('popup small: ' + String(e).slice(0, 200)));
await sp.addInitScript(chromeShim, { payload: payload, version: '3.49.0', suspended: false, noTab: false, update: { state: 'same' } });
await sp.goto(popupUrl, { waitUntil: 'domcontentloaded', timeout: 60000 });
await sp.waitForFunction(() => document.getElementById('ver') && document.getElementById('ver').textContent === 'v3.49.0', null, { timeout: 15000 });
await sp.waitForTimeout(400);
const sm = await sp.evaluate(() => {
  const doc = document.documentElement;
  const keys = document.getElementById('keys');
  const kb = keys ? keys.getBoundingClientRect() : null;
  const head = document.querySelector('.head');
  const hb = head ? head.getBoundingClientRect() : null;
  const over = [];
  document.querySelectorAll('.wrap *').forEach((n) => {
    const b = n.getBoundingClientRect();
    if (b.width === 0 || b.height === 0) return;
    if (b.right > doc.clientWidth + 1) over.push(n.id || n.className || n.tagName);
  });
  return { clientW: doc.clientWidth, scrollW: doc.scrollWidth, bodyW: Math.round(document.body.getBoundingClientRect().width), keysRight: kb ? Math.round(kb.right) : 0, keysW: kb ? Math.round(kb.width) : 0, headPos: head ? getComputedStyle(head).position : '', headTop: hb ? Math.round(hb.top) : -1, over: over.slice(0, 5) };
});
await sp.evaluate(() => window.scrollTo(0, 300));
await sp.waitForTimeout(150);
const smHead = await sp.evaluate(() => Math.round(document.querySelector('.head').getBoundingClientRect().top));
add('popupSmall', sm.scrollW <= sm.clientW && sm.bodyW <= sm.clientW && sm.over.length === 0 && sm.headPos === 'sticky' && sm.headTop === 0 && smHead === 0 && sm.keysW > 60 && sm.keysRight <= sm.clientW,
  JSON.stringify({ sm: sm, smHead: smHead }));
await sctx.close();
await cm.ctx.close();
// 3.13.0: the level in the popup header: Gold with the cap and the coupon in the title
const payloadTier = Object.assign({}, payload, { tier: { on: true, name: 'Gold', level: 3, cap: 60, coupon: 200, line: '60 pts/day from searches · coupon 200 pts off one reward this month' } });
const tr = await openPopup(payloadTier, false);
const ptr = await tr.page.evaluate(readPopup);
add('popupTier', ptr.tierShown === true && ptr.tier === 'Gold' && ptr.tierTitle === '60 pts/day from searches · coupon 200 pts off one reward this month' && ptr.ver === 'v3.49.0',
  JSON.stringify({ shown: ptr.tierShown, tier: ptr.tier, title: ptr.tierTitle, ver: ptr.ver }));
await tr.ctx.close();
// 3.14.0: the level progress in the popup title: the monthly points to the next level
const payloadTierNext = Object.assign({}, payload, { tier: { on: true, name: 'Member', level: 1, cap: 15, coupon: 0, line: '15 pts/day from searches' }, tierNext: { on: true, next: 'Silver', need: 500, have: 160, left: 340, pct: 32, bonus: 60, line: 'Silver at 500 pts this month · 340 to go' } });
const tnp = await openPopup(payloadTierNext, false);
const ptn = await tnp.page.evaluate(readPopup);
add('popupTierNext', ptn.tierShown === true && ptn.tier === 'Member' && ptn.tierTitle === '15 pts/day from searches · Silver at 500 pts this month · 340 to go' && ptn.tierBarShown === true && ptn.tierBarWidth === '32%',
  JSON.stringify({ shown: ptn.tierShown, tier: ptn.tier, title: ptn.tierTitle }));
await tnp.ctx.close();
// 3.9.0: quiet hours: the pill says quiet hours and the status line says when the run comes back
const payloadQuiet = Object.assign({}, payload, { running: true, paused: '', dailyOnly: false, status: 'Quiet hours · resumes at 07:00 (4 h 12 min).', quiet: { on: true, from: 0, to: 7, active: true, until: Date.now() + 4 * 3600000 } });
const q = await openPopup(payloadQuiet, false);
const pq = await q.page.evaluate(readPopup);
add('popupQuiet', pq.pill === 'quiet hours' && pq.pillState === 'quiet' && pq.status === 'Quiet hours · resumes at 07:00 (4 h 12 min).' && pq.statusTone === 'ok',
  JSON.stringify({ pill: pq.pill, pillState: pq.pillState, status: pq.status, tone: pq.statusTone }));
await q.ctx.close();
// 3.10.0: the daily target: the pill says target reached and the rail follows the target
const payloadTarget = Object.assign({}, payload, { today: 160, leftPoints: 0, left: 0, running: false, paused: '', dailyOnly: false, status: 'Daily target reached · 150 pts · resumes after reset.', target: { on: true, points: 150, hit: true } });
const t = await openPopup(payloadTarget, false);
const pt = await t.page.evaluate(readPopup);
add('popupTarget', pt.pill === 'target reached' && pt.pillState === 'target' && pt.status === 'Daily target reached · 150 pts · resumes after reset.' && pt.railShown === true && pt.railWidth === '100%' && pt.railTitle === 'today 160 of 150 pts · daily target' && pt.railHit === true,
  JSON.stringify({ pill: pt.pill, pillState: pt.pillState, status: pt.status, rail: [pt.railShown, pt.railWidth, pt.railTitle, pt.railHit] }));
await t.ctx.close();
// 3.10.0: weekend off: the pill says weekend off while the weekend is active
const payloadWeekend = Object.assign({}, payload, { running: true, paused: '', dailyOnly: false, status: 'Weekend off · resumes Mon 00:00 (1d 12h 00m).', weekend: { on: true, active: true, until: Date.now() + 36 * 3600000 } });
const w = await openPopup(payloadWeekend, false);
const pw = await w.page.evaluate(readPopup);
add('popupWeekend', pw.pill === 'weekend off' && pw.pillState === 'weekend' && pw.status === 'Weekend off · resumes Mon 00:00 (1d 12h 00m).' && pw.statusTone === 'ok',
  JSON.stringify({ pill: pw.pill, pillState: pw.pillState, status: pw.status, tone: pw.statusTone }));
await w.ctx.close();
// 3.11.0: snooze: the pill says paused 1h and the status line says when it comes back
const payloadSnooze = Object.assign({}, payload, { running: false, paused: '', autoPaused: true, pausedKind: 'snooze', pausedUntil: Date.now() + 3600000, dailyOnly: false, status: 'Paused for 1 hour · resumes at 13:00 (1h 00m).' });
const sn = await openPopup(payloadSnooze, false);
const ps = await sn.page.evaluate(readPopup);
add('popupSnooze', ps.pill === 'paused 1h' && ps.pillState === 'snooze' && ps.status === 'Paused for 1 hour · resumes at 13:00 (1h 00m).' && ps.statusTone === '',
  JSON.stringify({ pill: ps.pill, pillState: ps.pillState, status: ps.status, tone: ps.statusTone }));
await sn.ctx.close();
// 3.12.0: snooze presets: 15 min says paused 15m
const payloadSnooze15 = Object.assign({}, payload, { running: false, paused: '', autoPaused: true, pausedKind: 'snooze', snoozeMin: 15, pausedUntil: Date.now() + 900000, dailyOnly: false, status: 'Paused for 15 min · resumes at 13:15 (14m 59s).' });
const s15 = await openPopup(payloadSnooze15, false);
const ps15 = await s15.page.evaluate(readPopup);
add('popupSnooze15', ps15.pill === 'paused 15m' && ps15.pillState === 'snooze' && ps15.status === 'Paused for 15 min · resumes at 13:15 (14m 59s).' && ps15.statusTone === '',
  JSON.stringify({ pill: ps15.pill, pillState: ps15.pillState, status: ps15.status, tone: ps15.statusTone }));
await s15.ctx.close();
// 3.11.0: weekly target: the pill says weekly target while the week is hit
const payloadWeekHit = Object.assign({}, payload, { running: false, paused: '', dailyOnly: false, status: 'Weekly target reached · 900 pts · resumes Mon 00:00 (2d 11h 59m).', weekTarget: { on: true, points: 900, hit: true, weekPoints: 900 } });
const wh = await openPopup(payloadWeekHit, false);
const pwh = await wh.page.evaluate(readPopup);
add('popupWeekTarget', pwh.pill === 'weekly target' && pwh.pillState === 'week' && pwh.status === 'Weekly target reached · 900 pts · resumes Mon 00:00 (2d 11h 59m).' && pwh.statusTone === '' && pwh.weekTargetShown === true && pwh.weekTargetHit === 'true' && pwh.weekTargetPct === '100%' && pwh.weekTargetFill === '100%' && pwh.weekTargetLine === '900 of 900 pts · hit',
  JSON.stringify({ pill: pwh.pill, pillState: pwh.pillState, status: pwh.status, tone: pwh.statusTone }));
await wh.ctx.close();
// 3.12.0: the weekly target line shows the progress while the week is not hit yet
const payloadWeekLow = Object.assign({}, payload, { running: false, paused: '', dailyOnly: false, status: 'Weekly target reached · 900 pts · resumes Mon 00:00 (2d 11h 59m).', weekTarget: { on: true, points: 900, hit: false, weekPoints: 840 } });
const wl = await openPopup(payloadWeekLow, false);
const pwl = await wl.page.evaluate(readPopup);
add('popupWeekTargetLine', pwl.weekTargetShown === true && pwl.weekTargetHit === 'false' && pwl.weekTargetPct === '93%' && pwl.weekTargetFill === '93%' && pwl.weekTargetLine === '840 of 900 pts · 60 to go' && pwl.pill === 'idle',
  JSON.stringify({ shown: pwl.weekTargetShown, hit: pwl.weekTargetHit, pct: pwl.weekTargetPct, fill: pwl.weekTargetFill, line: pwl.weekTargetLine, pill: pwl.pill }));
await wl.ctx.close();
add('popupWarmup', pa.warmupShown === true && pa.warmupDay === 'day 1 of 3' && pa.warmupLine === '10 searches today · gaps 2–4 min · daily set and claim only' && pa.warmupFill === '0%' && pa.warmupTitle === 'today 0 of 10 searches' && pa.warmupPips.length === 3 && /^day 1:.*\bon\b/.test(pa.warmupPips[0]) && /^day 2:/.test(pa.warmupPips[1]),
  JSON.stringify({ shown: pa.warmupShown, day: pa.warmupDay, line: pa.warmupLine, fill: pa.warmupFill, title: pa.warmupTitle, pips: pa.warmupPips }));
add('popupHealth', pa.healthShown === true && pa.healthScore === '75' && pa.healthLevel === 'ok' && pa.healthFill === '75%' && pa.healthParts.join('|') === 'gaps:0|fails:25|speed:25|hours:25' && pa.healthWarnShown === true && pa.healthWarn === 'too fast: searches 5 s apart (safe 45 s or more)',
  JSON.stringify({ shown: pa.healthShown, score: pa.healthScore, level: pa.healthLevel, fill: pa.healthFill, parts: pa.healthParts, warn: pa.healthWarn }));
add('popupForecast', pa.forecastShown === true && pa.forecastAvg === '+120 pts/day' && pa.forecastBars.length === 14 && pa.forecastBars.every((b) => /hit\|/.test(b)) && /now/.test(pa.forecastBars[13]) && pa.forecastLine === 'next gift card: $5 gift card (6,500 pts) — ready now',
  JSON.stringify({ shown: pa.forecastShown, avg: pa.forecastAvg, bars: pa.forecastBars.length, today: pa.forecastBars[13], line: pa.forecastLine }));
add('popupGoal', pa.goalShown === true && pa.goalTitle === '1 month Game Pass Ultimate' && pa.goalPct === '62%' && pa.goalFill === '62%' && /^5,654 pts to go ≈ \$4\.71 · 15,000 pts · at this pace: 15,000 pts on (Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec) \d{1,2}(, \d{4})? · 48 days to go$/.test(pa.goalLine),
  JSON.stringify({ shown: pa.goalShown, title: pa.goalTitle, pct: pa.goalPct, fill: pa.goalFill, line: pa.goalLine }));
add('popupWeek', pa.weekShown === true && pa.weekTitle === 'Weekly report' && pa.weekThisLabel === 'this week' && pa.weekPrevLabel === 'last week' && pa.weekView === 'month ›' && pa.weekCopy === 'copy week' && /^[A-Z][a-z]{2} \d{1,2} – [A-Z][a-z]{2} \d{1,2}$/.test(pa.weekRange || '') && pa.weekDelta === 'same as last week' && pa.weekDeltaKind === 'same' && pa.weekThis === '+840 pts' && pa.weekPrev === '+840 pts' && pa.weekBest === '120 pts' && /^best · \d\d\/\d\d$/.test(pa.weekBestLabel || '') && pa.weekStreak === '111 days' && pa.weekGoalShown === true && pa.weekGoalKind === 'open' && pa.weekGoalTitle === '1 month Game Pass Ultimate' && pa.weekGoalPct === '62%' && pa.weekGoalFill === '62%' && pa.weekGoalLine === '5,654 pts to go ≈ $4.71 · ~48 days at 120/day' && pa.weekGoalBtn === 'change goal' && pa.weekGoalBtnShown === true,
  JSON.stringify({ shown: pa.weekShown, title: pa.weekTitle, labels: [pa.weekThisLabel, pa.weekPrevLabel], view: pa.weekView, copy: pa.weekCopy, range: pa.weekRange, delta: pa.weekDelta, kind: pa.weekDeltaKind, thisWeek: pa.weekThis, prev: pa.weekPrev, best: pa.weekBest, bestLabel: pa.weekBestLabel, streak: pa.weekStreak, goal: [pa.weekGoalKind, pa.weekGoalTitle, pa.weekGoalPct, pa.weekGoalFill, pa.weekGoalLine, pa.weekGoalBtn, pa.weekGoalBtnShown] }));
add('popupWeekBars', Array.isArray(pa.weekBars) && pa.weekBars.length === 8 && pa.weekBars[6].startsWith('week-bar now') && pa.weekBars[7] === 'false' && pa.weekBars.slice(0, 7).every((b) => b.startsWith('week-bar') && b.includes('%')), JSON.stringify(pa.weekBars));
await a.page.click('#weekGoalBtn');
await a.page.waitForTimeout(300);
const weekGoalLog = await a.page.evaluate(() => ({ cmds: (window.__popupLog || []).filter((m) => m && m.t === 'ra-cmd'), closed: (window.__popupLog || []).some((m) => m && m.t === 'close') }));
add('popupWeekGoal', weekGoalLog.cmds.length === 1 && weekGoalLog.cmds[0].cmd === 'goal' && weekGoalLog.closed === true, JSON.stringify(weekGoalLog));
add('popupMoney', pa.moneyShown === true && pa.moneyRate === '1,200 pts ≈ $1' && pa.moneyMonth === '≈ $1.40' && pa.moneyWeek === '≈ $0.70' && pa.moneyTotal === '≈ $7.79',
  JSON.stringify({ shown: pa.moneyShown, rate: pa.moneyRate, month: pa.moneyMonth, week: pa.moneyWeek, total: pa.moneyTotal }));
// 3.44.0: quick tasks, the streak alert, the 7/30 projection and points by source in the popup
const payloadQuick = Object.assign({}, payload, {
  quick: true,
  projection: { on: true, avg: 120, d7: 10186, d30: 12946, add7: 840, add30: 3600, line: 'in 7 days 10,186 pts (+840) · in 30 days 12,946 pts (+3,600)' },
  streakAlert: { on: true, level: 'today', text: 'streak 111 days · today not done yet · daily set 2 left', days: 111, resetIn: 3600000, cards: 2, prot: '' },
  sources: { on: true, today: 120, week: 840, month: 1680, top: [{ key: 'searches', label: 'Searches', today: 100, week: 700, month: 1400 }, { key: 'dailySet', label: 'Daily set', today: 20, week: 140, month: 280 }], line: 'searches 700 · daily set 140' }
});
const qk = await openPopup(payloadQuick, false);
const pqk = await qk.page.evaluate(readPopup);
add('popupQuick', pqk.quickPressed === 'true' && pqk.quickOn === true && pqk.quickDisabled === false && pqk.streakShown === true && pqk.streakText === 'streak 111 days · today not done yet · daily set 2 left' && pqk.streakLevel === 'today' && pqk.projShown === true && pqk.projText === 'in 7 days 10,186 pts (+840) · in 30 days 12,946 pts (+3,600)' && pqk.sourcesShown === true && pqk.sourcesSum === 'this week +840 pts' && pqk.sourcesRows.length === 2 && pqk.sourcesRows[0] === 'Searches|+700|100%' && pqk.sourcesRows[1] === 'Daily set|+140|20%' && pqk.sourcesFoot === 'today +120 pts · this month +1,680 pts',
  JSON.stringify({ quick: [pqk.quickPressed, pqk.quickOn, pqk.quickDisabled], streak: [pqk.streakShown, pqk.streakText, pqk.streakLevel], proj: [pqk.projShown, pqk.projText], sources: [pqk.sourcesShown, pqk.sourcesSum, pqk.sourcesRows, pqk.sourcesFoot] }));
await qk.page.click('#quick');
await qk.page.waitForTimeout(300);
const qkLog = await qk.page.evaluate(() => (window.__popupLog || []).filter((m) => m && m.t === 'ra-cmd'));
add('popupQuickClick', qkLog.length === 1 && qkLog[0].cmd === 'quick', JSON.stringify(qkLog));
// 3.47.0: copy the points by source card in the popup
const qSourcesExp = 'Points by source · this week +840 pts\nSearches +700 pts (83%) · today +100 · this month +1,400\nDaily set +140 pts (17%) · today +20 · this month +280\ntoday +120 pts · this month +1,680 pts';
await qk.page.click('#sourcesCopy');
await qk.page.waitForTimeout(300);
const qkc = await qk.page.evaluate(async () => {
  let clip = '';
  try { clip = await navigator.clipboard.readText(); } catch (e) { clip = 'ERR ' + e; }
  return { label: document.getElementById('sourcesCopy').textContent, say: document.getElementById('sourcesSay').textContent, clip: clip };
});
add('popupSourcesCopy', pqk.sourcesCopy === 'copy sources' && pqk.sourcesSay === '' && qkc.label === 'copied ✓' && qkc.say === 'sources copied' && qkc.clip.replace(/\r\n/g, '\n') === qSourcesExp,
  JSON.stringify({ label: qkc.label, say: qkc.say, clip: qkc.clip }));
await qk.ctx.close();
// 3.45.0: the streak restore helper in the popup: the line, the steps, the link and the got it button
const restoreMsg = 'Hello Microsoft Rewards Support,\n\nMy Microsoft Rewards Daily Set streak of 111 days broke on or around [DATE]. I would like to ask for a streak restore.\n\nI do the Daily set every day. I missed that day by mistake. Please check my account and restore my streak.\n\nThank you for your time,\n[YOUR NAME]\n[THE EMAIL OF THE ACCOUNT]';
const payloadRestore = Object.assign({}, payload, {
  streakRestore: { on: true, broken: true, best: 111, cur: 0, long: true, line: 'streak broken after 111 days · Microsoft may restore it once a month', url: 'https://rewards.microsoft.com/support', steps: ['Open the Rewards support page and sign in.', 'Pick Earning points, then Broken Streak.', 'Describe the missed day and send the form.'], text: restoreMsg }
});
const rk = await openPopup(payloadRestore, false);
const prk = await rk.page.evaluate(readPopup);
add('popupRestore', prk.restoreShown === true && prk.restoreLine === 'streak broken after 111 days · Microsoft may restore it once a month' && prk.restoreSteps.length === 3 && prk.restoreSteps[0] === 'Open the Rewards support page and sign in.' && prk.restoreSteps[1] === 'Pick Earning points, then Broken Streak.' && prk.restoreSteps[2] === 'Describe the missed day and send the form.' && prk.restoreLink === 'https://rewards.microsoft.com/support' && prk.restoreCopy === 'copy restore text' && prk.restoreSay === '',
  JSON.stringify({ shown: prk.restoreShown, line: prk.restoreLine, steps: prk.restoreSteps, link: prk.restoreLink, copy: prk.restoreCopy, say: prk.restoreSay }));
await rk.page.click('#restoreCopy');
await rk.page.waitForTimeout(300);
const rkc = await rk.page.evaluate(async () => {
  let clip = '';
  try { clip = await navigator.clipboard.readText(); } catch (e) { clip = 'ERR ' + e; }
  return { label: document.getElementById('restoreCopy').textContent, say: document.getElementById('restoreSay').textContent, clip: clip };
});
add('popupRestoreCopy', rkc.label === 'copied ✓' && rkc.say === 'restore text copied' && rkc.clip.indexOf('Hello Microsoft Rewards Support,') === 0 && /streak of 111 days/.test(rkc.clip) && /broke on or around \[DATE\]/.test(rkc.clip) && /\[YOUR NAME\]/.test(rkc.clip) && /\[THE EMAIL OF THE ACCOUNT\]/.test(rkc.clip),
  JSON.stringify({ label: rkc.label, say: rkc.say, clip: rkc.clip.slice(0, 140) }));
await rk.page.click('#restoreClose');
await rk.page.waitForTimeout(300);
const rkLog = await rk.page.evaluate(() => (window.__popupLog || []).filter((m) => m && m.t === 'ra-cmd'));
add('popupRestoreClose', rkLog.length === 1 && rkLog[0].cmd === 'restoreSeen', JSON.stringify(rkLog));
await rk.ctx.close();
// 3.47.0: small popup fixes: 2 h saved today, checked 1 day ago and streak 1 day
const fixD = new Date();
const fixK = fixD.getFullYear() + '-' + String(fixD.getMonth() + 1).padStart(2, '0') + '-' + String(fixD.getDate()).padStart(2, '0');
const payloadFix = Object.assign({}, payload, { streak: 1, rate: { pts: 60, min: 10, perMin: 6 }, eta: null, weekDays: Object.assign({}, payload.weekDays || {}, { [fixK]: { actions: 2, savedSec: 7200 } }) });
const fx = await openPopup(payloadFix, false, false, { state: 'latest', latest: '3.49.0', url: 'https://github.com/ezurinho/rewards-automator/releases/tag/v3.49.0', zip: '', notes: '', at: Date.now() - 30 * 3600000 });
const pfx = await fx.page.evaluate(readPopup);
await fx.page.click('#copyday');
await fx.page.waitForTimeout(300);
const fxc = await fx.page.evaluate(async () => {
  let clip = '';
  try { clip = await navigator.clipboard.readText(); } catch (e) { clip = 'ERR ' + e; }
  return { label: document.getElementById('copyday').textContent, clip: clip };
});
add('popupSmallFixes', pfx.rateline === '6.0 pts/min · 60 pts in 10 min · 2 h saved today' && pfx.updateMeta === 'auto-check every 6 h · checked 1 day ago' && fxc.label === 'copied ✓' && fxc.clip === 'today 120 pts · daily set 1/3 · streak 1 day · 9,346 pts total · 6.0 pts/min',
  JSON.stringify({ rateline: pfx.rateline, meta: pfx.updateMeta, label: fxc.label, clip: fxc.clip }));
await fx.ctx.close();
// 3.7.0: the popup flips to the monthly report and copies the report as plain text
// 3.8.0: the flip button cycles week, month and year
await a.page.click('#weekView');
await a.page.waitForTimeout(250);
const pm = await a.page.evaluate(readPopup);
add('popupMonth', pm.weekShown === true && pm.weekTitle === 'Monthly report' && pm.weekThisLabel === 'this month' && pm.weekPrevLabel === 'last month' && pm.weekThis === '+1,680 pts' && pm.weekPrev === '+0 pts' && pm.weekDelta === 'first month' && pm.weekDeltaKind === 'first' && pm.weekView === 'year ›' && pm.weekCopy === 'copy month' && /^[A-Z][a-z]{2} 1 – [A-Z][a-z]{2} \d{1,2}$/.test(pm.weekRange || '') && pm.weekGoalLine === '5,654 pts to go ≈ $4.71 · ~48 days at 120/day',
  JSON.stringify({ title: pm.weekTitle, labels: [pm.weekThisLabel, pm.weekPrevLabel], thisMonth: pm.weekThis, prevMonth: pm.weekPrev, delta: pm.weekDelta, kind: pm.weekDeltaKind, range: pm.weekRange, view: pm.weekView, copy: pm.weekCopy, goal: pm.weekGoalLine }));
await a.page.click('#weekCopy');
await a.page.waitForTimeout(250);
const pc = await a.page.evaluate(async () => {
  let clip = '';
  try { clip = await navigator.clipboard.readText(); } catch (e) { clip = 'ERR ' + e; }
  return { label: document.getElementById('weekCopy').textContent, copied: document.getElementById('weekCopy').getAttribute('data-copied'), say: document.getElementById('weekSay').textContent, clip: clip };
});
add('popupCopy', pc.label === 'copied' && pc.copied === 'yes' && pc.say === 'Report copied' && /^Monthly report · [A-Z][a-z]{2} 1 – [A-Z][a-z]{2} \d{1,2}\n\+1,680 pts · avg 120\/day · ≈ \$1\.40/.test(pc.clip.replace(/\r\n/g, '\n')) && /goal: 1 month Game Pass Ultimate · 62% · 5,654 pts to go ≈ \$4\.71 · ~48 days at 120\/day/.test(pc.clip) && /\n12\/25 · \+120 pts/.test(pc.clip),
  JSON.stringify({ label: pc.label, copied: pc.copied, say: pc.say, clip: pc.clip.slice(0, 200) }));
await a.page.waitForTimeout(2000);
await a.page.evaluate(() => { if (window.__raAdvance) window.__raAdvance(2000); });
await a.page.click('#weekView');
await a.page.waitForTimeout(250);
const py = await a.page.evaluate(readPopup);
add('popupYear', py.weekShown === true && py.weekTitle === 'Yearly report' && py.weekThisLabel === 'this year' && py.weekPrevLabel === 'last year' && py.weekThis === '+1,680 pts' && py.weekPrev === '+0 pts' && py.weekBest === '1,680 pts' && py.weekBestLabel === 'best · Dec' && py.weekDelta === 'first year' && py.weekDeltaKind === 'first' && py.weekRange === '2026' && py.weekView === '‹ week' && py.weekCopy === 'copy year' && py.weekStreak === '111 days' && py.weekGoalLine === '5,654 pts to go ≈ $4.71 · ~48 days at 120/day',
  JSON.stringify({ title: py.weekTitle, labels: [py.weekThisLabel, py.weekPrevLabel], thisYear: py.weekThis, prevYear: py.weekPrev, best: py.weekBest, bestLabel: py.weekBestLabel, delta: py.weekDelta, kind: py.weekDeltaKind, range: py.weekRange, view: py.weekView, copy: py.weekCopy, goal: py.weekGoalLine }));
await a.page.click('#weekCopy');
await a.page.waitForTimeout(250);
const pcy = await a.page.evaluate(async () => {
  let clip = '';
  try { clip = await navigator.clipboard.readText(); } catch (e) { clip = 'ERR ' + e; }
  return { label: document.getElementById('weekCopy').textContent, copied: document.getElementById('weekCopy').getAttribute('data-copied'), say: document.getElementById('weekSay').textContent, clip: clip };
});
add('popupCopyYear', pcy.label === 'copied' && pcy.copied === 'yes' && pcy.say === 'Report copied' && /^Yearly report · 2026\n\+1,680 pts · avg 120\/day · ≈ \$1\.40/.test(pcy.clip.replace(/\r\n/g, '\n')) && /goal: 1 month Game Pass Ultimate · 62% · 5,654 pts to go ≈ \$4\.71 · ~48 days at 120\/day/.test(pcy.clip) && /\nDec · \+1,680 pts/.test(pcy.clip),
  JSON.stringify({ label: pcy.label, copied: pcy.copied, say: pcy.say, clip: pcy.clip.slice(0, 200) }));
await a.page.click('#weekView');
await a.page.waitForTimeout(200);
add('popupAgent', pa.agentShown === true && pa.agentRound === 'round 1 · v2' && pa.agentLearned === 'learned: More activities: use the flyout report (max changes this round)' && pa.agentInsight === 'Search pays most: 5 pts a task · http works 100% (10 runs) · best hour: 09:00' && /^2 in · 2 learned · Search: use the hidden frame \(entered\)/.test(pa.agentLast),
  JSON.stringify({ shown: pa.agentShown, round: pa.agentRound, learned: pa.agentLearned, insight: pa.agentInsight, last: pa.agentLast.slice(0, 120) }));
// 3.48.0: the repo agent line in the popup (light paper strip, same line as the payload)
// 3.49.0: the tooltip shows the per-kind confidence summary from the payload.
add('popupRepoAgent', pa.repoLineShown === true && !!payload.repoAgent && typeof payload.repoAgent.line === 'string' && /^agent: .+ · hit rate \d+% \(\d+\/\d+\) · \d+ blocked$/.test(payload.repoAgent.line) && pa.repoLine === payload.repoAgent.line && typeof payload.repoAgent.confidence === 'number' && typeof payload.repoAgent.summary === 'string' && /^confidence \d+%/.test(payload.repoAgent.summary) && pa.repoLineTitle === payload.repoAgent.summary,
  JSON.stringify({ shown: pa.repoLineShown, line: pa.repoLine, title: pa.repoLineTitle, payload: payload.repoAgent }));
await a.ctx.close();

// 3. the streak risk popup: the notice and the do daily set now button
const r = await openPopup(payloadRisk, false);
const pr = await r.page.evaluate(readPopup);
add('popupRisk', pr.riskShown === true && pr.riskLevel === 'risk' && pr.riskTitle === 'streak at risk' && /^resets in \d+m \d\ds$/.test(pr.riskTime || '') && pr.riskSub === 'today 0 pts — do the daily set first' && pr.riskNoteShown === true && pr.riskNote === 'daily set: 2 cards left · protection is off' && pr.riskCta === 'do daily set now',
  JSON.stringify({ shown: pr.riskShown, level: pr.riskLevel, title: pr.riskTitle, time: pr.riskTime, sub: pr.riskSub, note: pr.riskNote, cta: pr.riskCta }));
await r.page.click('#riskCta');
await r.page.waitForTimeout(300);
const riskLog = await r.page.evaluate(() => (window.__popupLog || []).filter((m) => m && m.t === 'ra-cmd'));
add('popupRiskCta', riskLog.length === 1 && riskLog[0].cmd === 'daily', JSON.stringify(riskLog));
await r.ctx.close();

// 3.38.0: the popup pushes today's points for the icon badge
add('popupBadge', Array.isArray(pa.badge) && pa.badge.length === 1 && pa.badge[0].today === 120 && pa.badge[0].dailySetDone === 1 && pa.badge[0].dailySetMax === 3 && pa.badge[0].streak === 111 && pa.badge[0].autoPaused === false,
  JSON.stringify(pa.badge));

// 3.38.0: the pause buttons in the popup: pause 1 hour and pause until tomorrow
const pz = await openPopup(payload, false);
const pzRead = await pz.page.evaluate(() => {
  const q = (id) => document.getElementById(id);
  return { snooze: q('snooze') ? q('snooze').textContent : '', tomorrow: q('tomorrow') ? q('tomorrow').textContent : '', snoozeDisabled: q('snooze') ? q('snooze').disabled : null, tomorrowDisabled: q('tomorrow') ? q('tomorrow').disabled : null, snoozeShown: q('snooze') ? q('snooze').getClientRects().length > 0 : false, tomorrowShown: q('tomorrow') ? q('tomorrow').getClientRects().length > 0 : false };
});
await pz.page.click('#snooze');
await pz.page.waitForTimeout(200);
await pz.page.click('#tomorrow');
await pz.page.waitForTimeout(300);
const pzLog = await pz.page.evaluate(() => (window.__popupLog || []).filter((m) => m && m.t === 'ra-cmd'));
add('popupPause', pzRead.snooze === 'pause 1 hour' && pzRead.tomorrow === 'pause until tomorrow' && pzRead.snoozeDisabled === false && pzRead.tomorrowDisabled === false && pzRead.snoozeShown === true && pzRead.tomorrowShown === true && pzLog.length === 2 && pzLog[0].cmd === 'snooze' && pzLog[1].cmd === 'tomorrow',
  JSON.stringify({ pzRead, pzLog }));
await pz.ctx.close();

// 4. the 1-click onboarding: no Bing tab yet
const o = await openPopup(null, false, true);
const po = await o.page.evaluate(readPopup);
add('popupOnboard', po.onboardShown === true && po.pill === 'no bing tab' && po.pillState === 'off' && po.onboardSub === '1 click to go' && po.ob1 === 'onboard-step done' && po.ob2 === 'onboard-step now' && po.ob2Text === 'Open bing.com (the Rewards dashboard runs there)' && po.ob3 === 'onboard-step' && po.obOpen === 'Open bing.com' && po.forecastShown === false && po.riskShown === false && po.warmupShown === false && po.weekShown === false,
  JSON.stringify({ shown: po.onboardShown, pill: po.pill, sub: po.onboardSub, ob1: po.ob1, ob2: po.ob2, ob2Text: po.ob2Text, ob3: po.ob3, btn: po.obOpen, week: po.weekShown }));
add('popupUpdateIdle', po.updateShown === true && po.updateState === 'not checked yet' && po.updateStateKind === 'idle' && po.updateLine === 'v3.49.0 · latest unknown' && po.updateMeta === 'auto-check every 6 h · not checked yet' && po.updateNowShown === false && po.updateWhats.length === 3 && po.updateWhats[0] === '3.49.0repo agent: header fix, cooldown, context rates, explore' && po.updateWhats[1] === '3.48.0repo agent: observe, decide, act, learn' && po.updateWhats[2] === '3.47.0goal milestones, copy sources, small fixes',
  JSON.stringify({ shown: po.updateShown, state: po.updateState, kind: po.updateStateKind, line: po.updateLine, meta: po.updateMeta, now: po.updateNowShown, whats: po.updateWhats }));
await o.page.click('#obOpen');
await o.page.waitForTimeout(300);
const obLog = await o.page.evaluate(() => (window.__popupLog || []).filter((m) => m && m.t === 'tabs.create'));
add('popupOnboardOpen', obLog.length === 1 && obLog[0].url === 'https://www.bing.com/', JSON.stringify(obLog));
await o.ctx.close();

// 4b. the version and update card: up to date, then a newer release ready
const u1 = await openPopup(payload, false, false, { state: 'latest', latest: '3.49.0', url: 'https://github.com/ezurinho/rewards-automator/releases/tag/v3.49.0', zip: '', notes: '', at: Date.now() - 300000 });
const pu = await u1.page.evaluate(readPopup);
add('popupUpdate', pu.updateShown === true && pu.updateState === 'up to date' && pu.updateStateKind === 'latest' && pu.updateLine === 'v3.49.0 · latest v3.49.0' && pu.updateMeta === 'auto-check every 6 h · checked 5 min ago' && pu.updateNowShown === false && pu.updateCheck === 'Check now' && pu.updateWhats.length === 3 && pu.updateWhats[0] === '3.49.0repo agent: header fix, cooldown, context rates, explore' && pu.updateWhats[1] === '3.48.0repo agent: observe, decide, act, learn' && pu.updateWhats[2] === '3.47.0goal milestones, copy sources, small fixes' && pu.upd === 'v3.49.0 · up to date',
  JSON.stringify({ shown: pu.updateShown, state: pu.updateState, kind: pu.updateStateKind, line: pu.updateLine, meta: pu.updateMeta, now: pu.updateNowShown, check: pu.updateCheck, whats: pu.updateWhats, upd: pu.upd }));
await u1.page.click('#updateCheck');
await u1.page.waitForTimeout(300);
const u1Log = await u1.page.evaluate(() => ({ checks: (window.__popupLog || []).filter((m) => m && m.t === 'ra-update-check').length, state: document.getElementById('updateState').textContent, btn: document.getElementById('updateCheck').textContent }));
add('popupUpdateCheck', u1Log.checks === 1 && u1Log.state === 'up to date' && u1Log.btn === 'Check now', JSON.stringify(u1Log));
await u1.ctx.close();

const u2 = await openPopup(payload, false, false, { state: 'newer', latest: '3.50.0', url: 'https://github.com/ezurinho/rewards-automator/releases/tag/v3.50.0', zip: '', notes: '', at: Date.now() - 7200000 });
const pn = await u2.page.evaluate(readPopup);
add('popupUpdateReady', pn.updateShown === true && pn.updateState === 'update ready' && pn.updateStateKind === 'newer' && pn.updateLine === 'v3.49.0 → v3.50.0 ready' && pn.updateMeta === 'auto-check every 6 h · checked 2 h ago' && pn.updateNowShown === true && pn.updateNow === 'Update now →' && pn.upd === 'Update v3.50.0 ready',
  JSON.stringify({ shown: pn.updateShown, state: pn.updateState, kind: pn.updateStateKind, line: pn.updateLine, meta: pn.updateMeta, now: pn.updateNowShown, nowTxt: pn.updateNow, upd: pn.upd }));
await u2.page.click('#updateNow');
await u2.page.waitForTimeout(300);
const u2Log = await u2.page.evaluate(() => (window.__popupLog || []).filter((m) => m && m.t === 'tabs.create'));
add('popupUpdateNow', u2Log.length === 1 && u2Log[0].url === 'chrome-extension://test/update.html', JSON.stringify(u2Log));
await u2.ctx.close();

// 5. the suspended popup: the appeal helper, the I'm back button and the copy button
const b = await openPopup(suspendedPayload, true);
const pb = await b.page.evaluate(readPopup);
add('popupSuspended', pb.pill === 'suspended' && pb.pillState === 'suspended' && pb.suspShown === true && pb.appealShown === true && pb.suspBackShown === true && pb.warmupShown === false && pb.onboardShown === false && pb.status === 'Account suspended — automation stopped' && pb.statusTone === 'bad',
  JSON.stringify({ pill: pb.pill, susp: pb.suspShown, appeal: pb.appealShown, back: pb.suspBackShown, warmup: pb.warmupShown, onboard: pb.onboardShown, status: pb.status }));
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

const ok = checks.length >= 12 && checks.every((c) => c.ok === true) && errors.length === 0;
const out = { ok: ok, edge: edgeVer, at: '2026-12-25', browser: version, version: (payload && payload.version) || '', checks: checks, errors: errors };
fs.writeFileSync(outFile, JSON.stringify(out, null, 1) + '\n');
for (const c of checks) console.log((c.ok ? 'ok   ' : 'FAIL ') + c.name + (c.ok ? '' : '  ' + c.detail));
console.log('popup-gate: ' + (ok ? 'PASS' : 'FAIL') + ' edge=' + edgeVer + ' browser=' + version + ' checks=' + checks.filter((c) => c.ok).length + '/' + checks.length + ' errors=' + errors.length);
process.exitCode = ok ? 0 : 1;
