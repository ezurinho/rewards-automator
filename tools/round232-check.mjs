// 2.32.0 real-flow check (headless Chromium, no account needed):
// the real userscript is injected into every page of a stateful local Rewards
// mock that copies the 2026-12 live layout:
//   dashboard: 3 Daily set cards in #daily_set_card (Bing search URLs), no
//              "Daily set x/y" text, getuserinfo counters.dailySet = ONE
//              summary item (the "0/1" the owner saw), points rise as cards credit;
//   explore:   a plain bing search page with results;
//   quiz:      a Bing quiz widget (.btq_card / .btq_opt a with WQSCORE:"1" on
//              the right option, answer page .btq_ansP + .btq_nxtQues button,
//              last page "View results" link with WQOskey/WQId);
//   poll:      #btoption0 / #btoption1 anchors.
// Pass = Daily set reaches 3/3 verified (finished) with no dashboard counter.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const source = fs.readFileSync(path.join(root, 'rewards-automator.user.js'), 'utf8');
const { chromium } = require(process.env.PLAYWRIGHT_PATH || 'playwright');
const chrome = process.env.CHROME_PATH || undefined;

const S = { done: { explore: false, quiz: false, poll: false }, quizStep: 0, basePoints: 10000, baseToday: 120 };
const doneCount = () => (S.done.explore ? 1 : 0) + (S.done.quiz ? 1 : 0) + (S.done.poll ? 1 : 0);

function quizHtml(step) {
  // step: 0..5 → question n (0,2,4) or answer n (1,3,5); last answer has View results
  const q = Math.floor(step / 2);
  const isAnswer = step % 2 === 1;
  if (!isAnswer) {
    const right = q % 3; // the correct option is not the first one
    const opts = ['Option A alpha', 'Option B beta', 'Option C gamma'].map((t, i) => {
      const score = i === right ? 1 : 0;
      const href = `/search?q=Bing+homepage+quiz&form=ML2BF1&wq=${step + 1}&wqi=${i}&filters=WQCI%3A%22${i}%22+WQSCORE%3A%22${score}%22`;
      return `<div class="btq_opt"><a id="opt${i}" href="${href}">${t}</a></div>`;
    }).join('');
    return `<div class="btq_card btq_quesP"><h2 id="btqQ">Question ${q + 1}: which one?</h2>${opts}</div>`;
  }
  if (step >= 5) {
    return `<div class="btq_card btq_ansP"><p>You got it right!</p><a id="viewResults" href="/search?q=Bing+homepage+quiz&form=ML2BF1&wq=6&filters=WQOskey%3A%22HPQuiz_20261220%22+WQId%3A%223%22">View results</a></div>`;
  }
  return `<div class="btq_card btq_ansP"><p>That's right! Great job.</p><div class="btq_nxtQues"><button id="btqNext" onclick="location.href='/search?q=Bing+homepage+quiz&form=ML2BF1&wq=${step + 1}'">Next</button></div></div>`;
}

const dailyCard = (n) => `<div class="dailySetCard_x"><p class="line-clamp-2">${n.title}</p><p class="text-body2">${n.desc}</p><p>+10</p></div>`;
const CARDS = [
  { id: 'explore', title: 'Whitsunday Islands Azure', desc: 'Sail between pristine beaches', href: '/search?q=Whitsunday+Islands+Azure&form=ML2G76&OCID=ML2G76&PUBL=RewardsDO&CREA=ML2G76&filters=BTEPOKey%3A%22REWARDSQUIZ_DailySet_UrlOffer%22' },
  { id: 'quiz', title: 'A, B, or C?', desc: "Test your knowledge with today's Bing homepage quiz", href: '/search?q=Bing+homepage+quiz&form=ML2BF1&filters=WQOskey%3A%22HPQuiz_20261220%22+WQId%3A%221%22&wq=0' },
  { id: 'poll', title: 'Daily poll', desc: 'Pick your preference and see how you compare', href: '/search?q=Daily+poll&form=dsetqu&poll=1' }
];

function dashboardHtml() {
  const cards = CARDS.map((c) => `<a href="${c.href}">${dailyCard(c)}</a>`).join('');
  return `<!doctype html><html><head><title>Dashboard - Microsoft Rewards</title></head><body>
<main><h1>Esteban Escobar</h1><p>Available points</p><p>${S.basePoints + 10 * doneCount()}</p>
<section id="dailyset"><h2>Daily set</h2><span>Resets in 13h</span>
<div id="daily_set_card">${cards}</div></section>
<section id="snapshot"><h2>Your progress</h2><p>Today's points</p><p>${S.baseToday + 10 * doneCount()}</p><p>Daily streak</p><p>107</p></section>
</main></body></html>`;
}

