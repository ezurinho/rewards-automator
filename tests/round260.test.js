'use strict';

// 2.60.0 checks (no browser, no network):
// 1) the Star bonus card from the flyout (progress 50 of 3500) and its chip;
// 2) goalsForDisplay: the flyout lock state fixes a page Explore goal with the
//    same title, a page streak goal without a day count gets the progress,
//    and the Star bonus goal sits in the Level up group;
// 3) readEarnGoals skips Keep earning promo cards without points;
// 4) planActions lists the open Explore cards;
// 5) a quest step the server answers false is marked tried for the day (no
//    retry every 45 s); a network error keeps it for the next pass;
// 6) version pins.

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

const flyoutCode = [
  'const TIER_CAPS = { 1: 25, 2: 50, 3: 100 };',
  extractFn('tierOf'),
  extractFn('flyoutNum'),
  extractFn('flyoutTrue'),
  extractFn('flyoutPromotions'),
  extractFn('flyoutSearchProgress'),
  extractFn('flyoutExploreOffers'),
  extractFn('flyoutDailySet'),
  extractFn('flyoutLevel'),
  extractFn('flyoutStamps'),
  extractFn('flyoutProtection'),
  extractFn('flyoutStreakBonus'),
  extractFn('flyoutStarBonus'),
  extractFn('flyoutMoreOffers'),
  extractFn('flyoutLevelTasks'),
  extractFn('flyoutExploreReport'),
  extractFn('flyoutCheckIn'),
  extractFn('catalogItemsFrom'),
  extractFn('flyoutMonthlyBonuses'), extractFn('flyoutStatsFrom'),
  'return { flyoutStatsFrom: flyoutStatsFrom, flyoutStarBonus: flyoutStarBonus };'
].join('\n');

test('2.60.0: the flyout Star bonus card gives the monthly progress', () => {
  const fns = new Function(flyoutCode)();
  const data = {
    isRewardsUser: true,
    userInfo: {
      balance: '10799',
      promotions: [
        { name: 'level_info', attributes: { points_per_pc_search: '5', todays_points: '205' } },
        { name: 'Restructure_Weekly_Bonus_Flyout_HVA', attributes: { offerid: 'Restructure_Weekly_Bonus_Flyout_HVA', cardtitle: "You're on track for Star bonus points", progress: '50', max: '3500', LevelMax: '3500', description: 'Earn up to <b>3500 bonus points</b> each month when you use Bing for genuine searches and follow our guidelines.', destination: 'https://rewards.bing.com/starbonusdistribution' } },
        { name: 'StarBonus_Empty', attributes: { max: '0', progress: '0' } },
        { name: 'WW_NewLevel3_search_PC', attributes: { type: 'search', progress: '155', max: '200' } }
      ]
    }
  };
  const out = fns.flyoutStatsFrom(data, '12/23/2026');
  assert.deepEqual(out.starBonus, { done: 50, max: 3500, text: 'Earn up to 3500 bonus points each month when you use Bing for genuine searches and follow our guidelines.' });
  assert.equal(fns.flyoutStarBonus([{ name: 'Restructure_Weekly_Bonus_Flyout_HVA', attributes: { max: '3500', progress: '4000' } }]), null, 'progress above max is not a live card');
  assert.equal(fns.flyoutStarBonus([{ name: 'Other_Promo', attributes: { max: '3500', progress: '50' } }]), null, 'only the Star bonus card');
  const chip = new Function('fmtPts', extractFn('streakExtras') + '\nreturn streakExtras;')((n) => String(n));
  const chips = chip({ starBonus: { done: 50, max: 3500, text: 'Earn up to 3500 bonus points' } });
  assert.equal(chips.length, 1);
  assert.equal(chips[0].key, 'star');
  assert.equal(chips[0].text, 'star 50/3500');
  assert.equal(chips[0].done, false);
  assert.equal(chips[0].title, 'Earn up to 3500 bonus points');
});

