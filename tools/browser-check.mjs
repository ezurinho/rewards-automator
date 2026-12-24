// Headless browser check for the Rewards Automator userscript.
// No account, no network: Playwright serves a small local Rewards mock.
//
// 1) Daily set: the cached Next.js action id is stale. The first POST gets
//    "Failed to find Server Action". The script reads the new id from the
//    chunk, retries, and the two cards become done.
// 2) Claim: the "Ready to claim" card is clicked once, the claim is recorded
//    and the goal text moves to the new balance.
//
// Run: node tools/browser-check.mjs
// 3.0.3: BROWSER=brave runs the installed Brave (Chromium engine) and
// BROWSER=firefox runs Playwright Firefox (Gecko engine), so the same check
// covers Chrome, Edge, Brave, Opera (Chromium) and Firefox.
// Needs Playwright (PLAYWRIGHT_PATH or the playwright package) and Chromium
// (CHROME_PATH or the browser Playwright installed).

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const source = fs.readFileSync(path.join(root, 'rewards-automator.user.js'), 'utf8');
const { chromium, firefox } = require(process.env.PLAYWRIGHT_PATH || 'playwright');
const chrome = process.env.CHROME_PATH || undefined;
const BROWSER = String(process.env.BROWSER || 'chrome').toLowerCase();
const BRAVE_PATH = process.env.BRAVE_PATH || 'C:/Program Files/BraveSoftware/Brave-Browser/Application/brave.exe';

const STALE_ID = 'a'.repeat(40);
const FRESH_ID = 'b'.repeat(40);
const CLAIM_ID = 'c'.repeat(40);
const HASH_1 = '1'.repeat(64);
const HASH_2 = '2'.repeat(64);
const GOAL = { kind: 'reward', id: 'gp1', title: '1 month Game Pass Ultimate', points: 15000 };
const GOAL_TEXT = '5,231 pts to go · 9,769 of 15,000 pts · 65.1% · ~44 days at 120/day';

const chunkJs = 'var b={createServerReference:function(){return function(){};},callServer:function(){},findSourceMapURL:function(){}};'
  + 'let a=(0,b.createServerReference)("' + FRESH_ID + '",b.callServer,void 0,b.findSourceMapURL,"reportActivity");'
  + 'let c=(0,b.createServerReference)("' + CLAIM_ID + '",b.callServer,void 0,b.findSourceMapURL,"reportClaimAllPoints");';

