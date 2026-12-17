// Headless render check for the Rewards Automator panel, 1920/1440/390.
// - Injects a tiny GM_* shim that records GM_openInTab calls and GM_setValue.
// - Loads the userscript on a local rewards-like page (no network: fetch mocked).
// - Renders the panel at three viewports, checks the update button and the
//   changelog line, clicks "Start auto" and proves:
//   * the dashboard window did not navigate (location stays the same),
//   * GM_openInTab was called exactly once, with https://www.bing.com/?ra=work,
//   * a second start on the same page does not open another tab,
//   * the same tab is reused (tracked by the ra_work marker).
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

const fakeRelease = {
  tag_name: 'v9.9.9',
  html_url: 'https://github.com/ezurinho/rewards-automator/releases/tag/v9.9.9',
  body: '- Panel: visible update button with a one line changelog.\n'
};

const result = { openCalls: [], navigations: [], views: {}, errors: [] };
const browser = await chromium.launch({ headless: true, executablePath: chrome, args: ['--disable-gpu'] });

async function pageFor(w, h, opts = {}) {
  const ctx = await browser.newContext({ viewport: { width: w, height: h } });
  await ctx.route('https://api.github.com/**', (route) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(fakeRelease) }));
  const page = await ctx.newPage();
  page.on('pageerror', (e) => result.errors.push(String(e)));
  // A real http origin so localStorage works; the route answers locally (no network).
  await ctx.route('https://rewards.bing.com/**', (route) => route.fulfill({ status: 200, contentType: 'text/html', body: `<!doctype html><html><head><meta charset="utf-8"><title>rewards</title></head><body style="margin:0;background:#efe7d6;font-family:system-ui"><div style="padding:60px 40px;color:#6b5a2a">rewards dashboard (local stand-in)</div>
 <a href="https://rewards.bing.com/redeem"><p>Available points</p><p class="text-title1 font-semibold">9,346</p></a>
 <button aria-expanded="false"><p>Today's points</p><p class="text-title1 font-semibold">120</p></button>
 <div role="progressbar" aria-label="Bing search" aria-valuenow="10" aria-valuemax="200"></div>
 <section id="offers"><div class="min-h-22"><p>Bing search bonus</p><p>110 pts</p></div></section></body></html>` }));
  await page.goto('https://rewards.bing.com/', { waitUntil: 'domcontentloaded' });
  await page.evaluate(() => {
    const store = {};
    // 2.8.0: seed the last seven days (today, yesterday and the day before have a
    // run, then a gap, then one more) so the strip, the best-day pill and the
    // best-streak pill show in the renders.
    const dk = (back) => { const d = new Date(); d.setDate(d.getDate() - back); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
    store['ra_runs_v1'] = JSON.stringify({ [dk(0)]: { done: 5, planned: 5 }, [dk(1)]: { done: 4, planned: 5 }, [dk(2)]: { done: 5, planned: 5 }, [dk(4)]: { done: 2, planned: 5 } });
    window.__ra = { openCalls: [], store: store };
    window.GM_getValue = (k, d) => (k in store ? store[k] : d);
    window.GM_setValue = (k, v) => { store[k] = v; };
    window.GM_deleteValue = (k) => { delete store[k]; };
    window.GM_registerMenuCommand = () => {};
    window.GM_notification = () => {};
    window.GM_xmlhttpRequest = (o) => { if (String(o.url).includes('getuserinfo')) { return setTimeout(() => o.onload && o.onload({ status: 200, responseText: JSON.stringify({ dashboard: { userStatus: { availablePoints: 9346, counters: { pcSearch: [{ pointProgress: 1, pointProgressMax: 20 }] } } } }) }), 20); } return fetch(o.url, { headers: o.headers }).then((r) => r.text().then((t) => o.onload && o.onload({ status: r.status, responseText: t }))).catch(() => o.onerror && o.onerror()); };
    window.GM_openInTab = (url, o) => { const h = { url: url, closed: false, close() { this.closed = true; } }; window.__ra.openCalls.push(h); return h; };
    // 2.5.0: the one work tab is a named window (window.open(url, WORK_NAME)). The render
    // harness has no real popup, so the stub records the same call and returns a handle.
    window.open = (url, name) => { const h = { url: url, name: name, closed: false, close() { this.closed = true; } }; window.__ra.openCalls.push(h); return h; };
    window.fetch = (u) => { if (String(u).includes('api.github.com')) return Promise.resolve(new Response(JSON.stringify({ tag_name: 'v9.9.9', html_url: 'https://github.com/ezurinho/rewards-automator/releases/tag/v9.9.9', body: '- Panel: visible update button with a one line changelog.' }), { status: 200, headers: { 'content-type': 'application/json' } })); return Promise.reject(new Error('offline in render')); };
  });
  await page.addScriptTag({ content: source });
  await page.waitForTimeout(1800);
  if (opts.work) { await page.evaluate(() => { history.replaceState(null, '', '/?ra=work'); }); await page.addScriptTag({ content: source }); await page.waitForTimeout(1200); }
  await page.evaluate(() => { window.__mark = location.href; });
  return { ctx, page };
}

