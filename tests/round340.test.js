'use strict';

// 3.4.0 checks (no browser, no network):
// 1) the version, the what's new list and the new constants;
// 2) nextGiftCard picks the cheapest gift card, else the dollar reward, else the default;
// 3) pointsForecast gives the 14 days, the average and the next gift card date;
// 4) streakGuard says today is at 0 points and puts the daily set first;
// 5) streakDailyDue runs the daily set first when late with 0 points;
// 6) the panel has the forecast card and the streak guard button;
// 7) the hook payload carries the guard, the forecast and the goal;
// 8) the extension popup shows onboarding, the streak risk, the forecast and the goal;
// 9) the docs cover 3.4.0;
// 10) the Edge gate tool covers the forecast, the streak risk and the forecast card;
// 11) the popup gate tool checks the real popup with the real payload in Edge;
// 12) the render tool and the package cover 3.4.0.

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');
const source = fs.readFileSync(path.join(root, 'rewards-automator.user.js'), 'utf8').replace(/\r\n/g, '\n');
const ext = (f) => fs.readFileSync(path.join(root, 'extension', f), 'utf8');

const resetSrc = source.slice(source.indexOf('    const DAILY_RESET_TZ = '), source.indexOf('    function resetCountdownText(now) {'));
const constSrc = source.slice(source.indexOf('    const STREAK_RISK_MS = '), source.indexOf('\n', source.indexOf('    const STREAK_RISK_MS = ')) + 1);
const giftConsts = source.slice(source.indexOf('    const NEXT_GIFT_PTS = '), source.indexOf('\n', source.indexOf('    const NEXT_GIFT_TITLE = ')) + 1);
const histSrc = source.slice(source.indexOf('    function dayEarned(history, key) {'), source.indexOf('    // 2.93.0: the Simple weekly summary'));
const fmtSrc = source.slice(source.indexOf('    function fmtPts(n) {'), source.indexOf('    // 2.51.0: what the points are worth in dollars'));
const rateSrc = source.slice(source.indexOf('    function catalogDollarRate(items) {'), source.indexOf('    function worthText(points, rate) {'));
const guardSrc = source.slice(source.indexOf('    function streakInfo(st, now, doneToday) {'), source.indexOf('    // 2.52.0: one short label per Rewards streak partner.'));

const NOW = Date.UTC(2026, 11, 25, 20, 0, 0);

function forecastLib() {
  const deps = { todayKey: () => '2026-12-25' };
  const names = Object.keys(deps);
  const body = constSrc + '\n' + giftConsts + '\n' + resetSrc + '\n' + histSrc + '\n' + fmtSrc + '\n' + rateSrc + '\nreturn { nextGiftCard, pointsForecast, catalogDollarRate, historyDays, historySummary, fmtPts };';
  return new Function(...names, body)(...names.map((n) => deps[n]));
}

function guardLib(over) {
  const o = over || {};
  const deps = Object.assign({
    state: o.state || {},
    stats: o.stats || {},
    suspendedNow: o.suspendedNow || (() => null),
    dailyDoneToday: o.dailyDoneToday || (() => false),
    searchesLeft: o.searchesLeft || ((st) => (st && st.desktop != null && st.desktopMax != null ? Math.ceil(Math.max(0, Number(st.desktopMax) - Number(st.desktop)) / 5) : null))
  }, o.deps || {});
  const names = Object.keys(deps);
  const body = constSrc + '\n' + resetSrc + '\n' + guardSrc + '\nreturn { streakInfo, dailySetLeft, protectionNote, streakGuard, streakDailyDue, dailyDayKey, dailyDayResetAt, fmtResetIn };';
  return new Function(...names, body)(...names.map((n) => deps[n]));
}

const keyOf = (d) => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
function mkHist(today, n, fn) {
  const out = {};
  const base = new Date(today + 'T12:00:00');
  for (let b = n - 1; b >= 0; b -= 1) {
    const d = new Date(base.getTime());
    d.setDate(d.getDate() - b);
    const row = fn(b, d);
    if (row) out[keyOf(d)] = row;
  }
  return out;
}

test('3.4.0: the version, the what\'s new list and the new constants', () => {
  assert.match(source, /\/\/ @version\s+3\.49\.0/);
  assert.match(source, /const VERSION = '3\.49\.0';/);
  assert.match(source, /const WHATS_NEW = \[[^\]]*\{ v: '3\.49\.0', text: 'repo agent: header fix, cooldown, context rates, explore' \},\n\s*\{ v: '3\.48\.0', text: 'repo agent: observe, decide, act, learn' \},\n\s*\{ v: '3\.47\.0', text: 'goal milestones, copy sources, small fixes' \}\n\s*\];/);
  const whats = new Function(source.slice(source.indexOf('    const WHATS_NEW = ['), source.indexOf('];', source.indexOf('    const WHATS_NEW = [')) + 2) + '\nreturn WHATS_NEW;')();
  assert.deepEqual(whats.map((w) => w.v), ['3.49.0', '3.48.0', '3.47.0']);
  assert.equal(whats[0].text, 'repo agent: header fix, cooldown, context rates, explore');
  assert.match(source, /streakDailyAt: 0,/);
  assert.match(source, /const NEXT_GIFT_PTS = 6500;/);
  assert.match(source, /const NEXT_GIFT_TITLE = '\$5 gift card';/);
  assert.match(source, /const STREAK_RISK_MS = 6 \* 3600 \* 1000;/);
  assert.ok(constSrc.includes('const STREAK_RISK_MS = 6 * 3600 * 1000;'), 'the risk window constant is pinned');
  assert.ok(giftConsts.includes("const NEXT_GIFT_PTS = 6500;") && giftConsts.includes("const NEXT_GIFT_TITLE = '$5 gift card';"), 'the gift card defaults sit together');
});

