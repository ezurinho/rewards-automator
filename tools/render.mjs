// Headless render check for the Rewards Automator panel, 1920/1440/390.
// 2.9.0 checks:
// - Simple is the default view; the toggle switches to Advanced and back, the
//   choice is saved in GM storage (ra_ui_mode_v1);
// - the update button + short changelog are visible ONLY when a newer release
//   exists: hidden on "up to date" and on a failed check (no "retry update");
// - Start opens ONE background work tab through GM_openInTab({active:false}) and
//   the dashboard never navigates;
// - the work tab on the rewards dashboard finds the Daily set cards, waits a
//   human delay and opens the first card in the SAME tab with ra=work.
// Writes PNGs to docs/renders and prints a JSON summary.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const source = fs.readFileSync(path.join(root, 'rewards-automator.user.js'), 'utf8');
const outDir = path.join(root, 'docs', 'renders');
fs.mkdirSync(outDir, { recursive: true });

const playwrightPath = process.env.PLAYWRIGHT_PATH || 'playwright';
const { chromium } = require(playwrightPath);
const chrome = process.env.CHROME_PATH || undefined;

const NEWER = {
  tag_name: 'v9.9.9',
  html_url: 'https://github.com/ezurinho/rewards-automator/releases/tag/v9.9.9',
  body: '- Daily set cards run first, then the searches in one background tab.\n'
};
const SAME = { tag_name: 'v2.9.0', html_url: 'https://github.com/ezurinho/rewards-automator/releases/tag/v2.9.0', body: '- old' };

function rewardsHtml(withDaily) {
  const daily = withDaily
    ? '<section id="dailyset"><h2>Daily set</h2>'
      + '<a href="/quiz/warpspeed"><div><p>Warpspeed quiz</p><p>+30 pts</p></div></a>'
      + '<a href="/poll/daily"><div><p>Daily poll</p><p>+10 pts</p></div></a>'
      + '<a href="/events/sporting"><div><p>Upcoming sporting events</p><p>+10 pts</p></div></a>'
      + '</section>'
    : '';
  return `<!doctype html><html><head><meta charset="utf-8"><title>rewards</title></head><body style="margin:0;background:#efe7d6;font-family:system-ui"><div style="padding:60px 40px;color:#6b5a2a">rewards dashboard (local stand-in)</div>
 <a href="https://rewards.bing.com/redeem"><p>Available points</p><p class="text-title1 font-semibold">9,346</p></a>
 <button aria-expanded="false"><p>Today's points</p><p class="text-title1 font-semibold">120</p></button>
 <div role="progressbar" aria-label="Bing search" aria-valuenow="10" aria-valuemax="200"></div>
 <section id="offers"><div class="min-h-22"><p>Bing search bonus</p><p>110 pts</p></div></section>
 ${daily}</body></html>`;
}

const searchHtml = '<!doctype html><html><head><title>search</title></head><body><div id="b_results"><ol id="b_results"><li class="b_algo"><h2>result</h2></li></ol></div></body></html>';

const result = { openCalls: [], views: {}, updateStates: {}, daily: {}, errors: [] };
const browser = await chromium.launch({ headless: true, executablePath: chrome, args: ['--disable-gpu'] });