test('2.60.0: goalsForDisplay applies the flyout lock state, fills streak progress and adds the Star bonus', () => {
  const code = [
    'const fmtPts = (n) => String(n);',
    'const searchesLeft = (st) => (st && st.desktop != null && st.desktopMax != null ? Math.max(0, Math.round((Number(st.desktopMax) - Number(st.desktop)) / 5)) : null);',
    'const searchPointsLeft = (st) => (st && st.desktop != null && st.desktopMax != null ? Math.max(0, Number(st.desktopMax) - Number(st.desktop)) : null);',
    extractFn('goalsForDisplay'),
    extractFn('planActions'),
    'return { goalsForDisplay: goalsForDisplay, planActions: planActions };'
  ].join('\n');
  const fns = new Function(code)();
  const st = {
    goals: [
      { id: 'earn-bank-smarter-10', title: 'Bank smarter', points: 10, progress: null, status: 'pending', group: 'Explore on Bing' },
      { id: 'earn-freshen-up-your-routine-10', title: 'Freshen up your routine', points: 10, progress: null, status: 'pending', group: 'Explore on Bing' },
      { id: 'earn-edge-browsing-streak', title: 'Edge Browsing Streak', points: null, progress: null, status: 'pending', group: 'Streaks' },
      { id: 'earn-level-dset', title: 'Complete the Daily Set for 7 days in a row', points: null, progress: null, status: 'pending', group: 'Level up' }
    ],
    exploreCards: [
      { offerId: 'ENUS_bankaccounts_exploreonbing_activation_Evergreen', title: 'Bank smarter', unlocked: false, complete: false, points: 10 },
      { offerId: 'ENUS_beautyproducts_exploreonbing_activation_Evergreen', title: 'Freshen up your routine', unlocked: true, complete: false, points: 10 },
      { offerId: 'ENUS_cruises_exploreonbing_activation_Evergreen', title: 'Set sail', unlocked: true, complete: true, points: 10 }
    ],
    streaks: [
      { partner: 'edge', completedDays: 0, totalDays: 7, currentDay: 1, isCurrentDayCompleted: false, isEnabled: true, dailyPoints: [120] }
    ],
    starBonus: { done: 50, max: 3500, text: 'Earn up to 3500 bonus points' }
  };
  const list = fns.goalsForDisplay(st);
  const bank = list.find((g) => g.title === 'Bank smarter');
  assert.equal(bank.status, 'locked', 'the flyout says the page card unlocks tomorrow');
  assert.equal(list.filter((g) => g.title === 'Bank smarter').length, 1, 'no duplicate');
  assert.equal(list.find((g) => g.title === 'Freshen up your routine').status, 'pending');
  const sail = list.find((g) => g.title === 'Set sail');
  assert.equal(sail.status, 'done', 'a done flyout card is added as done');
  const edge = list.find((g) => g.title === 'Edge Browsing Streak');
  assert.deepEqual(edge.progress, { done: 0, max: 7 }, 'the page card gets the day count from the streak data');
  assert.equal(edge.points, 120, 'and the prize');
  const star = list.find((g) => g.id === 'star-bonus');
  assert.ok(star, 'the Star bonus goal is in the list');
  assert.deepEqual(star.progress, { done: 50, max: 3500 });
  assert.equal(star.points, 3500);
  assert.equal(star.group, 'Level up');
  assert.equal(star.status, 'pending');
  const lvlAt = list.findIndex((g) => g.title === 'Complete the Daily Set for 7 days in a row');
  assert.equal(list[lvlAt + 1].id, 'star-bonus', 'the Star bonus sits right after the Level up goals');
  const withPage = fns.goalsForDisplay({ goals: [{ id: 'earn-star-bonus', title: 'Star bonus', points: 3500, progress: { done: 50, max: 3500 }, status: 'pending', group: 'Level up' }], starBonus: { done: 50, max: 3500 } });
  assert.equal(withPage.filter((g) => g.title === 'Star bonus').length, 1, 'a page Star bonus goal wins');
  const plan = fns.planActions({ signedIn: true, points: 100, desktop: 155, desktopMax: 200, dailySetDone: 3, dailySetMax: 3, claimable: 0, exploreCards: st.exploreCards });
  assert.equal(plan.text, '45 pts left · 9 searches · 1 explore card', 'the open Explore cards are in the plan line');
});