test('3.4.0: nextGiftCard picks the cheapest gift card, else the dollar reward, else the default', () => {
  const lib = forecastLib();
  assert.deepEqual(lib.nextGiftCard([{ title: '$10 Xbox gift card', points: 12000 }, { title: '$5 gift card', points: 6500 }, { title: 'Roblox 1050 Robux', points: 16750 }]), { title: '$5 gift card', points: 6500 });
  assert.deepEqual(lib.nextGiftCard([{ title: 'Xbox gift card $5', points: 4895 }, { title: '$5 gift card', points: 6500 }]), { title: 'Xbox gift card $5', points: 4895 }, 'the cheapest gift card wins');
  assert.deepEqual(lib.nextGiftCard([{ title: 'Gift card', points: 0 }, { title: 'GIFT CARD 10', points: 5000 }]), { title: 'GIFT CARD 10', points: 5000 }, 'zero points are skipped');
  assert.deepEqual(lib.nextGiftCard([{ title: 'Contoso $10 card', points: 9000 }, { title: 'Roblox 1050 Robux', points: 16750 }]), { title: 'Contoso $10 card', points: 9000 }, 'no gift card: the cheapest dollar reward');
  assert.deepEqual(lib.nextGiftCard([{ title: 'Roblox 1050 Robux', points: 16750 }]), { title: '$5 gift card', points: 6500 }, 'no dollar reward: the default');
  assert.deepEqual(lib.nextGiftCard([]), { title: '$5 gift card', points: 6500 });
  assert.deepEqual(lib.nextGiftCard(null), { title: '$5 gift card', points: 6500 });
});

test('3.4.0: pointsForecast gives the 14 days, the average and the next gift card date', () => {
  const lib = forecastLib();
  const cat = [{ title: '$10 Xbox gift card', points: 12000 }, { title: '$5 gift card', points: 6500 }, { title: 'Roblox 1050 Robux', points: 16750 }];
  const flat = mkHist('2026-12-25', 14, () => ({ points: 3200, lifetime: 40000, today: 120 }));
  const f = lib.pointsForecast(flat, '2026-12-25', 3200, cat);
  assert.equal(f.days.length, 14);
  assert.equal(f.days[0].key, '2026-12-12');
  assert.equal(f.days[13].key, '2026-12-25');
  assert.equal(f.days[13].today, true);
  assert.equal(f.days[0].today, false);
  assert.equal(f.total, 1680);
  assert.equal(f.avg, 120);
  assert.equal(f.best.earned, 120);
  assert.equal(f.gift.title, '$5 gift card');
  assert.equal(f.gift.points, 6500);
  assert.equal(f.gift.missing, 3300);
  assert.equal(f.gift.days, 28);
  assert.equal(f.gift.reached, false);
  assert.equal(f.gift.date, '2027-01-22');
  assert.equal(f.gift.label, 'Jan 22, 2027');
  assert.equal(f.text, 'next gift card: $5 gift card (6,500 pts) → Jan 22, 2027 · 28 days at +120/day');

  const best = mkHist('2026-12-25', 14, (b) => ({ points: 3200, lifetime: 40000, today: b === 9 ? 180 : 120 }));
  const fb = lib.pointsForecast(best, '2026-12-25', 3200, cat);
  assert.equal(fb.total, 1740);
  assert.equal(fb.avg, 124);
  assert.deepEqual(fb.best, { key: '2026-12-16', label: '12/16', earned: 180 });
  assert.equal(fb.gift.days, 27);
  assert.equal(fb.gift.date, '2027-01-21');
  assert.equal(fb.gift.label, 'Jan 21, 2027');
  assert.equal(fb.text, 'next gift card: $5 gift card (6,500 pts) → Jan 21, 2027 · 27 days at +124/day');

  const ready = lib.pointsForecast(flat, '2026-12-25', 7000, cat);
  assert.equal(ready.gift.reached, true);
  assert.equal(ready.gift.missing, 0);
  assert.equal(ready.gift.days, 0);
  assert.equal(ready.text, 'next gift card: $5 gift card (6,500 pts) — ready now');

  const sameYear = lib.pointsForecast(mkHist('2026-12-01', 14, () => ({ points: 3200, lifetime: 40000, today: 120 })), '2026-12-01', 3200, cat);
  assert.equal(sameYear.gift.date, '2026-12-29');
  assert.equal(sameYear.gift.label, 'Dec 29');
  assert.equal(sameYear.text, 'next gift card: $5 gift card (6,500 pts) → Dec 29 · 28 days at +120/day');

  const fly = lib.pointsForecast(flat, '2026-12-25', 3200, [{ title: 'Xbox gift card $5', points: 4895 }, { title: '$5 gift card', points: 6500 }]);
  assert.equal(fly.gift.title, 'Xbox gift card $5');
  assert.equal(fly.gift.points, 4895);
  assert.equal(fly.gift.missing, 1695);
  assert.equal(fly.gift.days, 15);
  assert.equal(fly.text, 'next gift card: Xbox gift card $5 (4,895 pts) → Jan 9, 2027 · 15 days at +120/day');

  const zero = mkHist('2026-12-25', 14, () => ({ points: 3200, lifetime: 40000, today: 0 }));
  const fz = lib.pointsForecast(zero, '2026-12-25', 3200, cat);
  assert.equal(fz.avg, 0);
  assert.equal(fz.gift.days, null);
  assert.equal(fz.text, 'next gift card: $5 gift card (6,500 pts) — needs a daily pace');

  const noPts = lib.pointsForecast(flat, '2026-12-25', null, cat);
  assert.equal(noPts.gift.missing, null);
  assert.equal(noPts.gift.days, null);
  assert.equal(noPts.text, 'next gift card: $5 gift card (6,500 pts)');

  assert.equal(lib.pointsForecast({}, '2026-12-25', 3200, cat), null, 'no recorded day: no forecast');
  assert.equal(lib.pointsForecast(null, '2026-12-25', 3200, cat), null);
});

