'use strict';

// 3.0.3 checks (no browser, no network):
// 1) the desktop app weekly quest reads the step objects of a quest page
//    fetched with the desktop app UA (title, points, hash, href, lock state);
// 2) the parent id, the deployment id and the earn router tree are read right;
// 3) an open step is reported through the app search report and the quest
//    server action with the desktop app headers, then verified: +10 points;
// 4) with no open step the quest waits 15 minutes (no tried mark, no calls);
// 5) a marked day, a missing GM request or a refused action stops cleanly;
// 6) version pins and wiring.

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');
const source = fs.readFileSync(path.join(root, 'rewards-automator.user.js'), 'utf8').replace(/\r\n/g, '\n');

const extractFn = (name) => {
  const re = new RegExp('(?:async )?function ' + name + '\\([^)]*\\) \\{[\\s\\S]*?\\n    \\}');
  const m = source.match(re);
  assert.ok(m, 'function ' + name + ' is in the userscript');
  return m[0];
};

const APP_UA = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) MSRewards/Desktop/1.4.56';
const PARENT = 'WW_pcparent_RewardsApp_weekly_Exclusive_Decw4_2026_punchcard';
const QUEST_URL = 'https://rewards.bing.com/earn/quest/' + PARENT;

const esc = (obj) => JSON.stringify(obj).replace(/"/g, '\\"');
const kidsHtml = (objs) => '<script>self.__next_f.push([1,"' + objs.map(esc).join(' ') + '"])</script>';
const wed = {
  ariaLabel: '10 points, The magic of samba',
  hash: '6ce36107dc7320e161104fdeebeb2a002535681d86c173a75ef3c432e76c803b',
  href: 'https://www.bing.com/search?q=History+of+Samba&form=ML2Y2H&OCID=ML2Y2H&PUBL=RewardsDO&CREA=ML2Y2H&rnoreward=1',
  edgeAction: '$undefined',
  isCompleted: false,
  isLocked: false,
  linkText: '10 points',
  offerId: 'WW_pcchild5_urlreward_Wednesday_RewardsApp_weekly_Exclusive_Decw4_2026_punchcard'
};
const mon = {
  ariaLabel: '10 points, The science of baking',
  hash: '1111111111111111111111111111111111111111111111111111111111111111',
  href: 'https://www.bing.com/search?q=The+science+behind+baking&form=ML2Y2H',
  edgeAction: '$undefined',
  isCompleted: false,
  isLocked: true,
  linkText: '10 points',
  offerId: 'WW_pcchild3_urlreward_Monday_RewardsApp_weekly_Exclusive_Decw4_2026_punchcard'
};
const tue = {
  ariaLabel: '10 points, Savor Margherita pizza',
  hash: '2222222222222222222222222222222222222222222222222222222222222222',
  href: 'https://www.bing.com/search?q=authentic+Margherita+pizza+recipe&form=ML2Y2H',
  edgeAction: '$undefined',
  isCompleted: true,
  isLocked: false,
  linkText: '10 points',
  offerId: 'WW_pcchild4_urlreward_Tuesday_RewardsApp_weekly_Exclusive_Decw4_2026_punchcard'
};
const earnHtml = '<a href="/earn/quest/' + PARENT + '">Weekly</a><script src="/_next/static/chunks/main-abc.js?dpl=20261218-3"></script>';

const appQuestFns = (deps) => {
  const code = [
    "const APP_QUEST_UA = '" + APP_UA + "';",
    "const APP_QUEST_TRIED_KEY = 'ra_appquest_tried_v1';",
    "const APP_QUEST_WAIT_KEY = 'ra_appquest_wait_v1';",
    'const APP_QUEST_WAIT_MS = 15 * 60000;',
    'let appQuestBusy = false;',
    'let appQuestNextAt = 0;',
    extractFn('appQuestHeaders'),
    extractFn('gmRequestText'),
    extractFn('appQuestParentIds'),
    extractFn('appQuestDeployId'),
    extractFn('appQuestEarnTree'),
    extractFn('appQuestKids'),
    extractFn('readAppQuestWait'),
    extractFn('writeAppQuestWait'),
    extractFn('readTriedIds'),
    extractFn('writeTriedIds'),
    extractFn('completeAppQuest'),
    'return { completeAppQuest: completeAppQuest, appQuestKids: appQuestKids, appQuestParentIds: appQuestParentIds, appQuestDeployId: appQuestDeployId, appQuestEarnTree: appQuestEarnTree, appQuestHeaders: appQuestHeaders };'
  ].join('\n');
  const names = ['window', 'document', 'onDashboardPage', 'discoverReportAction', 'dailyDayKey', 'GM_getValue', 'GM_setValue', 'GM_xmlhttpRequest', 'flashStatus', 'save', 'render', 'setTimeout'];
  return new Function(...names, code)(...names.map((n) => deps[n]));
};

const makeRun = (replies) => {
  const calls = [];
  const store = {};
  const flashes = [];
  const fns = appQuestFns({
    window: { document: {} },
    document: {},
    onDashboardPage: () => true,
    discoverReportAction: async () => 'a'.repeat(40),
    dailyDayKey: () => '2026-12-23',
    GM_getValue: (k, d) => (k in store ? store[k] : d),
    GM_setValue: (k, v) => { store[k] = v; },
    GM_xmlhttpRequest: (o) => {
      const method = o.method || 'GET';
      calls.push({ method: method, url: o.url, headers: o.headers || {}, data: o.data || '' });
      const text = replies(method, o.url);
      if (text == null) { if (o.onerror) o.onerror({}); return; }
      o.onload({ status: 200, responseText: text });
    },
    flashStatus: (t) => flashes.push(t),
    save: () => {},
    render: () => {},
    setTimeout: (fn) => { fn(); return 0; }
  });
  return { fns: fns, calls: calls, store: store, flashes: flashes };
};

test('3.0.3: appQuestKids reads the step objects of the desktop app quest page', () => {
  const fns = makeRun(() => '').fns;
  const zero = {
    ariaLabel: 'Start exploring, New looks for your home',
    hash: '3333333333333333333333333333333333333333333333333333333333333333',
    href: 'https://www.bing.com/search?q=home+furnishings+offers+december+2026&form=ML2YGD',
    edgeAction: '$undefined',
    isCompleted: false,
    isLocked: true,
    linkText: 'Start exploring',
    offerId: 'ENWW_pcchild2_urlreward_FY27_BingMonthlyPC_Dec_punchcard'
  };
  const kids = fns.appQuestKids(kidsHtml([mon, tue, wed, zero, wed]) + '<p>not json</p>');
  assert.equal(kids.length, 4, 'duplicates and junk are skipped');
  assert.deepEqual(kids.map((k) => k.offerId), [mon.offerId, tue.offerId, wed.offerId, zero.offerId]);
  const w = kids[2];
  assert.equal(w.title, 'The magic of samba', 'the title is the part after the points label');
  assert.equal(w.points, 10);
  assert.equal(w.hash, wed.hash);
  assert.equal(w.href, wed.href);
  assert.equal(w.complete, false);
  assert.equal(w.locked, false);
  assert.equal(kids[0].locked, true, 'a locked step stays locked');
  assert.equal(kids[1].complete, true, 'a done step stays done');
  const z = kids[3];
  assert.equal(z.title, 'New looks for your home');
  assert.equal(z.points, 0, 'a step with no points label is worth 0');
  assert.equal(z.locked, true);
  assert.deepEqual(fns.appQuestKids(''), []);
  assert.deepEqual(fns.appQuestKids(null), []);
});

test('3.0.3: the app quest parent id, deployment id and earn tree are read right', () => {
  const fns = makeRun(() => '').fns;
  assert.deepEqual(fns.appQuestParentIds(earnHtml), [PARENT]);
  assert.deepEqual(fns.appQuestParentIds(earnHtml + earnHtml), [PARENT], 'the same parent is listed once');
  assert.deepEqual(fns.appQuestParentIds('<a href="/earn/quest/WW_pcparent_DiscordNitro3M_punchcard">x</a>'), [], 'other quests stay in the normal flow');
  assert.deepEqual(fns.appQuestParentIds(''), []);
  assert.equal(fns.appQuestDeployId(earnHtml), '20261218-3', 'dpl from the script url');
  assert.equal(fns.appQuestDeployId('<script src="/_next/static/chunks/a.js?amp;dpl=20261201-1"></script>'), '20261201-1');
  assert.equal(fns.appQuestDeployId('<script>{"buildId":"abc123"}</script>'), 'abc123', 'buildId fallback');
  assert.equal(fns.appQuestDeployId('<p>nothing</p>'), '');
  const tree = JSON.parse(decodeURIComponent(fns.appQuestEarnTree()));
  assert.deepEqual(tree, ['', { children: ['(nav)', { children: ['earn', { children: ['PAGE', {}, null, null, 4096] }, null, null, 4096] }, null, null, 4096] }, null, null, 4112]);
  const h = fns.appQuestHeaders({ referer: 'https://rewards.bing.com/earn' });
  assert.equal(h['user-agent'], APP_UA);
  assert.equal(h['X-MSRewards-App'], '1');
  assert.equal(h['X-Rewards-Source'], 'msrewards-desktop');
  assert.equal(h.referer, 'https://rewards.bing.com/earn');
});

test('3.0.3: the open app quest step is searched in the app, submitted and verified (+10 pts)', async () => {
  let questFetches = 0;
  const run = makeRun((method, url) => {
    if (url === 'https://rewards.bing.com/earn' && method === 'GET') return earnHtml;
    if (url === QUEST_URL) { questFetches += 1; return questFetches === 1 ? kidsHtml([mon, tue, wed]) : kidsHtml([mon, tue]); }
    if (url === 'https://www.bing.com/rewardsapp/ncheader') return '';
    if (url === 'https://www.bing.com/rewardsapp/reportActivity') return '<html>ok</html>';
    if (url === 'https://rewards.bing.com/earn' && method === 'POST') return '0:{"a":"$@1","q":"","i":false}\n1:true\n';
    return null;
  });
  const done = await run.fns.completeAppQuest({ document: {} });
  assert.equal(done, true, 'the step is done and verified');
  const [earnGet, questGet, ncheader, report, action, verify] = run.calls;
  assert.equal(run.calls.length, 6, 'earn, quest, ncheader, report, action, verify');
  assert.equal(earnGet.method, 'GET');
  assert.equal(earnGet.url, 'https://rewards.bing.com/earn');
  assert.equal(earnGet.headers['user-agent'], APP_UA, 'the earn page is read with the desktop app UA');
  assert.equal(earnGet.headers['X-MSRewards-App'], '1');
  assert.equal(earnGet.headers['X-Rewards-Source'], 'msrewards-desktop');
  assert.equal(questGet.url, QUEST_URL);
  assert.equal(ncheader.url, 'https://www.bing.com/rewardsapp/ncheader');
  assert.equal(ncheader.headers['x-rewards-source'], 'msrewards-desktop');
  assert.equal(report.method, 'POST');
  assert.equal(report.url, 'https://www.bing.com/rewardsapp/reportActivity');
  assert.equal(report.data, 'url=' + encodeURIComponent(wed.href) + '&V=web', 'the step search link is reported');
  assert.equal(report.headers['Content-Type'], 'application/x-www-form-urlencoded');
  assert.equal(action.method, 'POST');
  assert.equal(action.url, 'https://rewards.bing.com/earn');
  assert.equal(action.headers['next-action'], 'a'.repeat(40));
  assert.equal(action.headers['x-deployment-id'], '20261218-3');
  assert.equal(action.headers['next-router-state-tree'], run.fns.appQuestEarnTree());
  assert.equal(action.headers.accept, 'text/x-component');
  assert.equal(action.headers['user-agent'], APP_UA, 'the action carries the desktop app headers');
  assert.equal(action.headers['X-MSRewards-App'], '1');
  assert.equal(action.headers['X-Rewards-Source'], 'msrewards-desktop');
  assert.equal(action.headers.referer, QUEST_URL);
  assert.equal(action.headers.origin, 'https://rewards.bing.com');
  assert.deepEqual(JSON.parse(action.data), [wed.hash, 11, { offerid: wed.offerId, isPromotional: '$undefined', timezoneOffset: String(new Date().getTimezoneOffset()) }]);
  assert.equal(verify.url, QUEST_URL, 'the quest page is read again with the app UA');
  assert.equal(verify.headers['user-agent'], APP_UA);
  assert.deepEqual(run.flashes, ['App quest step done: The magic of samba (+10 pts)']);
  const tried = JSON.parse(run.store.ra_appquest_tried_v1);
  assert.equal(tried.day, '2026-12-23');
  assert.deepEqual(tried.ids, [wed.offerId, 'parent:' + PARENT], 'the step and the parent are marked for the day');
  assert.ok(!run.calls.some((c) => c.url.indexOf('ncheader') >= 0 && /Tuesday|Monday/.test(c.data)), 'only the open step is used');
});

test('3.0.3: with no open step the app quest waits 15 minutes and marks nothing', async () => {
  const run = makeRun((method, url) => {
    if (url === 'https://rewards.bing.com/earn' && method === 'GET') return earnHtml;
    if (url === QUEST_URL) return kidsHtml([mon, tue]);
    return null;
  });
  const first = await run.fns.completeAppQuest({ document: {} });
  assert.equal(first, false);
  assert.equal(run.calls.length, 2, 'only the earn and quest reads');
  assert.equal(run.store.ra_appquest_tried_v1, undefined, 'nothing is marked: a step can open later');
  assert.deepEqual(run.flashes, []);
  const again = await run.fns.completeAppQuest({ document: {} });
  assert.equal(again, false);
  assert.equal(run.calls.length, 2, 'the 15 minute wait stops another look');
});

test('3.0.3: a marked day, no GM request or a refused action stops cleanly', async () => {
  const marked = makeRun(() => '');
  marked.store.ra_appquest_tried_v1 = JSON.stringify({ day: '2026-12-23', ids: ['parent:' + PARENT] });
  assert.equal(await marked.fns.completeAppQuest({ document: {} }), false);
  assert.equal(marked.calls.length, 0, 'a marked day makes no calls');

  const noGm = appQuestFns({
    window: { document: {} }, document: {}, onDashboardPage: () => true, discoverReportAction: async () => '',
    dailyDayKey: () => '2026-12-23', GM_getValue: () => '', GM_setValue: () => {}, GM_xmlhttpRequest: undefined,
    flashStatus: () => {}, save: () => {}, render: () => {}, setTimeout: (fn) => fn()
  });
  assert.equal(await noGm.completeAppQuest({ document: {} }), false, 'no GM request: nothing runs');
  const noWin = makeRun(() => earnHtml);
  assert.equal(await noWin.fns.completeAppQuest({ document: null }), false, 'a page with no document is skipped');
  assert.equal(noWin.calls.length, 0);

  const refused = makeRun((method, url) => {
    if (url === 'https://rewards.bing.com/earn' && method === 'GET') return earnHtml;
    if (url === QUEST_URL) return kidsHtml([wed]);
    if (url === 'https://www.bing.com/rewardsapp/ncheader') return '';
    if (url === 'https://www.bing.com/rewardsapp/reportActivity') return '';
    if (url === 'https://rewards.bing.com/earn' && method === 'POST') return '1:false\n';
    return null;
  });
  assert.equal(await refused.fns.completeAppQuest({ document: {} }), false);
  assert.deepEqual(refused.flashes, [], 'no flash without a credited step');
  assert.equal(refused.store.ra_appquest_tried_v1, undefined, 'a refused action is not marked tried');
});

test('3.0.3: version pins and wiring', () => {
  assert.match(source, /@version\s+3\.47\.0/);
  assert.match(source, /const VERSION = '3\.47\.0';/);
  assert.match(source, /const APP_QUEST_UA = 'Mozilla\/5\.0 \(Macintosh; Intel Mac OS X 10_15_7\) AppleWebKit\/605\.1\.15 \(KHTML, like Gecko\) MSRewards\/Desktop\/1\.4\.56';/);
  assert.match(source, /\.then\(function \(\) \{ return \(\(typeof state !== 'undefined' && state\.quickOnly\) \|\| \(typeof warmupBlocks === 'function' && warmupBlocks\('punch'\)\)\) \? false : completePunchCardsRsc\(window\); \}\)\s*\n\s*\.then\(function \(\) \{ return \(\(typeof state !== 'undefined' && state\.quickOnly\) \|\| \(typeof warmupBlocks === 'function' && warmupBlocks\('quest'\)\)\) \? false : completeAppQuest\(window\); \}\)/);
  assert.match(source, /function completeAppQuest\(win\)/);
  assert.match(source, /flashStatus\('App quest step done: ' \+ kid\.title/);
  assert.match(source, /appQuestNextAt = 0;/);
});