async function pageFor(w, h, opts = {}) {
  const ctx = await browser.newContext({ viewport: { width: w, height: h } });
  const release = opts.release === 'same' ? SAME : NEWER;
  const releaseStatus = opts.release === 'error' ? 500 : 200;
  await ctx.route('https://api.github.com/**', (route) => route.fulfill({ status: releaseStatus, contentType: 'application/json', body: JSON.stringify(release) }));
  await ctx.route('https://rewards.bing.com/**', (route) => route.fulfill({ status: 200, contentType: 'text/html', body: rewardsHtml(opts.daily !== false) }));
  await ctx.route('https://www.bing.com/**', (route) => route.fulfill({ status: 200, contentType: 'text/html', body: searchHtml }));
  const page = await ctx.newPage();
  page.on('pageerror', (e) => result.errors.push(String(e)));
  await page.goto(opts.work ? 'https://rewards.bing.com/?ra=work' : 'https://rewards.bing.com/', { waitUntil: 'domcontentloaded' });
  await page.evaluate((seed) => {
    const store = {};
    const dk = (back) => { const d = new Date(); d.setDate(d.getDate() - back); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
    store['ra_runs_v1'] = JSON.stringify({ [dk(0)]: { done: 5, planned: 5 }, [dk(1)]: { done: 4, planned: 5 }, [dk(2)]: { done: 5, planned: 5 }, [dk(4)]: { done: 2, planned: 5 } });
    if (seed) store['ra_state_v1'] = seed;
    window.__ra = { openCalls: [], store: store };
    window.GM_getValue = (k, d) => (k in store ? store[k] : d);
    window.GM_setValue = (k, v) => { store[k] = v; };
    window.GM_deleteValue = (k) => { delete store[k]; };
    window.GM_registerMenuCommand = () => {};
    window.GM_notification = () => {};
    window.GM_xmlhttpRequest = (o) => { if (String(o.url).includes('getuserinfo')) { return setTimeout(() => o.onload && o.onload({ status: 200, responseText: JSON.stringify({ dashboard: { userStatus: { availablePoints: 9346, counters: { pcSearch: [{ pointProgress: 1, pointProgressMax: 20 }] } } } }) }), 20); } return fetch(o.url, { headers: o.headers }).then((r) => r.text().then((t) => o.onload && o.onload({ status: r.status, responseText: t }))).catch(() => o.onerror && o.onerror()); };
    window.GM_openInTab = (url, o) => { const h = { url: url, opts: o || null, closed: false, close() { this.closed = true; } }; window.__ra.openCalls.push(h); return h; };
    window.open = (url, name) => { const h = { url: url, name: name, opts: null, closed: false, close() { this.closed = true; } }; window.__ra.openCalls.push(h); return h; };
    const realFetch = window.fetch.bind(window);
    window.fetch = (u, init) => { if (String(u).includes('api.github.com')) return realFetch(String(u), init); return Promise.reject(new Error('offline in render')); };
  }, opts.state || null);
  await page.addScriptTag({ content: source });
  await page.waitForTimeout(opts.wait || 1800);
  return { ctx, page };
}

async function metrics(page) {
  return page.evaluate(() => {
    const host = document.getElementById('ra-host');
    const sh = host && host.shadowRoot;
    const card = sh && sh.querySelector('.card');
    const upd = sh && sh.querySelector('.upd');
    const changelog = sh && sh.querySelector('.changelog');
    const grid = sh && sh.querySelector('.grid');
    const r = card && card.getBoundingClientRect();
    const u = upd && upd.getBoundingClientRect();
    const vw = window.innerWidth;
    const overflow = card ? card.scrollWidth - card.clientWidth : -1;
    return {
      card: r && { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height) },
      vw,
      inside: !!r && r.left >= 0 && r.right <= vw + 1,
      overflow,
      ui: card && card.getAttribute('data-ui'),
      uiBtn: sh && sh.querySelector('.uimode') && sh.querySelector('.uimode').textContent,
      gridShown: !!grid && getComputedStyle(grid).display !== 'none',
      weekNoteShown: !!sh.querySelector('.weeknote') && getComputedStyle(sh.querySelector('.weeknote')).display !== 'none',
      updText: upd && upd.textContent,
      updHidden: !upd || upd.hidden || getComputedStyle(upd).display === 'none' || !u || u.width === 0,
      changelogText: changelog && changelog.textContent,
      changelogShown: !!changelog && !changelog.hidden,
      dailyText: sh.querySelector('.dailyline') && sh.querySelector('.dailyline').textContent,
      title: sh.querySelector('.title') && sh.querySelector('.title').textContent,
      weekNote: sh.querySelector('.weeknote') && sh.querySelector('.weeknote').textContent,
      text: sh.textContent
    };
  });
}

// 1) Simple (default) and Advanced renders at the three sizes, update available.
for (const [w, h] of [[1920, 1080], [1440, 900], [390, 844]]) {
  const { ctx, page } = await pageFor(w, h);
  const simple = await metrics(page);
  await page.screenshot({ path: path.join(outDir, `panel-${w}x${h}.png`) });
  await page.evaluate(() => { document.querySelector('#ra-host').shadowRoot.querySelector('.uimode').click(); });
  await page.waitForTimeout(300);
  const advanced = await metrics(page);
  result.views[`${w}x${h}`] = { simple, advanced };
  await page.screenshot({ path: path.join(outDir, `panel-advanced-${w}x${h}.png`) });
  await ctx.close();
}

// 2) The update control is hidden when up to date and when the check fails.
for (const kind of ['same', 'error']) {
  const { ctx, page } = await pageFor(1440, 900, { release: kind });
  const m = await metrics(page);
  result.updateStates[kind] = { updHidden: m.updHidden, updText: m.updText, changelogShown: m.changelogShown, hasRetry: /retry update/i.test(m.text), hasUpToDate: /up to date/i.test(m.text) };
  await ctx.close();
}