test('3.4.0: streakGuard says today is at 0 points and puts the daily set first', () => {
  const lib = guardLib();
  const late = lib.dailyDayResetAt(NOW) - 30 * 60000;
  const gSt = { streak: 111, today: 0, dailySetDone: 1, dailySetMax: 3, desktop: 40, desktopMax: 200, mobile: 0, mobileMax: 0, streakProtection: { on: false, days: 0 } };
  const info = lib.streakInfo(gSt, late, false);
  assert.equal(info.atRisk, true);
  assert.equal(info.text, 'streak 111 days · at risk');
  const g = lib.streakGuard(gSt, late, false, info);
  assert.equal(g.level, 'risk');
  assert.equal(g.title, 'streak at risk');
  assert.match(g.time, /^resets in 30m 0[01]s$/);
  assert.equal(g.sub, 'today 0 pts — do the daily set first');
  assert.equal(g.zero, true);
  assert.equal(g.cards, 'daily set: 2 cards left');
  assert.equal(g.prot, 'protection is off');
  assert.equal(g.protWarn, true);
  assert.equal(g.cardsLeft, 2);

  const gSome = lib.streakGuard(Object.assign({}, gSt, { today: 120 }), late, false, info);
  assert.equal(gSome.zero, false);
  assert.equal(gSome.sub, 'do 1 search or the daily set to keep it');

  const gProt = lib.streakGuard(Object.assign({}, gSt, { streakProtection: { on: true, days: 14 } }), late, false, info);
  assert.equal(gProt.prot, 'protection: 14 days left');
  assert.equal(gProt.protWarn, false);

  const dSt = Object.assign({}, gSt, { desktop: 200 });
  const dInfo = lib.streakInfo(dSt, late, true);
  assert.equal(dInfo.atRisk, false);
  const gd = lib.streakGuard(dSt, late, true, dInfo);
  assert.equal(gd.level, 'dset');
  assert.equal(gd.title, 'daily set not done');
  assert.equal(gd.sub, 'today 0 pts — finish the daily set first');
  assert.equal(gd.zero, true);
  assert.equal(gd.cards, '2 cards left');
  const gdSome = lib.streakGuard(Object.assign({}, dSt, { today: 120 }), late, true, dInfo);
  assert.equal(gdSome.sub, 'finish the daily set for the points');
  assert.equal(gdSome.zero, false);

  assert.equal(lib.streakGuard(gSt, NOW, false), null, 'not late: no guard');
  assert.equal(lib.streakGuard(Object.assign({}, gSt, { dailySetDone: 3 }), NOW, false), null, 'all done and not late: no guard');
});