const searchHtml = `<!doctype html><html><head><title>Whitsunday Islands Azure - Bing</title></head><body><div id="b_results"><ol><li class="b_algo"><h2>Whitsunday Islands</h2></li></ol></div></body></html>`;
const pollHtml = `<!doctype html><html><head><title>Daily poll - Bing</title></head><body><h2 id="pollQ">Which do you prefer?</h2>
<a id="btoption0" href="/search?q=Daily+poll&form=dsetqu&poll=done">Option One</a>
<a id="btoption1" href="/search?q=Daily+poll&form=dsetqu&poll=done">Option Two</a></body></html>`;
const pollDoneHtml = `<!doctype html><html><head><title>Daily poll - Bing</title></head><body><p>Thanks for voting! You earned 10 points.</p></body></html>`;
const resultsHtml = `<!doctype html><html><head><title>Bing quiz results</title></head><body><p>You earned 10 points. Thanks for playing!</p></body></html>`;

const api = () => JSON.stringify({
  dashboard: {
    userStatus: {
      availablePoints: S.basePoints + 10 * doneCount(),
      lifetimePoints: 97953 + 10 * doneCount(),
      isRewardsUser: true,
      dailyStreak: 107,
      // the 2026-12 summary counter the owner saw: ONE item → "0/1"
      counters: {
        pcSearch: [{ pointProgress: 90, pointProgressMax: 90 }],
        mobileSearch: [{ pointProgress: 60, pointProgressMax: 60 }],
        dailySet: [{ pointProgress: doneCount() >= 3 ? 1 : 0, pointProgressMax: 1 }],
        activityAndQuiz: [], dailyPoint: []
      }
    },
    pointClaimBannerPromotion: { attributes: { claimable_points: '0' } }
  },
  catalog: { availablePoints: S.basePoints + 10 * doneCount(), catalogItems: [] }
});

const browser = await chromium.launch({ headless: true, executablePath: chrome, args: ['--disable-gpu'] });
const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
const errors = [];
let workPage = null;

const route = async (r) => {
  const u = new URL(r.request().url());
  const p = u.pathname;
  const q = u.searchParams;
  let html = searchHtml;
  if (p === '/api/getuserinfo') return r.fulfill({ status: 200, contentType: 'application/json', body: api() });
  if (p === '/' || p === '/dashboard') {
    html = dashboardHtml();
  } else if (p === '/search') {
    if (q.get('wq') != null) {
      const step = parseInt(q.get('wq'), 10);
      if (step >= 6) { S.done.quiz = true; html = resultsHtml; } else html = quizHtml(step);
    } else if (q.get('poll') === 'done') { S.done.poll = true; html = pollDoneHtml; } else if (q.get('poll') === '1') { html = pollHtml; } else if (q.get('q') === 'Whitsunday Islands Azure') { S.done.explore = true; html = searchHtml; }
  }
  return r.fulfill({ status: 200, contentType: 'text/html', body: html });
};

await ctx.route('https://www.bing.com/**', async (r) => {
  await r.fulfill({ status: 200, contentType: 'text/html', body: '<!doctype html><script>location.replace("https://rewards.bing.com/?ra=work")</script>' });
});
await ctx.route('https://rewards.bing.com/**', route);
await ctx.route('https://api.github.com/**', (r) => r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ tag_name: 'v2.32.0', html_url: '', body: '' }) }));

const shim = `(() => {
  const ls = window.localStorage;
  window.GM_getValue = (k, d) => { const s = ls.getItem('t_' + k); if (s == null) return d; try { return JSON.parse(s); } catch (e) { return s; } };
  window.GM_setValue = (k, v) => { ls.setItem('t_' + k, typeof v === 'string' ? v : JSON.stringify(v)); };
  window.GM_deleteValue = (k) => { ls.removeItem('t_' + k); };
  window.GM_registerMenuCommand = () => {};
  window.GM_notification = () => {};
  window.GM_addStyle = () => {};
  window.GM_xmlhttpRequest = (o) => {
    if (String(o.url).indexOf('api.github.com') >= 0) { setTimeout(() => o.onload && o.onload({ status: 200, responseText: '{"tag_name":"v2.32.0","html_url":"","body":""}' }), 20); return; }
    fetch(o.url, { credentials: 'include' }).then((r) => r.text().then((t) => setTimeout(() => o.onload && o.onload({ status: r.status, responseText: t }), 10))).catch(() => o.onerror && o.onerror());
  };
  window.GM_openInTab = (url, o) => { window.__raOpened = url; const h = { url: url, closed: false, close() { this.closed = true; } }; return h; };
})();`;

let openedResolver = null;
await ctx.exposeFunction('__raOpenTab', async (url) => {
  const pg = await ctx.newPage();
  pg.on('pageerror', (e) => errors.push('work: ' + String(e)));
  workPage = pg;
  await pg.goto(url, { waitUntil: 'domcontentloaded' }).catch(() => {});
  if (openedResolver) openedResolver(pg);
});