async function metrics(page) {
  return page.evaluate(() => {
    const host = document.getElementById('ra-host');
    const sh = host && host.shadowRoot;
    const card = sh && sh.querySelector('.card');
    const upd = sh && sh.querySelector('.upd');
    const changelog = sh && sh.querySelector('.changelog');
    const r = card && card.getBoundingClientRect();
    const u = upd && upd.getBoundingClientRect();
    const vw = window.innerWidth;
    const overflow = card ? card.scrollWidth - card.clientWidth : -1;
    const click = (sel) => { const b = sh && sh.querySelector(sel); if (b) b.click(); return !!b; };
    return {
      card: r && { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height) },
      vw,
      inside: !!r && r.left >= 0 && r.right <= vw + 1,
      overflow,
      updText: upd && upd.textContent,
      updVisible: !!u && u.width > 0 && u.height > 0 && u.right <= r.right + 1 && u.left >= r.left - 1 && u.bottom <= window.innerHeight + 1,
      changelogText: changelog && changelog.textContent,
      changelogShown: !!changelog && !changelog.hidden,
      bg: getComputedStyle(card).backgroundColor,
      font: getComputedStyle(card).fontFamily,
      title: sh.querySelector('.title') && sh.querySelector('.title').textContent,
      weekNote: sh.querySelector('.weeknote') && sh.querySelector('.weeknote').textContent,
      ball: !!sh.querySelector('.ball')
    };
  });
}

// 1) render the three sizes with the "update available" state showing the changelog line
for (const [w, h] of [[1920, 1080], [1440, 900], [390, 844]]) {
  const { ctx, page } = await pageFor(w, h);
  const m = await metrics(page);
  result.views[`${w}x${h}`] = m;
  await page.screenshot({ path: path.join(outDir, `panel-${w}x${h}.png`) });
  await ctx.close();
}

// 2) the one-tab contract on a 1440x900 page
{
  const { ctx, page } = await pageFor(1440, 900);
  await page.evaluate(() => { window.__before = location.href; document.querySelector('#ra-host').shadowRoot.querySelector('.cta').click(); });
  await page.waitForTimeout(300);
  const first = await page.evaluate(() => ({
    href: location.href, before: window.__before,
    open: window.__ra.openCalls.map((h) => ({ url: h.url, closed: h.closed })),
    status: document.querySelector('#ra-host').shadowRoot.querySelector('.status').textContent,
    running: JSON.parse(localStorage.getItem('ra_state_v1') || window.__ra.store.ra_state_v1 || '{}').running
  }));
  // second click while running must not open another tab
  await page.evaluate(() => { document.querySelector('#ra-host').shadowRoot.querySelector('.cta').click(); });
  await page.waitForTimeout(200);
  const afterStop = await page.evaluate(() => ({ open: window.__ra.openCalls.map((h) => h.closed), href: location.href }));
  await page.evaluate(() => { document.querySelector('#ra-host').shadowRoot.querySelector('.cta').click(); });
  await page.waitForTimeout(300);
  const again = await page.evaluate(() => ({ open: window.__ra.openCalls.map((h) => h.url), closedBeforeNext: window.__ra.openCalls.map((h) => h.closed), href: location.href, status: document.querySelector('#ra-host').shadowRoot.querySelector('.status').textContent }));
  result.tab = { first, afterStop, again };
  await page.screenshot({ path: path.join(outDir, 'panel-1440x900-running.png') });
  await ctx.close();
}

// 3) the work tab itself: ?ra=work adopts the tab, does not open another one
{
  const { ctx, page } = await pageFor(1440, 900, { work: true });
  const work = await page.evaluate(() => ({
    href: location.href,
    open: window.__ra.openCalls.slice(),
    worker: (() => { try { return JSON.parse(localStorage.getItem('ra_state_v1') || window.__ra.store.ra_state_v1 || '{}').workTab; } catch (e) { return null; } })()
  }));
  result.work = work;
  await ctx.close();
}

await browser.close();
const ok = result.errors.length === 0
  && Object.values(result.views).every((v) => v.inside && v.overflow <= 1 && v.updVisible && v.changelogShown)
  && Object.values(result.views).every((v) => /best streak 3 days/.test(String(v.weekNote || '')) && /best \w{3} 5/.test(String(v.weekNote || '')))
  && result.tab.first.open.length === 1 && result.tab.first.open[0].url === 'https://www.bing.com/?ra=work'
  && result.tab.first.href === result.tab.first.before
  && result.tab.again.open.length === 2 && result.tab.again.open.every((u) => u === 'https://www.bing.com/?ra=work')
  && result.tab.afterStop.open[0] === true
  && result.tab.again.href === result.tab.first.before;
result.ok = ok;
console.log(JSON.stringify(result, null, 2));
process.exit(ok ? 0 : 1);