// ---- fake DOM for the /earn goals ------------------------------------------
const matchOne = (el, sel) => {
  const s = sel.trim();
  if (!s) return false;
  let m = s.match(/^([a-z0-9]+)/i);
  if (m && el.tag !== m[1].toLowerCase()) return false;
  m = s.match(/#([a-z0-9_-]+)/i);
  if (m && el.id !== m[1]) return false;
  const classes = s.match(/\.[a-zA-Z0-9_-]+/g) || [];
  for (const c of classes) { if (!el.classes.includes(c.slice(1))) return false; }
  const attrs = s.match(/\[[^\]]+\]/g) || [];
  for (const a of attrs) {
    const inner = a.slice(1, -1);
    const am = inner.match(/^([a-z0-9_-]+)\s*(\*?=)\s*"([^"]*)"\s*(i?)$/i);
    if (!am) return false;
    const name = am[1];
    const op = am[2];
    let val = am[3];
    const ci = !!am[4];
    let got = name === 'class' ? el.className : (el.attrs[name] || '');
    if (ci) { got = got.toLowerCase(); val = val.toLowerCase(); }
    if (op === '*=' ? !got.includes(val) : got !== val) return false;
  }
  return true;
};
class El {
  constructor(tag, opts) {
    const o = opts || {};
    this.tag = tag.toLowerCase();
    this.id = o.id || '';
    this.className = o.cls || '';
    this.classes = this.className.split(/\s+/).filter(Boolean);
    this.attrs = o.attrs || {};
    this.ownText = o.text || '';
    this.children = [];
    this.parent = null;
  }
  add() {
    for (const k of arguments) { if (k) { k.parent = this; this.children.push(k); } }
    return this;
  }
  get textContent() { return this.ownText + this.children.map((c) => c.textContent).join(''); }
  get innerText() { return this.textContent; }
  getAttribute(k) { if (k === 'class') return this.className; if (k === 'id') return this.id; return this.attrs[k] != null ? this.attrs[k] : null; }
  closest(sel) { let n = this; while (n) { if (matchOne(n, sel)) return n; n = n.parent; } return null; }
  querySelectorAll(sel) {
    const parts = sel.split(',').map((x) => x.trim()).filter(Boolean);
    const out = [];
    const walk = (n) => { for (const c of n.children) { if (parts.some((p) => matchOne(c, p))) out.push(c); walk(c); } };
    walk(this);
    return out;
  }
  querySelector(sel) { return this.querySelectorAll(sel)[0] || null; }
}

test('2.60.0: readEarnGoals skips Keep earning promo cards without points', () => {
  const doc = new El('body');
  const more = new El('section', { id: 'moreactivities' }).add(
    new El('a', { cls: 'group/ctrl cursor-pointer' }).add(
      new El('p', { cls: 'line-clamp-3 text-globalBody2Strong', text: 'The $2,000,000 USD Total Prize Drop is on NOW. Get a free entry.' })
    ),
    new El('a', { cls: 'group/ctrl cursor-pointer' }).add(
      new El('p', { cls: 'line-clamp-3 text-globalBody2Strong', text: 'Score 10 bonus entries' })
    ),
    new El('a', { cls: 'group/ctrl cursor-pointer' }).add(
      new El('p', { cls: 'line-clamp-3 text-globalBody2Strong', text: 'The roots of hip hop' }),
      new El('p', { cls: 'line-clamp-3 text-fgCtrlNeutralSecondaryRest', text: 'Explore hip hop' }),
      new El('p', { cls: 'text-metadata', text: '+15' })
    ),
    new El('a', { cls: 'group/ctrl cursor-pointer' }).add(
      new El('p', { cls: 'line-clamp-3 text-globalBody2Strong', text: 'Know your celebrity news?' }),
      new El('p', { cls: 'text-metadata', text: '10' }),
      new El('div', { cls: 'line-clamp-2 text-metadata', text: 'Completed' })
    )
  );
  doc.add(more);
  const code = [
    'const EARN_SECTIONS = ' + source.match(/const EARN_SECTIONS = \[[\s\S]*?\];/)[0].replace('const EARN_SECTIONS = ', '') + ';',
    extractFn('earnCardHva'),
    extractFn('earnCardTitle'),
    extractFn('earnCardPoints'),
    extractFn('earnSectionProgress'),
    extractFn('readEarnGoals'),
    'return readEarnGoals;'
  ].join('\n');
  const readEarnGoals = new Function(code)();
  const goals = readEarnGoals(doc);
  assert.equal(goals.length, 2, 'the two promo cards are skipped');
  assert.deepEqual(goals.map((g) => g.title), ['The roots of hip hop', 'Know your celebrity news?']);
  assert.equal(goals[0].points, 15);
  assert.equal(goals[0].group, 'Keep earning');
  assert.equal(goals[1].status, 'done');
});