await ctx.addInitScript(`window.__raSource = ${JSON.stringify(source)};`);
await ctx.addInitScript(`(() => {
  if (location.protocol === 'about:' || window.top !== window) return;
  const ls = window.localStorage;
  const first = ls.getItem('ra_boot') !== '1';
  if (first) { ls.setItem('ra_boot', '1'); ls.setItem('t_ra_state_v1', JSON.stringify({ autoDaily: true, mode: 'both', desktopCount: 0, mobileCount: 0 })); }
})();` + shim + `(() => {
  if (location.protocol === 'about:' || window.top !== window) return;
  if (window.__raInjected) return; window.__raInjected = true;
  const ra = (() => {
    const ls = window.localStorage;
    return { get store() { const o = {}; for (let i = 0; i < ls.length; i += 1) { const k = ls.key(i); if (k.indexOf('t_') === 0) { try { o[k.slice(2)] = JSON.parse(ls.getItem(k)); } catch (e) {} } } return o; }, set store(v) {} };
  })();
  window.__ra = ra;
  window.GM_openInTab = function (url, o) { window.__raOpened = url; if (window.__raOpenTab) window.__raOpenTab(url); const h = { url: url, closed: false, close() { this.closed = true; } }; return h; };
  (function inject() { try { (0, eval)(window.__raSource); } catch (e) { (window.__raErrors = window.__raErrors || []).push(String(e)); } })();
})();`);

ctx.on('page', (pg) => { pg.on('pageerror', (e) => { errors.push('PAGEERR ' + String(e)); }); pg.on('console', (m) => { if (m.type() === 'error') errors.push('CONSOLE ' + m.text().slice(0, 200)); }); pg.on('framenavigated', (f) => { if (f === pg.mainFrame()) { try { errors.push('NAV ' + f.url().slice(0, 140)); } catch (e) {} } }); });
const dash = await ctx.newPage();
dash.on('pageerror', (e) => errors.push('dash: ' + String(e)));
const opened = new Promise((res) => { openedResolver = res; });
await dash.goto('https://rewards.bing.com/dashboard', { waitUntil: 'domcontentloaded' });
const wp = await Promise.race([opened, new Promise((_, rej) => setTimeout(() => rej(new Error('work tab never opened')), 15000))]);
await dash.close().catch(() => {});
workPage = wp;

const deadline = Date.now() + 75000;
let snap = null;
const hist = [];
while (Date.now() < deadline) {
  try {
    snap = await wp.evaluate(() => { let v = JSON.parse(window.localStorage.getItem('t_ra_state_v1') || '{}'); if (typeof v === 'string') v = JSON.parse(v); return v; });
  } catch (e) { snap = snap; }
  if (snap && snap.dailySet) {
    const d = snap.dailySet;
    const key = (d.done || []).join(',') + '|' + (d.current ? d.current.id + ':' + d.current.stage + ':' + JSON.stringify(d.tries || {}) : '-') + '|' + (d.finished ? 'F' : '') + '|' + (snap.stats ? '' : '') + '|' + JSON.stringify(d.tries || {});
    if (hist[hist.length - 1] !== key) hist.push((snap.workTab ? 'W' : 'D') + ':' + key + '@' + wp.url().slice(22, 70));
    if (d.finished || (d.giveUpAt && Date.now() < d.giveUpAt)) break;
  }
  await new Promise((r) => setTimeout(r, 300));
}
console.log('NAVS', JSON.stringify(errors.filter((x) => x.indexOf('NAV') === 0).map((x) => x.slice(4, 120))));
const url = wp.url();
let line = ''; let goalsTxt = [];
try { const p = await wp.evaluate(() => { const h = document.querySelector('#ra-host'); if (!h || !h.shadowRoot) return { line: '', goals: [] }; const sh = h.shadowRoot; return { line: (sh.querySelector('.dailyline') || {}).textContent || '', goals: Array.from(sh.querySelectorAll('.goals-list .gitem, .daily-items .di')).map((n) => n.textContent) }; }); line = p.line; goalsTxt = p.goals; } catch (e) {}
const outDir = path.join(root, 'docs', 'renders');
fs.mkdirSync(outDir, { recursive: true });
try { await wp.screenshot({ path: path.join(outDir, 'panel-3of3-1440x900.png') }); } catch (e) {}
const ds = (snap && snap.dailySet) || {};
const res = { ok: !!(ds.finished && ds.done && ds.done.length === 3), done: ds.done || [], finished: !!ds.finished, tries: ds.tries || {}, mock: S.done, finalUrl: url, dailyLine: line, goalsTxt: goalsTxt, errors: errors.filter((x) => x.indexOf('SecurityError') < 0).slice(0, 5), pages: ctx.pages().length };
console.log(JSON.stringify(res, null, 2));
await browser.close();
process.exit(res.ok ? 0 : 2);