test('3.4.0: streakDailyDue runs the daily set first when late with 0 points', () => {
  const state = { autoDaily: true, autoPaused: false, running: false, dailyOnly: false, workTab: false, paused: '', streakDailyAt: 0 };
  const stats = { streak: 111, today: 0, dailySetDone: 1, dailySetMax: 3, desktop: 40, desktopMax: 200, mobile: 0, mobileMax: 0, streakProtection: { on: false, days: 0 } };
  const lib = guardLib({ state, stats });
  const late = lib.dailyDayResetAt(NOW) - 30 * 60000;
  assert.equal(lib.streakDailyDue(late), true);
  stats.today = 120;
  assert.equal(lib.streakDailyDue(late), false, 'today has points');
  stats.today = 0;
  state.streakDailyAt = late - 60000;
  assert.equal(lib.streakDailyDue(late), false, 'inside the 10 minute cooldown');
  state.streakDailyAt = late - 11 * 60000;
  assert.equal(lib.streakDailyDue(late), true, 'cooldown over');
  state.streakDailyAt = 0;
  state.autoDaily = false;
  assert.equal(lib.streakDailyDue(late), false, 'auto off');
  state.autoDaily = true;
  state.autoPaused = true;
  assert.equal(lib.streakDailyDue(late), false, 'auto paused');
  state.autoPaused = false;
  state.running = true;
  assert.equal(lib.streakDailyDue(late), false, 'running');
  state.running = false;
  state.dailyOnly = true;
  assert.equal(lib.streakDailyDue(late), false, 'daily only');
  state.dailyOnly = false;
  state.workTab = true;
  assert.equal(lib.streakDailyDue(late), false, 'work tab');
  state.workTab = false;
  state.paused = 'captcha';
  assert.equal(lib.streakDailyDue(late), false, 'paused flag');
  state.paused = '';
  assert.equal(lib.streakDailyDue(NOW), false, 'not late in the day');
  stats.desktop = 200;
  assert.equal(lib.streakDailyDue(late), false, 'searches done');
  stats.desktop = 40;
  stats.dailySetDone = 3;
  assert.equal(lib.streakDailyDue(late), false, 'daily set done');
  stats.dailySetDone = 1;
  const lib2 = guardLib({ state, stats, dailyDoneToday: () => true });
  assert.equal(lib2.streakDailyDue(late), false, 'day done');
  const lib3 = guardLib({ state, stats, suspendedNow: () => ({ at: NOW }) });
  assert.equal(lib3.streakDailyDue(late), false, 'suspended');
  assert.equal(lib.streakDailyDue(late), true, 'back to due');
});