function dashboardHtml(state) {
  const cards = [
    { offerId: 'Gamification_DailySet_20261222_Child1', hash: HASH_1, isCompleted: state.done[0], title: 'Whitsunday Islands Azure', desc: 'Sail between pristine beaches', href: 'https://www.bing.com/search?q=Whitsunday+Islands+Azure&form=ML2G76' },
    { offerId: 'Gamification_DailySet_20261222_Child2', hash: HASH_2, isCompleted: state.done[1], title: 'Daily poll', desc: 'Pick your preference and see how you compare', href: 'https://www.bing.com/search?q=Daily+poll&form=dsetqu' }
  ];
  const rsc = JSON.stringify(cards.map((c) => ({ offerId: c.offerId, hash: c.hash, isCompleted: c.isCompleted })));
  const links = cards.map((c) => '<a href="' + c.href + '"><div class="dailySetCard_x"><p class="line-clamp-2">' + c.title + '</p><p class="text-body2">' + c.desc + '</p><p>+10</p></div></a>').join('');
  const claim = state.claim
    ? '<div id="claimcard" style="margin:24px 0">'
      + '<button id="claimtrigger" data-rac aria-expanded="false"><img alt="Ready to claim" width="16" height="16" src="data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///ywAAAAAAQABAAACAUwAOw=="><span class="text-body1Strong">Ready to claim</span><p class="text-title1 font-semibold">423</p></button>'
      + '<div id="claimpanel" hidden><p>Claim points</p><div id="claimctas"><div class="items-center justify-center bg-rewardsBgAlpha1 px-4 py-2 text-center font-semibold">Claim</div></div></div>'
      + '</div>'
    : '';
  return `<!doctype html><html><head><meta charset="utf-8"><title>Dashboard - Microsoft Rewards</title></head><body>
<main><h1>Rewards</h1>
<a href="https://rewards.bing.com/redeem"><p>Available points</p><p class="text-title1 font-semibold" id="avail">${state.points}</p></a>
<button aria-expanded="false"><p>Today's points</p><p class="text-title1 font-semibold">120</p></button>
<div role="progressbar" aria-label="Bing search" aria-valuenow="10" aria-valuemax="200"></div>
<section id="dailyset"><h2>Daily set</h2><span>Resets in 13h</span><div id="daily_set_card">${links}</div></section>
${claim}
</main>
<script id="rsc" type="application/json">${rsc}</script>
<script src="/_next/static/chunks/app.js"></script>
<script id="build" type="application/json">{"buildId":"build-247"}</script>
<script>
document.addEventListener('click', function (e) {
  var trig = e.target && e.target.closest ? e.target.closest('#claimtrigger') : null;
  if (trig) {
    var open = trig.getAttribute('aria-expanded') === 'true';
    trig.setAttribute('aria-expanded', open ? 'false' : 'true');
    var panel = document.getElementById('claimpanel');
    if (panel) panel.hidden = open;
    return;
  }
  var cta = e.target && e.target.closest ? e.target.closest('#claimctas .bg-rewardsBgAlpha1') : null;
  if (!cta) return;
  e.preventDefault();
  var ra = window.__ra = window.__ra || {};
  ra.clicks = (ra.clicks || 0) + 1;
  ra.claimable = 0;
  ra.points = (Number(ra.points) || 0) + (Number(ra.claimPoints) || 0);
  var box = document.getElementById('claimctas');
  if (box) box.innerHTML = '';
  var avail = document.getElementById('avail');
  if (avail) avail.textContent = String(ra.points);
}, true);
</script></body></html>`;
}

const releaseJson = JSON.stringify({ tag_name: 'v2.48.0', html_url: '', body: '' });