test('2.60.0: a quest step the server answers false is marked tried for the day', async () => {
  const hashOf = (c) => c.repeat(64);
  const flightHtml = (objs) => '<script>self.__next_f.push([1,' + JSON.stringify(JSON.stringify(objs)) + '])</script>';
  const parentId = 'WW_pcparent_Decw4_punchcard';
  const questHtml = flightHtml({
    a: { offerId: 'WW_pcchild_1', hash: hashOf('1'), isCompleted: false, isLocked: false }
  });
  const cards = [{
    offerId: parentId, title: 'Weekly card', points: 100, progress: 0, complete: false, locked: false,
    children: [{ offerId: 'WW_pcchild_1', title: 'Step 1', promotionType: 'urlreward', destination: '', attributes: {}, points: 1, complete: false, locked: false }]
  }];
  const run = async (answer) => {
    const store = {};
    const calls = { posts: 0 };
    const win = {
      document: {},
      location: { origin: 'https://rewards.bing.com' },
      fetch: async (url, opts) => {
        if (opts && opts.method === 'POST') {
          calls.posts += 1;
          if (answer === 'net') throw new Error('offline');
          return { ok: true, text: async () => answer };
        }
        return { ok: true, text: async () => questHtml };
      }
    };
    const code = [
      'let punchBusy = false;',
      'let reportActionStale = false;',
      'let reportActionAnswered = false;',
      'const stats = { punchCards: deps.cards };',
      'const PUNCH_TRIED_KEY = "ra_punch_tried_v1";',
      'const PUNCH_WAIT_KEY = "ra_punch_wait_v1";',
      'const PUNCH_WAIT_MS = 30 * 60000;',
      'const PUNCH_MAX_PARENTS = 2;',
      'const PUNCH_MAX_CHILDREN = 4;',
      'const GM_getValue = deps.get;',
      'const GM_setValue = deps.set;',
      'const onDashboardPage = () => true;',
      'const dailyDayKey = () => "2026-12-23";',
      'const discoverReportAction = async () => "act1";',
      'const flashStatus = () => {};',
      'const save = () => {};',
      'const render = () => {};',
      'const setTimeout = (fn) => fn();',
      extractFn('flightText'),
      extractFn('normalizeOfferDate'),
      extractFn('parseOffersRsc'),
      extractFn('actionStaleResponse'),
      extractFn('punchChildBlocked'),
      extractFn('stepTitle'),
    extractFn('pickPunchChildren'),
      extractFn('questRouterStateTree'),
      extractFn('readTriedIds'),
      extractFn('writeTriedIds'),
      extractFn('reportPunchChildAction'),
      extractFn('fetchQuestOffers'),
      extractFn('readPunchWait'),
      extractFn('writePunchWait'),
      extractFn('completePunchCardsRsc'),
      'return { completePunchCardsRsc: completePunchCardsRsc };'
    ].join('\n');
    const scope = new Function('deps', code)({ cards: cards, get: (k, d) => (k in store ? store[k] : d), set: (k, v) => { store[k] = v; } });
    const ok = await scope.completePunchCardsRsc(win);
    return { ok: ok, posts: calls.posts, tried: store.ra_punch_tried_v1 ? JSON.parse(store.ra_punch_tried_v1) : null };
  };
  const no = await run('1:false\n');
  assert.equal(no.ok, false);
  assert.equal(no.posts, 1);
  assert.deepEqual(no.tried.ids, ['WW_pcchild_1', 'parent:' + parentId], 'the server said no: the step and its card are tried for the day');
  const net = await run('net');
  assert.equal(net.ok, false);
  assert.equal(net.posts, 1);
  assert.equal(net.tried, null, 'a network error keeps the step for the next pass');
  const yes = await run('1:true\n');
  assert.equal(yes.ok, true);
  assert.deepEqual(yes.tried.ids, ['WW_pcchild_1', 'parent:' + parentId]);
});

test('2.60.0: version pins', () => {
  assert.match(source, /@version\s+2\.80\.0/);
  assert.match(source, /const VERSION = '2\.80\.0';/);
  assert.match(source, /function flyoutStarBonus\(promos\)/);
  assert.match(source, /if \(star\) out\.starBonus = star;/);
  assert.match(source, /'exploreCards', 'starBonus', 'streaks'/);
  assert.match(source, /signedIn: null, starBonus: null, moreOffers: null, levelTasks: null, monthlyBonuses: null, dapi: null, liveAt: 0/);
});