// 3) One-tab contract on 1440x900: Start opens ONE background tab, never the dashboard.
{
  const { ctx, page } = await pageFor(1440, 900);
  await page.evaluate(() => { window.__before = location.href; document.querySelector('#ra-host').shadowRoot.querySelector('.cta').click(); });
  await page.waitForTimeout(300);
  const first = await page.evaluate(() => ({
    href: location.href, before: window.__before,
    open: window.__ra.openCalls.map((h) => ({ url: h.url, closed: h.closed, active: h.opts && h.opts.active })),
    status: document.querySelector('#ra-host').shadowRoot.querySelector('.status').textContent,
    running: JSON.parse(window.__ra.store.ra_state_v1 || '{}').running
  }));
  await page.evaluate(() => { document.querySelector('#ra-host').shadowRoot.querySelector('.cta').click(); });
  await page.waitForTimeout(200);
  const afterStop = await page.evaluate(() => ({ open: window.__ra.openCalls.map((h) => h.closed), href: location.href }));
  await page.evaluate(() => { document.querySelector('#ra-host').shadowRoot.querySelector('.cta').click(); });
  await page.waitForTimeout(300);
  const again = await page.evaluate(() => ({ open: window.__ra.openCalls.map((h) => h.url), active: window.__ra.openCalls.map((h) => !!(h.opts && h.opts.active === false)), closedBeforeNext: window.__ra.openCalls.map((h) => h.closed), href: location.href }));
  result.tab = { first, afterStop, again };
  await page.screenshot({ path: path.join(outDir, 'panel-1440x900-running.png') });
  await ctx.close();
}

// 4) Work tab: running state + Daily set cards. It detects the cards, waits the
// human delay and opens the first one in the same tab with ra=work.
{
  const state = JSON.stringify({ running: true, workTab: false, mode: 'desktop', desktopCount: 2, mobileCount: 0, minMs: 8000, maxMs: 16000, autoDaily: true, progress: { desktop: 0, mobile: 0 }, pending: null, nextAt: 0, breakUntil: 0, paused: '', used: { date: '', queries: [] }, collapsed: false });
  const { ctx, page } = await pageFor(1440, 900, { work: true, state: state, wait: 300 });
  let dailySnap = null;
  for (let i = 0; i < 45; i += 1) {
    try {
      const snap = await page.evaluate(() => { try { const s = JSON.parse((window.__ra && window.__ra.store.ra_state_v1) || '{}'); return s.dailySet || null; } catch (e) { return null; } });
      if (snap && snap.current) { dailySnap = snap; break; }
      if (snap && (!dailySnap || snap.current)) dailySnap = snap;
    } catch (e) { /* the page navigated to the card */ }
    if (/^https:\/\/rewards\.bing\.com\/(quiz|poll|events)\//.test(page.url())) break;
    await page.waitForTimeout(40);
  }
  let nav = '';
  try { nav = await page.url(); } catch (e) { nav = ''; }
  result.daily = { href: nav, daily: dailySnap };
  await ctx.close();
}

await browser.close();
const views = Object.values(result.views);
const ok = result.errors.length === 0
  && views.every((v) => v.simple.inside && v.simple.overflow <= 1 && v.simple.ui === 'simple' && v.simple.uiBtn === 'advanced' && !v.simple.gridShown && v.simple.updHidden === false && v.simple.changelogShown)
  && views.every((v) => v.advanced.inside && v.advanced.overflow <= 1 && v.advanced.ui === 'advanced' && v.advanced.uiBtn === 'simple' && v.advanced.gridShown && v.advanced.weekNoteShown && /best streak 3 days/.test(String(v.advanced.weekNote || '')))
  && result.updateStates.same.updHidden && !result.updateStates.same.changelogShown && !result.updateStates.same.hasRetry && !result.updateStates.same.hasUpToDate
  && result.updateStates.error.updHidden && !result.updateStates.error.changelogShown && !result.updateStates.error.hasRetry
  && result.tab.first.open.length === 1 && result.tab.first.open[0].url === 'https://www.bing.com/?ra=work' && result.tab.first.open[0].active === false
  && result.tab.first.href === result.tab.first.before && result.tab.first.running === true
  && result.tab.afterStop.open[0] === true
  && result.tab.again.open.length === 2 && result.tab.again.open.every((u) => u === 'https://www.bing.com/?ra=work') && result.tab.again.active.every(Boolean)
  && result.tab.again.href === result.tab.first.before
  && /^https:\/\/rewards\.bing\.com\/quiz\/warpspeed\?ra=work$/.test(result.daily.href);
result.ok = ok;
console.log(JSON.stringify(result, null, 2));
process.exit(ok ? 0 : 1);