async function runCase(browser, name, opts) {
  const state = {
    points: opts.points || 9346,
    claimable: opts.claimable || 0,
    claim: opts.claim === true,
    done: [false, false],
    posts: [],
    navs: [],
    errors: []
  };
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  await ctx.route('https://api.github.com/**', (route) => route.fulfill({ status: 200, contentType: 'application/json', body: releaseJson }));
  await ctx.route('https://www.bing.com/**', (route) => route.fulfill({ status: 200, contentType: 'text/html', body: '<!doctype html><html><body><div id="b_results"><ol><li class="b_algo"><h2>result</h2></li></ol></div></body></html>' }));
  await ctx.route('https://rewards.bing.com/**', async (route) => {
    const req = route.request();
    const url = new URL(req.url());
    if (url.pathname === '/_next/static/chunks/app.js') {
      return route.fulfill({ status: 200, contentType: 'application/javascript', body: chunkJs });
    }
    if (url.pathname === '/dashboard' && req.method() === 'POST') {
      const action = req.headers()['next-action'] || '';
      state.posts.push(action);
      if (action === STALE_ID) {
        return route.fulfill({ status: 404, contentType: 'text/plain', body: 'Failed to find Server Action "' + STALE_ID + '"' });
      }
      if (action === CLAIM_ID) {
        return route.fulfill({ status: 404, contentType: 'text/plain', body: 'Failed to find Server Action "' + CLAIM_ID + '"' });
      }
      if (action === FRESH_ID) {
        let body = [];
        try { body = JSON.parse(req.postData() || '[]'); } catch (e) { body = []; }
        if (body[0] === HASH_1) state.done[0] = true;
        if (body[0] === HASH_2) state.done[1] = true;
        return route.fulfill({ status: 200, contentType: 'text/x-component', body: '1:true\n' });
      }
      return route.fulfill({ status: 400, contentType: 'text/plain', body: 'bad action' });
    }
    return route.fulfill({ status: 200, contentType: 'text/html', body: dashboardHtml(state) });
  });
  const page = await ctx.newPage();
  page.on('pageerror', (e) => state.errors.push(String(e)));
  page.on('framenavigated', (f) => { if (f === page.mainFrame()) state.navs.push(f.url()); });
  const worker = name === 'daily';
  await page.goto(worker ? 'https://rewards.bing.com/?ra=work' : 'https://rewards.bing.com/', { waitUntil: 'domcontentloaded' });
  await page.evaluate(({ goal, points, claimable, claimPoints, stale, worker, release }) => {
    const store = {};
    const dk = (back) => { const d = new Date(); d.setDate(d.getDate() - back); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
    const pts = {};
    for (let b = 6; b >= 1; b -= 1) pts[dk(b)] = { points: 9346 - b * 120, lifetime: 50120 - b * 120, today: 120 };
    store['ra_pts_v1'] = JSON.stringify(pts);
    if (goal) store['ra_goal_v1'] = JSON.stringify(goal);
    if (stale) store['ra_reportAction_v1'] = JSON.stringify({ id: stale, build: 'build-247', at: Date.now() });
    store['ra_state_v1'] = JSON.stringify({
      autoDaily: false, panelHidden: false, running: false, dailyOnly: worker, workTab: worker,
      dailyOnlyAt: worker ? Date.now() : 0,
      dailySet: worker ? { date: dk(0), done: [], finished: false, current: null, nextClickAt: 0, tries: {}, startedAt: 0, giveUpAt: Date.now() + 60000 } : undefined,
      mode: 'desktop', desktopCount: 0, mobileCount: 0, minMs: 8000, maxMs: 16000,
      progress: { desktop: 0, mobile: 0 }, pending: null, nextAt: 0, breakUntil: 0, paused: '',
      used: { date: '', queries: [] }, collapsed: false
    });
    window.__ra = { store: store, points: points, claimable: claimable, claimPoints: claimPoints, clicks: 0, openCalls: [] };
    window.GM_getValue = (k, d) => (k in store ? store[k] : d);
    window.GM_setValue = (k, v) => { store[k] = v; };
    window.GM_deleteValue = (k) => { delete store[k]; };
    window.GM_registerMenuCommand = () => {};
    window.GM_notification = () => {};
    window.GM_addStyle = () => {};
    window.GM_openInTab = (url, o) => { const h = { url: url, opts: o || null, closed: false, close() { this.closed = true; } }; window.__ra.openCalls.push(h); return h; };
    window.GM_xmlhttpRequest = (o) => {
      const url = String(o.url || '');
      if (url.includes('getuserinfo')) {
        const ra = window.__ra;
        const api = {
          dashboard: {
            userStatus: {
              availablePoints: ra.points,
              lifetimePoints: 50120 - 9346 + ra.points,
              isRewardsUser: true,
              counters: { pcSearch: [{ pointProgress: 1, pointProgressMax: 20 }], mobileSearch: [], activityAndQuiz: [], dailyPoint: [], dailySet: [{ pointProgress: 0, pointProgressMax: 1 }] }
            },
            morePromotions: [],
            punchCards: [],
            pointClaimBannerPromotion: { attributes: { claimable_points: String(ra.claimable) } }
          },
          catalog: { availablePoints: ra.points, catalogItems: [{ offerId: 'gp1', title: '1 month Game Pass Ultimate', price: 15000 }] }
        };
        return setTimeout(() => o.onload && o.onload({ status: 200, responseText: JSON.stringify(api) }), 20);
      }
      if (url.includes('api.github.com')) {
        return setTimeout(() => o.onload && o.onload({ status: 200, responseText: release }), 20);
      }
      fetch(url, { credentials: 'include' }).then((r) => r.text().then((t) => o.onload && o.onload({ status: r.status, responseText: t }))).catch(() => o.onerror && o.onerror());
    };
  }, { goal: opts.goal || null, points: state.points, claimable: state.claimable, claimPoints: opts.claimPoints || 0, stale: opts.stale || '', worker: worker, release: releaseJson });
  await page.addScriptTag({ content: source });

  if (name === 'daily') {
    const deadline = Date.now() + 12000;
    let snap = null;
    while (Date.now() < deadline) {
      try {
        snap = await page.evaluate(() => {
          const st = JSON.parse(window.__ra.store.ra_state_v1 || '{}');
          const sh = document.querySelector('#ra-host') && document.querySelector('#ra-host').shadowRoot;
          return {
            dailySet: st.dailySet || null,
            dailyLine: sh && sh.querySelector('.dailyline') ? sh.querySelector('.dailyline').textContent : '',
            openCalls: window.__ra.openCalls.length
          };
        });
      } catch (e) {
        snap = snap || { dailySet: null, dailyLine: '', openCalls: 0, navError: String(e) };
      }
      if (snap.dailySet && snap.dailySet.finished) break;
      await page.waitForTimeout(100);
    }
    const ok = !!(snap && snap.dailySet && snap.dailySet.finished && snap.dailySet.done && snap.dailySet.done.length === 2
      && /finished/.test(snap.dailyLine) && /2 verified/.test(snap.dailyLine)
      && state.posts.length === 3 && state.posts[0] === STALE_ID && state.posts[1] === FRESH_ID && state.posts[2] === FRESH_ID
      && state.done[0] && state.done[1] && state.errors.length === 0 && snap.openCalls === 0);
    await ctx.close();
    return { ok: ok, snap: snap, posts: state.posts, done: state.done, navs: state.navs, errors: state.errors };
  }

  const deadline = Date.now() + 18000;
  let claim = null;
  while (Date.now() < deadline) {
    try {
      claim = await page.evaluate(() => {
        let claims = [];
        try { claims = JSON.parse(window.__ra.store.ra_claims_v1 || '[]'); } catch (e) { claims = []; }
        const sh = document.querySelector('#ra-host') && document.querySelector('#ra-host').shadowRoot;
        const panel = document.getElementById('claimpanel');
        const trig = document.getElementById('claimtrigger');
        return {
          clicks: window.__ra.clicks,
          claims: claims,
          points: window.__ra.points,
          claimable: window.__ra.claimable,
          goalText: sh && sh.querySelector('.goal-text') ? sh.querySelector('.goal-text').textContent : '',
          panelClosed: !!panel && panel.hidden === true && !!trig && trig.getAttribute('aria-expanded') === 'false',
          openCalls: window.__ra.openCalls.length
        };
      });
    } catch (e) {
      claim = claim || { clicks: 0, claims: [], points: 0, claimable: 0, goalText: '', panelClosed: false, openCalls: 0, navError: String(e) };
    }
    if (claim.claims.some((c) => c && c.ok === true && c.after === 9769) && claim.panelClosed) break;
    await page.waitForTimeout(200);
  }
  const last = claim && claim.claims && claim.claims[claim.claims.length - 1];
  const ok = !!(claim && claim.clicks === 1 && last && last.points === 423 && last.before === 9346 && last.after === 9769 && last.ok === true
    && claim.points === 9769 && claim.claimable === 0 && claim.goalText === GOAL_TEXT && claim.panelClosed
    && state.errors.length === 0 && claim.openCalls === 0);
  await ctx.close();
  return { ok: ok, claim: claim, errors: state.errors };
}

const browser = BROWSER === 'firefox'
  ? await firefox.launch({ headless: true })
  : await chromium.launch({ headless: true, executablePath: BROWSER === 'brave' ? BRAVE_PATH : chrome, args: ['--disable-gpu'] });
const result = { browser: BROWSER, daily: null, claim: null };
try {
  result.daily = await runCase(browser, 'daily', { stale: STALE_ID, points: 9346, claimable: 0 });
  result.claim = await runCase(browser, 'claim', { claim: true, goal: GOAL, points: 9346, claimable: 423, claimPoints: 423 });
} finally {
  await browser.close();
}
result.ok = !!(result.daily && result.daily.ok && result.claim && result.claim.ok);
console.log(JSON.stringify(result, null, 2));
process.exit(result.ok ? 0 : 1);