test('3.4.0: the panel has the forecast card and the streak guard button', () => {
  assert.match(source, /const fcAvg = el\('span', \{ class: 'fc-avg', text: '' \}\);/);
  assert.match(source, /const fcBars = el\('div', \{ class: 'fc-bars', role: 'img', 'aria-label': 'Points earned on the last 14 days' \}\);/);
  assert.match(source, /const fcLine = el\('div', \{ class: 'fc-line', text: '' \}\);/);
  assert.match(source, /const forecastCard = el\('section', \{ class: 'forecastcard', hidden: true, 'aria-label': 'Points history and forecast' \},\n\s*el\('div', \{ class: 'fc-head' \}, el\('span', \{ class: 'fc-ico', 'aria-hidden': 'true' \}, icon\('chart', 12\)\), el\('span', \{ class: 'fc-title', text: 'Points forecast' \}\), fcAvg\),\n\s*fcBars, fcLine, fcProj\);/);
  assert.match(source, /card\.insertBefore\(forecastCard, valueLine\);/);
  assert.match(source, /Object\.assign\(refs, \{ forecastCard: forecastCard, fcAvg: fcAvg, fcBars: fcBars, fcLine: fcLine, fcProj: fcProj \}\);/);
  assert.match(source, /function paintForecast\(\) \{/);
  assert.match(source, /const fc = signedOut \? null : pointsForecast\(readPtsHistory\(\), todayKey\(\), stats\.points, catalog\);/);
  assert.match(source, /const show = !!fc && uiMode === 'simple';/);
  assert.match(source, /refs\.forecastCard\.hidden = !show;/);
  assert.match(source, /refs\.fcAvg\.textContent = fc\.avg > 0 \? '\+' \+ fmtPts\(fc\.avg\) \+ ' pts\/day' : 'no pace yet';/);
  assert.match(source, /const bar = el\('span', \{ class: 'fc-bar' \+ \(d\.today \? ' now' : ''\) \+ \(d\.earned > 0 \? ' hit' : ''\), title: d\.label \+ ': ' \+ \(d\.recorded \? '\+' \+ fmtPts\(d\.earned\) \+ ' pts' : 'no data'\) \}\);/);
  assert.match(source, /fill\.style\.height = Math\.max\(8, Math\.round\(d\.earned \/ max \* 100\)\) \+ '%';/);
  assert.match(source, /refs\.fcLine\.appendChild\(el\('b', \{ class: 'fc-date', text: fc\.gift\.label \}\)\);/);
  assert.match(source, /refs\.fcLine\.appendChild\(el\('span', \{ class: 'fc-ready', text: ' — ready now' \}\)\);/);
  assert.match(source, /refs\.fcLine\.title = '14 days: \+' \+ fmtPts\(fc\.total\) \+ ' pts · avg \+' \+ fmtPts\(fc\.avg\) \+ '\/day' \+ \(fc\.best \? ' · best ' \+ fmtPts\(fc\.best\.earned\) \+ ' on ' \+ fc\.best\.label : ''\);/);
  assert.match(source, /paintHealth\(\);\n\s*paintForecast\(\);/);
  assert.match(source, /if \(fc\) refs\.history\.appendChild\(el\('div', \{ class: 'hforecast', text: fc\.text \}\)\);/);
  assert.match(source, /refs\.guardLine\.appendChild\(el\('button', \{ class: 'guard-cta', type: 'button', text: 'do daily set now', title: 'Run the Daily set first to keep the streak', on: \{ click: function \(ev\) \{ if \(ev && ev\.preventDefault\) ev\.preventDefault\(\); state\.streakDailyAt = Date\.now\(\); try \{ save\(\); \} catch \(e\) \{ \/\* optional \*\/ \} runDailyNow\(\); \} \} \}\)\);/);
  assert.match(source, /if \(typeof streakDailyDue === 'function' && streakDailyDue\(now\)\) \{ state\.streakDailyAt = now; save\(\); runDailyNow\(\); return; \}/);
  assert.match(source, /if \(typeof streakDailyDue === 'function' && streakDailyDue\(Date\.now\(\)\)\) \{ state\.streakDailyAt = Date\.now\(\); save\(\); runDailyNow\(\); \}\n\s*else if \(autoStartDue\(Date\.now\(\)\)\) startRun\(\);/);
  assert.match(source, /'\.forecastcard\{margin:8px 14px 0;padding:9px 10px 8px;border-radius:14px;border:1px solid color-mix\(in srgb,var\(--brass\) 26%,var\(--line\)\);background:linear-gradient\(160deg,color-mix\(in srgb,var\(--brass\) 7%,var\(--panel\)\) 0%,var\(--panel\) 62%\)\}',/);
  assert.match(source, /'\.forecastcard\[hidden\]\{display:none\}',/);
  assert.match(source, /'\.card\[data-ui="advanced"\] \.forecastcard\{display:none\}',/);
  assert.match(source, /'\.fc-bar\.hit i\{background:var\(--brass\)\}',/);
  assert.match(source, /'\.fc-bar\.now\{outline:1px solid color-mix\(in srgb,var\(--brass\) 60%,transparent\);outline-offset:1px\}',/);
  assert.match(source, /'\.card\[data-ui="simple"\] \.forecastcard\{margin-top:3px;padding:4px 10px 3px;border-radius:13px\}',/);
  assert.match(source, /'\.card\[data-ui="simple"\] \.fc-bars\{height:16px\}',/);
  assert.match(source, /'\.guard-cta\{margin-top:6px;font-size:10\.5px;font-weight:800;color:var\(--brass-ink\);background:var\(--brass\);border:1px solid var\(--brass\);border-radius:8px;padding:3px 9px;cursor:pointer\}',/);
  assert.match(source, /chart: 'M3 13h4v8H3v-8zm7-6h4v14h-4V7zm7-4h4v18h-4V3z'/);
  const css = source.slice(source.indexOf("'.agentcard{"));
  assert.equal(/#[0-9a-fA-F]{3,8}\b/.test(css.slice(0, css.indexOf("].join('\\n')"))), false, 'the forecast CSS has no hex colors');
});

test('3.4.0: the hook payload carries the guard, the forecast and the goal', () => {
  assert.match(source, /guard: \(typeof streakGuard === 'function' && stats\.signedIn !== false\) \? \(function \(\) \{/);
  assert.match(source, /return streakGuard\(stats, Date\.now\(\), doneToday\);/);
  assert.match(source, /forecast: \(typeof pointsForecast === 'function' && stats\.signedIn !== false\) \? pointsForecast\(readPtsHistory\(\), todayKey\(\), stats\.points, catalog\) : null,/);
  assert.match(source, /return \{ title: goalTitleLive\(g\), missing: m\.missing, need: m\.need, percent: m\.percent, reached: m\.reached, forecast: fc \? fc\.text : '', moneyText: money \};/);
  assert.match(source, /pointsForecast: pointsForecast,\n\s*pointsProjection: pointsProjection,\n\s*pointsBySource: pointsBySource,\n\s*nextGiftCard: nextGiftCard,\n\s*streakGuard: streakGuard,\n\s*streakAlert: streakAlert,\n\s*streakRestore: streakRestore,\n\s*noteStreak: noteStreak,\n\s*readStreakLog: readStreakLog,\n\s*dismissStreakRestore: dismissStreakRestore,\n\s*toggleQuickOnly: toggleQuickOnly,\n\s*streakDailyDue: streakDailyDue,\n\s*streakInfo: streakInfo,/);
});

test('3.4.0: the extension popup shows onboarding, the streak risk, the forecast and the goal', () => {
  const manifest = JSON.parse(ext('manifest.json'));
  assert.equal(manifest.version, '3.49.0');
  assert.match(ext('shim.js'), /globalThis\.__RA_EXT__ = '3\.49\.0';/);
  assert.match(ext('update.js'), /let version = '3\.49\.0';/);
  assert.match(ext('background.js'), /Rewards Automator 3\.49\.0 - Edge extension background/);
  const html = ext('popup.html');
  assert.match(html, /v3\.49\.0/);
  assert.match(html, /<section class="onboard" id="onboard" hidden aria-label="Get started">/);
  assert.match(html, /<span class="onboard-sub" id="onboardSub">1 click to go<\/span>/);
  assert.match(html, /<div class="onboard-step done" id="ob1"><span class="ob-num">1<\/span><span class="ob-text">Extension installed<\/span><span class="ob-mark">✓<\/span><\/div>/);
  assert.match(html, /<div class="onboard-step" id="ob2"><span class="ob-num">2<\/span><span class="ob-text" id="ob2Text">Open bing\.com<\/span><button class="ob-btn" id="obOpen" type="button">Open bing\.com<\/button><\/div>/);
  assert.match(html, /<div class="onboard-step" id="ob3"><span class="ob-num">3<\/span><span class="ob-text">Done — the panel shows on Bing and this popup shows the same numbers<\/span><span class="ob-mark">✓<\/span><\/div>/);
  assert.match(html, /<section class="risk" id="risk" hidden aria-label="Streak at risk">/);
  assert.match(html, /<b class="risk-title" id="riskTitle">streak at risk<\/b><span class="risk-time" id="riskTime"><\/span>/);
  assert.match(html, /<button class="risk-cta" id="riskCta" type="button">do daily set now<\/button>/);
  assert.match(html, /<section class="forecast" id="forecast" hidden aria-label="Points history and forecast">/);
  assert.match(html, /<div class="forecast-bars" id="forecastBars"><\/div>/);
  assert.match(html, /<section class="goal" id="goal" hidden aria-label="Goal">/);
  assert.match(html, /<span class="goal-fill" id="goalFill"><\/span>/);
  const js = ext('popup.js');
  assert.match(js, /let version = '3\.49\.0';/);
  assert.match(js, /ob\.hidden = suspended \|\| ready;/);
  assert.match(js, /\$\('onboardSub'\)\.textContent = ready \? 'ready' : \(blocked \? 'Edge blocks rewards\.bing\.com' : '1 click to go'\);/);
  assert.match(js, /\$\('ob2'\)\.className = 'onboard-step' \+ \(ready \? ' done' : ' now'\);/);
  assert.match(js, /\$\('ob2Text'\)\.textContent = blocked \? 'Edge blocks rewards\.bing\.com — open bing\.com instead' : 'Open bing\.com \(the Rewards dashboard runs there\)';/);
  assert.match(js, /\$\('ob3'\)\.className = 'onboard-step' \+ \(ready \? ' done' : ''\);/);
  assert.match(js, /const g = st && st\.guard \? st\.guard : null;/);
  assert.match(js, /\$\('riskTitle'\)\.textContent = g\.title;/);
  assert.match(js, /\$\('riskSub'\)\.textContent = g\.sub;/);
  assert.match(js, /\$\('riskNote'\)\.textContent = bits\.join\(' · '\);/);
  assert.match(js, /const fc = st && st\.forecast \? st\.forecast : null;/);
  assert.match(js, /\$\('forecastAvg'\)\.textContent = fc\.avg > 0 \? '\+' \+ fmt\(fc\.avg\) \+ ' pts\/day' : 'no pace yet';/);
  assert.match(js, /bar\.className = 'forecast-bar' \+ \(d\.today \? ' now' : ''\) \+ \(d\.earned > 0 \? ' hit' : ''\);/);
  assert.match(js, /\$\('forecastLine'\)\.textContent = fc\.text;/);
  assert.match(js, /const gl = st && st\.goal \? st\.goal : null;/);
  assert.match(js, /\$\('goalPct'\)\.textContent = gl\.reached \? 'ready' : Math\.round\(gl\.percent\) \+ '%';/);
  assert.match(js, /\$\('goalLine'\)\.textContent = gl\.reached \? 'goal reached · ' \+ fmt\(gl\.need\) \+ ' pts' : fmt\(gl\.missing\) \+ ' pts to go' \+ \(gl\.moneyText \? ' ' \+ gl\.moneyText : ''\) \+ ' · ' \+ fmt\(gl\.need\) \+ ' pts' \+ \(gl\.forecast \? ' · ' \+ gl\.forecast : ''\);/);
  assert.match(js, /\$\('obOpen'\)\.addEventListener\('click', function \(\) \{\n\s*if \(blocked && activeTab && typeof activeTab\.id === 'number'\) \{\n\s*chrome\.tabs\.update\(activeTab\.id, \{ url: 'https:\/\/www\.bing\.com\/' \}\);\n\s*\} else \{\n\s*chrome\.tabs\.create\(\{ url: 'https:\/\/www\.bing\.com\/' \}\);\n\s*\}\n\s*window\.close\(\);\n\}\);/);
  assert.match(js, /\$\('riskCta'\)\.addEventListener\('click', function \(\) \{ command\('daily'\); \}\);/);
  const css = ext('popup.css');
  assert.match(css, /\.onboard\[hidden\] \{ display: none; \}/);
  assert.match(css, /\.onboard-step\.now \{ border-color: rgba\(233, 176, 74, \.5\); color: var\(--ink\); \}/);
  assert.match(css, /\.onboard-step\.done \{ color: var\(--ok\); border-color: rgba\(103, 211, 145, \.35\); \}/);
  assert.match(css, /\.risk\[hidden\] \{ display: none; \}/);
  assert.match(css, /\.risk-title \{ font-size: 11px; font-weight: 800; letter-spacing: \.4px; text-transform: uppercase; color: var\(--bad\); \}/);
  assert.match(css, /\.forecast\[hidden\] \{ display: none; \}/);
  assert.match(css, /\.forecast-bar\.hit i \{ background: var\(--brass\); \}/);
  assert.match(css, /\.goal\[hidden\] \{ display: none; \}/);
  assert.match(css, /@media \(prefers-reduced-motion: reduce\) \{ \.forecast-bar i, \.goal-fill \{ transition: none; \} \}/);
});

test('3.4.0: the docs cover 3.4.0', () => {
  const readme = fs.readFileSync(path.join(root, 'README.md'), 'utf8') + '\n' + fs.readFileSync(path.join(root, 'docs', 'features.md'), 'utf8') + '\n' + fs.readFileSync(path.join(root, 'docs', 'changes.md'), 'utf8');
  const changelog = fs.readFileSync(path.join(root, 'CHANGELOG.md'), 'utf8') + '\n' + fs.readFileSync(path.join(root, 'docs', 'changelog-archive.md'), 'utf8');
  const safety = fs.readFileSync(path.join(root, 'docs/SAFETY.md'), 'utf8');
  const agentDoc = fs.readFileSync(path.join(root, 'docs/AGENT.md'), 'utf8');
  const doc = fs.readFileSync(path.join(root, 'docs/research/round-3.4.0.md'), 'utf8');
  assert.match(readme, /## What 3\.4\.0 changes/);
  assert.match(readme, /rewards-automator-extension-3\.49\.0\.zip/);
  assert.match(readme, /Points forecast, streak risk, 1-click setup/);
  assert.match(readme, /pointsForecast\(history, today, points, items\)/);
  assert.match(readme, /nextGiftCard\(items\)/);
  assert.match(readme, /today 0 pts — do the daily set first/);
  assert.match(readme, /streakDailyDue\(now\)/);
  assert.match(readme, /Get started/);
  assert.match(readme, /New in 3\.4\.0: points forecast, streak risk, 1-click setup · warm-up, health score, popup check · appeal helper, smarter agent, popup polish/);
  assert.match(readme, /tests\/round340\.test\.js/);
  assert.match(readme, /tools\/agent-gate\.mjs/);
  assert.match(readme, /tools\/popup-gate\.mjs/);
  assert.match(changelog, /^## 3\.4\.0 - 2026-12-25/m);
  assert.match(changelog, /pointsForecast\(history, today, points, items\)/);
  assert.match(changelog, /streakDailyDue\(now\)/);
  assert.match(changelog, /Get started/);
  assert.match(changelog, /tools\/popup-gate\.mjs/);
  assert.match(safety, /## Keep the streak/);
  assert.match(safety, /today 0 pts — do the daily set first/);
  assert.match(safety, /14 days a year/);
  assert.match(agentDoc, /## Points forecast and streak risk \(3\.4\.0\)/);
  assert.match(agentDoc, /nextGiftCard\(items\)/);
  assert.match(agentDoc, /pointsForecast\(history, today, points, items\)/);
  assert.match(agentDoc, /streakDailyDue\(now\)/);
  assert.match(agentDoc, /window\.__RA_EXT_HOOK__\.status\(\)/);
  assert.match(doc, /# Round 3\.4\.0 — points forecast, streak risk, 1-click setup/);
  assert.match(doc, /## 1\. Research/);
  assert.match(doc, /## 2\. Design/);
  assert.match(doc, /### Points forecast card/);
  assert.match(doc, /### Streak at risk/);
  assert.match(doc, /### One-click onboarding/);
  assert.match(doc, /Limiting your searches in Microsoft Rewards/);
  assert.match(doc, /Streak protection/);
  assert.match(doc, /window\.__RA_EXT_HOOK__\.status\(\)/);
  assert.match(doc, /tools\/popup-gate\.mjs/);
});

test('3.4.0: the Edge gate tool covers the forecast, the streak risk and the forecast card', () => {
  const tool = fs.readFileSync(path.join(root, 'tools/agent-gate.mjs'), 'utf8');
  assert.match(tool, /window\.__RA_EXT__ = '3\.49\.0';/);
  assert.match(tool, /add\('forecast',/);
  assert.match(tool, /add\('streakRisk',/);
  assert.match(tool, /add\('forecastCard',/);
  assert.match(tool, /A\.nextGiftCard\(fCat\)/);
  assert.match(tool, /A\.pointsForecast\(fHist, fToday, 3200, fCat\)/);
  assert.match(tool, /A\.streakDailyDue\(lateNow\)/);
  assert.match(tool, /ext\.version === '3\.49\.0'/);
  const gate = JSON.parse(fs.readFileSync(path.join(root, 'agent-gate.json'), 'utf8'));
  assert.equal(gate.ok, true);
  assert.equal(gate.edge, '159.0.4402.78');
  assert.equal(gate.version, '3.49.0');
  assert.deepEqual(gate.errors, []);
  const names = gate.checks.map((c) => c.name);
  for (const n of ['forecast', 'streakRisk', 'forecastCard']) assert.ok(names.includes(n), 'gate check ' + n);
  assert.ok(gate.checks.every((c) => c.ok === true), 'every gate check passes');
  assert.ok(gate.checks.length >= 48, 'at least 26 gate checks');
});

test('3.4.0: the popup gate tool checks the real popup with the real payload in Edge', () => {
  const tool = fs.readFileSync(path.join(root, 'tools/popup-gate.mjs'), 'utf8');
  assert.match(tool, /msedge\.exe/);
  assert.match(tool, /popup-gate\.json/);
  assert.match(tool, /extension', 'popup\.html'/);
  assert.match(tool, /window\.__RA_EXT_HOOK__\.status\(\)/);
  assert.match(tool, /window\.__RA_EXT__ = '3\.49\.0';/);
  for (const n of ['payloadForecast', 'payloadRisk', 'popupForecast', 'popupGoal', 'popupRisk', 'popupRiskCta', 'popupBadge', 'popupPause', 'popupOnboard', 'popupOnboardOpen']) {
    assert.match(tool, new RegExp("add\\('" + n + "',"), 'popup gate check ' + n);
  }
  const gate = JSON.parse(fs.readFileSync(path.join(root, 'popup-gate.json'), 'utf8'));
  assert.equal(gate.ok, true);
  assert.equal(gate.edge, '159.0.4402.78');
  assert.equal(gate.browser, '159.0.4402.78');
  assert.equal(gate.version, '3.49.0');
  assert.deepEqual(gate.errors, []);
  assert.deepEqual(gate.checks.map((c) => c.name), ['payload', 'payloadForecast', 'payloadRisk', 'payloadSuspended', 'popup', 'popupPlan', 'popupDone', 'popupTrend', 'popupCompact', 'popupSmall', 'popupTier', 'popupTierNext', 'popupQuiet', 'popupTarget', 'popupWeekend', 'popupSnooze', 'popupSnooze15', 'popupWeekTarget', 'popupWeekTargetLine', 'popupWarmup', 'popupHealth', 'popupForecast', 'popupGoal', 'popupWeek', 'popupWeekBars', 'popupWeekGoal', 'popupMoney', 'popupQuick', 'popupQuickClick', 'popupSourcesCopy', 'popupRestore', 'popupRestoreCopy', 'popupRestoreClose', 'popupSmallFixes', 'popupMonth', 'popupCopy', 'popupYear', 'popupCopyYear', 'popupAgent', 'popupRepoAgent', 'popupRisk', 'popupRiskCta', 'popupBadge', 'popupPause', 'popupOnboard', 'popupUpdateIdle', 'popupOnboardOpen', 'popupUpdate', 'popupUpdateCheck', 'popupUpdateReady', 'popupUpdateNow', 'popupSuspended', 'popupAppealCopy', 'popupBack']);
  assert.ok(gate.checks.every((c) => c.ok === true), 'every popup gate check passes');
});

test('3.4.0: the render tool and the package cover 3.4.0', () => {
  const render = fs.readFileSync(path.join(root, 'tools/render.mjs'), 'utf8');
  assert.match(render, /'New in 3\.49\.0: repo agent: header fix, cooldown, context rates, explore · repo agent: observe, decide, act, learn · goal milestones, copy sources, small fixes'/);
  assert.match(render, /result\.whatsNew\.stored === '3\.49\.0'/);
  assert.match(render, /panel-forecast-simple-1440x900\.png/);
  assert.match(render, /panel-forecast-advanced-1440x900\.png/);
  assert.match(render, /panel-forecast-low-1440x900\.png/);
  assert.match(render, /panel-simple-streak-zero-1440x900\.png/);
  assert.match(render, /result\.forecast = \{/);
  assert.match(render, /result\.forecastLow = \{/);
  assert.match(render, /result\.streakZero = \{/);
  assert.match(render, /result\.forecast\.simple\.avg === '\+124 pts\/day'/);
  assert.match(render, /result\.forecast\.simple\.line === 'next gift card: \$5 gift card \(6,500 pts\) — ready now'/);
  assert.match(render, /result\.forecast\.advanced\.shown === false && result\.forecast\.advanced\.hforecastShown === true/);
  assert.match(render, /result\.forecastLow\.avg === '\+124 pts\/day'/);
  assert.match(render, /result\.streakZero\.guardSub === 'today 0 pts — do the daily set first'/);
  assert.match(render, /result\.streakZero\.guardCta === 'do daily set now'/);
  assert.match(render, /result\.streakZero\.clicked === true/);
  const readme = fs.readFileSync(path.join(root, 'README.md'), 'utf8') + '\n' + fs.readFileSync(path.join(root, 'docs', 'features.md'), 'utf8') + '\n' + fs.readFileSync(path.join(root, 'docs', 'changes.md'), 'utf8');
  assert.match(readme, /rewards-automator-extension-3\.49\.0\.zip/);
  const zip = path.join(root, '_rel', 'rewards-automator-extension-3.49.0.zip');
  assert.ok(fs.existsSync(zip), '_rel has the 3.4.0 extension zip');
  const sums = fs.readFileSync(path.join(root, 'SHA256SUMS.txt'), 'utf8');
  assert.match(sums, /rewards-automator-extension-3\.49\.0\.zip/);
  assert.match(sums, /rewards-automator\.user\.js/);
});
