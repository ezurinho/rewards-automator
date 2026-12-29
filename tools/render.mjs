// Headless render check for the Rewards Automator panel, 1920/1440/390.
// 2.10.0 checks:
// - live account data (getuserinfo stub) feeds the stats, the goal box and its
//   bar: have / need / missing / percent / days at the real daily pace; Advanced
//   also shows today / month / year (tracked days) / lifetime;
// - the claim flow: a "Ready to claim" card in the page is clicked once, recorded
//   in ra_claims_v1 with the balance before and after, and the goal text moves;
// - picking a custom goal is stored in ra_goal_v1 and reaches the goal;
// - signed out: clear message and no invented numbers;
// - the floating ball shows the goal percent; update button hidden unless newer;
// - Start opens ONE background work tab through GM_openInTab({active:false}) and
//   the work tab on the rewards dashboard finds the Daily set cards.
// Writes PNGs to docs/renders and prints a JSON summary.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const source = fs.readFileSync(path.join(root, 'rewards-automator.user.js'), 'utf8');
const outDir = process.env.RENDER_OUT_DIR ? path.resolve(process.env.RENDER_OUT_DIR) : path.join(root, 'docs', 'renders');
fs.mkdirSync(outDir, { recursive: true });

const playwrightPath = process.env.PLAYWRIGHT_PATH || 'playwright';
const { chromium, firefox } = require(playwrightPath);
const chrome = process.env.CHROME_PATH || undefined;
const RENDER_BROWSER = String(process.env.RENDER_BROWSER || 'chrome').toLowerCase();

const NEWER = {
  tag_name: 'v9.9.9',
  html_url: 'https://github.com/ezurinho/rewards-automator/releases/tag/v9.9.9',
  body: '- Daily set cards run first, then the searches in one background tab.\n'
};
const SAME = { tag_name: 'v2.10.0', html_url: 'https://github.com/ezurinho/rewards-automator/releases/tag/v2.10.0', body: '- old' };
const GOAL = { kind: 'reward', id: 'gp1', title: '1 month Game Pass Ultimate', points: 15000 };
const CATALOG = [
  { offerId: 'gc5', title: '$5 gift card', price: 6500 },
  { offerId: 'xbox10', title: '$10 Xbox gift card', price: 12000 },
  { offerId: 'gp1', title: '1 month Game Pass Ultimate', price: 15000 }
];
const GOAL_TEXT = '5,654 pts to go · 9,346 of 15,000 pts · 62.3% · ~48 days at 120/day';

function rewardsHtml(withDaily, signedOut, claim) {
  // 2.32.0: the Daily set is the real 2026-12 dashboard shape (owner capture):
  // a #daily_set_card container with three anchors: the Bing search URLs
  // (form=ML2G76 explore card, form=ML2BF1 quiz with WQOskey, form=dsetqu poll).
  // The dashboard shows NO "Daily set x/y" text and the API only returns a
  // one-item summary counter ("0/1"): the panel must read the 3 cards instead.
  const daily = withDaily
    ? '<section class="dailySetSection_a1b2"><div class="dailySetHead_x"><h2>Daily set</h2><span>Resets in 13h</span></div>'
      + '<div id="daily_set_card">'
      + '<a href="https://www.bing.com/search?q=Whitsunday+Islands+Azure&form=ML2G76&OCID=ML2G76&PUBL=RewardsDO&CREA=ML2G76&filters=BTEPOKey%3A%22REWARDSQUIZ_DailySet_UrlOffer%22"><div class="dailySetCard_x"><p class="line-clamp-2">Whitsunday Islands Azure</p><p class="text-body2">Sail between pristine beaches</p><p>+10</p><svg aria-hidden="true"></svg></div></a>'
      + '<a href="https://www.bing.com/search?q=Bing+homepage+quiz&form=ML2BF1&filters=WQOskey%3A%22HPQuiz_20261220%22+WQId%3A%221%22"><div class="dailySetCard_x"><p class="line-clamp-2">A, B, or C?</p><p class="text-body2">Test your knowledge with today&#39;s Bing homepage quiz</p><p>+10</p><svg aria-hidden="true"></svg></div></a>'
      + '<a href="https://www.bing.com/search?q=Daily+poll&form=dsetqu"><div class="dailySetCard_x"><p class="line-clamp-2">Daily poll</p><p class="text-body2">Pick your preference and see how you compare</p><p>+10</p><svg aria-hidden="true"></svg></div></a>'
      + '</div></section>'
    : '';
  // 2.15.0: the 2026 claim card is a React Aria disclosure: the trigger carries
  // aria-expanded and the Claim button lives in the panel it opens. Clicking the
  // trigger must only open the panel; clicking a button inside it claims and
  // removes the Claim button. This is the shape that broke the old claimer.
  const claimCard = claim
    ? '<div id="claimcard" style="margin:24px 0">'
      + '<button id="claimtrigger" data-rac aria-expanded="false"><img alt="Ready to claim" width="16" height="16" src="data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///ywAAAAAAQABAAACAUwAOw=="><span class="text-body1Strong">Ready to claim</span><p class="text-title1 font-semibold">423</p></button>'
      + '<div id="claimpanel" hidden><p>Claim points</p><div id="claimctas"><div class="items-center justify-center bg-rewardsBgAlpha1 px-4 py-2 text-center font-semibold">Claim</div></div></div>'
      + '</div>'
    : '';
  const account = signedOut
    ? '<a href="https://login.live.com/oauth20_authorize.srf">Sign in</a>'
    : '<a href="https://rewards.bing.com/redeem"><p>Available points</p><p class="text-title1 font-semibold">9,346</p></a>\n'
      + '<button aria-expanded="false"><p>Today\'s points</p><p class="text-title1 font-semibold">120</p></button>\n'
      + '<div role="progressbar" aria-label="Bing search" aria-valuenow="10" aria-valuemax="200"></div>\n'
      + '<section id="offers"><div class="min-h-22"><p>Bing search bonus</p><p>110 pts</p></div></section>\n'
      // 2.22.0: goal cards on the page (read by parseGoalsFromText / readGoalsFromPage)
      + '<section id="goals"><div class="goal-card"><p>Bing Star</p><p>Earn 50 pts</p><p>1/3</p><p>Pending</p></div>'
      + '<div class="goal-card"><p>Monthly level-up</p><p>Level 2</p><p>Earn 100 pts</p><p>0/1</p><p>Pending</p></div>'
      + '<div class="goal-card"><p>Default search</p><p>+100 pts</p><p>Pending</p></div>'
      + '<div class="goal-card"><p>Explore on Bing</p><p>+15 pts</p><p>Pending</p></div></section>\n'
      + claimCard;
  return `<!doctype html><html><head><meta charset="utf-8"><title>rewards</title></head><body style="margin:0;background:#efe7d6;font-family:system-ui"><div style="padding:60px 40px;color:#6b5a2a">rewards dashboard (local stand-in)</div>
${account}
${daily}
<script>
document.addEventListener('click', function (e) {
  var trig = e.target && e.target.closest ? e.target.closest('#claimtrigger') : null;
  if (trig) {
    var open = trig.getAttribute('aria-expanded') === 'true';
    trig.setAttribute('aria-expanded', open ? 'false' : 'true');
    var panel0 = document.getElementById('claimpanel');
    if (panel0) panel0.hidden = open;
    return;
  }
  var t = e.target && e.target.closest ? e.target.closest('#claimctas .bg-rewardsBgAlpha1') : null;
  if (!t) return;
  e.preventDefault();
  var ra = window.__ra = window.__ra || {};
  ra.clicks = (ra.clicks || 0) + 1;
  ra.claimable = 0;
  ra.points = (Number(ra.points) || 0) + (Number(ra.claimPoints) || 0);
  var ctas = document.getElementById('claimctas');
  if (ctas) ctas.innerHTML = '';
  var avail = document.querySelector('a[href*="/redeem"] p.text-title1');
  if (avail) avail.textContent = String(ra.points);
}, true);
</script></body></html>`;
}

const searchHtml = '<!doctype html><html><head><title>search</title></head><body><div id="b_results"><ol id="b_results"><li class="b_algo"><h2>result</h2></li></ol></div></body></html>';
const earnHtml = "<!doctype html><html><head><title>Earn - Microsoft Rewards</title></head><body><main><h1>Earn rewards</h1><p>Today's points 60</p><p>Bing search 0/200 +60</p><p>Daily streak 108</p></main></body></html>";

// 2.57.0: the flyout JSON and the redeem page HTML for the Bing-page render.
const todaySlash = () => { const parts = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Los_Angeles', year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(new Date()); const g = (t) => (parts.find((x) => x.type === t) || {}).value || ''; return g('month') + '/' + g('day') + '/' + g('year'); };
// 2.63.0: the Pacific Bing day as YYYYMMDD, with an optional day offset.
const bingDayYmd = (add) => { const parts = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Los_Angeles', year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(new Date(Date.now() + (add || 0) * 86400000)); const g = (t) => (parts.find((x) => x.type === t) || {}).value || ''; return g('year') + g('month') + g('day'); };
// 2.64.0: the UTC date as YYYYMMDD (the app day for the Daily set cards).
const utcYmd = (add) => new Date(Date.now() + (add || 0) * 86400000).toISOString().slice(0, 10).replace(/-/g, '');
const FLYOUT = () => ({
  isRewardsUser: true,
  localizedStrings: {
    DailyCheckIn_Bing_Title: 'Search with Bing ({0}/{1})',
    DailyCheckIn_Dset_Title: 'Daily set ({0}/{1})',
    DailyCheckIn_Edge_Title: 'Browse with Edge ({0}/{1} min)',
    DailyCheckIn_Sapphire_Title: 'Bing app ({0}/{1})'
  },
  userInfo: {
    balance: '9346',
    promotions: [
      { name: 'level_info', attributes: { todays_points: '120', points_per_pc_search: '5', claimable_points_breakdown: '{"TotalClaimablePoints":10}', level: 'newLevel2', last_month_level_estimate: 'newLevel3', level_keys: 'newLevel1;newLevel2;newLevel3', level_values: 'Member;Silver;Gold', progress: '620', max: '500', current_year_progress: '50120', level_up_actions_progress: '6', level_tasks: 'Earn at least 500 points each month to reach Silver Member;Earn at least 750 points and complete 2 level-up activities to reach Gold Member;Earn at least 750 points and complete 2 level-up activities to keep Gold Member', program_restructure_monthly_level_bonus_max: '700', program_restructure_monthly_level_bonus_state: 'COMPLETE', pointclaim_progress_levelbonus: '700', program_restructure_monthly_dse_bonus_max: '350', program_restructure_monthly_dse_bonus_state: 'PENDING', pointclaim_progress_dsebonus: '0', program_restructure_good_user_bonus_max: '3500', program_restructure_good_user_bonus_progress: '50', program_restructure_good_user_bonus_state: 'COMPLETE' } },
      { name: 'level_benefits', attributes: { activeLevel: 'newLevel3', benefits: JSON.stringify([
        { key: 'SearchAndEarn', text: 'benefits_new_us_bing_search', supportedLevels: { newLevel1: '25', newLevel2: '50', newLevel3: '100' } },
        { key: 'MonthlyTierBonus', text: 'benefits_new_monthly_tier_bonus', supportedLevels: { newLevel1: '100', newLevel2: '300', newLevel3: '700' } },
        { key: 'DSEBonus', text: 'benefits_new_dse_bonus', supportedLevels: { newLevel1: '50', newLevel2: '150', newLevel3: '350' } },
        { key: 'GoodUserBonus', text: 'benefits_new_good_user_bonus', supportedLevels: { newLevel1: '500', newLevel2: '1500', newLevel3: '3500' } },
        { key: 'RedemptionDiscountCoupons', text: 'benefits_new_redemption_discount_coupons', supportedLevels: { newLevel2: '100', newLevel3: '200' } }
      ]) } },

      { attributes: { type: 'search', progress: '65', max: '200', SearchMultiplier: '2' } },
      { attributes: { daily_set_date: todaySlash(), complete: 'True', max: '10', title: 'This or that' } },
      { attributes: { daily_set_date: todaySlash(), complete: 'False', max: '10', title: 'Daily poll' } },
      { attributes: { daily_set_date: todaySlash(), complete: 'False', max: '30', title: 'Bing homepage quiz' } },
      { attributes: { type: 'daily_checkin', activityProgress: '10', activity_max: '12', point_max: '1000',
        partner_bing_completed: 'True', partner_bing_currentStep: '3', partner_bing_totalSteps: '7', partner_bing_points: '[3,3,3,3,3,3,100]', partner_bing_title: 'DailyCheckIn_Bing_Title', partner_bing_streakEnabled: 'True',
        partner_dset_completed: 'True', partner_dset_currentStep: '2', partner_dset_totalSteps: '7', partner_dset_points: '[30,30,30,30,30,30,100]', partner_dset_title: 'DailyCheckIn_Dset_Title', partner_dset_streakEnabled: 'True',
        partner_edge_completed: 'False', partner_edge_currentStep: '1', partner_edge_totalSteps: '7', partner_edge_points: '[5,10,20,30,40,80,120]', partner_edge_title: 'DailyCheckIn_Edge_Title', partner_edge_streakEnabled: 'True', partner_edge_toggleDescription: 'Deactivated',
        partner_sapphire_completed: 'False', partner_sapphire_currentStep: '0', partner_sapphire_totalSteps: '7', partner_sapphire_points: '[5,5,10,10,15,15,50]', partner_sapphire_title: 'DailyCheckIn_Sapphire_Title', partner_sapphire_streakEnabled: 'True' } },
      { attributes: { type: 'StreakProtection', streakProtectionStatus: 'False', remainingDays: '14', streakCount: '105', isTodayStreakComplete: 'False' } },
      { attributes: { type: 'streakbonus', activity_max: '7', activity_progress: '4', description: '3 days left for your 105 point bonus' } }
    ],
    catalogItems: [
      { name: '000418000051', price: 16750, attributes: { title: 'Roblox 1050 Robux', category: 'Shop' } },
      { name: '000418000023', price: 4895, attributes: { title: 'Xbox gift card $5', category: 'Shop', variableItemPointsToCurrencyConversionRatio: '1300' } },
      { name: '000418000024', price: 6500, attributes: { title: '$5 gift card', category: 'Shop' } }
    ]
  }
});
const siteGoalHtml = () => {
  const card = '"instrument":{"name":"RedeemGoalCard","data":{"isSignedIn":true,"children":"Your goal"}},"children":"Roblox 1050 Robux","value":9346,"maxValue":16750,"alt":"Roblox 1050 Robux"';
  const next = '"instrument":{"name":"OtherCard","value":1,"maxValue":2}';
  return '<!doctype html><html><body><script>self.__next_f.push([1,"{\\"href\\":\\"/redeem/sku/000418000051?section=shop\\",' + card.replace(/"/g, '\\"') + ',' + next.replace(/"/g, '\\"') + '}"])</script></body></html>';
};

const result = { openCalls: [], views: {}, updateStates: {}, daily: {}, workerClose: {}, errors: [], navs: [] };
const browser = RENDER_BROWSER === 'firefox'
  ? await firefox.launch({ headless: true })
  : await chromium.launch({ headless: true, executablePath: chrome, args: ['--disable-gpu'] });

async function pageFor(w, h, opts = {}) {
  const ctx = await browser.newContext(Object.assign({ viewport: { width: w, height: h } }, opts.ua ? { userAgent: opts.ua } : {}));
  if (opts.clipboard) { try { await ctx.grantPermissions(['clipboard-read', 'clipboard-write']); } catch (e) { /* Firefox has no clipboard grant */ } }
  const release = opts.release === 'same' ? SAME : NEWER;
  const releaseStatus = opts.release === 'error' ? 500 : 200;
  const signedOut = opts.signedOut === true;
  await ctx.route('https://api.github.com/**', (route) => route.fulfill({ status: releaseStatus, contentType: 'application/json', body: JSON.stringify(release) }));
  await ctx.route('https://rewards.bing.com/**', (route) => route.fulfill({ status: 200, contentType: 'text/html', body: opts.rewardsHtml || (opts.earn ? earnHtml : rewardsHtml(opts.daily !== false, signedOut, opts.claim === true)) }));
  await ctx.route('https://www.bing.com/**', (route) => route.fulfill({ status: 200, contentType: 'text/html', body: searchHtml }));
  const page = await ctx.newPage();
  page.on('pageerror', (e) => result.errors.push(String(e)));
  page.on('framenavigated', (f) => { if (f === page.mainFrame()) result.navs.push({ url: f.url(), at: Date.now() }); });
  page.on('crash', () => result.navs.push({ crash: true, at: Date.now() }));
  await page.goto(opts.url || (opts.work ? 'https://rewards.bing.com/?ra=work' : 'https://rewards.bing.com/'), { waitUntil: 'domcontentloaded' });
  await page.evaluate(({ seed, goal, signedOut: out, collapsed, autoDaily, noClaim, flyout, siteGoalHtml: siteHtml, noApi, dapi, extra, dashHtml, clockOffset }) => {
    // 2.87.0: shift Date.now so a scenario can sit close to the Bing day reset.
    if (clockOffset) { const realNow = Date.now.bind(Date); Date.now = () => realNow() + clockOffset; }
    const store = {};
    if (extra) for (const k of Object.keys(extra)) store[k] = extra[k];
    const dk = (back) => { const d = new Date(); d.setDate(d.getDate() - back); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
    store['ra_runs_v1'] = JSON.stringify({ [dk(0)]: { done: 5, planned: 5 }, [dk(1)]: { done: 4, planned: 5 }, [dk(2)]: { done: 5, planned: 5 }, [dk(4)]: { done: 2, planned: 5 } });
    // 2.15.0: six earlier point snapshots so the goal box draws its chart, and
    // a previous catalog where the $5 gift card cost 7,000: the new 6,500 price
    // must raise the price-drop alert.
    if (!out) {
      const pts = {};
      for (let b = 14; b >= 1; b -= 1) pts[dk(b)] = { points: 9346 - b * 120, lifetime: 50120 - b * 120, today: b === 9 ? 180 : 120 };
      store['ra_pts_v1'] = JSON.stringify(pts);
      store['ra_price_v1'] = JSON.stringify({ at: Date.now() - 86400000, drops: [], items: [
        { id: 'gc5', title: '$5 gift card', points: 7000 },
        { id: 'xbox10', title: '$10 Xbox gift card', points: 12000 },
        { id: 'gp1', title: '1 month Game Pass Ultimate', points: 15000 }
      ] });
    }
    if (goal) store['ra_goal_v1'] = JSON.stringify(goal);
    const seedObj = seed ? JSON.parse(seed) : {};
    if (seedObj.autoDaily === undefined) seedObj.autoDaily = autoDaily === true;
    // 2.48.0: the panel opens by itself on Rewards pages and stays a chip on
    // Bing pages. The chip test closes the panel with panelOpen: false.
    store['ra_state_v1'] = JSON.stringify(seedObj);
    if (collapsed) store['ra_state_v1'] = JSON.stringify(Object.assign({}, JSON.parse(store['ra_state_v1'] || '{}'), { panelOpen: false }));
    window.__ra = { openCalls: [], store: store, points: out ? 0 : 9346, claimPoints: out ? 0 : (noClaim ? 0 : 423), claimable: out ? 0 : (noClaim ? 0 : 423), clicks: 0, apiCalls: 0, flyout: flyout || null, siteGoalHtml: siteHtml || '', dapi: dapi || (out || noApi ? null : { default: true, me: { code: 0, response: { balance: 0, profile: { attributes: { country: 'us' } }, promotions: [] } } }), dashHtml: dashHtml || '' };
    window.GM_getValue = (k, d) => (k in store ? store[k] : d);
    window.GM_setValue = (k, v) => { store[k] = v; };
    window.GM_deleteValue = (k) => { delete store[k]; };
    window.GM_registerMenuCommand = (name, fn) => { window.__ra.menu = window.__ra.menu || {}; window.__ra.menu[name] = fn; };
    window.GM_notification = () => {};
    window.GM_xmlhttpRequest = (o) => {
      // 2.86.0: Rewards pages read the flyout from www.bing.com with GM_xmlhttpRequest.
      if (String(o.url).includes('panelflyout') && window.__ra.flyout) {
        return setTimeout(() => o.onload && o.onload({ status: 200, responseText: JSON.stringify(window.__ra.flyout) }), 20);
      }
      // 2.86.0: the flight XHR reads the dashboard HTML directly.
      if (/\/dashboard$/.test(String(o.url)) && window.__ra.dashHtml) {
        return setTimeout(() => o.onload && o.onload({ status: 200, responseText: window.__ra.dashHtml }), 20);
      }
      if (String(o.url).includes('getuserinfo')) {
        window.__ra.apiCalls += 1;
        if (out || noApi || window.__ra.flyout) return setTimeout(() => o.onload && o.onload({ status: 401, responseText: '{}' }), 20);
        return setTimeout(() => o.onload && o.onload({ status: 200, responseText: JSON.stringify({
          dashboard: {
            userStatus: {
              availablePoints: window.__ra.points,
              lifetimePoints: 50120 - 9346 + window.__ra.points,
              isRewardsUser: true,
              counters: { pcSearch: [{ pointProgress: 1, pointProgressMax: 20 }], mobileSearch: [], activityAndQuiz: [], dailyPoint: [], dailySet: [{ pointProgress: 0, pointProgressMax: 1 }] }
            },
            pointClaimBannerPromotion: { attributes: { claimable_points: String(window.__ra.claimable) } }
          },
          catalog: { availablePoints: window.__ra.points, catalogItems: [
            { offerId: 'gc5', title: '$5 gift card', price: 6500 },
            { offerId: 'xbox10', title: '$10 Xbox gift card', price: 12000 },
            { offerId: 'gp1', title: '1 month Game Pass Ultimate', price: 15000 }
          ] }
        }) }), 20);
      }
      if (String(o.url).includes('/redeem') && window.__ra.siteGoalHtml) {
        return setTimeout(() => o.onload && o.onload({ status: 200, responseText: window.__ra.siteGoalHtml }), 20);
      }
      if (window.__ra.dapi && String(o.url).includes('login.live.com/oauth20_authorize.srf')) {
        return setTimeout(() => o.onload && o.onload({ status: 200, finalUrl: 'https://login.live.com/oauth20_desktop.srf?code=CODE123', responseText: '' }), 10);
      }
      if (window.__ra.dapi && String(o.url).includes('login.live.com/oauth20_token.srf')) {
        return setTimeout(() => o.onload && o.onload({ status: 200, responseText: JSON.stringify({ access_token: 'access-1', refresh_token: 'refresh-1', expires_in: 86400 }) }), 10);
      }
      if (window.__ra.dapi && String(o.url).includes('prod.rewardsplatform.microsoft.com/dapi/me?')) {
        return setTimeout(() => o.onload && o.onload({ status: 200, responseText: JSON.stringify(window.__ra.dapi.me) }), 10);
      }
      if (window.__ra.dapi && String(o.url).includes('prod.rewardsplatform.microsoft.com/dapi/me/activities')) {
        window.__ra.dapi.posts = window.__ra.dapi.posts || [];
        try { window.__ra.dapi.posts.push(JSON.parse(o.data)); } catch (e) { /* bad body */ }
        return setTimeout(() => o.onload && o.onload({ status: 200, responseText: JSON.stringify({ code: 0, response: { balance: 10962, activity: { p: 5 }, isDuplicate: false } }) }), 10);
      }
      if (window.__ra.dapi && String(o.url).includes('www.bing.com/msrewards/api/v1/reportactivity')) {
        window.__ra.dapi.reports = window.__ra.dapi.reports || [];
        let rb = null;
        try { rb = JSON.parse(o.data); } catch (e) { rb = null; }
        if (rb) window.__ra.dapi.reports.push(rb);
        const earned = rb && rb.OfferId === 'WW_Rewards_locked_level2_Dec26w4_offer1' ? 15 : (rb && rb.OfferId === 'WW_Rewards_locked_level2_Dec26w4_offer2' ? 15 : (rb && rb.OfferId === 'ENstar_Rewards_DailyGlobalOffer_Evergreen_VerB_Locked_level2' ? 10 : 0));
        return setTimeout(() => o.onload && o.onload({ status: 200, responseText: JSON.stringify({ OfferComplete: false, EarnedCredits: earned, ActivityComplete: earned > 0, ErrorDetail: { ErrorCode: 0, Message: 'I_SUCCESS' } }) }), 10);
      }
      return fetch(o.url, { headers: o.headers }).then((r) => r.text().then((t) => o.onload && o.onload({ status: r.status, responseText: t }))).catch(() => o.onerror && o.onerror());
    };
    window.GM_openInTab = (url, o) => { const h = { url: url, opts: o || null, closed: false, close() { this.closed = true; } }; window.__ra.openCalls.push(h); return h; };
    window.open = (url, name, features) => { const h = { url: url, name: name, features: features || '', opts: null, closed: false, close() { this.closed = true; } }; window.__ra.openCalls.push(h); return h; };
    const realFetch = window.fetch.bind(window);
    window.fetch = (u, init) => {
      if (String(u).includes('api.github.com')) return realFetch(String(u), init);
      if (String(u).includes('panelflyout') && window.__ra.flyout) return Promise.resolve({ ok: true, json: () => Promise.resolve(window.__ra.flyout) });
      return Promise.reject(new Error('offline in render'));
    };
  }, { seed: opts.state || null, goal: opts.goal || null, signedOut, collapsed: opts.collapsed === true, autoDaily: opts.autoDaily === true, noClaim: opts.noClaim === true, flyout: opts.flyout === true ? FLYOUT() : (opts.flyout && typeof opts.flyout === 'object' ? opts.flyout : null), siteGoalHtml: opts.siteGoalHtml || '', noApi: opts.noApi === true, dapi: opts.dapi || null, extra: opts.extra || null, dashHtml: opts.dashHtml || '', clockOffset: Number(opts.clockOffset) || 0 });
  await page.evaluate(() => { window.__RA_GATE__ = true; });
  await page.addScriptTag({ content: source });
  await page.waitForTimeout(opts.wait || 1800);
  return { ctx, page };
}

async function metrics(page) {
  // 3.14.0: a page can navigate in the middle of a read (the explore flow
  // moves the page by itself). Wait for the new page and read again.
  for (let attempt = 0; ; attempt += 1) {
    try {
      return await page.evaluate(() => {
    const host = document.getElementById('ra-host');
    const sh = host && host.shadowRoot;
    if (!sh) return { noHost: true, href: location.href, ready: document.readyState, hasHost: !!host, hasShadow: !!(host && host.shadowRoot), nav: (performance.getEntriesByType('navigation')[0] || {}).type || '', bodyLen: document.body ? document.body.innerHTML.length : -1 };
    const card = sh && sh.querySelector('.card');
    const upd = sh && sh.querySelector('.upd');
    const changelog = sh && sh.querySelector('.changelog');
    const grid = sh && sh.querySelector('.grid');
    const goal = sh && sh.querySelector('.goal');
    const goalText = sh && sh.querySelector('.goal-text');
    const goalClaim = sh && sh.querySelector('.goal-claim');
    const ptsLine = sh && sh.querySelector('.ptsline');
    const stats = sh && sh.querySelector('.statsline');
    const ball = sh && sh.querySelector('.ball');
    const gball = sh && sh.querySelector('.gball');
    const ring = sh && sh.querySelector('.ring-fill');
    const goalMain = sh && sh.querySelector('.goal-main');
    const goalSub = sh && sh.querySelector('.goal-sub');
    const goalSep = sh && sh.querySelector('.gsep');
    const claim = sh && sh.querySelector('.goal-claim');
    const status = sh && sh.querySelector('.status');
    const labels = sh ? Array.from(sh.querySelectorAll('.section-label')) : [];
    const modeBtns = sh ? Array.from(sh.querySelectorAll('.mode')) : [];
    const r = card && card.getBoundingClientRect();
    const u = upd && upd.getBoundingClientRect();
    const g = goal && goal.getBoundingClientRect();
    const br = ball && ball.getBoundingClientRect();
    const vw = window.innerWidth;
    const hostStyle = host ? getComputedStyle(host) : null;
    const overflow = card ? card.scrollWidth - card.clientWidth : -1;
    // 2.61.0: a child of a hidden box still has its own display value, so
    // check the layout box: no client rects means it is not on screen.
    const shown = (node) => !!node && !node.hidden && node.getClientRects().length > 0;
    return {
      card: r && { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height) },
      cardScroll: card ? { h: card.clientHeight, sh: card.scrollHeight } : null,
      vw,
      inside: !!r && r.left >= 0 && r.right <= vw + 1,
      overflow,
      ui: card && card.getAttribute('data-ui'),
      uiBtn: sh && sh.querySelector('.uimode') && sh.querySelector('.uimode').textContent,
      gridShown: shown(grid),
      weekNoteShown: shown(sh.querySelector('.weeknote')),
      updText: upd && upd.textContent,
      updHidden: !upd || upd.hidden || getComputedStyle(upd).display === 'none' || !u || u.width === 0,
      changelogText: changelog && changelog.textContent,
      changelogShown: shown(changelog),
      dailyText: sh.querySelector('.dailyline') && sh.querySelector('.dailyline').textContent,
      dailyTitle: sh.querySelector('.dailyline') && sh.querySelector('.dailyline').title,
      statsText: stats && stats.textContent,
      liveText: sh.querySelector('.livedata') && sh.querySelector('.livedata').textContent,
      liveMore: sh.querySelector('.breakdown') && sh.querySelector('.breakdown').textContent,
      title: sh.querySelector('.title') && sh.querySelector('.title').textContent,
      plan: sh.querySelector('.plan-line') && sh.querySelector('.plan-line').textContent,
      dailyItems: Array.from(sh.querySelectorAll('.daily-items .di')).map((n) => n.textContent),
      dailyItemTitles: Array.from(sh.querySelectorAll('.daily-items .di')).map((n) => n.title),
      goals: Array.from(sh.querySelectorAll('.goals-list .gitem')).map((n) => n.textContent),
      goalGroups: Array.from(sh.querySelectorAll('.goals-list .ggroup')).map((n) => n.textContent),
      todayPts: sh.querySelector('.todaypts') && sh.querySelector('.todaypts').textContent,
      weekNote: sh.querySelector('.weeknote') && sh.querySelector('.weeknote').textContent,
      weekTitles: sh ? Array.from(sh.querySelectorAll('.weekstrip .wk')).map((n) => n.title) : [],
      gopen: sh ? Array.from(sh.querySelectorAll('.goals-list .gopen')).map((n) => ({ href: n.getAttribute('href'), text: n.textContent })) : [],
      goalShown: shown(goal),
      goalInside: !!g && g.left >= 0 && g.right <= vw + 1,
      goalName: sh.querySelector('.goal-name-text') && sh.querySelector('.goal-name-text').textContent,
      goalBtnText: sh.querySelector('.goal-edit') && sh.querySelector('.goal-edit').textContent,
      goalText: goalText && goalText.textContent,
      goalFill: sh.querySelector('.goal-fill') && sh.querySelector('.goal-fill').style.width,
      goalRailShown: shown(sh.querySelector('.goal-rail')),
      goalClaim: goalClaim && goalClaim.textContent,
      goalClaimHidden: !goalClaim || goalClaim.hidden || getComputedStyle(goalClaim).display === 'none',
      goalDrop: sh.querySelector('.goal-drop') && sh.querySelector('.goal-drop').textContent,
      goalDropShown: shown(sh.querySelector('.goal-drop')),
      chartShown: shown(sh.querySelector('.goal-chart')) && !!sh.querySelector('.goal-chart svg polyline') && (sh.querySelector('.goal-chart polyline').getAttribute('points') || '').split(' ').length >= 3,
      ptsLine: ptsLine && ptsLine.textContent,
      ptsLineShown: shown(ptsLine),
      statsHidden: !stats || stats.hidden || getComputedStyle(stats).display === 'none',
      cardShown: shown(card),
      ballShown: shown(ball),
      ballInside: !!br && br.left >= 0 && br.right <= vw + 1 && br.top >= 0 && br.bottom <= window.innerHeight + 1,
      ballExpanded: ball && ball.getAttribute('aria-expanded'),
      hostDisplay: host ? host.style.display : '',
      hostZ: hostStyle ? hostStyle.zIndex : '',
      hostPos: hostStyle ? hostStyle.position : '',
      hostPE: hostStyle ? hostStyle.pointerEvents : '',
      gball: gball && gball.textContent,
      ballBadge: sh.querySelector('.ball .badge') && sh.querySelector('.ball .badge').textContent,
      gballHidden: !gball || gball.hidden || getComputedStyle(gball).display === 'none',
      ringShown: !!ring && shown(ring),
      ringOffset: ring && String(ring.style.strokeDashoffset).replace(/px$/, ''),
      pctShown: shown(sh.querySelector('.meter-pct')),
      pillShown: shown(sh.querySelector('.autopill')),
      subtitleShown: shown(sh.querySelector('.subtitle')),
      railShown: shown(sh.querySelector('.rail')),
      todayShown: shown(sh.querySelector('.today')),
      planShown: shown(sh.querySelector('.plan-line')),
      goalSubShown: shown(sh.querySelector('.goal-sub')),
      goalEditShown: shown(sh.querySelector('.goal-edit')),
      goalLabelShown: shown(sh.querySelector('.goal-label')),
      goalClaimShown: shown(sh.querySelector('.goal-claim')),
      weekShown: shown(sh.querySelector('.weekstrip')),
      dailyLineShown: shown(sh.querySelector('.dailyline')),
      debugShown: shown(sh.querySelector('.debugline')),
      autoDayShown: shown(sh.querySelector('.autoday')),
      statsShown: shown(sh.querySelector('.statsline')),
      modesShown: shown(sh.querySelector('.modes')),
      phasesShown: shown(sh.querySelector('.phases')),
      rgbShown: shown(sh.querySelector('.rgbbtn')),
      goalsShown: shown(sh.querySelector('.goals-list')),
      goalsBtnText: sh.querySelector('.goalsbtn') && sh.querySelector('.goalsbtn').textContent,
      goalsBtnPressed: sh.querySelector('.goalsbtn') && sh.querySelector('.goalsbtn').getAttribute('aria-pressed'),
      goalsBtnShown: shown(sh.querySelector('.goalsbtn')),
      doneBtnText: sh.querySelector('.donebtn') && sh.querySelector('.donebtn').textContent,
      doneBtnPressed: sh.querySelector('.donebtn') && sh.querySelector('.donebtn').getAttribute('aria-pressed'),
      doneBtnShown: shown(sh.querySelector('.donebtn')),
      cardClass: card && card.className,
      lastRunShown: shown(sh.querySelector('.lastrun')),
      todayMetaShown: shown(sh.querySelector('.today-meta')),
      goalWorthShown: shown(sh.querySelector('.goal-worth')),
      goalWorth: sh.querySelector('.goal-worth') && sh.querySelector('.goal-worth').textContent,
      goalForecastShown: shown(sh.querySelector('.goal-forecast')),
      goalForecast: sh.querySelector('.goal-forecast') && sh.querySelector('.goal-forecast').textContent,
      goalForecastDate: sh.querySelector('.goal-forecast .gf-date') && sh.querySelector('.goal-forecast .gf-date').textContent,
      goalForecastDays: sh.querySelector('.goal-forecast .gf-days') && sh.querySelector('.goal-forecast .gf-days').textContent,
      goalForecastTitle: sh.querySelector('.goal-forecast') && sh.querySelector('.goal-forecast').title,
      ballTitle: sh.querySelector('.ball') && sh.querySelector('.ball').title,
      streakRowShown: shown(sh.querySelector('.streakrow')),
      streakChips: Array.from(sh.querySelectorAll('.streakrow .st')).map((n) => n.textContent),
      streakChipTitles: Array.from(sh.querySelectorAll('.streakrow .st')).map((n) => n.getAttribute('title') || ''),
      goalTitles: Array.from(sh.querySelectorAll('.goals-list .gitem')).map((n) => n.getAttribute('title') || ''),
      gtTitles: Array.from(sh.querySelectorAll('.goals-list .gitem .gt')).map((n) => n.getAttribute('title') || ''),
      goalNameTitle: sh.querySelector('.goal-name-text') && sh.querySelector('.goal-name-text').getAttribute('title'),
      goalPctShown: shown(sh.querySelector('.goal-pct')),
      goalPct: sh.querySelector('.goal-pct') && sh.querySelector('.goal-pct').textContent,
      goalPickShown: shown(sh.querySelector('.goal-pick')),
      goalPickText: sh.querySelector('.goal-pick') && sh.querySelector('.goal-pick').textContent,
      goalReadyShown: shown(sh.querySelector('.goal-ready')),
      goalReady: sh.querySelector('.goal-ready') && sh.querySelector('.goal-ready').textContent,
      goalReadyKind: sh.querySelector('.goal-ready') && sh.querySelector('.goal-ready').getAttribute('data-ready'),
      goalCouponShown: shown(sh.querySelector('.goal-coupon')),
      goalCoupon: sh.querySelector('.goal-coupon') && sh.querySelector('.goal-coupon').textContent,
      goalRedeemShown: shown(sh.querySelector('.goal-redeem')),
      goalRedeemHref: sh.querySelector('.goal-redeem') && sh.querySelector('.goal-redeem').getAttribute('href'),
      goalRedeemCouponShown: shown(sh.querySelector('.goal-redeem-coupon')),
      goalRedeemCouponHref: sh.querySelector('.goal-redeem-coupon') && sh.querySelector('.goal-redeem-coupon').getAttribute('href'),
      goalFormShown: shown(sh.querySelector('.goal-form')),
      goalSelectOptions: sh.querySelectorAll('.goal-select option').length,
      riskLineShown: shown(sh.querySelector('.riskline')),
      riskLineText: sh.querySelector('.riskline') && sh.querySelector('.riskline').textContent,
      simpleStatShown: shown(sh.querySelector('.simplestat')),
      simpleStat: sh.querySelector('.simplestat') && sh.querySelector('.simplestat').textContent,
      leftStatShown: shown(sh.querySelector('.leftstat')),
      leftStat: sh.querySelector('.leftstat') && sh.querySelector('.leftstat').textContent,
      leftStatTitle: sh.querySelector('.leftstat') && sh.querySelector('.leftstat').title,
      weekLineShown: shown(sh.querySelector('.weekline')),
      weekLine: sh.querySelector('.weekline') && sh.querySelector('.weekline').textContent,
      weekLineTitle: sh.querySelector('.weekline') && sh.querySelector('.weekline').title,
      weekSumPts: sh.querySelector('.weekline') && sh.querySelector('.weekline').firstChild ? sh.querySelector('.weekline').firstChild.textContent : '',
      weekSumBest: sh.querySelector('.weekline .ws-best') && sh.querySelector('.weekline .ws-best').textContent,
      weekSumStreak: sh.querySelector('.weekline .ws-streak') && sh.querySelector('.weekline .ws-streak').textContent,
      weekSumRisk: sh.querySelector('.weekline .ws-streak') && sh.querySelector('.weekline .ws-streak').getAttribute('data-risk'),
      csvSimpleShown: shown(sh.querySelector('.weekrecap .csvexport')),
      csvSimpleText: sh.querySelector('.weekrecap .csvexport') && sh.querySelector('.weekrecap .csvexport').textContent,
      csvAdvShown: shown(sh.querySelector('.history .csvexport')),
      csvAdvText: sh.querySelector('.history .csvexport') && sh.querySelector('.history .csvexport').textContent,
      guardShown: shown(sh.querySelector('.guardline')),
      guardLevel: sh.querySelector('.guardline') && sh.querySelector('.guardline').getAttribute('data-level'),
      guardTitle: sh.querySelector('.guardline .guard-title') && sh.querySelector('.guardline .guard-title').textContent,
      guardTime: sh.querySelector('.guardline .guard-time') && sh.querySelector('.guardline .guard-time').textContent,
      guardSub: sh.querySelector('.guardline .guard-sub') && sh.querySelector('.guardline .guard-sub').textContent,
      guardCards: sh.querySelector('.guardline .guard-cards') && sh.querySelector('.guardline .guard-cards').textContent,
      guardProt: sh.querySelector('.guardline .guard-prot') && sh.querySelector('.guardline .guard-prot').textContent,
      guardProtWarn: !!(sh.querySelector('.guardline .guard-prot') && sh.querySelector('.guardline .guard-prot').classList.contains('warn')),
      guardText: sh.querySelector('.guardline') && sh.querySelector('.guardline').textContent,
      guardCta: sh.querySelector('.guardline .guard-cta') && sh.querySelector('.guardline .guard-cta').textContent,
      guardCtaShown: shown(sh.querySelector('.guardline .guard-cta')),
      sparkShown: shown(sh.querySelector('.history .hspark')),
      sparkLine: sh.querySelector('.history .hspark .hline') && sh.querySelector('.history .hspark .hline').getAttribute('d'),
      sparkArea: sh.querySelector('.history .hspark .harea') && sh.querySelector('.history .hspark .harea').getAttribute('d'),
      sparkBase: sh.querySelector('.history .hspark .hbase') && sh.querySelector('.history .hspark .hbase').getAttribute('y1'),
      sparkDots: sh.querySelectorAll('.history .hdot').length,
      sparkDotsToday: sh.querySelectorAll('.history .hdot.today').length,
      sparkDotsBest: sh.querySelectorAll('.history .hdot.best').length,
      haxis: sh.querySelector('.history .haxis') && sh.querySelector('.history .haxis').textContent,
      hbarHeights: Array.from(sh.querySelectorAll('.history .hbar i')).map((n) => n.style.height),
      valueLineShown: shown(sh.querySelector('.valueline')),
      valueLine: sh.querySelector('.valueline') && sh.querySelector('.valueline').textContent,
      valueLineTitle: sh.querySelector('.valueline') && sh.querySelector('.valueline').title,
      todayPlanShown: shown(sh.querySelector('.todayplan')),
      todayPlanSum: sh.querySelector('.todayplan .tp-sum') && sh.querySelector('.todayplan .tp-sum').textContent,
      todayPlanDone: sh.querySelector('.todayplan .tp-sum') && sh.querySelector('.todayplan .tp-sum').getAttribute('data-done'),
      todayPlanItems: Array.from(sh.querySelectorAll('.todayplan .tp-item')).map((n) => n.textContent),
      todayPlanPts: Array.from(sh.querySelectorAll('.todayplan .tp-item')).map((n) => n.getAttribute('data-pts') || ''),
      todayPlanBadges: Array.from(sh.querySelectorAll('.todayplan .tp-pts')).map((n) => n.textContent),
      todayPlanTitles: Array.from(sh.querySelectorAll('.todayplan .tp-item')).map((n) => n.title),
      todayPlanAllDone: sh.querySelector('.todayplan .tp-done') && sh.querySelector('.todayplan .tp-done').textContent,
      todayPlanGoalShown: shown(sh.querySelector('.todayplan .tp-goal')),
      todayPlanGoalKind: sh.querySelector('.todayplan .tp-goal') && sh.querySelector('.todayplan .tp-goal').getAttribute('data-kind'),
      todayPlanGoalText: sh.querySelector('.todayplan .tp-goal-text') && sh.querySelector('.todayplan .tp-goal-text').textContent,
      todayPlanGoalSub: sh.querySelector('.todayplan .tp-goal-sub') && sh.querySelector('.todayplan .tp-goal-sub').textContent,
      earnMoreShown: shown(sh.querySelector('.earnmore')),
      earnMoreSum: sh.querySelector('.earnmore .em-sum') && sh.querySelector('.earnmore .em-sum').textContent,
      earnMoreRows: Array.from(sh.querySelectorAll('.earnmore .em-row')).map((n) => n.textContent),
      earnMoreLabels: Array.from(sh.querySelectorAll('.earnmore .em-label')).map((n) => n.textContent),
      earnMoreTexts: Array.from(sh.querySelectorAll('.earnmore .em-text')).map((n) => n.textContent),
      earnMorePts: Array.from(sh.querySelectorAll('.earnmore .em-pts')).map((n) => n.textContent),
      earnMoreDone: Array.from(sh.querySelectorAll('.earnmore .em-row')).map((n) => n.getAttribute('data-done')),
      earnMoreOverflow: sh.querySelector('.earnmore') ? sh.querySelector('.earnmore').scrollWidth - sh.querySelector('.earnmore').clientWidth : null,
      reportShown: shown(sh.querySelector('.reportcard')),
      reportBadge: sh.querySelector('.reportcard .rc-badge') && sh.querySelector('.reportcard .rc-badge').textContent,
      reportPtsShown: shown(sh.querySelector('.reportcard .rc-val.pts')),
      reportPts: sh.querySelector('.reportcard .rc-val.pts') && sh.querySelector('.reportcard .rc-val.pts').textContent,
      reportDone: sh.querySelector('.reportcard .rc-val.done') && sh.querySelector('.reportcard .rc-val.done').textContent,
      reportSaved: sh.querySelector('.reportcard .rc-val.saved') && sh.querySelector('.reportcard .rc-val.saved').textContent,
      reportItems: Array.from(sh.querySelectorAll('.reportcard .rc-item')).map((n) => n.textContent),
      reportItemPts: Array.from(sh.querySelectorAll('.reportcard .rc-item')).map((n) => n.getAttribute('data-pts') || ''),
      reportItemTitles: Array.from(sh.querySelectorAll('.reportcard .rc-item')).map((n) => n.title),
      reportTitle: sh.querySelector('.reportcard') && sh.querySelector('.reportcard').title,
      reportCopyShown: shown(sh.querySelector('.reportcard .rc-copy')),
      reportCopyText: sh.querySelector('.reportcard .rc-copy') && sh.querySelector('.reportcard .rc-copy').textContent,
      reportCopyCopied: sh.querySelector('.reportcard .rc-copy') && sh.querySelector('.reportcard .rc-copy').getAttribute('data-copied'),
      reportCopySay: sh.querySelector('.reportcard .rc-say') && sh.querySelector('.reportcard .rc-say').textContent,
      weekShown: shown(sh.querySelector('.weekcard')),
      weekPtsShown: shown(sh.querySelector('.weekcard .rc-stat:nth-child(1)')),
      weekPts: sh.querySelector('.weekcard .rc-val.pts') && sh.querySelector('.weekcard .rc-val.pts').textContent,
      weekDoneShown: shown(sh.querySelector('.weekcard .rc-stat:nth-child(2)')),
      weekDone: sh.querySelector('.weekcard .rc-val.done') && sh.querySelector('.weekcard .rc-val.done').textContent,
      weekSavedShown: shown(sh.querySelector('.weekcard .rc-stat:nth-child(3)')),
      weekSaved: sh.querySelector('.weekcard .rc-val.saved') && sh.querySelector('.weekcard .rc-val.saved').textContent,
      weekTitle: sh.querySelector('.weekcard') && sh.querySelector('.weekcard').title,
      weekRecapShown: shown(sh.querySelector('.weekrecap')),
      weekRecapRange: sh.querySelector('.weekrecap .wr-range') && sh.querySelector('.weekrecap .wr-range').textContent,
      weekRecapDelta: sh.querySelector('.weekrecap .wr-delta') && sh.querySelector('.weekrecap .wr-delta').textContent,
      weekRecapDeltaKind: sh.querySelector('.weekrecap .wr-delta') && sh.querySelector('.weekrecap .wr-delta').getAttribute('data-kind'),
      weekRecapThis: sh.querySelector('.weekrecap .wr-val.pts') && sh.querySelector('.weekrecap .wr-val.pts').textContent,
      weekRecapPrev: sh.querySelector('.weekrecap .wr-val.prev') && sh.querySelector('.weekrecap .wr-val.prev').textContent,
      weekRecapBest: sh.querySelector('.weekrecap .wr-val.best') && sh.querySelector('.weekrecap .wr-val.best').textContent,
      weekRecapBestLabel: sh.querySelector('.weekrecap .wr-stat:nth-child(3) .wr-label') && sh.querySelector('.weekrecap .wr-stat:nth-child(3) .wr-label').textContent,
      weekRecapStreak: sh.querySelector('.weekrecap .wr-val.streak') && sh.querySelector('.weekrecap .wr-val.streak').textContent,
      weekRecapStreakRisk: sh.querySelector('.weekrecap .wr-val.streak') && sh.querySelector('.weekrecap .wr-val.streak').getAttribute('data-risk'),
      weekRecapGoalKind: sh.querySelector('.weekrecap .wr-goal') && sh.querySelector('.weekrecap .wr-goal').getAttribute('data-kind'),
      weekRecapGoalTitle: sh.querySelector('.weekrecap .wr-goal-title') && sh.querySelector('.weekrecap .wr-goal-title').textContent,
      weekRecapGoalPct: sh.querySelector('.weekrecap .wr-goal-pct') && sh.querySelector('.weekrecap .wr-goal-pct').textContent,
      weekRecapGoalFill: sh.querySelector('.weekrecap .wr-goal-fill') && sh.querySelector('.weekrecap .wr-goal-fill').style.width,
      weekRecapGoalLine: sh.querySelector('.weekrecap .wr-goal-line') && sh.querySelector('.weekrecap .wr-goal-line').textContent,
      weekRecapGoalBtn: sh.querySelector('.weekrecap .wr-goal-btn') && sh.querySelector('.weekrecap .wr-goal-btn').textContent,
      weekRecapTasks: sh.querySelector('.weekrecap .wr-tasks') && sh.querySelector('.weekrecap .wr-tasks').textContent,
      weekRecapCsv: sh.querySelector('.weekrecap .csvexport') && sh.querySelector('.weekrecap .csvexport').textContent,
      weekRecapTitle: sh.querySelector('.weekrecap') && sh.querySelector('.weekrecap').title,
      weekRecapH: sh.querySelector('.weekrecap') ? Math.round(sh.querySelector('.weekrecap').getBoundingClientRect().height) : 0,
      weekRecapMoneyShown: shown(sh.querySelector('.weekrecap .wr-money')),
      weekRecapMoneyMonth: sh.querySelectorAll('.weekrecap .wr-money-v')[0] && sh.querySelectorAll('.weekrecap .wr-money-v')[0].textContent,
      weekRecapMoneyWeek: sh.querySelectorAll('.weekrecap .wr-money-v')[1] && sh.querySelectorAll('.weekrecap .wr-money-v')[1].textContent,
      weekRecapMoneyTotal: sh.querySelectorAll('.weekrecap .wr-money-v')[2] && sh.querySelectorAll('.weekrecap .wr-money-v')[2].textContent,
      weekRecapMoneyRate: sh.querySelector('.weekrecap .wr-money-rate') && sh.querySelector('.weekrecap .wr-money-rate').textContent,
      weekRecapMoneyTitle: sh.querySelector('.weekrecap .wr-money') && sh.querySelector('.weekrecap .wr-money').title,
      weekRecapMoneyOverflow: sh.querySelector('.weekrecap .wr-money') ? sh.querySelector('.weekrecap .wr-money').scrollWidth - sh.querySelector('.weekrecap .wr-money').clientWidth : null,
      weekRecapTitleTxt: sh.querySelector('.weekrecap .wr-title') && sh.querySelector('.weekrecap .wr-title').textContent,
      weekRecapThisLabel: sh.querySelector('.weekrecap .wr-stat:nth-child(1) .wr-label') && sh.querySelector('.weekrecap .wr-stat:nth-child(1) .wr-label').textContent,
      weekRecapPrevLabel: sh.querySelector('.weekrecap .wr-stat:nth-child(2) .wr-label') && sh.querySelector('.weekrecap .wr-stat:nth-child(2) .wr-label').textContent,
      weekRecapView: sh.querySelector('.weekrecap .wr-view') && sh.querySelector('.weekrecap .wr-view').textContent,
      weekRecapCopy: sh.querySelector('.weekrecap .wr-copy') && sh.querySelector('.weekrecap .wr-copy').textContent,
      whatsNewShown: shown(sh.querySelector('.whatsnew')),
      whatsNewTitle: sh.querySelector('.whatsnew .wn-text b') && sh.querySelector('.whatsnew .wn-text b').textContent,
      whatsNewText: sh.querySelector('.whatsnew .wn-text') && sh.querySelector('.whatsnew .wn-text').textContent,
      whatsNewClose: sh.querySelector('.whatsnew .wn-close') && sh.querySelector('.whatsnew .wn-close').textContent,
      themeShown: shown(sh.querySelector('.themebtn')),
      themeText: sh.querySelector('.themebtn .theme-txt') && sh.querySelector('.themebtn .theme-txt').textContent,
      themePressed: sh.querySelector('.themebtn') && sh.querySelector('.themebtn').getAttribute('aria-pressed'),
      themeTitle: sh.querySelector('.themebtn') && sh.querySelector('.themebtn').title,
      themeSunShown: sh.querySelector('.themebtn .theme-ico.sun') ? getComputedStyle(sh.querySelector('.themebtn .theme-ico.sun')).display !== 'none' : false,
      themeMoonShown: sh.querySelector('.themebtn .theme-ico.moon') ? getComputedStyle(sh.querySelector('.themebtn .theme-ico.moon')).display !== 'none' : false,
      wrapTheme: sh.querySelector('.wrap') && sh.querySelector('.wrap').getAttribute('data-theme'),
      cardTheme: card && card.getAttribute('data-theme'),
      ballTheme: ball && ball.getAttribute('data-theme'),
      themeStored: window.__ra && window.__ra.store ? (window.__ra.store.ra_theme_v1 || '') : '',
      wrapBg: sh.querySelector('.wrap') && getComputedStyle(sh.querySelector('.wrap')).backgroundColor,
      cardBg: card && getComputedStyle(card).backgroundImage,
      ballBg: ball && getComputedStyle(ball).backgroundImage,
      ctaColor: sh.querySelector('.cta') && getComputedStyle(sh.querySelector('.cta')).color,
      streakBarShown: shown(sh.querySelector('.streakbar')),
      streakBarText: sh.querySelector('.streakbar') && sh.querySelector('.streakbar').textContent,
      streakBarTone: sh.querySelector('.streakbar') && sh.querySelector('.streakbar').getAttribute('data-tone'),
      streakBarTitle: sh.querySelector('.streakbar') && sh.querySelector('.streakbar').title,
      streakCalShown: shown(sh.querySelector('.streakcal')),
      streakCalHeadShown: shown(sh.querySelector('.streakcal-head')),
      streakCalMonth: sh.querySelector('.streakcal .sc-month') && sh.querySelector('.streakcal .sc-month').textContent,
      streakCalSum: sh.querySelector('.streakcal .sc-sum') && sh.querySelector('.streakcal .sc-sum').textContent,
      streakCalDays: sh.querySelectorAll('.streakcal .sc-day:not(.blank)').length,
      streakCalOn: sh.querySelectorAll('.streakcal .sc-day.on').length,
      streakCalHit: sh.querySelectorAll('.streakcal .sc-day.hit').length,
      streakCalOff: sh.querySelectorAll('.streakcal .sc-day.off').length,
      streakCalFuture: sh.querySelectorAll('.streakcal .sc-day.future').length,
      streakCalToday: sh.querySelectorAll('.streakcal .sc-day.today').length,
      streakCalTodayTitle: sh.querySelector('.streakcal .sc-day.today') && sh.querySelector('.streakcal .sc-day.today').title,
      streakCalFirstOn: sh.querySelector('.streakcal .sc-day.on') && sh.querySelector('.streakcal .sc-day.on').title,
      streakCalLegend: Array.from(sh.querySelectorAll('.streakcal .sc-lg')).map((n) => n.textContent),
      streakCalOnBg: sh.querySelector('.streakcal .sc-day.on') && getComputedStyle(sh.querySelector('.streakcal .sc-day.on')).backgroundColor,
      streakCalOnColor: sh.querySelector('.streakcal .sc-day.on') && getComputedStyle(sh.querySelector('.streakcal .sc-day.on')).color,
      streakCalPrevDisabled: sh.querySelector('.streakcal .sc-prev') ? sh.querySelector('.streakcal .sc-prev').disabled : null,
      streakCalNextDisabled: sh.querySelector('.streakcal .sc-next') ? sh.querySelector('.streakcal .sc-next').disabled : null,
      streakCalPrevLabel: sh.querySelector('.streakcal .sc-prev') && sh.querySelector('.streakcal .sc-prev').getAttribute('aria-label'),
      streakCalNextLabel: sh.querySelector('.streakcal .sc-next') && sh.querySelector('.streakcal .sc-next').getAttribute('aria-label'),
      streakCalPrevTitle: sh.querySelector('.streakcal .sc-prev') && sh.querySelector('.streakcal .sc-prev').title,
      streakCalNextTitle: sh.querySelector('.streakcal .sc-next') && sh.querySelector('.streakcal .sc-next').title,
      streakCalPrevText: sh.querySelector('.streakcal .sc-prev') && sh.querySelector('.streakcal .sc-prev').textContent,
      streakCalNextText: sh.querySelector('.streakcal .sc-next') && sh.querySelector('.streakcal .sc-next').textContent,
      streakCalCellH: sh.querySelector('.streakcal .sc-day:not(.blank)') ? Math.round(sh.querySelector('.streakcal .sc-day:not(.blank)').getBoundingClientRect().height) : null,
      streakCalNavW: sh.querySelector('.streakcal .sc-nav') ? Math.round(sh.querySelector('.streakcal .sc-nav').getBoundingClientRect().width) : null,
      streakCalOverflow: sh.querySelector('.streakcal') ? sh.querySelector('.streakcal').scrollWidth - sh.querySelector('.streakcal').clientWidth : null,
      streakCalLegendH: sh.querySelector('.streakcal .sc-legend') ? Math.round(sh.querySelector('.streakcal .sc-legend').getBoundingClientRect().height) : null,
      streakCalOffColor: sh.querySelector('.streakcal .sc-day.off') && getComputedStyle(sh.querySelector('.streakcal .sc-day.off')).color,
      streakCalFutureColor: sh.querySelector('.streakcal .sc-day.future') && getComputedStyle(sh.querySelector('.streakcal .sc-day.future')).color,
      yearMapShown: shown(sh.querySelector('.yearmap')),
      yearMapHeadShown: shown(sh.querySelector('.yearmap-head')),
      yearMapTitle: sh.querySelector('.yearmap .ym-title') && sh.querySelector('.yearmap .ym-title').textContent,
      yearMapSum: sh.querySelector('.yearmap .ym-sum') && sh.querySelector('.yearmap .ym-sum').textContent,
      yearMapCells: sh.querySelectorAll('.yearmap .ym-grid .ym-cell').length,
      yearMapMonths: Array.from(sh.querySelectorAll('.yearmap .ym-months .ym-m')).map((n) => n.textContent),
      yearMapToday: sh.querySelectorAll('.yearmap .ym-grid .ym-cell.today').length,
      yearMapTodayTitle: sh.querySelector('.yearmap .ym-grid .ym-cell.today') && sh.querySelector('.yearmap .ym-grid .ym-cell.today').title,
      yearMapLit: sh.querySelectorAll('.yearmap .ym-grid .ym-cell:not([data-level="0"])').length,
      yearMapMax: sh.querySelectorAll('.yearmap .ym-grid .ym-cell[data-level="4"]').length,
      yearMapLegend: Array.from(sh.querySelectorAll('.yearmap .ym-legend .ym-cell')).map((n) => n.getAttribute('data-level')),
      yearMapGridW: sh.querySelector('.yearmap .ym-grid') ? Math.round(sh.querySelector('.yearmap .ym-grid').getBoundingClientRect().width) : null,
      yearMapGridH: sh.querySelector('.yearmap .ym-grid') ? Math.round(sh.querySelector('.yearmap .ym-grid').getBoundingClientRect().height) : null,
      yearMapBoxW: sh.querySelector('.yearmap') ? Math.round(sh.querySelector('.yearmap').getBoundingClientRect().width) : null,
      yearMapCellW: sh.querySelector('.yearmap .ym-grid .ym-cell') ? Math.round(sh.querySelector('.yearmap .ym-grid .ym-cell').getBoundingClientRect().width) : null,
      yearMapCellH: sh.querySelector('.yearmap .ym-grid .ym-cell') ? Math.round(sh.querySelector('.yearmap .ym-grid .ym-cell').getBoundingClientRect().height) : null,
      yearMapInside: (() => {
        const box = sh.querySelector('.yearmap'); const grid = sh.querySelector('.yearmap .ym-grid'); const card = sh.querySelector('.card');
        if (!box || !grid || !card) return false;
        const b = box.getBoundingClientRect(); const g = grid.getBoundingClientRect(); const c = card.getBoundingClientRect();
        return g.left >= b.left - 0.5 && g.right <= b.right + 0.5 && g.right <= c.right + 0.5 && g.left >= c.left - 0.5;
      })(),
      yearMapOverflow: sh.querySelector('.yearmap') ? sh.querySelector('.yearmap').scrollWidth - sh.querySelector('.yearmap').clientWidth : null,
      yearMapBg0: sh.querySelector('.yearmap .ym-grid .ym-cell[data-level="0"]') && getComputedStyle(sh.querySelector('.yearmap .ym-grid .ym-cell[data-level="0"]')).backgroundColor,
      yearMapBg4: sh.querySelector('.yearmap .ym-grid .ym-cell[data-level="4"]') && getComputedStyle(sh.querySelector('.yearmap .ym-grid .ym-cell[data-level="4"]')).backgroundColor,
      quietBtnShown: shown(sh.querySelector('.quiethours')),
      quietBtnText: sh.querySelector('.quiethours') && sh.querySelector('.quiethours').textContent,
      quietBtnPressed: sh.querySelector('.quiethours') && sh.querySelector('.quiethours').getAttribute('aria-pressed'),
      quietBtnOn: sh.querySelector('.quiethours') ? sh.querySelector('.quiethours').classList.contains('on') : null,
      dailyFieldShown: shown(sh.querySelector('.field.daily')),
      dailyFieldLabel: sh.querySelector('.field.daily label span') && sh.querySelector('.field.daily label span').textContent,
      dailyFieldValue: sh.querySelector('.field.daily input') && sh.querySelector('.field.daily input').value,
      dailyFieldW: sh.querySelector('.field.daily') ? Math.round(sh.querySelector('.field.daily').getBoundingClientRect().width) : 0,
      gridW: grid ? Math.round(grid.getBoundingClientRect().width) : 0,
      quietWinShown: shown(sh.querySelector('.quietwin')),
      quietWinValue: sh.querySelector('.quietwin') && sh.querySelector('.quietwin').value,
      quietWinText: sh.querySelector('.quietwin') && sh.querySelector('.quietwin').selectedOptions && sh.querySelector('.quietwin').selectedOptions[0] ? sh.querySelector('.quietwin').selectedOptions[0].textContent : '',
      quietWinOptions: Array.from(sh.querySelectorAll('.quietwin option')).map((n) => n.textContent),
      weekendBtnShown: shown(sh.querySelector('.weekendoff')),
      weekendBtnText: sh.querySelector('.weekendoff') && sh.querySelector('.weekendoff').textContent,
      weekendBtnPressed: sh.querySelector('.weekendoff') && sh.querySelector('.weekendoff').getAttribute('aria-pressed'),
      weekendBtnOn: sh.querySelector('.weekendoff') ? sh.querySelector('.weekendoff').classList.contains('on') : null,
      pauseUntilShown: shown(sh.querySelector('.pauseuntil')),
      pauseUntilText: sh.querySelector('.pauseuntil') && sh.querySelector('.pauseuntil').textContent,
      pauseUntilPressed: sh.querySelector('.pauseuntil') && sh.querySelector('.pauseuntil').getAttribute('aria-pressed'),
      pauseUntilOn: sh.querySelector('.pauseuntil') ? sh.querySelector('.pauseuntil').classList.contains('on') : null,
      weeklyFieldShown: shown(sh.querySelector('.field.weekly')),
      weeklyFieldLabel: sh.querySelector('.field.weekly label span') && sh.querySelector('.field.weekly label span').textContent,
      weeklyFieldValue: sh.querySelector('.field.weekly input') && sh.querySelector('.field.weekly input').value,
      weeklyFieldW: sh.querySelector('.field.weekly') ? Math.round(sh.querySelector('.field.weekly').getBoundingClientRect().width) : 0,
      gapFieldShown: shown(sh.querySelector('.field.gap')),
      gapFieldLabel: sh.querySelector('.field.gap label span') && sh.querySelector('.field.gap label span').textContent,
      gapPresetShown: shown(sh.querySelector('.gappreset')),
      gapPresetValue: sh.querySelector('.gappreset') && sh.querySelector('.gappreset').value,
      gapPresetText: sh.querySelector('.gappreset') && sh.querySelector('.gappreset').selectedOptions && sh.querySelector('.gappreset').selectedOptions[0] ? sh.querySelector('.gappreset').selectedOptions[0].textContent : '',
      gapPresetOptions: Array.from(sh.querySelectorAll('.gappreset option')).map((n) => n.textContent),
      snoozeBtnShown: shown(sh.querySelector('.snooze')),
      snoozeBtnText: sh.querySelector('.snooze') && sh.querySelector('.snooze').textContent,
      snoozeBtnPressed: sh.querySelector('.snooze') && sh.querySelector('.snooze').getAttribute('aria-pressed'),
      snoozeBtnOn: sh.querySelector('.snooze') ? sh.querySelector('.snooze').classList.contains('on') : null,
      copySettingsShown: shown(sh.querySelector('.copysettings')),
      copySettingsText: sh.querySelector('.copysettings') && sh.querySelector('.copysettings').textContent,
      pasteSettingsShown: shown(sh.querySelector('.pastesettings')),
      pasteSettingsText: sh.querySelector('.pastesettings') && sh.querySelector('.pastesettings').textContent,
      customFieldShown: shown(sh.querySelector('.field.custom')),
      customFieldLabel: sh.querySelector('.field.custom label span') && sh.querySelector('.field.custom label span').textContent,
      customFieldValue: sh.querySelector('.field.custom input') && sh.querySelector('.field.custom input').value,
      customFieldW: sh.querySelector('.field.custom') ? Math.round(sh.querySelector('.field.custom').getBoundingClientRect().width) : 0,
      wordPackShown: shown(sh.querySelector('.wordpack')),
      wordPackValue: sh.querySelector('.wordpack') && sh.querySelector('.wordpack').value,
      wordPackOptions: Array.from(sh.querySelectorAll('.wordpack option')).map((n) => n.textContent),
      customCount: sh.querySelector('.customq-count') && sh.querySelector('.customq-count').textContent,
      tierCardShown: shown(sh.querySelector('.tiercard')),
      tierTitle: sh.querySelector('.tiercard .tier-title') && sh.querySelector('.tiercard .tier-title').textContent,
      tierName: sh.querySelector('.tiercard .tier-name') && sh.querySelector('.tiercard .tier-name').textContent,
      tierLine: sh.querySelector('.tiercard .tier-line') && sh.querySelector('.tiercard .tier-line').textContent,
      tierLevel: sh.querySelector('.tiercard') && sh.querySelector('.tiercard').getAttribute('data-level'),
      tierNextShown: shown(sh.querySelector('.tier-next')),
      tierNextText: sh.querySelector('.tier-next') && sh.querySelector('.tier-next').textContent,
      tierPerksShown: shown(sh.querySelector('.tier-perks')),
      tierPerksText: sh.querySelector('.tier-perks') && sh.querySelector('.tier-perks').textContent,
      clearWordsShown: shown(sh.querySelector('.clearwords')),
      clearWordsText: sh.querySelector('.clearwords') && sh.querySelector('.clearwords').textContent,
      testNotifyShown: shown(sh.querySelector('.testnotify')),
      testNotifyText: sh.querySelector('.testnotify') && sh.querySelector('.testnotify').textContent,
      snoozeWinShown: shown(sh.querySelector('.snoozewin')),
      snoozeWinValue: sh.querySelector('.snoozewin') && sh.querySelector('.snoozewin').value,
      snoozeWinText: sh.querySelector('.snoozewin') && sh.querySelector('.snoozewin').selectedOptions && sh.querySelector('.snoozewin').selectedOptions[0] ? sh.querySelector('.snoozewin').selectedOptions[0].textContent : '',
      snoozeWinOptions: Array.from(sh.querySelectorAll('.snoozewin option')).map((n) => n.textContent),
      resetSettingsShown: shown(sh.querySelector('.resetsettings')),
      resetSettingsText: sh.querySelector('.resetsettings') && sh.querySelector('.resetsettings').textContent,
      resetSettingsPressed: sh.querySelector('.resetsettings') && sh.querySelector('.resetsettings').getAttribute('aria-pressed'),
      resetSettingsArmed: sh.querySelector('.resetsettings') ? sh.querySelector('.resetsettings').classList.contains('armed') : null,
      wrTargetShown: shown(sh.querySelector('.wr-target')),
      wrTargetHit: sh.querySelector('.wr-target') && sh.querySelector('.wr-target').getAttribute('data-hit'),
      wrTargetPct: sh.querySelector('.wr-target .wr-target-pct') && sh.querySelector('.wr-target .wr-target-pct').textContent,
      wrTargetFill: sh.querySelector('.wr-target .wr-target-fill') && sh.querySelector('.wr-target .wr-target-fill').style.width,
      wrTargetLine: sh.querySelector('.wr-target .wr-target-line') && sh.querySelector('.wr-target .wr-target-line').textContent,
      meterHit: sh.querySelector('.meter') && sh.querySelector('.meter').getAttribute('data-hit'),
      ctaLabel: sh.querySelector('.ctalabel') && sh.querySelector('.ctalabel').textContent,
      ringStroke: ring ? getComputedStyle(ring).stroke : '',
      fillBg: sh.querySelector('.fill') ? getComputedStyle(sh.querySelector('.fill')).backgroundImage : '',
      streakBarH: sh.querySelector('.streakbar') ? Math.round(sh.querySelector('.streakbar').getBoundingClientRect().height) : null,
      streakBarOverflow: sh.querySelector('.streakbar') ? sh.querySelector('.streakbar').scrollWidth - sh.querySelector('.streakbar').clientWidth : null,
      installHelpShown: shown(sh.querySelector('.installhelp')),
      installHelpOpen: sh.querySelector('.installhelp') ? sh.querySelector('.installhelp').open === true : null,
      installHelpSummary: sh.querySelector('.installhelp summary') && sh.querySelector('.installhelp summary').textContent,
      installHelpRows: Array.from(sh.querySelectorAll('.installhelp .ih-row')).map((n) => n.textContent),
      installHelpLink: sh.querySelector('.installhelp .ih-link') && sh.querySelector('.installhelp .ih-link').textContent,
      installHelpHref: sh.querySelector('.installhelp .ih-link') && sh.querySelector('.installhelp .ih-link').getAttribute('href'),
      installHelpNote: sh.querySelector('.installhelp .ih-note') && sh.querySelector('.installhelp .ih-note').textContent,
      installHelpEdge: sh.querySelector('.installhelp .ih-edge') && sh.querySelector('.installhelp .ih-edge').textContent,
      installHelpDiag: sh.querySelector('.installhelp .ih-diag') && sh.querySelector('.installhelp .ih-diag').textContent,
      diagShown: shown(sh.querySelector('.diagbox')),
      diagText: sh.querySelector('.diagbox') && sh.querySelector('.diagbox').textContent,
      diagBtnShown: shown(sh.querySelector('.diagbtn')),
      diagBtnText: sh.querySelector('.diagbtn') && sh.querySelector('.diagbtn').textContent,
      pillsShown: shown(sh.querySelector('.pills')),
      pillsRow: sh.querySelector('.pills') ? Array.from(sh.querySelector('.pills').children).filter((n) => !n.hidden && n.getClientRects().length > 0).map((n) => n.className) : [],
      pillsTop: sh.querySelector('.pills') ? Array.from(sh.querySelector('.pills').children).filter((n) => !n.hidden && n.getClientRects().length > 0).map((n) => Math.round(n.getBoundingClientRect().top)) : [],
      historyShown: shown(sh.querySelector('.history')),
      historyBars: sh.querySelectorAll('.history .hbar').length,
      historyHits: sh.querySelectorAll('.history .hbar.hit').length,
      historyToday: sh.querySelectorAll('.history .hbar.today').length,
      historySum: sh.querySelector('.history .hsum') && sh.querySelector('.history .hsum').textContent,
      historyWeeks: Array.from(sh.querySelectorAll('.history .hweek')).map((n) => n.textContent),
      historyBarTitles: Array.from(sh.querySelectorAll('.history .hbar')).map((n) => n.getAttribute('title') || ''),
      hforecast: sh.querySelector('.history .hforecast') && sh.querySelector('.history .hforecast').textContent,
      hforecastShown: shown(sh.querySelector('.history .hforecast')),
      fcShown: shown(sh.querySelector('.forecastcard')),
      fcTitle: sh.querySelector('.forecastcard .fc-title') && sh.querySelector('.forecastcard .fc-title').textContent,
      fcAvg: sh.querySelector('.forecastcard .fc-avg') && sh.querySelector('.forecastcard .fc-avg').textContent,
      fcBars: Array.from(sh.querySelectorAll('.forecastcard .fc-bar')).map((n) => n.className + '|' + (n.querySelector('i') ? n.querySelector('i').style.height : '')),
      fcLine: sh.querySelector('.forecastcard .fc-line') && sh.querySelector('.forecastcard .fc-line').textContent,
      fcDate: sh.querySelector('.forecastcard .fc-line .fc-date') && sh.querySelector('.forecastcard .fc-line .fc-date').textContent,
      fcReady: sh.querySelector('.forecastcard .fc-line .fc-ready') && sh.querySelector('.forecastcard .fc-line .fc-ready').textContent,
      fcLineTitle: sh.querySelector('.forecastcard .fc-line') && sh.querySelector('.forecastcard .fc-line').title,
      fcAria: sh.querySelector('.forecastcard .fc-bars') && sh.querySelector('.forecastcard .fc-bars').getAttribute('aria-label'),
      fcH: sh.querySelector('.forecastcard') ? Math.round(sh.querySelector('.forecastcard').getBoundingClientRect().height) : 0,
      valueBoxShown: shown(sh.querySelector('.valuebox')),
      valueTitles: Array.from(sh.querySelectorAll('.valuebox .vtitle')).map((n) => n.textContent),
      valueRates: Array.from(sh.querySelectorAll('.valuebox .vrate')).map((n) => n.textContent),
      valueSubs: Array.from(sh.querySelectorAll('.valuebox .vsub')).map((n) => n.textContent),
      valueTip: sh.querySelector('.valuebox .vtip') && sh.querySelector('.valuebox .vtip').textContent,
      statusRole: status && status.getAttribute('role'),
      cardUserSelect: card && getComputedStyle(card).userSelect,
      cardOverscroll: card && getComputedStyle(card).overscrollBehaviorY,
      cardTabular: card && getComputedStyle(card).fontVariantNumeric,
      ctaBg: sh.querySelector('.cta') && getComputedStyle(sh.querySelector('.cta')).backgroundImage,
      resetShown: shown(sh.querySelector('.resetline')),
      dailyItemsShown: shown(sh.querySelector('.daily-items')),
      heroLabel: sh.querySelector('.hero-label') && sh.querySelector('.hero-label').textContent,
      meterNum: sh.querySelector('.meter-num') && sh.querySelector('.meter-num').textContent,
      meterOf: sh.querySelector('.meter-of') && sh.querySelector('.meter-of').textContent,
      meterPct: sh.querySelector('.meter-pct') && sh.querySelector('.meter-pct').textContent,
      planLine: sh.querySelector('.plan-line') && sh.querySelector('.plan-line').textContent,
      statusText: status && status.textContent,
      phaseDesk: sh.querySelector('.phase[data-phase="desktop"] b') && sh.querySelector('.phase[data-phase="desktop"] b').textContent,
      phaseMob: sh.querySelector('.phase[data-phase="mobile"] b') && sh.querySelector('.phase[data-phase="mobile"] b').textContent,
      labelsShown: labels.filter(shown).map((n) => n.textContent),
      goalMain: goalMain && goalMain.textContent,
      goalSub: goalSub && goalSub.textContent,
      goalSepShown: !!goalSep && getComputedStyle(goalSep).display !== 'none',
      claimKind: claim && claim.getAttribute('data-claim'),
      statusTone: status && status.getAttribute('data-tone'),
      runningAttr: card && card.getAttribute('data-running'),
      modePressed: modeBtns.map((n) => n.getAttribute('aria-pressed')),
      text: sh.textContent
    };
      });
    } catch (e) {
      if (attempt >= 3 || !/Execution context was destroyed|Cannot find context|Target closed|navigation/i.test(String(e && e.message))) throw e;
      try { await page.waitForLoadState('domcontentloaded', { timeout: 5000 }); } catch (e2) { /* optional */ }
      await page.waitForTimeout(500);
    }
  }
}

// 3.0.8: the main panel views run in the middle of the Bing day, so the
// Simple guard (shown in the last 6 hours of the Bing day when the Daily set
// is not done) never changes the layout by the time of day the render runs.
const midDayOffset = () => {
  const pacKey = (ms) => { const p = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Los_Angeles', year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(new Date(ms)); const g = (t) => (p.find((x) => x.type === t) || {}).value || ''; return g('year') + '-' + g('month') + '-' + g('day'); };
  const now = Date.now();
  let lo = now; let hi = now + 26 * 3600000; const k = pacKey(now);
  while (hi - lo > 1000) { const mid = Math.floor((lo + hi) / 2); if (pacKey(mid) === k) lo = mid; else hi = mid; }
  const left = hi - now;
  return left < 6.5 * 3600000 ? left - 12 * 3600000 : 0;
};

// 1) Simple (default) and Advanced renders at the three sizes, live goal + update available.
for (const [w, h] of [[1920, 1080], [1440, 900], [390, 844]]) {
  const { ctx, page } = await pageFor(w, h, { goal: GOAL, clockOffset: midDayOffset() });
  const simple = await metrics(page);
  await page.screenshot({ path: path.join(outDir, `panel-${w}x${h}.png`) });
  await page.evaluate(() => { document.querySelector('#ra-host').shadowRoot.querySelector('.uimode').click(); });
  await page.waitForTimeout(300);
  const advanced = await metrics(page);
  result.views[`${w}x${h}`] = { w, h, simple, advanced };
  await page.screenshot({ path: path.join(outDir, `panel-advanced-${w}x${h}.png`) });
  await ctx.close();
}

// 1b) 2.41.1: the RGB button really repaints the accent. Click turns it on:
// --brass is an hsl() color that changes over time and the button reads
// 'rgb on'; a second click restores the brass theme.
{
  const { ctx, page } = await pageFor(1440, 900);
  // 2.53.0: RGB is Advanced only now; Simple stays clean.
  await page.evaluate(() => { document.querySelector('#ra-host').shadowRoot.querySelector('.uimode').click(); });
  await page.waitForTimeout(250);
  const rgbOf = () => page.evaluate(() => {
    const sh = document.querySelector('#ra-host').shadowRoot;
    const c = sh.querySelector('.card'); const b = sh.querySelector('.rgbbtn');
    return { text: b.textContent, pressed: b.getAttribute('aria-pressed'), attrs: c.getAttribute('data-rgb'), brass: c.style.getPropertyValue('--brass') };
  });
  const before = await rgbOf();
  await page.evaluate(() => { document.querySelector('#ra-host').shadowRoot.querySelector('.rgbbtn').click(); });
  await page.waitForTimeout(200);
  const on1 = await rgbOf();
  await page.waitForTimeout(300);
  const on2 = await rgbOf();
  await page.screenshot({ path: path.join(outDir, 'panel-rgb-1440x900.png') });
  await page.evaluate(() => { document.querySelector('#ra-host').shadowRoot.querySelector('.rgbbtn').click(); });
  await page.waitForTimeout(150);
  const off = await rgbOf();
  result.rgb = { before, on1, on2, off };
  await ctx.close();
}

// 1c) 2.53.0: on an Earn page the sidebar counter "Bing search 0/200" is
// points. Full auto plans all 40 missing searches (200 pts / 5), split 20 PC
// and 20 mobile since 3.0.5, and the hero ring shows 0 of 200 pts.
{
  const { ctx, page } = await pageFor(1440, 900, { autoDaily: true, earn: true, wait: 3200 });
  const earn = await page.evaluate(() => {
    const st = JSON.parse((window.__ra && window.__ra.store.ra_state_v1) || '{}');
    const sh = document.querySelector('#ra-host').shadowRoot;
    const shown = (node) => !!node && node.getClientRects().length > 0;
    return { desktopCount: st.desktopCount, mobileCount: st.mobileCount, running: st.running === true, runner: st.runner, open: window.__ra.openCalls.length, label: sh.querySelector('.ctalabel').textContent, pill: sh.querySelector('.autopill').textContent, streak: sh.querySelector('.streakline').textContent, streakHidden: sh.querySelector('.streakline').hidden, streakShown: shown(sh.querySelector('.streakline')), streakRisk: sh.querySelector('.streakline').getAttribute('data-risk'), ptsLeft: sh.querySelector('.todaypts').textContent, ptsLeftHidden: sh.querySelector('.todaypts').hidden, ptsLeftShown: shown(sh.querySelector('.todaypts')), heroLabel: sh.querySelector('.hero-label').textContent, meterNum: sh.querySelector('.meter-num').textContent, meterOf: sh.querySelector('.meter-of').textContent, meterPct: sh.querySelector('.meter-pct').textContent, status: sh.querySelector('.status').textContent };
  });
  await page.evaluate(() => { document.querySelector('#ra-host').shadowRoot.querySelector('.uimode').click(); });
  await page.waitForTimeout(250);
  const adv = await page.evaluate(() => {
    const sh = document.querySelector('#ra-host').shadowRoot;
    const shown = (node) => !!node && node.getClientRects().length > 0;
    return { status: sh.querySelector('.status').textContent, streakShown: shown(sh.querySelector('.streakline')), ptsLeftShown: shown(sh.querySelector('.todaypts')) };
  });
  result.earn = Object.assign({}, earn, { statusAdvanced: adv.status, streakShownAdvanced: adv.streakShown, ptsLeftShownAdvanced: adv.ptsLeftShown });
  await ctx.close();
}

// 1d) 2.53.0: the ring hero shows the real daily points (10 of 200 pts from
// the live counter), not the planned searches (2 of 5). The goal line stays
// split into a big line and a small line.
{
  const state = JSON.stringify({ mode: 'desktop', desktopCount: 5, mobileCount: 0, progress: { desktop: 2, mobile: 0 } });
  const { ctx, page } = await pageFor(1440, 900, { state: state, goal: GOAL, clockOffset: midDayOffset(), wait: 1600 });
  const m = await metrics(page);
  const ring = await page.evaluate(() => {
    const sh = document.querySelector('#ra-host').shadowRoot;
    const fill = sh.querySelector('.fill');
    return {
      num: sh.querySelector('.meter-num').textContent,
      of: sh.querySelector('.meter-of').textContent,
      pct: sh.querySelector('.meter-pct').textContent,
      fillWidth: fill && fill.style.width,
      railNow: sh.querySelector('.rail').getAttribute('aria-valuenow'),
      activeMode: sh.querySelector('.mode.active') && sh.querySelector('.mode.active').getAttribute('data-mode')
    };
  });
  result.ring = { ring: m.ringShown, offset: m.ringOffset, main: m.goalMain, sub: m.goalSub, sep: m.goalSepShown, modes: m.modesShown, phases: m.phasesShown, labels: m.labelsShown, pressed: m.modePressed, heroLabel: m.heroLabel, ...ring };
  await page.screenshot({ path: path.join(outDir, 'panel-progress-1440x900.png') });
  await ctx.close();
}

// 1e) 2.53.0: esteban's exact case: 65 of 200 pts. The hero ring shows 65 of
// 200 pts (33%), the plan line says 135 pts left · 27 searches, the status
// says 135 pts left (27 searches), and Advanced shows Desktop 65/200.
{
  const html65 = rewardsHtml(true, false, false).replace('aria-valuenow="10" aria-valuemax="200"', 'aria-valuenow="65" aria-valuemax="200"');
  const { ctx, page } = await pageFor(1440, 900, { rewardsHtml: html65, clockOffset: midDayOffset(), wait: 1600 });
  const simple = await metrics(page);
  await page.screenshot({ path: path.join(outDir, 'panel-simple-65of200-1440x900.png') });
  await page.evaluate(() => { document.querySelector('#ra-host').shadowRoot.querySelector('.uimode').click(); });
  await page.waitForTimeout(300);
  const advanced = await metrics(page);
  await page.screenshot({ path: path.join(outDir, 'panel-advanced-65of200-1440x900.png') });
  result.points65 = {
    simple: { meterNum: simple.meterNum, meterOf: simple.meterOf, meterPct: simple.meterPct, heroLabel: simple.heroLabel, ringOffset: simple.ringOffset, pctShown: simple.pctShown, plan: simple.planLine, planShown: simple.planShown, todayShown: simple.todayShown, status: simple.statusText, tone: simple.statusTone, modesShown: simple.modesShown, phasesShown: simple.phasesShown, rgbShown: simple.rgbShown, goalsShown: simple.goalsShown, lastRunShown: simple.lastRunShown, todayMetaShown: simple.todayMetaShown, goalWorthShown: simple.goalWorthShown, goalForecastShown: simple.goalForecastShown, goalForecast: simple.goalForecast, goalForecastDays: simple.goalForecastDays, dailyItems: simple.dailyItems, cardScroll: simple.cardScroll, leftStatShown: simple.leftStatShown, leftStat: simple.leftStat, todayPts: simple.todayPts, todayPlanShown: simple.todayPlanShown, todayPlanSum: simple.todayPlanSum, todayPlanItems: simple.todayPlanItems, todayPlanPts: simple.todayPlanPts, todayPlanBadges: simple.todayPlanBadges, todayPlanTitles: simple.todayPlanTitles, todayPlanGoalShown: simple.todayPlanGoalShown, todayPlanGoalKind: simple.todayPlanGoalKind, todayPlanGoalText: simple.todayPlanGoalText, todayPlanGoalSub: simple.todayPlanGoalSub },
    advanced: { meterNum: advanced.meterNum, meterOf: advanced.meterOf, meterPct: advanced.meterPct, heroLabel: advanced.heroLabel, phaseDesk: advanced.phaseDesk, phaseMob: advanced.phaseMob, pctShown: advanced.pctShown, plan: advanced.planLine, todayShown: advanced.todayShown, status: advanced.statusText, modesShown: advanced.modesShown, phasesShown: advanced.phasesShown, rgbShown: advanced.rgbShown, goalsShown: advanced.goalsShown, lastRunShown: advanced.lastRunShown, todayMetaShown: advanced.todayMetaShown, goalWorthShown: advanced.goalWorthShown }
  };
  await ctx.close();
}

// 1f) 2.58.0: goals are optional. The Goals button hides and shows the full
// list. 2.61.0: the list lives in Advanced only; Simple hides the Today box.
{
  const { ctx, page } = await pageFor(1440, 900, { goal: GOAL, wait: 1600 });
  await page.evaluate(() => { document.querySelector('#ra-host').shadowRoot.querySelector('.uimode').click(); });
  await page.waitForTimeout(250);
  const first = await metrics(page);
  await page.evaluate(() => { document.querySelector('#ra-host').shadowRoot.querySelector('.goalsbtn').click(); });
  await page.waitForTimeout(250);
  const hidden = await metrics(page);
  await page.screenshot({ path: path.join(outDir, 'panel-goals-hidden-1440x900.png') });
  await page.evaluate(() => { document.querySelector('#ra-host').shadowRoot.querySelector('.goalsbtn').click(); });
  await page.waitForTimeout(250);
  const again = await metrics(page);
  result.goalsToggle = {
    first: { shown: first.goalsShown, count: first.goals.length, btn: first.goalsBtnText, pressed: first.goalsBtnPressed, cls: /show-goals/.test(first.cardClass || '') },
    hidden: { shown: hidden.goalsShown, btn: hidden.goalsBtnText, pressed: hidden.goalsBtnPressed, cls: /show-goals/.test(hidden.cardClass || '') },
    again: { shown: again.goalsShown, btn: again.goalsBtnText, pressed: again.goalsBtnPressed }
  };
  await ctx.close();
}
{
  const { ctx, page } = await pageFor(1440, 900, { noApi: true, wait: 1600 });
  const simple = await metrics(page);
  await page.screenshot({ path: path.join(outDir, 'panel-simple-nogoal-1440x900.png') });
  await page.evaluate(() => { document.querySelector('#ra-host').shadowRoot.querySelector('.uimode').click(); });
  await page.waitForTimeout(300);
  const advanced = await metrics(page);
  result.noGoal = {
    simple: { goalShown: simple.goalShown, goalsShown: simple.goalsShown, todayShown: simple.todayShown, count: simple.goals.length, btn: simple.goalsBtnText, todayPlanShown: simple.todayPlanShown, todayPlanSum: simple.todayPlanSum, todayPlanItems: simple.todayPlanItems, todayPlanGoalShown: simple.todayPlanGoalShown },
    advanced: { goalShown: advanced.goalShown, goalName: advanced.goalName, goalBtn: advanced.goalBtnText, goalsShown: advanced.goalsShown, count: advanced.goals.length, btn: advanced.goalsBtnText }
  };
  await ctx.close();
}

// 2) The update control is hidden when up to date and when the check fails.
for (const kind of ['same', 'error']) {
  const { ctx, page } = await pageFor(1440, 900, { release: kind });
  const m = await metrics(page);
  result.updateStates[kind] = { updHidden: m.updHidden, updText: m.updText, changelogShown: m.changelogShown, hasRetry: /retry update/i.test(m.text), hasUpToDate: /up to date/i.test(m.text) };
  await ctx.close();
}

// 3) One-tab contract on 1440x900 (2.41.0): the main button pauses and resumes
// auto. Pause opens nothing; Resume starts the invisible HTTP runner: no new
// tab, no navigation; Pause again stops it.
{
  const { ctx, page } = await pageFor(1440, 900, { autoDaily: true });
  await page.evaluate(() => { window.__before = location.href; document.querySelector('#ra-host').shadowRoot.querySelector('.cta').click(); });
  await page.waitForTimeout(250);
  const paused = await page.evaluate(() => ({
    label: document.querySelector('#ra-host').shadowRoot.querySelector('.ctalabel').textContent,
    paused: JSON.parse(window.__ra.store.ra_state_v1 || '{}').autoPaused === true,
    status: document.querySelector('#ra-host').shadowRoot.querySelector('.status').textContent,
    tone: document.querySelector('#ra-host').shadowRoot.querySelector('.status').getAttribute('data-tone'),
    running: document.querySelector('#ra-host').shadowRoot.querySelector('.card').getAttribute('data-running'),
    open: window.__ra.openCalls.length, href: location.href, before: window.__before
  }));
  await page.evaluate(() => { document.querySelector('#ra-host').shadowRoot.querySelector('.cta').click(); });
  await page.waitForTimeout(350);
  const resumed = await page.evaluate(() => ({
    href: location.href, before: window.__before,
    label: document.querySelector('#ra-host').shadowRoot.querySelector('.ctalabel').textContent,
    open: window.__ra.openCalls.map((h) => ({ url: h.url, closed: h.closed, features: h.features || '', active: h.opts && h.opts.active })),
    status: document.querySelector('#ra-host').shadowRoot.querySelector('.status').textContent,
    tone: document.querySelector('#ra-host').shadowRoot.querySelector('.status').getAttribute('data-tone'),
    runningAttr: document.querySelector('#ra-host').shadowRoot.querySelector('.card').getAttribute('data-running'),
    running: JSON.parse(window.__ra.store.ra_state_v1 || '{}').running === true,
    runner: JSON.parse(window.__ra.store.ra_state_v1 || '{}').runner
  }));
  await page.screenshot({ path: path.join(outDir, 'panel-1440x900-running.png') });
  await page.evaluate(() => { document.querySelector('#ra-host').shadowRoot.querySelector('.cta').click(); });
  await page.waitForTimeout(250);
  const again = await page.evaluate(() => ({ open: window.__ra.openCalls.map((h) => h.closed), href: location.href, paused: JSON.parse(window.__ra.store.ra_state_v1 || '{}').autoPaused === true, runner: JSON.parse(window.__ra.store.ra_state_v1 || '{}').runner }));
  result.tab = { paused, resumed, again };
  await ctx.close();
}

// 3b) 2.15.0: the Daily set runs silently on its own: the dashboard opens the
// same off-screen work popup in daily-only mode (no visible tab, no focus, no
// search run).
{
  const { ctx, page } = await pageFor(1440, 900, { autoDaily: true, wait: 2200 });
  const auto = await page.evaluate(() => {
    const st = JSON.parse((window.__ra && window.__ra.store.ra_state_v1) || '{}');
    return {
      opens: window.__ra.openCalls.map((h) => ({ url: h.url, features: h.features || '', active: h.opts ? h.opts.active : null, loadBg: h.opts ? !!h.opts.loadInBackground : false })),
      dailyOnly: st.dailyOnly === true,
      running: st.running === true,
      dailyLine: document.querySelector('#ra-host').shadowRoot.querySelector('.dailyline').textContent
    };
  });
  result.autoDaily = auto;
  await ctx.close();
}

// 4) Work tab: running state + Daily set cards. It detects the cards, waits the
// human delay and opens the first one in the same tab with ra=work.
{
  const state = JSON.stringify({ running: true, workTab: false, mode: 'desktop', desktopCount: 2, mobileCount: 0, minMs: 8000, maxMs: 16000, autoDaily: true, progress: { desktop: 0, mobile: 0 }, pending: null, nextAt: 0, breakUntil: 0, paused: '', used: { date: '', queries: [] }, collapsed: false });
  const { ctx, page } = await pageFor(1440, 900, { work: true, state: state, wait: 300, noClaim: true });
  let dailySnap = null;
  for (let i = 0; i < 700; i += 1) {
    try {
      const snap = await page.evaluate(() => { try { const s = JSON.parse((window.__ra && window.__ra.store.ra_state_v1) || '{}'); return s.dailySet || null; } catch (e) { return null; } });
      if (snap && snap.current) dailySnap = snap;
      else if (snap && !dailySnap) dailySnap = snap;
    } catch (e) { /* the page navigated to the card */ }
    if (/^https:\/\/www\.bing\.com\/search\?q=/.test(page.url()) || /^https:\/\/rewards\.bing\.com\/(quiz|poll|events)\//.test(page.url())) break;
    await page.waitForTimeout(40);
  }
  let nav = '';
  try { nav = await page.url(); } catch (e) { nav = ''; }
  result.daily = { href: nav, daily: dailySnap };
  await ctx.close();
}

// 5) Claim flow: the page shows "Ready to claim 423"; the panel clicks it once,
// records the points and the balance, then re-reads the balance (9,346 -> 9,769).
{
  const { ctx, page } = await pageFor(1440, 900, { claim: true, goal: GOAL, wait: 2200 });
  for (let i = 0; i < 240; i += 1) {
    const c = await page.evaluate(() => (window.__ra && window.__ra.clicks) || 0).catch(() => 0);
    if (c >= 1) break;
    await page.waitForTimeout(50);
  }
  const early = await page.evaluate(() => {
    const ra = window.__ra;
    let claims = [];
    try { claims = JSON.parse(ra.store.ra_claims_v1 || '[]'); } catch (e) { /* none */ }
    return { clicks: ra.clicks, claims, points: ra.points, claimable: ra.claimable };
  });
  await page.evaluate(() => { document.querySelector('#ra-host').shadowRoot.querySelector('.uimode').click(); });
  await page.waitForTimeout(7500);
  const late = await page.evaluate(() => {
    const ra = window.__ra;
    let claims = [];
    try { claims = JSON.parse(ra.store.ra_claims_v1 || '[]'); } catch (e) { /* none */ }
    const sh = document.querySelector('#ra-host').shadowRoot;
    const claim = sh.querySelector('.goal-claim');
    return {
      clicks: ra.clicks, claims, apiCalls: ra.apiCalls,
      goalText: sh.querySelector('.goal-text').textContent,
      goalClaim: claim && claim.textContent,
      goalClaimHidden: !claim || claim.hidden || getComputedStyle(claim).display === 'none',
      fill: sh.querySelector('.goal-fill').style.width,
      panelClosed: (() => { const p = document.getElementById('claimpanel'); const t = document.getElementById('claimtrigger'); return !!p && p.hidden === true && !!t && t.getAttribute('aria-expanded') === 'false'; })(),
      goalDrop: sh.querySelector('.goal-drop') && sh.querySelector('.goal-drop').textContent
    };
  });
  result.claim = { early, late };
  await page.screenshot({ path: path.join(outDir, 'panel-claim-1440x900.png') });
  await ctx.close();
}

// 6) Custom goal: open the form, pick "custom goal", type the name and points, save.
// 2.61.0: the goal form lives in Advanced only.
{
  const { ctx, page } = await pageFor(1440, 900, { wait: 1600 });
  await page.evaluate(() => { document.querySelector('#ra-host').shadowRoot.querySelector('.uimode').click(); });
  await page.waitForTimeout(250);
  await page.evaluate(() => {
    const sh = document.querySelector('#ra-host').shadowRoot;
    sh.querySelector('.goal-edit').click();
    const sel = sh.querySelector('.goal-select');
    sel.value = 'custom';
    sel.dispatchEvent(new Event('change', { bubbles: true }));
    sh.querySelector('.goal-cname').value = 'My goal';
    sh.querySelector('.goal-cpts').value = '8000';
    sh.querySelector('.goal-save').click();
  });
  await page.waitForTimeout(300);
  const m = await metrics(page);
  const stored = await page.evaluate(() => { try { return JSON.parse(window.__ra.store.ra_goal_v1 || '{}'); } catch (e) { return {}; } });
  const formHidden = await page.evaluate(() => document.querySelector('#ra-host').shadowRoot.querySelector('.goal-form').hidden);
  result.custom = { stored, goalText: m.goalText, goalMain: m.goalMain, goalSub: m.goalSub, goalSepShown: m.goalSepShown, goalFill: m.goalFill, goalName: m.goalName, formHidden };
  await ctx.close();
}

// 7) Signed out: clear message, no numbers.
{
  const { ctx, page } = await pageFor(1440, 900, { signedOut: true, wait: 1600 });
  const m = await metrics(page);
  const stored = await page.evaluate(() => ({ pts: window.__ra.store.ra_pts_v1 || null, claims: window.__ra.store.ra_claims_v1 || null }));
  result.signedOut = { goalText: m.goalText, goalMain: m.goalMain, goalSub: m.goalSub, goalFill: m.goalFill, statsHidden: m.statsHidden, ptsLine: m.ptsLine, weekShown: m.weekShown, stored };
  await ctx.close();
}

// 8) Floating ball while collapsed: it carries the goal percent.
{
  const { ctx, page } = await pageFor(1440, 900, { goal: GOAL, collapsed: true, wait: 1600 });
  const m = await metrics(page);
  // 2.50.0: the chip shares the midnight-brass theme with the card. Before,
  // the tokens lived only on .card and the chip rendered white.
  const ballStyles = await page.evaluate(() => {
    const sh = document.querySelector('#ra-host').shadowRoot;
    const ball = sh.querySelector('.ball');
    const mark = sh.querySelector('.ballmark');
    const badge = sh.querySelector('.badge');
    const gball = sh.querySelector('.gball');
    const cs = getComputedStyle(ball);
    return {
      bg: cs.backgroundImage,
      color: cs.color,
      border: cs.borderTopColor,
      markColor: mark ? getComputedStyle(mark).color : '',
      badgeColor: badge ? getComputedStyle(badge).color : '',
      gballColor: gball ? getComputedStyle(gball).color : ''
    };
  });
  result.ball = { gball: m.gball, gballHidden: m.gballHidden, ballShown: m.ballShown, cardShown: m.cardShown, ballInside: m.ballInside, cardInside: m.inside, styles: ballStyles };
  await page.screenshot({ path: path.join(outDir, 'panel-ball-1440x900.png') });
  await ctx.close();
}

// 9) 2.48.0: the UI is easy to see. On Rewards pages the panel opens by
// itself; on Bing pages a floating chip opens it. Minimize closes the panel
// back to the chip. The choice is saved. The host stays above page CSS.
{
  const { ctx, page } = await pageFor(1440, 900, { goal: GOAL, wait: 1600 });
  const first = await metrics(page);
  const hostInfo = await page.evaluate(() => {
    const host = document.getElementById('ra-host');
    const cs = getComputedStyle(host);
    const sh = host.shadowRoot;
    const card = sh.querySelector('.card');
    const ball = sh.querySelector('.ball');
    return {
      hostDisplay: host.style.display,
      hostZ: cs.zIndex,
      hostPos: cs.position,
      hostPE: cs.pointerEvents,
      cardDisplay: getComputedStyle(card).display,
      ballDisplay: getComputedStyle(ball).display,
      ballExpanded: ball.getAttribute('aria-expanded'),
      minTitle: sh.querySelector('.minbtn').getAttribute('title'),
      minLabel: sh.querySelector('.minbtn').getAttribute('aria-label')
    };
  });
  await page.evaluate(() => { document.querySelector('#ra-host').shadowRoot.querySelector('.minbtn').click(); });
  await page.waitForTimeout(150);
  const minimized = await metrics(page);
  const storedMin = await page.evaluate(() => JSON.parse(window.__ra.store.ra_state_v1 || '{}').panelOpen);
  await page.screenshot({ path: path.join(outDir, 'panel-rewards-chip-1440x900.png') });
  await page.evaluate(() => { document.querySelector('#ra-host').shadowRoot.querySelector('.ball').click(); });
  await page.waitForTimeout(150);
  const reopened = await metrics(page);
  const storedOpen = await page.evaluate(() => JSON.parse(window.__ra.store.ra_state_v1 || '{}').panelOpen);
  result.visibilityRewards = {
    first: { cardShown: first.cardShown, ballShown: first.ballShown, inside: first.inside, overflow: first.overflow, ballExpanded: first.ballExpanded },
    host: hostInfo,
    minimized: { cardShown: minimized.cardShown, ballShown: minimized.ballShown, ballExpanded: minimized.ballExpanded, stored: storedMin, ballInside: minimized.ballInside },
    reopened: { cardShown: reopened.cardShown, ballShown: reopened.ballShown, stored: storedOpen, inside: reopened.inside, overflow: reopened.overflow }
  };
  await ctx.close();
}

// 9b) Bing page: chip only by default, click opens the panel, minimize closes it.
{
  const { ctx, page } = await pageFor(1440, 900, { goal: GOAL, url: 'https://www.bing.com/search?q=weather+today', wait: 1600 });
  const first = await metrics(page);
  await page.screenshot({ path: path.join(outDir, 'panel-bing-chip-1440x900.png') });
  await page.evaluate(() => { document.querySelector('#ra-host').shadowRoot.querySelector('.ball').click(); });
  await page.waitForTimeout(150);
  const opened = await metrics(page);
  const storedOpen = await page.evaluate(() => JSON.parse(window.__ra.store.ra_state_v1 || '{}').panelOpen);
  await page.screenshot({ path: path.join(outDir, 'panel-bing-open-1440x900.png') });
  await page.evaluate(() => { document.querySelector('#ra-host').shadowRoot.querySelector('.minbtn').click(); });
  await page.waitForTimeout(150);
  const closed = await metrics(page);
  const storedClosed = await page.evaluate(() => JSON.parse(window.__ra.store.ra_state_v1 || '{}').panelOpen);
  result.visibilityBing = {
    first: { cardShown: first.cardShown, ballShown: first.ballShown, ballInside: first.ballInside, ballExpanded: first.ballExpanded, hostDisplay: first.hostDisplay },
    opened: { cardShown: opened.cardShown, ballShown: opened.ballShown, stored: storedOpen, inside: opened.inside, overflow: opened.overflow },
    closed: { cardShown: closed.cardShown, ballShown: closed.ballShown, stored: storedClosed, ballExpanded: closed.ballExpanded }
  };
  await ctx.close();
}

// 9c) Bing search page while a run is active: the panel folds into the chip
// unless the user opens it there.
{
  const state = JSON.stringify({ running: true, mode: 'desktop', desktopCount: 5, mobileCount: 0, progress: { desktop: 1, mobile: 0 }, panelOpen: true });
  const { ctx, page } = await pageFor(1440, 900, { goal: GOAL, url: 'https://www.bing.com/search?q=weather+today', state: state, wait: 1200 });
  const folded = await metrics(page);
  await page.evaluate(() => { document.querySelector('#ra-host').shadowRoot.querySelector('.ball').click(); });
  await page.waitForTimeout(150);
  const opened = await metrics(page);
  result.visibilitySearch = {
    folded: { cardShown: folded.cardShown, ballShown: folded.ballShown, ballExpanded: folded.ballExpanded },
    opened: { cardShown: opened.cardShown, ballShown: opened.ballShown, inside: opened.inside, overflow: opened.overflow }
  };
  await ctx.close();
}

// 9e) 2.57.0: Bing page with the flyout JSON and the Rewards site goal: the
// panel shows the site goal, the Daily set cards, the doubled search plan,
// the protection off chip and the check-in partners in order.
{
  const { ctx, page } = await pageFor(1440, 900, { goal: null, url: 'https://www.bing.com/search?q=weather+today', flyout: true, siteGoalHtml: siteGoalHtml(), wait: 2400 });
  await page.evaluate(() => { document.querySelector('#ra-host').shadowRoot.querySelector('.ball').click(); });
  await page.waitForTimeout(200);
  await page.evaluate(() => { document.querySelector('#ra-host').shadowRoot.querySelector('.uimode').click(); });
  await page.waitForTimeout(300);
  const m = await metrics(page);
  await page.screenshot({ path: path.join(outDir, 'panel-flyout-advanced-1440x900.png') });
  result.flyout = {
    goalName: m.goalName, goalText: m.goalText, goalWorth: m.goalWorth, plan: m.planLine,
    dailyItems: m.dailyItems, streakChips: m.streakChips, stats: m.text.includes('9,346 pts'),
    overflow: m.overflow, inside: m.inside,
    valueTitles: m.valueTitles, valueRates: m.valueRates, valueSubs: m.valueSubs, valueTip: m.valueTip,
    historySum: m.historySum, historyWeeks: m.historyWeeks,
    goalCouponShown: m.goalCouponShown, goalCoupon: m.goalCoupon, goalReadyShown: m.goalReadyShown, goalReady: m.goalReady
  };
  await ctx.close();
}

// 9f) 2.62.0: Bing page with the flyout Keep earning cards, the Level up
// tasks and the used-up streak protection: the goals list shows the Keep
// earning and Level up groups, the plan line counts the keep earning cards,
// the points left include them and the protection chip says used up.
{
  const fly = FLYOUT();
  const li = fly.userInfo.promotions.find((p) => p.name === 'level_info');
  Object.assign(li.attributes, {
    hva_dailyset_display: 'True', hva_dailyset_days: '5', hva_dailyset_days_max: '7', hva_dailyset_completed_amount: '3', hva_dailyset_completed_max: '4',
    hva_dailystreaks_bing_display: 'True', hva_dailystreaks_bing_days: '1', hva_dailystreaks_bing_days_max: '7',
    hva_dailystreaks_mobile_display: 'True', hva_dailystreaks_mobile_days: '0', hva_dailystreaks_mobile_days_max: '7',
    hva_dse_display: 'True', hva_dse_days: '0', hva_dse_days_max: '14',
    hva_gamepass_display: 'True', hva_gamepass_completed: 'False', hva_gamepass_completed_amount: '0', hva_gamepass_completed_max: '1',
    hva_mastercard_display: 'True', hva_mastercard_completed: 'False', hva_mastercard_completed_amount: '0', hva_mastercard_completed_max: '1'
  });
  fly.userInfo.promotions.push(
    { name: 'WW_Rewards_locked_level2_Dec26w4_offer1', attributes: { type: 'urlreward', offerid: 'WW_Rewards_locked_level2_Dec26w4_offer1', title: 'The roots of hip hop', max: '15', complete: 'False', destination: 'https://www.bing.com/search?q=history+of+hip+hop&form=ML2W4J' } },
    { name: 'ENstar_Rewards_DailyGlobalOffer_Evergreen_Wednesday', attributes: { type: 'urlreward', offerid: 'ENstar_Rewards_DailyGlobalOffer_Evergreen_Wednesday', title: 'Quote of the day', max: '5', complete: 'False', destination: 'https://www.bing.com/search?q=Quote+of+the+day&form=ML2BFU' } },
    { name: 'ENstar_Rewards_DailyGlobalOffer_Evergreen_Monday', attributes: { type: 'urlreward', offerid: 'ENstar_Rewards_DailyGlobalOffer_Evergreen_Monday', title: 'Complete this puzzle', max: '5', complete: 'False', destination: 'https://www.bing.com/spotlight/imagepuzzle?form=ML2BF0' } },
    { name: 'ENstar_Rewards_DailyGlobalOffer_Evergreen_VerB_Locked_level2', attributes: { type: 'urlreward', offerid: 'ENstar_Rewards_DailyGlobalOffer_Evergreen_VerB_Locked_level2', title: 'Complete this puzzle', max: '10', complete: 'False', destination: 'https://www.bing.com/spotlight/imagepuzzle?form=ML2UXJ' } },
    { name: 'HVA_StreakProtectionUsedUp', attributes: { type: 'urlreward', offerid: 'HVA_StreakProtectionUsedUp_offer', title: 'HVA_StreakProtectionOn_UsedUpTitle', max: '0', complete: 'False' } }
  );
  const { ctx, page } = await pageFor(1440, 900, { goal: null, url: 'https://www.bing.com/search?q=weather+today', flyout: fly, wait: 2400 });
  await page.evaluate(() => { document.querySelector('#ra-host').shadowRoot.querySelector('.ball').click(); });
  await page.waitForTimeout(200);
  await page.evaluate(() => { document.querySelector('#ra-host').shadowRoot.querySelector('.uimode').click(); });
  await page.waitForTimeout(300);
  const m = await metrics(page);
  await page.screenshot({ path: path.join(outDir, 'panel-flyout-more-advanced-1440x900.png') });
  result.flyoutMore = {
    goals: m.goals, groups: m.goalGroups, plan: m.planLine, todayPts: m.todayPts, streakChips: m.streakChips,
    inside: m.inside, overflow: m.overflow
  };
  await ctx.close();
}

// 9h) 2.75.0/2.76.0: a quest with no open step waits 30 minutes: the /earn
// goals list shows the quest as waiting with the next look time, a quest
// with no wait stays pending, and the saved quest steps show the next step
// under the quest row.
{
  const until = Date.now() + 30 * 60000;
  const hhmm = (ts) => { const d = new Date(ts); return String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0'); };
  const pac = (() => { const parts = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Los_Angeles', year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(new Date()); const g = (t) => (parts.find((x) => x.type === t) || {}).value || ''; return g('year') + '-' + g('month') + '-' + g('day'); })();
  const questId = 'WW_pcparent_DiscordNitro3M_punchcard';
  const html = '<!doctype html><html><head><title>Earn - Microsoft Rewards</title></head><body><main><h1>Earn rewards</h1><p>Today\'s points 60</p><p>Bing search 0/200 +60</p><p>Daily streak 108</p><section id="quests">'
    + '<a class="group/ctrl cursor-pointer" href="/earn/quest/' + questId + '"><h3 class="text-globalBody2Strong">It\'s on us: 3-month trial of Discord Nitro</h3><div class="line-clamp-2 text-metadata">2/4 tasks</div></a>'
    + '<a class="group/ctrl cursor-pointer" href="/earn/quest/ENWW_pcparent_FY27_BingMonthlyPC_Dec_punchcard"><h3 class="text-globalBody2Strong">December trends to explore</h3><p class="text-metadata">50</p><div class="line-clamp-2 text-metadata">1/5 tasks</div></a>'
    + '</section></main></body></html>';
  const steps = { day: pac, byId: { [questId]: { at: Date.now(), steps: [
    { id: 'WW_pcchild2_urlreward_DiscordNitro3M_punchcard', title: 'Search on Bing on 5 of 7 days', status: 'open' },
    { id: 'WW_pcchild4_urlreward_DiscordNitro3M_punchcard', title: 'Claim your reward!', status: 'locked' }
  ] } } };
  const extra = { ra_punch_wait_v1: JSON.stringify({ day: pac, at: { [questId]: until } }), ra_quest_steps_v1: JSON.stringify(steps) };
  const { ctx, page } = await pageFor(1440, 900, { url: 'https://rewards.bing.com/earn', rewardsHtml: html, extra: extra, wait: 2600 });
  await page.evaluate(() => { const sh = document.querySelector('#ra-host').shadowRoot; const b = sh.querySelector('.ball'); if (b && sh.querySelector('.card') && sh.querySelector('.card').getAttribute('data-open') === 'false') b.click(); });
  await page.waitForTimeout(200);
  await page.evaluate(() => { const sh = document.querySelector('#ra-host').shadowRoot; const u = sh.querySelector('.uimode'); if (u && u.textContent === 'advanced') u.click(); });
  await page.waitForTimeout(300);
  const m = await metrics(page);
  await page.screenshot({ path: path.join(outDir, 'panel-earn-waiting-advanced-1440x900.png') });
  result.earnWait = { goals: m.goals, groups: m.goalGroups, next: hhmm(until), nextStep: 'Search on Bing on 5 of 7 days', links: m.gopen, inside: m.inside, overflow: m.overflow };
  await ctx.close();
}

// 9g) 2.63.0/2.64.0/2.65.0 + 3.0.9: Bing page with the flyout and the Bing app
// channel (dapi). 3.0.9 turns the app channel off (no Android token, no app
// posts, no app check-in), so only the flyout report claims the level-locked
// Keep earning cards; the goals list shows them done and has no Read to earn
// goal.
{
  const fly = FLYOUT();
  const todayDs = 'Gamification_DailySet_' + utcYmd(0) + '_Child1';
  const futureDs = 'Gamification_DailySet_' + utcYmd(1) + '_Child1';
  fly.channel = 'BingFlyout';
  fly.partnerId = 'BingRewards';
  fly.userId = 'B7520F';
  fly.userInfo.promotions.push(
    { name: 'WW_Rewards_locked_level2_Dec26w4_offer1', attributes: { type: 'urlreward', offerid: 'WW_Rewards_locked_level2_Dec26w4_offer1', title: 'The roots of hip hop', max: '15', complete: 'False', destination: 'https://www.bing.com/search?q=history+of+hip+hop' } },
    { name: 'WW_Rewards_locked_level2_Dec26w4_offer2', attributes: { type: 'urlreward', offerid: 'WW_Rewards_locked_level2_Dec26w4_offer2', title: 'Natural wonders', max: '15', complete: 'False', destination: 'https://www.bing.com/search?q=Torres+del+Paine' } },
    { name: 'ENstar_Rewards_DailyGlobalOffer_Evergreen_VerB_Locked_level2', attributes: { type: 'urlreward', offerid: 'ENstar_Rewards_DailyGlobalOffer_Evergreen_VerB_Locked_level2', title: 'Complete this puzzle', max: '10', complete: 'False', destination: 'https://www.bing.com/spotlight/imagepuzzle' } }
  );
  fly.flyoutResult = { morePromotions: [
    { name: 'WW_Rewards_locked_level2_Dec26w4_offer1', hash: 'h-hiphop', attributes: { offerid: 'WW_Rewards_locked_level2_Dec26w4_offer1' } },
    { name: 'WW_Rewards_locked_level2_Dec26w4_offer2', hash: 'h-wonders', attributes: { offerid: 'WW_Rewards_locked_level2_Dec26w4_offer2' } },
    { name: 'ENstar_Rewards_DailyGlobalOffer_Evergreen_VerB_Locked_level2', hash: 'h-puzzle', attributes: { offerid: 'ENstar_Rewards_DailyGlobalOffer_Evergreen_VerB_Locked_level2' } }
  ] };
  const dapi = {
    posts: [],
    reports: [],
    me: { code: 0, response: { balance: 10962, profile: { attributes: { country: 'us' } }, promotions: [
      { name: 'Gamification_Sapphire_DailyCheckIn_Promotion', attributes: { offerid: 'Gamification_Sapphire_DailyCheckIn', title: 'Daily check-in', type: 'checkin', max: '11760', progress: '1', complete: 'False' } },
      { name: 'ENstar_Rewards_DailyGlobalOffer_Evergreen_Wednesday', attributes: { offerid: 'ENstar_Rewards_DailyGlobalOffer_Evergreen_Wednesday', title: 'Quote of the day', type: 'urlreward', max: '5', progress: '0', complete: 'False', destination: 'https://www.bing.com/search?q=Quote+of+the+day' } },
      { name: 'WW_Bing_MonthlyFeaturedTopic_20261222_31', attributes: { offerid: 'WW_Bing_MonthlyFeaturedTopic_20261222_31', title: 'Ancient remedies', type: 'urlreward', max: '10', progress: '0', complete: 'False', destination: 'https://www.bing.com/search?q=Traditional+Chinese+Medicine' } },
      { name: todayDs, attributes: { offerid: todayDs, title: 'Upcoming live music events', type: 'urlreward', max: '10', progress: '0', complete: 'False' } },
      { name: futureDs, attributes: { offerid: futureDs, title: 'Upcoming sporting events', type: 'urlreward', max: '10', progress: '0', complete: 'False' } },
      { name: 'Sapphire_AppNewBonus_trending_offer', attributes: { offerid: 'Sapphire_AppNewBonus_trending_offer', title: 'Trending on Bing', type: 'sapphire', max: '10', progress: '0', complete: 'False' } },
      { name: 'ENUS_readarticle3_30points_Default', attributes: { offerid: 'ENUS_readarticle3_30points', title: 'Read and You Shall Be Rewarded', type: 'msnreadearn', max: '30', progress: '12', complete: 'False' } }
    ] } }
  };
  const { ctx, page } = await pageFor(1440, 900, { goal: null, url: 'https://www.bing.com/search?q=weather+today', flyout: fly, dapi: dapi, wait: 12000 });
  await page.evaluate(() => { document.querySelector('#ra-host').shadowRoot.querySelector('.ball').click(); });
  await page.waitForTimeout(200);
  await page.evaluate(() => { document.querySelector('#ra-host').shadowRoot.querySelector('.uimode').click(); });
  await page.waitForTimeout(300);
  const m = await metrics(page);
  const dbg = await page.evaluate(() => {
    const sh = document.querySelector('#ra-host').shadowRoot;
    const d = window.__ra.dapi || {};
    let tok = null;
    try { tok = JSON.parse(window.__ra.store.ra_dapi_v1 || 'null'); } catch (e) { tok = null; }
    return {
      posts: (d.posts || []).map((b) => ({ id: b.attributes && b.attributes.offerid, type: b.type, channel: b.channel })),
      reports: (d.reports || []).map((b) => ({ id: b.OfferId, hash: b.AuthKey, channel: b.Channel, partner: b.PartnerId, user: b.UserId })),
      token: tok ? { access: tok.access, refresh: tok.refresh } : null,
      checkin: window.__ra.store.ra_dapi_checkin_v1 || '',
      tried: window.__ra.store.ra_dapi_tried_v1 || '',
      flyTried: window.__ra.store.ra_flyout_tried_v1 || '',
      debug: sh.querySelector('.debugline') && sh.querySelector('.debugline').textContent
    };
  });
  await page.screenshot({ path: path.join(outDir, 'panel-flyout-dapi-advanced-1440x900.png') });
  result.dapi = {
    posts: dbg.posts, reports: dbg.reports, token: dbg.token, checkin: dbg.checkin, tried: dbg.tried, flyTried: dbg.flyTried, debug: dbg.debug,
    goals: m.goals, groups: m.goalGroups, todayPts: m.todayPts, plan: m.planLine,
    inside: m.inside, overflow: m.overflow
  };
  await ctx.close();
}

// 9d) Rewards page with loud page CSS: the host and the card keep their
// position, size and top z-index.
{
  const loud = '<!doctype html><html><head><meta charset="utf-8"><style>'
    + 'html{font-size:22px}body{margin:0;font-family:serif;color:#222;line-height:2}'
    + '*{box-sizing:border-box}div{max-width:100%}button{font-size:30px}'
    + 'header{position:fixed;top:0;left:0;right:0;height:64px;z-index:999999;background:#fff;border-bottom:2px solid #000}'
    + '</style></head><body><header>Rewards header</header><main><h1>Rewards</h1><p>Available points 9,346</p></main></body></html>';
  const { ctx, page } = await pageFor(1440, 900, { goal: GOAL, rewardsHtml: loud, wait: 1600 });
  const m = await metrics(page);
  const hostInfo = await page.evaluate(() => {
    const host = document.getElementById('ra-host');
    const cs = getComputedStyle(host);
    const sh = host.shadowRoot;
    const card = sh.querySelector('.card');
    const r = card.getBoundingClientRect();
    return {
      hostZ: cs.zIndex, hostPos: cs.position, hostPE: cs.pointerEvents,
      card: { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height) },
      cardZ: getComputedStyle(sh.querySelector('.wrap')).zIndex,
      cardFont: getComputedStyle(card).fontFamily,
      cardColor: getComputedStyle(card).color
    };
  });
  result.visibilityLoud = { cardShown: m.cardShown, ballShown: m.ballShown, inside: m.inside, overflow: m.overflow, host: hostInfo };
  await page.screenshot({ path: path.join(outDir, 'panel-rewards-loud-css-1440x900.png') });
  await ctx.close();
}

// 3c) 2.17.0: the hidden worker really closes itself. Three real popups opened
// with window.open (so window.close() is allowed, like in the browser):
//   finish  — the last search is credited, the run finishes, the popup closes;
//   captcha — a verification page pauses the run, the popup closes;
//   daily   — the daily-only worker is done, the popup closes.
// No Bing tab, timer or listener may stay behind.
{
  const challengeHtml = '<!doctype html><html><head><title>challenge</title></head><body><p>unusual traffic</p></body></html>';
  const openerHtml = '<!doctype html><html><body>opener</body></html>';
  // Popups do not get Playwright init scripts (about:blank first), so the GM
  // stubs and the userscript are written into the popup HTML itself.
  const stubs = `(function () {
    var get = function (k, d) { try { var v = localStorage.getItem('gm:' + k); return v === null ? d : JSON.parse(v); } catch (e) { return d; } };
    var set = function (k, v) { try { localStorage.setItem('gm:' + k, JSON.stringify(v)); } catch (e) {} };
    window.GM_getValue = get; window.GM_setValue = set; window.GM_deleteValue = function (k) { try { localStorage.removeItem('gm:' + k); } catch (e) {} };
    window.GM_registerMenuCommand = function () {}; window.GM_notification = function () {};
    window.GM_openInTab = function () { return { close: function () {} }; };
    window.GM_xmlhttpRequest = function (o) { setTimeout(function () { o.onerror && o.onerror(); }, 5); };
    window.fetch = function () { return Promise.reject(new Error('offline in render')); };
    // 2.63.0: the hidden worker is a background tab (document.hidden true).
    // A visible tab never closes or blanks itself.
    try {
      Object.defineProperty(document, 'hidden', { configurable: true, get: function () { return true; } });
      Object.defineProperty(document, 'visibilityState', { configurable: true, get: function () { return 'hidden'; } });
    } catch (e) {}
  })();`;
  // 2.51.0: a function replacement keeps "$'" and "$&" inside the script
  // (e.g. let symbol = '$';) from being read as String.replace patterns.
  const withWorker = (html) => html.replace('</head>', () => '<script>' + stubs + '</script><script>window.__RA_GATE__=true;</script><script>' + source.replace(/<\/script>/g, '<\\/script>') + '</script></head>');
  const ctx = await browser.newContext({ viewport: { width: 1000, height: 700 } });
  const early = [];
  ctx.on('page', (p) => { p.on('pageerror', (e) => early.push('pageerror: ' + e)); p.on('console', (m) => { if (m.type() === 'error') early.push('console: ' + m.text()); }); });
  await ctx.route('https://www.bing.com/**', (route) => {
    const u = route.request().url();
    if (u.includes('/search') && /captcha/.test(u)) return route.fulfill({ status: 200, contentType: 'text/html', body: withWorker(challengeHtml) });
    if (u.includes('/search')) return route.fulfill({ status: 200, contentType: 'text/html', body: withWorker(searchHtml) });
    return route.fulfill({ status: 200, contentType: 'text/html', body: openerHtml });
  });
  await ctx.route('https://rewards.bing.com/**', (route) => {
    const u = route.request().url();
    if (/[?&]ra=work/.test(u)) return route.fulfill({ status: 200, contentType: 'text/html', body: withWorker(rewardsHtml(false, false, false)) });
    return route.fulfill({ status: 200, contentType: 'text/html', body: openerHtml });
  });
  // 2.61.0: the Daily set day is the Bing day (Pacific), same as dailyDayKey
  // in the script. A local date breaks the seed between midnight and 2 AM CT.
  const todayKey = () => { const parts = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Los_Angeles', year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(new Date()); const g = (t) => (parts.find((x) => x.type === t) || {}).value || ''; return g('year') + '-' + g('month') + '-' + g('day'); };

  async function runCase(name, openerUrl, popupUrl, seed) {
    const opener = await ctx.newPage();
    await opener.goto(openerUrl, { waitUntil: 'domcontentloaded' });
    await opener.evaluate((s) => {
      const set = (k, v) => localStorage.setItem('gm:' + k, JSON.stringify(v));
      set('ra_state_v1', JSON.stringify(s));
      set('ra_state_ping', s.workTabPing || 0);
    }, seed);
    const pop = ctx.waitForEvent('page');
    await opener.evaluate((u) => { window.open(u, 'rewards_automator_work', 'popup=yes,width=900,height=700,left=-32000,top=-32000'); }, popupUrl);
    const popup = await pop;
    const perrs = [];
    popup.on('pageerror', (e) => perrs.push(String(e)));
    popup.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') perrs.push(m.text()); });
    let closed = false;
    const closedP = new Promise((res) => {
      popup.on('close', () => { closed = true; res(true); });
      setTimeout(() => res(closed), 7000);
    });
    await Promise.race([closedP, popup.waitForLoadState('domcontentloaded').catch(() => {})]);
    await closedP;
    await opener.waitForTimeout(400);
    let dbg = null;
    try { dbg = await popup.evaluate(() => ({ gm: typeof window.GM_getValue, search: location.search, keys: Object.keys(localStorage), ra: typeof window.__raDbg })); } catch (e) { dbg = { err: String(e) }; }
    dbg.early = early.slice(-4);
    const st = await opener.evaluate(() => { let v = JSON.parse(localStorage.getItem('gm:ra_state_v1') || '{}'); if (typeof v === 'string') v = JSON.parse(v); return v || {}; });
    const ping = await opener.evaluate(() => { let v = JSON.parse(localStorage.getItem('gm:ra_state_ping') || '0'); if (typeof v === 'string') v = JSON.parse(v); return Number(v) || 0; });
    const pages = ctx.pages().length;
    result.workerClose[name] = { closed, perrs, dbg, url: popup.url(), pages, running: st.running === true, workTab: st.workTab === true, dailyOnly: st.dailyOnly === true, workTabPing: ping, closeRequested: Number(st.closeRequested) || 0, pending: st.pending || null, paused: st.paused || '' };
    await opener.close().catch(() => {});
  }

  const base = { mode: 'desktop', desktopCount: 1, mobileCount: 0, minMs: 8000, maxMs: 16000, autoDaily: false, progress: { desktop: 0, mobile: 0 }, nextAt: 0, breakUntil: 0, paused: '', used: { date: '', queries: [] }, collapsed: false, workTab: false, dailySet: { date: todayKey(), done: [], finished: true, current: null, nextClickAt: 0 } };
  await runCase('finish', 'https://www.bing.com/', 'https://www.bing.com/search?q=weather%20today&form=QBLH&ra=work', Object.assign({}, base, { running: true, dailyOnly: false, pending: { query: 'weather today', phase: 'desktop', at: Date.now(), deadlineAt: Date.now() + 45000, credited: false, tries: 0 } }));
  await runCase('captcha', 'https://www.bing.com/', 'https://www.bing.com/search?q=captcha%20check&form=QBLH&ra=work', Object.assign({}, base, { running: true, dailyOnly: false, pending: { query: 'captcha check', phase: 'desktop', at: Date.now(), deadlineAt: Date.now() + 45000, credited: false, tries: 0 } }));
  await runCase('daily', 'https://rewards.bing.com/', 'https://rewards.bing.com/?ra=work', Object.assign({}, base, { running: false, dailyOnly: true, workTabPing: Date.now() }));
  await ctx.close();
}

// 3d) 2.52.0: streak chips from the RSC payload (Advanced only, Simple stays
// clean) and the no-credit status line in the warn color.
{
  const streaks = { streaks: [
    { partner: 'BingSearch', completedDays: 3, totalDays: 7, isCurrentDayCompleted: true, isEnabled: true, dailyPoints: [5, 5, 5, 0, 0, 0, 0] },
    { partner: 'DailySet', completedDays: 5, totalDays: 7, isCurrentDayCompleted: false, isEnabled: true, dailyPoints: [5, 5, 5, 5, 5, 0, 0] },
    { partner: 'VisualSearch', completedDays: 1, totalDays: 7, isCurrentDayCompleted: false, isEnabled: true, dailyPoints: [5, 0, 0, 0, 0, 0, 0] }
  ] };
  const streakHtml = rewardsHtml(true, false, false).replace('</head>', () => '<script>self.__next_f=self.__next_f||[];self.__next_f.push([1,' + JSON.stringify(JSON.stringify(streaks)) + '])</script></head>');
  const { ctx, page } = await pageFor(1440, 900, { rewardsHtml: streakHtml, wait: 1600 });
  const readRow = () => page.evaluate(() => {
    const sh = document.querySelector('#ra-host').shadowRoot;
    const row = sh.querySelector('.streakrow');
    const cs = row ? getComputedStyle(row) : null;
    return { hidden: !row || row.hidden, display: cs ? cs.display : '', chips: Array.from(sh.querySelectorAll('.streakrow .st')).map((n) => ({ text: n.textContent, done: n.classList.contains('done') })) };
  });
  const simple = await readRow();
  await page.evaluate(() => { document.querySelector('#ra-host').shadowRoot.querySelector('.uimode').click(); });
  await page.waitForTimeout(300);
  const advanced = await readRow();
  await page.screenshot({ path: path.join(outDir, 'panel-streaks-1440x900.png') });
  result.streaks = { simple, advanced };
  await ctx.close();
}
{
  const now = Date.now();
  const state = JSON.stringify({ autoDaily: false, lastNoCreditAt: now, autoCooldownUntil: now + 29 * 60000 });
  const { ctx, page } = await pageFor(1440, 900, { state: state, wait: 1600 });
  const st = await page.evaluate(() => {
    const sh = document.querySelector('#ra-host').shadowRoot;
    const s = sh.querySelector('.status');
    return { text: s.textContent, tone: s.getAttribute('data-tone') };
  });
  await page.screenshot({ path: path.join(outDir, 'panel-nocredit-1440x900.png') });
  await page.evaluate(() => { document.querySelector('#ra-host').shadowRoot.querySelector('.uimode').click(); });
  await page.waitForTimeout(250);
  const adv = await page.evaluate(() => {
    const s = document.querySelector('#ra-host').shadowRoot.querySelector('.status');
    return { text: s.textContent, tone: s.getAttribute('data-tone') };
  });
  result.noCredit = Object.assign({}, st, { advanced: adv });
  await ctx.close();
}

// 9i) 2.77.0: today's activity log (Advanced) and the last action line
// (Simple); a locked Explore card that says "Unlocks tomorrow" shows the
// unlock note instead of "locked".
{
  const pac = (() => { const parts = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Los_Angeles', year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(new Date()); const g = (t) => (parts.find((x) => x.type === t) || {}).value || ''; return g('year') + '-' + g('month') + '-' + g('day'); })();
  const now = Date.now();
  const log = { day: pac, items: [
    { at: now - 50 * 60000, text: 'Daily set: Daily poll', pts: 10 },
    { at: now - 40 * 60000, text: 'Explore: Bank smarter', pts: 10 },
    { at: now - 30 * 60000, text: 'More activity: Quote of the day', pts: 5 },
    { at: now - 20 * 60000, text: 'Claim', pts: 423 },
    { at: now - 10 * 60000, text: 'App check-in', pts: 5 },
    { at: now - 5 * 60000, text: 'Read to earn', pts: 3 },
    { at: now - 2 * 60000, text: 'Searches: 40 searches', pts: 200 }
  ] };
  const html = '<!doctype html><html><head><title>Earn - Microsoft Rewards</title></head><body><main><h1>Earn rewards</h1><p>Today\'s points 656</p><p>Bing search 0/200 +60</p><p>Daily streak 108</p><section id="exploreonbing">'
    + '<a class="group/ctrl cursor-pointer" href="/earn?rwAutoFlyout=exb"><h3 class="text-globalBody2Strong">Take off soon</h3><p class="text-metadata">10</p><div class="line-clamp-2 text-metadata">Unlocks tomorrow</div></a>'
    + '<a class="group/ctrl cursor-pointer" href="/earn?rwAutoFlyout=exb"><h3 class="text-globalBody2Strong">Park with ease</h3><p class="text-metadata">10</p><div class="line-clamp-2 text-metadata">Unlocks tomorrow</div></a>'
    + '</section></main></body></html>';
  const extra = { ra_actlog_v1: JSON.stringify(log) };
  const { ctx, page } = await pageFor(1440, 900, { url: 'https://rewards.bing.com/earn', rewardsHtml: html, extra: extra, wait: 2600 });
  await page.evaluate(() => { const sh = document.querySelector('#ra-host').shadowRoot; const b = sh.querySelector('.ball'); if (b && sh.querySelector('.card') && sh.querySelector('.card').getAttribute('data-open') === 'false') b.click(); });
  await page.waitForTimeout(200);
  const simple = await page.evaluate(() => {
    const sh = document.querySelector('#ra-host').shadowRoot;
    const la = sh.querySelector('.lastact');
    const al = sh.querySelector('.actlog');
    const shown = (n) => !!n && !n.hidden && n.getClientRects().length > 0;
    return { lastAct: la ? la.textContent : '', lastActShown: shown(la), logShown: shown(al),
      reportShown: shown(sh.querySelector('.reportcard')),
      reportPts: sh.querySelector('.reportcard .rc-val.pts') && sh.querySelector('.reportcard .rc-val.pts').textContent,
      reportDone: sh.querySelector('.reportcard .rc-val.done') && sh.querySelector('.reportcard .rc-val.done').textContent,
      reportSaved: sh.querySelector('.reportcard .rc-val.saved') && sh.querySelector('.reportcard .rc-val.saved').textContent,
      reportItems: Array.from(sh.querySelectorAll('.reportcard .rc-item')).map((n) => n.textContent),
      reportItemPts: Array.from(sh.querySelectorAll('.reportcard .rc-item')).map((n) => n.getAttribute('data-pts') || ''),
      reportTitle: sh.querySelector('.reportcard') && sh.querySelector('.reportcard').title };
  });
  await page.screenshot({ path: path.join(outDir, 'panel-actlog-simple-1440x900.png') });
  await page.evaluate(() => { const sh = document.querySelector('#ra-host').shadowRoot; const u = sh.querySelector('.uimode'); if (u && u.textContent === 'advanced') u.click(); });
  await page.waitForTimeout(300);
  const adv = await page.evaluate(() => {
    const sh = document.querySelector('#ra-host').shadowRoot;
    const al = sh.querySelector('.actlog');
    const la = sh.querySelector('.lastact');
    const shown = (n) => !!n && !n.hidden && n.getClientRects().length > 0;
    const rows = al ? Array.from(al.querySelectorAll('.actrow')).map((r) => r.textContent) : [];
    const head = al && al.querySelector('.actlog-head') ? al.querySelector('.actlog-head').textContent : '';
    return { logShown: shown(al), lastActShown: shown(la), head: head, rows: rows, goals: Array.from(sh.querySelectorAll('.gitem')).map((g) => g.textContent) };
  });
  const m = await metrics(page);
  await page.screenshot({ path: path.join(outDir, 'panel-actlog-advanced-1440x900.png') });
  result.actLog = { simple: simple, adv: adv, goals: m.goals, inside: m.inside, overflow: m.overflow };
  await ctx.close();
}

// 9j) 2.78.0: the week points pill, the open redeem page link when the goal is
// reached, and the run daily tasks now button (Advanced only).
{
  const { ctx, page } = await pageFor(1440, 900, { goal: { kind: 'custom', id: 'custom', title: 'My goal', points: 8000 }, wait: 2200 });
  await page.evaluate(() => { const sh = document.querySelector('#ra-host').shadowRoot; const b = sh.querySelector('.ball'); if (b && sh.querySelector('.card') && sh.querySelector('.card').getAttribute('data-open') === 'false') b.click(); });
  await page.waitForTimeout(200);
  const simple = await page.evaluate(() => {
    const sh = document.querySelector('#ra-host').shadowRoot;
    const shown = (n) => !!n && !n.hidden && n.getClientRects().length > 0;
    const gr = sh.querySelector('.goal-redeem');
    const rdy = sh.querySelector('.goal-ready');
    const pct = sh.querySelector('.goal-pct');
    return { ui: sh.querySelector('.card').getAttribute('data-ui'), redeemShown: shown(gr), redeemHref: gr ? gr.getAttribute('href') : '', redeemText: gr ? gr.textContent : '', redeemTarget: gr ? gr.getAttribute('target') : '', runNowShown: shown(sh.querySelector('.runnow')), weekPtsShown: shown(sh.querySelector('.wkpts')), goalText: sh.querySelector('.goal-text') ? sh.querySelector('.goal-text').textContent : '', goalReadyShown: shown(rdy), goalReady: rdy ? rdy.textContent : '', goalReadyKind: rdy ? rdy.getAttribute('data-ready') : '', goalPctShown: shown(pct), goalPct: pct ? pct.textContent : '', goalPickShown: shown(sh.querySelector('.goal-pick')), goalForecastShown: shown(sh.querySelector('.goal-forecast')), todayPlanShown: shown(sh.querySelector('.todayplan')), todayPlanItems: Array.from(sh.querySelectorAll('.todayplan .tp-item')).map((n) => n.textContent), todayPlanPts: Array.from(sh.querySelectorAll('.todayplan .tp-item')).map((n) => n.getAttribute('data-pts') || ''), todayPlanBadges: Array.from(sh.querySelectorAll('.todayplan .tp-pts')).map((n) => n.textContent), todayPlanGoalShown: shown(sh.querySelector('.todayplan .tp-goal')), todayPlanGoalKind: sh.querySelector('.todayplan .tp-goal') ? sh.querySelector('.todayplan .tp-goal').getAttribute('data-kind') : '', todayPlanGoalText: sh.querySelector('.todayplan .tp-goal-text') ? sh.querySelector('.todayplan .tp-goal-text').textContent : '', todayPlanGoalSub: sh.querySelector('.todayplan .tp-goal-sub') ? sh.querySelector('.todayplan .tp-goal-sub').textContent : '' };
  });
  await page.screenshot({ path: path.join(outDir, 'panel-week-redeem-simple-1440x900.png') });
  await page.evaluate(() => { const sh = document.querySelector('#ra-host').shadowRoot; const u = sh.querySelector('.uimode'); if (u && u.textContent === 'advanced') u.click(); });
  await page.waitForTimeout(300);
  const adv = await page.evaluate(() => {
    const sh = document.querySelector('#ra-host').shadowRoot;
    const shown = (n) => !!n && !n.hidden && n.getClientRects().length > 0;
    const gr = sh.querySelector('.goal-redeem');
    const rn = sh.querySelector('.runnow');
    const wp = sh.querySelector('.wkpts');
    const ws = sh.querySelector('.weekstrip');
    const rdy = sh.querySelector('.goal-ready');
    return { ui: sh.querySelector('.card').getAttribute('data-ui'), redeemShown: shown(gr), redeemHref: gr ? gr.getAttribute('href') : '', runNowShown: shown(rn), runNowText: rn ? rn.textContent : '', runNowBeforeAuto: !!(rn && rn.nextElementSibling && rn.nextElementSibling.classList.contains('autoday') && !rn.nextElementSibling.classList.contains('runnow')), weekPtsShown: shown(wp), weekPts: wp ? wp.textContent : '', weekTitle: ws ? ws.title : '', weekNote: sh.querySelector('.weeknote') ? sh.querySelector('.weeknote').textContent : '', goalReadyShown: shown(rdy), goalReady: rdy ? rdy.textContent : '', goalReadyKind: rdy ? rdy.getAttribute('data-ready') : '', goalForecastShown: shown(sh.querySelector('.goal-forecast')), todayPlanShown: shown(sh.querySelector('.todayplan')) };
  });
  const runClick = await page.evaluate(() => {
    const sh = document.querySelector('#ra-host').shadowRoot;
    const rn = sh.querySelector('.runnow');
    rn.click();
    return { status: sh.querySelector('.status').textContent };
  });
  const m = await metrics(page);
  await page.screenshot({ path: path.join(outDir, 'panel-week-redeem-advanced-1440x900.png') });
  result.weekRedeem = { simple: simple, adv: adv, runClick: runClick, inside: m.inside, overflow: m.overflow };
  await ctx.close();
}

// 9j2) 2.91.0: the monthly coupon covers the last points of the goal: the
// notice says ready with your 200 pts coupon and the coupon link opens the
// redeem page; Advanced shows the coupon line.
{
  const { ctx, page } = await pageFor(1440, 900, { goal: { kind: 'custom', id: 'custom', title: 'My goal', points: 9500 }, url: 'https://www.bing.com/search?q=weather+today', flyout: true, wait: 2400 });
  await page.evaluate(() => { document.querySelector('#ra-host').shadowRoot.querySelector('.ball').click(); });
  await page.waitForTimeout(200);
  const simple = await metrics(page);
  await page.screenshot({ path: path.join(outDir, 'panel-coupon-simple-1440x900.png') });
  await page.evaluate(() => { document.querySelector('#ra-host').shadowRoot.querySelector('.uimode').click(); });
  await page.waitForTimeout(300);
  const adv = await metrics(page);
  await page.screenshot({ path: path.join(outDir, 'panel-coupon-advanced-1440x900.png') });
  result.coupon = {
    simple: { ui: simple.ui, goalName: simple.goalName, goalText: simple.goalText, goalPctShown: simple.goalPctShown, goalPct: simple.goalPct, goalPickShown: simple.goalPickShown, goalReadyShown: simple.goalReadyShown, goalReady: simple.goalReady, goalReadyKind: simple.goalReadyKind, goalCouponShown: simple.goalCouponShown, goalForecastShown: simple.goalForecastShown, goalRedeemShown: simple.goalRedeemShown, goalRedeemCouponShown: simple.goalRedeemCouponShown, goalRedeemCouponHref: simple.goalRedeemCouponHref, todayPlanShown: simple.todayPlanShown, todayPlanSum: simple.todayPlanSum, todayPlanItems: simple.todayPlanItems, todayPlanPts: simple.todayPlanPts, todayPlanBadges: simple.todayPlanBadges, todayPlanTitles: simple.todayPlanTitles, todayPlanGoalShown: simple.todayPlanGoalShown, todayPlanGoalKind: simple.todayPlanGoalKind, todayPlanGoalText: simple.todayPlanGoalText, todayPlanGoalSub: simple.todayPlanGoalSub, inside: simple.inside, overflow: simple.overflow },
    adv: { ui: adv.ui, goalName: adv.goalName, goalText: adv.goalText, goalPctShown: adv.goalPctShown, goalPickShown: adv.goalPickShown, goalReadyShown: adv.goalReadyShown, goalReady: adv.goalReady, goalReadyKind: adv.goalReadyKind, goalCouponShown: adv.goalCouponShown, goalCoupon: adv.goalCoupon, goalForecastShown: adv.goalForecastShown, goalRedeemShown: adv.goalRedeemShown, goalRedeemCouponShown: adv.goalRedeemCouponShown, goalRedeemCouponHref: adv.goalRedeemCouponHref, todayPlanShown: adv.todayPlanShown, inside: adv.inside, overflow: adv.overflow }
  };
  await ctx.close();
}

// 9j3) 2.91.0: Simple has a pick reward button that opens the goal form with
// the live catalog.
{
  const { ctx, page } = await pageFor(1440, 900, { goal: GOAL, wait: 2200 });
  const before = await metrics(page);
  await page.evaluate(() => { document.querySelector('#ra-host').shadowRoot.querySelector('.goal-pick').click(); });
  await page.waitForTimeout(250);
  const open = await metrics(page);
  await page.screenshot({ path: path.join(outDir, 'panel-goal-pick-simple-1440x900.png') });
  await page.evaluate(() => { document.querySelector('#ra-host').shadowRoot.querySelector('.goal-pick').click(); });
  await page.waitForTimeout(200);
  const closed = await metrics(page);
  result.goalPick = { before: { ui: before.ui, pickShown: before.goalPickShown, pickText: before.goalPickText, formShown: before.goalFormShown }, open: { formShown: open.goalFormShown, options: open.goalSelectOptions, pickShown: open.goalPickShown }, closed: { formShown: closed.goalFormShown } };
  await ctx.close();
}

// 9j4) 2.92.0: a failed daily task writes a retry note in today's history.
// Simple shows it as the last line in warn color; Advanced shows the retry
// row with its tag and the header counts actions and retries apart.
{
  const pac = (() => { const parts = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Los_Angeles', year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(new Date()); const g = (t) => (parts.find((x) => x.type === t) || {}).value || ''; return g('year') + '-' + g('month') + '-' + g('day'); })();
  const now = Date.now();
  const log = { day: pac, items: [
    { at: now - 12 * 60000, text: 'Daily set: Daily poll', pts: 10 },
    { at: now - 9 * 60000, text: 'Daily set: Daily poll did not count, retry #1', pts: 0, kind: 'retry' },
    { at: now - 6 * 60000, text: 'Claim', pts: 5 },
    { at: now - 2 * 60000, text: 'Explore: Park with ease failed, retry in 1 min', pts: 0, kind: 'retry' }
  ] };
  const html = '<!doctype html><html><head><title>Earn - Microsoft Rewards</title></head><body><main><h1>Earn rewards</h1><p>Today\'s points 60</p><p>Bing search 0/200 +60</p><p>Daily streak 108</p></main></body></html>';
  const { ctx, page } = await pageFor(1440, 900, { url: 'https://rewards.bing.com/earn', rewardsHtml: html, extra: { ra_actlog_v1: JSON.stringify(log) }, noClaim: true, wait: 2600 });
  await page.evaluate(() => { const sh = document.querySelector('#ra-host').shadowRoot; const b = sh.querySelector('.ball'); if (b && sh.querySelector('.card') && sh.querySelector('.card').getAttribute('data-open') === 'false') b.click(); });
  await page.waitForTimeout(200);
  const simple = await page.evaluate(() => {
    const sh = document.querySelector('#ra-host').shadowRoot;
    const la = sh.querySelector('.lastact');
    const shown = (n) => !!n && !n.hidden && n.getClientRects().length > 0;
    return { lastAct: la ? la.textContent : '', lastActShown: shown(la), lastActKind: la ? la.getAttribute('data-kind') : '', lastActColor: la ? getComputedStyle(la).color : '', logShown: shown(sh.querySelector('.actlog')) };
  });
  await page.screenshot({ path: path.join(outDir, 'panel-retry-simple-1440x900.png') });
  await page.evaluate(() => { const sh = document.querySelector('#ra-host').shadowRoot; const u = sh.querySelector('.uimode'); if (u && u.textContent === 'advanced') u.click(); });
  await page.waitForTimeout(300);
  const adv = await page.evaluate(() => {
    const sh = document.querySelector('#ra-host').shadowRoot;
    const al = sh.querySelector('.actlog');
    const rows = al ? Array.from(al.querySelectorAll('.actrow')).map((r) => ({ cls: r.className, text: r.textContent, tag: r.querySelector('.actr') ? r.querySelector('.actr').textContent : '' })) : [];
    const head = al && al.querySelector('.actlog-head') ? al.querySelector('.actlog-head').textContent : '';
    return { logShown: !!al && !al.hidden && al.getClientRects().length > 0, head: head, rows: rows };
  });
  const m = await metrics(page);
  await page.screenshot({ path: path.join(outDir, 'panel-retry-advanced-1440x900.png') });
  result.retryLog = { simple: simple, adv: adv, inside: m.inside, overflow: m.overflow };
  await ctx.close();
}

// 9j5) 2.93.0: the export CSV button downloads the points history. Simple has
// the button in the weekly summary card, Advanced in the Points history block.
{
  const { ctx, page } = await pageFor(1440, 900, { wait: 2200 });
  const simpleBtn = await page.evaluate(() => { const sh = document.querySelector('#ra-host').shadowRoot; const b = sh.querySelector('.weekrecap .csvexport'); return b ? { shown: !b.hidden && b.getClientRects().length > 0, text: b.textContent } : null; });
  const [dl1] = await Promise.all([
    page.waitForEvent('download', { timeout: 8000 }),
    page.evaluate(() => { document.querySelector('#ra-host').shadowRoot.querySelector('.weekrecap .csvexport').click(); })
  ]);
  const name1 = dl1.suggestedFilename();
  const p1 = await dl1.path();
  const csv1 = fs.readFileSync(p1, 'utf8');
  await page.waitForTimeout(300);
  const simpleAfter = await page.evaluate(() => { const sh = document.querySelector('#ra-host').shadowRoot; const b = sh.querySelector('.weekrecap .csvexport'); return b ? b.textContent : ''; });
  await page.waitForTimeout(1900);
  await page.evaluate(() => { document.querySelector('#ra-host').shadowRoot.querySelector('.uimode').click(); });
  await page.waitForTimeout(300);
  const advBtn = await page.evaluate(() => { const sh = document.querySelector('#ra-host').shadowRoot; const b = sh.querySelector('.history .csvexport'); return b ? { shown: !b.hidden && b.getClientRects().length > 0, text: b.textContent } : null; });
  const [dl2] = await Promise.all([
    page.waitForEvent('download', { timeout: 8000 }),
    page.evaluate(() => { document.querySelector('#ra-host').shadowRoot.querySelector('.history .csvexport').click(); })
  ]);
  const name2 = dl2.suggestedFilename();
  const p2 = await dl2.path();
  const csv2 = fs.readFileSync(p2, 'utf8');
  const lines = csv1.replace(/^\ufeff/, '').split('\r\n').filter(Boolean);
  const m = await metrics(page);
  result.csvExport = {
    simpleBtn: simpleBtn, advBtn: advBtn, simpleAfter: simpleAfter,
    name1: name1, name2: name2, same: name1 === name2,
    bom: csv1.charCodeAt(0) === 0xFEFF,
    head: lines[0], count: lines.length, first: lines[1] || '', last: lines[lines.length - 1] || '',
    sameCsv: csv1 === csv2,
    inside: m.inside, overflow: m.overflow
  };
  await ctx.close();
}

// 9k) 2.79.0: the "+N earlier today" row is a button that opens the whole log
// (up to 40 rows) and "show less" goes back to the newest 8 rows.
{
  const pac = (() => { const parts = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Los_Angeles', year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(new Date()); const g = (t) => (parts.find((x) => x.type === t) || {}).value || ''; return g('year') + '-' + g('month') + '-' + g('day'); })();
  const now = Date.now();
  const items = [];
  for (let i = 0; i < 10; i += 1) items.push({ at: now - (60 - i * 5) * 60000, text: 'Action ' + i, pts: i === 9 ? 25 : 10 });
  const extra = { ra_actlog_v1: JSON.stringify({ day: pac, items: items }), ra_claims_v1: JSON.stringify([{ at: now - 86400000, points: 50, before: 11403, after: 11453, ok: true, verified: true }]) };
  const html = '<!doctype html><html><head><title>Earn - Microsoft Rewards</title></head><body><main><h1>Earn rewards</h1><p>Today\'s points 60</p><p>Bing search 0/200 +60</p><p>Daily streak 108</p></main></body></html>';
  const { ctx, page } = await pageFor(1440, 900, { url: 'https://rewards.bing.com/earn', rewardsHtml: html, extra: extra, noClaim: true, wait: 2600 });
  await page.evaluate(() => { const sh = document.querySelector('#ra-host').shadowRoot; const b = sh.querySelector('.ball'); if (b && sh.querySelector('.card') && sh.querySelector('.card').getAttribute('data-open') === 'false') b.click(); });
  await page.waitForTimeout(200);
  await page.evaluate(() => { const sh = document.querySelector('#ra-host').shadowRoot; const u = sh.querySelector('.uimode'); if (u && u.textContent === 'advanced') u.click(); });
  await page.waitForTimeout(300);
  const read = () => page.evaluate(() => {
    const sh = document.querySelector('#ra-host').shadowRoot;
    const al = sh.querySelector('.actlog');
    const rows = al ? Array.from(al.querySelectorAll('.actrow')).map((r) => r.textContent) : [];
    const more = al ? al.querySelector('.actrow.more') : null;
    const gc = sh.querySelector('.goal-claim');
    return { rows: rows, moreTag: more ? more.tagName : '', moreText: more ? more.textContent : '', moreExpanded: more ? more.getAttribute('aria-expanded') : '', goalClaim: gc ? gc.textContent : '', goalClaimHidden: !gc || gc.hidden || gc.getClientRects().length === 0 };
  });
  const collapsed = await read();
  await page.evaluate(() => { const sh = document.querySelector('#ra-host').shadowRoot; const m = sh.querySelector('.actlog .actrow.more'); if (m) m.click(); });
  await page.waitForTimeout(200);
  const expanded = await read();
  await page.screenshot({ path: path.join(outDir, 'panel-actlog-expand-advanced-1440x900.png') });
  await page.evaluate(() => { const sh = document.querySelector('#ra-host').shadowRoot; const m = sh.querySelector('.actlog .actrow.more'); if (m) m.click(); });
  await page.waitForTimeout(200);
  const back = await read();
  const m = await metrics(page);
  result.actLogExpand = { collapsed: collapsed, expanded: expanded, back: back, inside: m.inside, overflow: m.overflow };
  await ctx.close();
}

// 9l) 2.80.0: the rich flyout catalog wins over the /redeem page cards (no
// dollar titles), the Daily set line says done when the live numbers say
// done, and the hide done button hides the done goals and saves the choice.
{
  const fly = FLYOUT();
  fly.userInfo.promotions.forEach((p) => { if (p && p.attributes && p.attributes.daily_set_date) p.attributes.complete = 'True'; });
  const li = fly.userInfo.promotions.find((p) => p.name === 'level_info');
  Object.assign(li.attributes, {
    hva_dailyset_display: 'True', hva_dailyset_days: '5', hva_dailyset_days_max: '7', hva_dailyset_completed_amount: '3', hva_dailyset_completed_max: '4',
    hva_dailystreaks_bing_display: 'True', hva_dailystreaks_bing_days: '1', hva_dailystreaks_bing_days_max: '7',
    hva_dailystreaks_mobile_display: 'True', hva_dailystreaks_mobile_days: '0', hva_dailystreaks_mobile_days_max: '7',
    hva_dse_display: 'True', hva_dse_days: '0', hva_dse_days_max: '14',
    hva_gamepass_display: 'True', hva_gamepass_completed: 'False', hva_gamepass_completed_amount: '0', hva_gamepass_completed_max: '1',
    hva_mastercard_display: 'True', hva_mastercard_completed: 'False', hva_mastercard_completed_amount: '0', hva_mastercard_completed_max: '1'
  });
  fly.userInfo.promotions.push(
    { name: 'ENstar_Rewards_DailyGlobalOffer_Evergreen_Wednesday', attributes: { type: 'urlreward', offerid: 'ENstar_Rewards_DailyGlobalOffer_Evergreen_Wednesday', title: 'Quote of the day', max: '5', complete: 'False', destination: 'https://www.bing.com/search?q=Quote+of+the+day&form=ML2BFU' } }
  );
  const card = '"instrument":{"name":"RedeemGoalCard","data":{"isSignedIn":true,"children":"Your goal"}},"children":"Roblox 1050 Robux","value":9346,"maxValue":16750,"alt":"Roblox 1050 Robux"';
  const next = '"instrument":{"name":"OtherCard","value":1,"maxValue":2}';
  const redeemHtml = '<!doctype html><html><body>'
    + '<a href="/redeem/sku/000418000023?section=shop"><p>Microsoft Gift Cards – buy devices, games, and more!</p><p>5,000 pts</p><p>5,500</p></a>'
    + '<a href="/redeem/sku/000418000024?section=shop"><p>Xbox Gift Cards – buy games, add-ons, and more!</p><p>6,500 pts</p><p>7,000</p></a>'
    + '<script>self.__next_f.push([1,"{\\"href\\":\\"/redeem/sku/000418000051?section=shop\\",' + card.replace(/"/g, '\\"') + ',' + next.replace(/"/g, '\\"') + '}"])</script>'
    + '</body></html>';
  const { ctx, page } = await pageFor(1440, 900, { goal: null, flyout: fly, siteGoalHtml: redeemHtml, wait: 2600 });
  await page.evaluate(() => { document.querySelector('#ra-host').shadowRoot.querySelector('.uimode').click(); });
  await page.waitForTimeout(300);
  const first = await metrics(page);
  await page.screenshot({ path: path.join(outDir, 'panel-hide-done-advanced-1440x900.png') });
  await page.evaluate(() => { document.querySelector('#ra-host').shadowRoot.querySelector('.donebtn').click(); });
  await page.waitForTimeout(250);
  const hidden = await metrics(page);
  await page.screenshot({ path: path.join(outDir, 'panel-hide-done-hidden-1440x900.png') });
  const stored = await page.evaluate(() => JSON.parse(window.__ra.store.ra_state_v1 || '{}').hideDone);
  await page.evaluate(() => { document.querySelector('#ra-host').shadowRoot.querySelector('.donebtn').click(); });
  await page.waitForTimeout(250);
  const again = await metrics(page);
  result.hideDone = {
    first: { goals: first.goals, count: first.goals.length, doneBtn: first.doneBtnText, pressed: first.doneBtnPressed, shown: first.doneBtnShown, daily: first.dailyText, worth: first.goalWorth, drop: first.goalDrop },
    hidden: { goals: hidden.goals, count: hidden.goals.length, doneBtn: hidden.doneBtnText, pressed: hidden.doneBtnPressed, stored: stored },
    again: { count: again.goals.length, doneBtn: again.doneBtnText, pressed: again.doneBtnPressed }
  };
  await ctx.close();
}

// 9m) 2.81.0: the dashboard "Daily Set Activity: 0/3" streak card is not the
// Daily set: the RSC cards, the Completed page cards and the live flyout say
// 3/3 done, the streak chip reads "search 2/7", the 2x search cap chip shows,
// and the daily line tooltip shows tomorrow's cards.
{
  const fly = FLYOUT();
  fly.userInfo.balance = '11453';
  fly.userInfo.promotions.forEach((p) => { if (p && p.attributes && p.attributes.daily_set_date) p.attributes.complete = 'True'; });
  const tmr = (() => { const parts = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Los_Angeles', year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(new Date(Date.now() + 86400000)); const g = (t) => (parts.find((x) => x.type === t) || {}).value || ''; return g('month') + '/' + g('day') + '/' + g('year'); })();
  fly.userInfo.promotions.push(
    { attributes: { daily_set_date: tmr, complete: 'False', max: '10', title: 'Upcoming sporting events' } },
    { attributes: { daily_set_date: tmr, complete: 'False', max: '30', title: 'Warpspeed quiz' } },
    { attributes: { daily_set_date: tmr, complete: 'False', max: '10', title: 'Daily poll' } }
  );
  const li = fly.userInfo.promotions.find((p) => p.name === 'level_info');
  li.attributes.todays_points = '412';
  li.attributes.claimable_points_breakdown = '{"TotalClaimablePoints":0}';
  const ci = fly.userInfo.promotions.find((p) => p.attributes && p.attributes.type === 'daily_checkin');
  Object.assign(ci.attributes, { partner_bing_completed: 'True', partner_bing_currentStep: '2', partner_dset_completed: 'False', partner_dset_currentStep: '6', partner_sapphire_completed: 'True', partner_sapphire_currentStep: '2' });
  const sp = fly.userInfo.promotions.find((p) => p.attributes && p.attributes.type === 'StreakProtection');
  sp.attributes.streakCount = '110';
  fly.userInfo.catalogItems = [
    { name: '000400000253', price: 1465, attributes: { title: '$1.25 Microsoft Gift Card', category: 'Shop' } },
    { name: '000418000023', price: 5000, attributes: { title: 'Xbox gift card $5', category: 'Shop', variableItemPointsToCurrencyConversionRatio: '1000' } },
    { name: '000800000064', price: 13000, attributes: { title: '$10 Amazon.com Gift Card', category: 'Shop' } }
  ];
  const rsc = 'self.__next_f.push([1,"' + JSON.stringify({ dailySetItems: [
    { offerId: 'Gamification_DailySet_20261223_Child1', hash: 'a'.repeat(32), isCompleted: true, title: 'Upcoming live music events', points: 10 },
    { offerId: 'Gamification_DailySet_20261223_Child2', hash: 'b'.repeat(32), isCompleted: true, title: 'Know your celebrity news?', points: 10 },
    { offerId: 'Gamification_DailySet_20261223_Child3', hash: 'c'.repeat(32), isCompleted: true, title: 'Daily poll', points: 10 }
  ] }).replace(/"/g, '\\"') + '"]);';
  const card = (title, desc, href) => '<a href="' + href + '"><div><p class="line-clamp-3 text-globalBody2Strong">' + title + '</p><p class="line-clamp-3">' + desc + '</p><div><p class="text-metadata">10</p><div class="line-clamp-2 text-metadata">Completed</div></div></div></a>';
  const html = '<!doctype html><html><head><title>Dashboard - Microsoft Rewards</title></head><body>'
    + '<header><a href="https://rewards.bing.com/redeem"><p>Available points</p><p class="text-title1 font-semibold">11,453</p></a>'
    + '<button aria-expanded="false"><p>Today\'s points</p><p class="text-title1 font-semibold">412</p></button>'
    + '<div role="progressbar" aria-label="Bing search" aria-valuenow="200" aria-valuemax="200"></div></header>'
    + '<main><section id="dailyset"><h2>Daily set</h2><span>Resets in 11h</span><div class="grid">'
    + card('Upcoming live music events', 'Rock, pop, jazz, and more', 'https://www.bing.com/search?q=Concerts+near+me&form=ML2X9E')
    + card('Know your celebrity news?', 'Test your pop culture IQ', 'https://www.bing.com/rewards/checkuser?ru=quiz')
    + card('Daily poll', 'Pick your preference', 'https://www.bing.com/search?q=Daily+poll&form=dsetqu')
    + '</div></section>'
    + '<section><h3>Your activity</h3><p>Bing</p><p>Search: 1/1</p><p>Daily Set</p><p>Activity: 0/3</p></section>'
    + '<script>self.__next_f=self.__next_f||[];</script>'
    + '<script>' + rsc + '</script>'
    + '</main></body></html>';
  const { ctx, page } = await pageFor(1440, 900, { goal: null, rewardsHtml: html, flyout: fly, noClaim: true, wait: 2600 });
  await page.evaluate(() => { document.querySelector('#ra-host').shadowRoot.querySelector('.uimode').click(); });
  await page.waitForTimeout(300);
  const m = await metrics(page);
  await page.screenshot({ path: path.join(outDir, 'panel-daily-streak-fix-advanced-1440x900.png') });
  result.dailyFix = {
    daily: m.dailyText, dailyTitle: m.dailyTitle, dailyItems: m.dailyItems, stats: m.statsText, plan: m.planLine,
    streakChips: m.streakChips, goalName: m.goalName, goalText: m.goalText, goalWorth: m.goalWorth, inside: m.inside, overflow: m.overflow
  };
  await ctx.close();
}

// 9n) 2.81.0: a fresh Bing page with no saved goal: the flyout catalog lands
// before the balance, and the auto-picked goal is the cheapest reward above
// the real balance (13,000), not the cheapest reward (1,465).
{
  const fly = FLYOUT();
  fly.userInfo.balance = '11453';
  fly.userInfo.catalogItems = [
    { name: '000400000253', price: 1465, attributes: { title: '$1.25 Microsoft Gift Card', category: 'Shop' } },
    { name: '000418000023', price: 5000, attributes: { title: 'Xbox gift card $5', category: 'Shop', variableItemPointsToCurrencyConversionRatio: '1000' } },
    { name: '000800000064', price: 13000, attributes: { title: '$10 Amazon.com Gift Card', category: 'Shop' } }
  ];
  const li = fly.userInfo.promotions.find((p) => p.name === 'level_info');
  li.attributes.todays_points = '412';
  const { ctx, page } = await pageFor(1440, 900, { goal: null, url: 'https://www.bing.com/search?q=weather+today', flyout: fly, wait: 2400 });
  await page.evaluate(() => { document.querySelector('#ra-host').shadowRoot.querySelector('.ball').click(); });
  await page.waitForTimeout(200);
  const m = await metrics(page);
  await page.screenshot({ path: path.join(outDir, 'panel-goal-autopick-1440x900.png') });
  const storedGoal = await page.evaluate(() => JSON.parse(window.__ra.store.ra_goal_v1 || '{}'));
  result.goalAutoPick = { goalName: m.goalName, goalText: m.goalText, goalWorth: m.goalWorth, stored: storedGoal, inside: m.inside, overflow: m.overflow };
  await ctx.close();
}

// 9o) 2.82.0: the "Sweepstakes: Xbox Series X 500 pts" text is not a streak of
// 500, the 2026 "Your perks" cards are not offers, the site goal shows the
// catalog title, and the dashboard Daily set badge gives the card points.
{
  const fly = FLYOUT();
  fly.userInfo.balance = '11453';
  fly.userInfo.promotions.forEach((p) => { if (p && p.attributes && p.attributes.daily_set_date) p.attributes.complete = 'True'; });
  const li = fly.userInfo.promotions.find((p) => p.name === 'level_info');
  li.attributes.todays_points = '412';
  li.attributes.claimable_points_breakdown = '{"TotalClaimablePoints":0}';
  const sp = fly.userInfo.promotions.find((p) => p.attributes && p.attributes.type === 'StreakProtection');
  sp.attributes.streakCount = '110';
  fly.userInfo.catalogItems = [
    { name: '000400000253', price: 1465, attributes: { title: '$1.25 Microsoft Gift Card', category: 'Shop' } },
    { name: '000418000023', price: 5000, attributes: { title: 'Xbox gift card $5', category: 'Shop', variableItemPointsToCurrencyConversionRatio: '1000' } },
    { name: '000800000064', price: 13000, attributes: { title: '$10 Amazon.com Gift Card', category: 'Shop' } }
  ];
  const card = (title, desc, href) => '<a href="' + href + '"><div><p class="line-clamp-3 text-globalBody2Strong">' + title + '</p><p class="line-clamp-3">' + desc + '</p><div><p class="text-metadata text-fgCtrlOnImage">10</p><div class="line-clamp-2 text-metadata">Completed</div></div></div></a>';
  const html = '<!doctype html><html><head><title>Dashboard - Microsoft Rewards</title></head><body>'
    + '<header><a href="https://rewards.bing.com/redeem"><p>Available points</p><p class="text-title1 font-semibold">11,453</p></a>'
    + '<button aria-expanded="false"><p>Today\'s points</p><p class="text-title1 font-semibold">412</p></button>'
    + '<div role="progressbar" aria-label="Bing search" aria-valuenow="200" aria-valuemax="200"></div></header>'
    + '<main><section id="dailyset"><h2>Daily set</h2><div class="grid">'
    + card('Upcoming live music events', 'Rock, pop, jazz, and more', 'https://www.bing.com/search?q=Concerts+near+me&form=ML2X9E')
    + card('Know your celebrity news?', 'Test your pop culture IQ', 'https://www.bing.com/rewards/checkuser?ru=quiz')
    + card('Daily poll', 'Pick your preference', 'https://www.bing.com/search?q=Daily+poll&form=dsetqu')
    + '</div></section>'
    + '<section id="offers"><div class="min-h-22"><p>Your perks</p><p>The $2,000,000 USD Total Prize Drop is on NOW. Get a free entry.</p>'
    + '<div class="react-aria-Disclosure"><p>Up to 3,500 Points</p><p>Bing Star bonus</p><p>Earned last month: 50/3,500</p></div>'
    + '<div class="react-aria-Disclosure"><p>700 Points</p><p>Monthly level up bonus</p><p>Earned last month: 700/700</p></div>'
    + '<div class="react-aria-Disclosure"><p>350 Points</p><p>Default search bonus</p><p>Earned last month: Pending</p></div></div></section>'
    + '<section><h3>Your activity</h3><p>Daily streak</p><p>110 days</p><p>Sweepstakes: Xbox Series X 500 pts</p></section>'
    + '</main></body></html>';
  const card2 = '"instrument":{"name":"RedeemGoalCard","data":{"isSignedIn":true,"children":"Your goal"}},"children":"Amazon.com Gift Card","value":11453,"maxValue":13000,"alt":"Amazon.com Gift Card"';
  const next = '"instrument":{"name":"OtherCard","value":1,"maxValue":2}';
  const redeemHtml = '<!doctype html><html><body><script>self.__next_f.push([1,"{\\"href\\":\\"/redeem/sku/000800000064?section=shop\\",' + card2.replace(/"/g, '\\"') + ',' + next.replace(/"/g, '\\"') + '}"])</script></body></html>';
  const { ctx, page } = await pageFor(1440, 900, { goal: null, rewardsHtml: html, flyout: fly, siteGoalHtml: redeemHtml, noClaim: true, wait: 2600 });
  await page.evaluate(() => { document.querySelector('#ra-host').shadowRoot.querySelector('.uimode').click(); });
  await page.waitForTimeout(300);
  const m = await metrics(page);
  await page.screenshot({ path: path.join(outDir, 'panel-redeem-fixes-advanced-1440x900.png') });
  result.redeemFixes = {
    stats: m.statsText, daily: m.dailyText, dailyItems: m.dailyItems, dailyItemTitles: m.dailyItemTitles,
    goalName: m.goalName, goalText: m.goalText, goalWorth: m.goalWorth, inside: m.inside, overflow: m.overflow
  };
  await ctx.close();
}

// 9p) 2.83.0: the dashboard "Your activity" cards (Bing, Daily Set, Edge,
// Mobile App) are not goals, and the /earn live line has no fake pending
// names (Explore on Bing, Level up activities are already goals).
{
  const fly = FLYOUT();
  fly.userInfo.balance = '11453';
  fly.userInfo.promotions.forEach((p) => { if (p && p.attributes && p.attributes.daily_set_date) p.attributes.complete = 'True'; });
  const li = fly.userInfo.promotions.find((p) => p.name === 'level_info');
  li.attributes.todays_points = '412';
  li.attributes.claimable_points_breakdown = '{"TotalClaimablePoints":0}';
  const sp = fly.userInfo.promotions.find((p) => p.attributes && p.attributes.type === 'StreakProtection');
  sp.attributes.streakCount = '110';
  const ci = fly.userInfo.promotions.find((p) => p.attributes && p.attributes.type === 'daily_checkin');
  ci.attributes.partner_bing_completed = 'True'; ci.attributes.partner_bing_currentStep = '2'; ci.attributes.partner_bing_totalSteps = '7'; ci.attributes.partner_bing_points = '[5,5,5,5,5,5,100]'; ci.attributes.partner_bing_streakEnabled = 'True';
  ci.attributes.partner_dset_completed = 'False'; ci.attributes.partner_dset_currentStep = '6'; ci.attributes.partner_dset_totalSteps = '7'; ci.attributes.partner_dset_points = '[30,30,30,30,30,30,100]'; ci.attributes.partner_dset_streakEnabled = 'True';
  ci.attributes.partner_edge_completed = 'False'; ci.attributes.partner_edge_currentStep = '1'; ci.attributes.partner_edge_totalSteps = '7'; ci.attributes.partner_edge_points = '[5,10,20,30,40,80,120]'; ci.attributes.partner_edge_streakEnabled = 'True'; ci.attributes.partner_edge_toggleDescription = 'Deactivated';
  ci.attributes.partner_sapphire_completed = 'True'; ci.attributes.partner_sapphire_currentStep = '2'; ci.attributes.partner_sapphire_totalSteps = '7'; ci.attributes.partner_sapphire_points = '[5,5,10,10,15,15,50]'; ci.attributes.partner_sapphire_streakEnabled = 'True';
  fly.userInfo.catalogItems = [
    { name: '000400000253', price: 1465, attributes: { title: '$1.25 Microsoft Gift Card', category: 'Shop' } },
    { name: '000800000064', price: 13000, attributes: { title: '$10 Amazon.com Gift Card', category: 'Shop' } }
  ];
  const head = '<header><a href="https://rewards.bing.com/redeem"><p>Available points</p><p class="text-title1 font-semibold">11,453</p></a>'
    + '<button aria-expanded="false"><p>Today\'s points</p><p class="text-title1 font-semibold">412</p></button>'
    + '<div role="progressbar" aria-label="Bing search" aria-valuenow="200" aria-valuemax="200"></div></header>';
  const dcard = (title, desc, href) => '<a href="' + href + '"><div><p class="line-clamp-3 text-globalBody2Strong">' + title + '</p><p class="line-clamp-3">' + desc + '</p><div><p class="text-metadata text-fgCtrlOnImage">10</p><div class="line-clamp-2 text-metadata">Completed</div></div></div></a>';
  const actCard = (title, metas) => '<button class="group/ctrl"><p class="text-globalBody2Strong">' + title + '</p>' + metas.map((x) => '<p class="text-metadata">' + x + '</p>').join('') + '</button>';
  const dashHtml = '<!doctype html><html><head><title>Dashboard - Microsoft Rewards</title></head><body>' + head
    + '<main><section id="dailyset"><h2>Daily set</h2><div class="grid">'
    + dcard('Upcoming live music events', 'Rock, pop, jazz, and more', 'https://www.bing.com/search?q=Concerts+near+me&form=ML2X9E')
    + dcard('Know your celebrity news?', 'Test your pop culture IQ', 'https://www.bing.com/rewards/checkuser?ru=quiz')
    + dcard('Daily poll', 'Pick your preference', 'https://www.bing.com/search?q=Daily+poll&form=dsetqu')
    + '</div></section>'
    + '<section id="streaks"><h2>Your activity</h2><div class="grid">'
    + actCard('Bing', ['Search: 1/1', '2'])
    + actCard('Daily Set', ['Activity: 0/3', '5'])
    + actCard('Edge', ['How to activate'])
    + actCard('Mobile App', ['Check-in: 1/1', '2'])
    + '</div></section></main></body></html>';
  const { ctx, page } = await pageFor(1440, 900, { goal: null, rewardsHtml: dashHtml, flyout: fly, noClaim: true, wait: 2600 });
  await page.evaluate(() => { document.querySelector('#ra-host').shadowRoot.querySelector('.uimode').click(); });
  await page.waitForTimeout(300);
  const m = await metrics(page);
  await page.screenshot({ path: path.join(outDir, 'panel-dashboard-activity-fix-advanced-1440x900.png') });
  result.dashActivity = {
    goals: m.goals, goalGroups: m.goalGroups, liveText: m.liveText, liveMore: m.liveMore,
    goalName: m.goalName, inside: m.inside, overflow: m.overflow
  };
  await ctx.close();
}
{
  const fly = FLYOUT();
  fly.userInfo.balance = '11453';
  fly.userInfo.promotions.forEach((p) => { if (p && p.attributes && p.attributes.daily_set_date) p.attributes.complete = 'True'; });
  const li = fly.userInfo.promotions.find((p) => p.name === 'level_info');
  li.attributes.todays_points = '412';
  li.attributes.claimable_points_breakdown = '{"TotalClaimablePoints":0}';
  const sp = fly.userInfo.promotions.find((p) => p.attributes && p.attributes.type === 'StreakProtection');
  sp.attributes.streakCount = '110';
  const ci = fly.userInfo.promotions.find((p) => p.attributes && p.attributes.type === 'daily_checkin');
  ci.attributes.partner_bing_completed = 'True'; ci.attributes.partner_bing_currentStep = '2'; ci.attributes.partner_bing_totalSteps = '7'; ci.attributes.partner_bing_points = '[5,5,5,5,5,5,100]'; ci.attributes.partner_bing_streakEnabled = 'True';
  ci.attributes.partner_dset_completed = 'False'; ci.attributes.partner_dset_currentStep = '6'; ci.attributes.partner_dset_totalSteps = '7'; ci.attributes.partner_dset_points = '[30,30,30,30,30,30,100]'; ci.attributes.partner_dset_streakEnabled = 'True';
  ci.attributes.partner_edge_completed = 'False'; ci.attributes.partner_edge_currentStep = '1'; ci.attributes.partner_edge_totalSteps = '7'; ci.attributes.partner_edge_points = '[5,10,20,30,40,80,120]'; ci.attributes.partner_edge_streakEnabled = 'True'; ci.attributes.partner_edge_toggleDescription = 'Deactivated';
  ci.attributes.partner_sapphire_completed = 'True'; ci.attributes.partner_sapphire_currentStep = '2'; ci.attributes.partner_sapphire_totalSteps = '7'; ci.attributes.partner_sapphire_points = '[5,5,10,10,15,15,50]'; ci.attributes.partner_sapphire_streakEnabled = 'True';
  fly.userInfo.catalogItems = [
    { name: '000400000253', price: 1465, attributes: { title: '$1.25 Microsoft Gift Card', category: 'Shop' } },
    { name: '000800000064', price: 13000, attributes: { title: '$10 Amazon.com Gift Card', category: 'Shop' } }
  ];
  const head = '<header><a href="https://rewards.bing.com/redeem"><p>Available points</p><p class="text-title1 font-semibold">11,453</p></a>'
    + '<button aria-expanded="false"><p>Today\'s points</p><p class="text-title1 font-semibold">412</p></button>'
    + '<div role="progressbar" aria-label="Bing search" aria-valuenow="200" aria-valuemax="200"></div></header>';
  const eCard = (title, desc, pts, metas) => '<a class="group/ctrl cursor-pointer" href="https://www.bing.com/search?q=x"><h3 class="text-globalBody2Strong">' + title + '</h3><p class="line-clamp-2">' + desc + '</p>' + (pts ? '<p class="text-metadata">' + pts + '</p>' : '') + metas.map((x) => '<p class="text-metadata">' + x + '</p>').join('') + '</a>';
  const earnHtml2 = '<!doctype html><html><head><title>Earn - Microsoft Rewards</title></head><body>' + head
    + '<main><h1>Earn rewards</h1>'
    + '<section id="streaks"><h2>Streaks</h2>'
    + eCard('Bing Search Streak', 'Day 2 of 7 streak completed. Complete the next day to earn 5 points.', '5', ['100', 'Day 2/7', 'Search: 1/1'])
    + eCard('Daily Set Streak', 'Day 5 of 7 streak completed. Complete the next day to earn 30 points.', '+30', ['100', 'Day 6/7', 'Activity: 0/3'])
    + eCard('Edge Browsing Streak', 'How to activate', '', ['How to activate'])
    + eCard('Bing App Streak', 'Day 2 of 7 streak completed. Complete the next day to earn 10 points.', '5', ['50', 'Day 2/7', 'Check-in: 1/1'])
    + '</section>'
    + '<section id="exploreonbing"><h2>Explore on Bing</h2>'
    + eCard('Bank smarter', 'Search on Bing to explore banking tips', '+10', ['Completed'])
    + '</section>'
    + '<section id="levelup"><h2>Level up</h2>'
    + eCard('Level up activities', 'Complete activities this month', '', ['6/2 tasks'])
    + '</section>'
    + '<p>Explore on Bing</p><p>Level up activities</p>'
    + '</main></body></html>';
  const { ctx, page } = await pageFor(1440, 900, { goal: null, url: 'https://rewards.bing.com/earn', rewardsHtml: earnHtml2, flyout: fly, noClaim: true, wait: 2600 });
  await page.evaluate(() => { document.querySelector('#ra-host').shadowRoot.querySelector('.uimode').click(); });
  await page.waitForTimeout(300);
  const m = await metrics(page);
  await page.screenshot({ path: path.join(outDir, 'panel-earn-pending-fix-advanced-1440x900.png') });
  result.earnPending = {
    goals: m.goals, goalGroups: m.goalGroups, liveText: m.liveText, liveMore: m.liveMore,
    goalName: m.goalName, inside: m.inside, overflow: m.overflow
  };
  await ctx.close();
}

// 9q) 2.84.0: the dashboard "Mobile App / Check-in: 1/1" card is not the
// mobile search counter (ring 200 of 200 pts, Mobile 0/0, ball 200/200), the
// locked Explore cards say "unlocks tomorrow" on the dashboard too, the Daily
// Set Streak goal says "cards done" when the 3 cards are done, and the streak
// chips carry the prize from the RSC dailyPoints.
{
  const fly = FLYOUT();
  fly.userInfo.balance = '11453';
  fly.userInfo.promotions.forEach((p) => { if (p && p.attributes && p.attributes.daily_set_date) p.attributes.complete = 'True'; });
  const li = fly.userInfo.promotions.find((p) => p.name === 'level_info');
  li.attributes.todays_points = '412';
  li.attributes.claimable_points_breakdown = '{"TotalClaimablePoints":0}';
  const sp = fly.userInfo.promotions.find((p) => p.attributes && p.attributes.type === 'StreakProtection');
  sp.attributes.streakCount = '110';
  const srch = fly.userInfo.promotions.find((p) => p.attributes && p.attributes.type === 'search');
  srch.attributes.progress = '200'; srch.attributes.max = '200';
  const ci = fly.userInfo.promotions.find((p) => p.attributes && p.attributes.type === 'daily_checkin');
  ci.attributes.partner_bing_completed = 'True'; ci.attributes.partner_bing_currentStep = '2'; ci.attributes.partner_bing_totalSteps = '7'; ci.attributes.partner_bing_points = '[5,5,5,5,5,5,100]'; ci.attributes.partner_bing_streakEnabled = 'True';
  ci.attributes.partner_dset_completed = 'False'; ci.attributes.partner_dset_currentStep = '6'; ci.attributes.partner_dset_totalSteps = '7'; ci.attributes.partner_dset_points = '[30,30,30,30,30,30,100]'; ci.attributes.partner_dset_streakEnabled = 'True';
  ci.attributes.partner_edge_completed = 'False'; ci.attributes.partner_edge_currentStep = '1'; ci.attributes.partner_edge_totalSteps = '7'; ci.attributes.partner_edge_points = '[5,10,20,30,40,80,120]'; ci.attributes.partner_edge_streakEnabled = 'True'; ci.attributes.partner_edge_toggleDescription = 'Deactivated';
  ci.attributes.partner_sapphire_completed = 'True'; ci.attributes.partner_sapphire_currentStep = '2'; ci.attributes.partner_sapphire_totalSteps = '7'; ci.attributes.partner_sapphire_points = '[5,5,10,10,15,15,50]'; ci.attributes.partner_sapphire_streakEnabled = 'True';
  fly.userInfo.promotions.push(
    { name: 'ENUS_airlinetickets_exploreonbing_activation_Evergreen', attributes: { offerid: 'ENUS_airlinetickets_exploreonbing_activation_Evergreen', title: 'Take off soon\u200b', description: 'Search flights on Bing', max: '10', is_unlocked: 'False', complete: 'False', isInProgress: 'False', locked_category_criteria: 'tomorrow', destination: 'https://www.bing.com/search?q=flights' } },
    { name: 'ENUS_bankaccounts_exploreonbing_activation_Evergreen', attributes: { offerid: 'ENUS_bankaccounts_exploreonbing_activation_Evergreen', title: 'Bank smarter\u200b', description: 'Search banking tips on Bing', max: '10', is_unlocked: 'True', complete: 'True', isInProgress: 'True', locked_category_criteria: 'tomorrow', destination: 'https://www.bing.com/search?q=banking' } }
  );
  fly.userInfo.catalogItems = [
    { name: '000400000253', price: 1465, attributes: { title: '$1.25 Microsoft Gift Card', category: 'Shop' } },
    { name: '000800000064', price: 13000, attributes: { title: '$10 Amazon.com Gift Card', category: 'Shop' } }
  ];
  const head = '<header><a href="https://rewards.bing.com/redeem"><p>Available points</p><p class="text-title1 font-semibold">11,453</p></a>'
    + '<button aria-expanded="false"><p>Today\'s points</p><p class="text-title1 font-semibold">412</p></button>'
    + '<div role="progressbar" aria-label="Bing search" aria-valuenow="200" aria-valuemax="200"></div></header>';
  const dcard = (title, desc, href) => '<a href="' + href + '"><div><p class="line-clamp-3 text-globalBody2Strong">' + title + '</p><p class="line-clamp-3">' + desc + '</p><div><p class="text-metadata text-fgCtrlOnImage">10</p><div class="line-clamp-2 text-metadata">Completed</div></div></div></a>';
  const actCard = (title, metas) => '<button class="group/ctrl"><p class="text-globalBody2Strong">' + title + '</p>' + metas.map((x) => '<p class="text-metadata">' + x + '</p>').join('') + '</button>';
  const rsc = { streaks: [
    { partner: 'bing', activitiesCompleted: 1, activitiesTotal: 1, completedDays: 2, currentDay: 2, totalDays: 7, isCurrentDayCompleted: true, isEnabled: true, dailyPoints: [5, 5, 5, 5, 5, 5, 100] },
    { partner: 'dailyset', activitiesCompleted: 0, activitiesTotal: 3, completedDays: 5, currentDay: 5, totalDays: 7, isCurrentDayCompleted: false, isEnabled: true, dailyPoints: [30, 30, 30, 30, 30, 30, 100] },
    { partner: 'bingapp', activitiesCompleted: 1, activitiesTotal: 1, completedDays: 2, currentDay: 2, totalDays: 7, isCurrentDayCompleted: true, isEnabled: true, dailyPoints: [5, 5, 10, 10, 15, 15, 50] },
    { partner: 'edge', activitiesCompleted: 0, activitiesTotal: 30, completedDays: 0, currentDay: 1, totalDays: 7, isCurrentDayCompleted: false, isEnabled: false, dailyPoints: [5, 10, 20, 30, 40, 80, 120] }
  ] };
  const rscScript = '<script>self.__next_f=self.__next_f||[];self.__next_f.push([1,"' + JSON.stringify(rsc).replace(/\\/g, '\\\\').replace(/"/g, '\\"') + '"])</script>';
  const dashHtml = '<!doctype html><html><head><title>Dashboard - Microsoft Rewards</title></head><body>' + head
    + '<main><section id="dailyset"><h2>Daily set</h2><div class="grid">'
    + dcard('Upcoming live music events', 'Rock, pop, jazz, and more', 'https://www.bing.com/search?q=Concerts+near+me&form=ML2X9E')
    + dcard('Know your celebrity news?', 'Test your pop culture IQ', 'https://www.bing.com/rewards/checkuser?ru=quiz')
    + dcard('Daily poll', 'Pick your preference', 'https://www.bing.com/search?q=Daily+poll&form=dsetqu')
    + '</div></section>'
    + '<section id="streaks"><h2>Your activity</h2><div class="grid">'
    + actCard('Bing', ['Search: 1/1', '2'])
    + actCard('Daily Set', ['Activity: 0/3', '5'])
    + actCard('Edge', ['How to activate'])
    + actCard('Mobile App', ['Check-in: 1/1', '2'])
    + '</div></section></main>' + rscScript + '</body></html>';
  const { ctx, page } = await pageFor(1440, 900, { goal: null, rewardsHtml: dashHtml, flyout: fly, noClaim: true, wait: 2600 });
  await page.evaluate(() => { document.querySelector('#ra-host').shadowRoot.querySelector('.uimode').click(); });
  await page.waitForTimeout(300);
  const m = await metrics(page);
  await page.screenshot({ path: path.join(outDir, 'panel-dashboard-mobile-fix-advanced-1440x900.png') });
  result.dashMobileFix = {
    meterNum: m.meterNum, meterOf: m.meterOf, phaseDesk: m.phaseDesk, phaseMob: m.phaseMob, gball: m.gball, ballBadge: m.ballBadge,
    streakChips: m.streakChips, streakChipTitles: m.streakChipTitles,
    goals: m.goals, goalTitles: m.goalTitles, goalGroups: m.goalGroups, liveText: m.liveText, liveMore: m.liveMore,
    goalName: m.goalName, inside: m.inside, overflow: m.overflow
  };
  await ctx.close();
}

// 9r) 2.85.0: the dashboard page text has no "Lifetime points" label (badge
// lines like "1,997 lifetime points"): lifetime comes from the page RSC
// lifetimeEarn when the flight XHR fails. The flyout check-in partners
// outlook and visualsearch have streakEnabled False (not offered for this
// account): /redeem shows the same 4 streaks as the dashboard (no Outlook
// Streak / Visual Search Streak off rows), Edge stays off.
{
  const fly = FLYOUT();
  fly.userInfo.balance = '11458';
  fly.userInfo.promotions.forEach((p) => { if (p && p.attributes && p.attributes.daily_set_date) p.attributes.complete = 'True'; });
  const li = fly.userInfo.promotions.find((p) => p.name === 'level_info');
  li.attributes.todays_points = '417';
  li.attributes.claimable_points_breakdown = '{"TotalClaimablePoints":0}';
  const sp = fly.userInfo.promotions.find((p) => p.attributes && p.attributes.type === 'StreakProtection');
  sp.attributes.streakCount = '110';
  const srch = fly.userInfo.promotions.find((p) => p.attributes && p.attributes.type === 'search');
  srch.attributes.progress = '200'; srch.attributes.max = '200';
  const ci = fly.userInfo.promotions.find((p) => p.attributes && p.attributes.type === 'daily_checkin');
  Object.assign(ci.attributes, {
    partner_bing_completed: 'True', partner_bing_currentStep: '2', partner_bing_totalSteps: '7', partner_bing_points: '[5,5,5,5,5,5,100]', partner_bing_streakEnabled: 'True',
    partner_dset_completed: 'False', partner_dset_currentStep: '6', partner_dset_totalSteps: '7', partner_dset_points: '[30,30,30,30,30,30,100]', partner_dset_streakEnabled: 'True',
    partner_sapphire_completed: 'True', partner_sapphire_currentStep: '2', partner_sapphire_totalSteps: '7', partner_sapphire_points: '[5,5,10,10,15,15,50]', partner_sapphire_streakEnabled: 'True',
    partner_edge_completed: 'False', partner_edge_currentStep: '1', partner_edge_totalSteps: '7', partner_edge_points: '[5,10,20,30,40,80,120]', partner_edge_streakEnabled: 'True', partner_edge_toggleDescription: 'Deactivated',
    partner_outlook_completed: 'False', partner_outlook_currentStep: '1', partner_outlook_totalSteps: '7', partner_outlook_points: '[5,5,10,10,15,15,100]', partner_outlook_streakEnabled: 'False',
    partner_visualsearch_completed: 'False', partner_visualsearch_currentStep: '1', partner_visualsearch_totalSteps: '7', partner_visualsearch_points: '[5,5,10,10,15,15,100]', partner_visualsearch_streakEnabled: 'False'
  });
  fly.userInfo.catalogItems = [
    { name: '000400000253', price: 1465, attributes: { title: '$1.25 Microsoft Gift Card', category: 'Shop' } },
    { name: '000800000064', price: 13000, attributes: { title: '$10 Amazon.com Gift Card', category: 'Shop' } }
  ];
  const head = '<header><a href="https://rewards.bing.com/redeem"><p>Available points</p><p class="text-title1 font-semibold">11,458</p></a>'
    + '<button aria-expanded="false"><p>Today\'s points</p><p class="text-title1 font-semibold">417</p></button>'
    + '<div role="progressbar" aria-label="Bing search" aria-valuenow="200" aria-valuemax="200"></div></header>';
  const dcard = (title, desc, href) => '<a href="' + href + '"><div><p class="line-clamp-3 text-globalBody2Strong">' + title + '</p><p class="line-clamp-3">' + desc + '</p><div><p class="text-metadata text-fgCtrlOnImage">10</p><div class="line-clamp-2 text-metadata">Completed</div></div></div></a>';
  const actCard = (title, metas) => '<button class="group/ctrl"><p class="text-globalBody2Strong">' + title + '</p>' + metas.map((x) => '<p class="text-metadata">' + x + '</p>').join('') + '</button>';
  const rsc = { lifetimeEarn: 99208, streaks: [
    { partner: 'bing', activitiesCompleted: 1, activitiesTotal: 1, completedDays: 2, currentDay: 2, totalDays: 7, isCurrentDayCompleted: true, isEnabled: true, dailyPoints: [5, 5, 5, 5, 5, 5, 100] },
    { partner: 'dailyset', activitiesCompleted: 0, activitiesTotal: 3, completedDays: 5, currentDay: 5, totalDays: 7, isCurrentDayCompleted: false, isEnabled: true, dailyPoints: [30, 30, 30, 30, 30, 30, 100] },
    { partner: 'bingapp', activitiesCompleted: 1, activitiesTotal: 1, completedDays: 2, currentDay: 2, totalDays: 7, isCurrentDayCompleted: true, isEnabled: true, dailyPoints: [5, 5, 10, 10, 15, 15, 50] },
    { partner: 'edge', activitiesCompleted: 0, activitiesTotal: 30, completedDays: 0, currentDay: 1, totalDays: 7, isCurrentDayCompleted: false, isEnabled: false, dailyPoints: [5, 10, 20, 30, 40, 80, 120] }
  ] };
  const rscScript = '<script>self.__next_f=self.__next_f||[];self.__next_f.push([1,"' + JSON.stringify(rsc).replace(/\\/g, '\\\\').replace(/"/g, '\\"') + '"])</script>';
  const dashHtml = '<!doctype html><html><head><title>Dashboard - Microsoft Rewards</title></head><body>' + head
    + '<main><section id="dailyset"><h2>Daily set</h2><div class="grid">'
    + dcard('Upcoming live music events', 'Rock, pop, jazz, and more', 'https://www.bing.com/search?q=Concerts+near+me&form=ML2X9E')
    + dcard('Know your celebrity news?', 'Test your pop culture IQ', 'https://www.bing.com/rewards/checkuser?ru=quiz')
    + dcard('Daily poll', 'Pick your preference', 'https://www.bing.com/search?q=Daily+poll&form=dsetqu')
    + '</div></section>'
    + '<section id="streaks"><h2>Your activity</h2><div class="grid">'
    + actCard('Bing', ['Search: 1/1', '2'])
    + actCard('Daily Set', ['Activity: 0/3', '5'])
    + actCard('Edge', ['How to activate'])
    + actCard('Mobile App', ['Check-in: 1/1', '2'])
    + '</div></section>'
    + '<section id="badges"><p>1,997 lifetime points</p><p>8,088 lifetime points</p><p>35,000 lifetime points</p><p>99,208 / 441,975</p></section>'
    + '</main>' + rscScript + '</body></html>';
  const { ctx, page } = await pageFor(1440, 900, { goal: null, rewardsHtml: dashHtml, flyout: fly, noClaim: true, wait: 2600 });
  await page.evaluate(() => { document.querySelector('#ra-host').shadowRoot.querySelector('.uimode').click(); });
  await page.waitForTimeout(300);
  const m = await metrics(page);
  await page.screenshot({ path: path.join(outDir, 'panel-dashboard-lifetime-fix-advanced-1440x900.png') });
  result.dashLifetimeFix = {
    ptsLine: m.ptsLine, liveText: m.liveText, liveMore: m.liveMore,
    goals: m.goals, goalGroups: m.goalGroups, goalName: m.goalName, inside: m.inside, overflow: m.overflow
  };
  await ctx.close();
}
{
  const fly = FLYOUT();
  fly.userInfo.balance = '11458';
  fly.userInfo.promotions.forEach((p) => { if (p && p.attributes && p.attributes.daily_set_date) p.attributes.complete = 'True'; });
  const li = fly.userInfo.promotions.find((p) => p.name === 'level_info');
  li.attributes.todays_points = '417';
  li.attributes.claimable_points_breakdown = '{"TotalClaimablePoints":0}';
  const sp = fly.userInfo.promotions.find((p) => p.attributes && p.attributes.type === 'StreakProtection');
  sp.attributes.streakCount = '110';
  const srch = fly.userInfo.promotions.find((p) => p.attributes && p.attributes.type === 'search');
  srch.attributes.progress = '200'; srch.attributes.max = '200';
  const ci = fly.userInfo.promotions.find((p) => p.attributes && p.attributes.type === 'daily_checkin');
  Object.assign(ci.attributes, {
    partner_bing_completed: 'True', partner_bing_currentStep: '2', partner_bing_totalSteps: '7', partner_bing_points: '[5,5,5,5,5,5,100]', partner_bing_streakEnabled: 'True',
    partner_dset_completed: 'False', partner_dset_currentStep: '6', partner_dset_totalSteps: '7', partner_dset_points: '[30,30,30,30,30,30,100]', partner_dset_streakEnabled: 'True',
    partner_sapphire_completed: 'True', partner_sapphire_currentStep: '2', partner_sapphire_totalSteps: '7', partner_sapphire_points: '[5,5,10,10,15,15,50]', partner_sapphire_streakEnabled: 'True',
    partner_edge_completed: 'False', partner_edge_currentStep: '1', partner_edge_totalSteps: '7', partner_edge_points: '[5,10,20,30,40,80,120]', partner_edge_streakEnabled: 'True', partner_edge_toggleDescription: 'Deactivated',
    partner_outlook_completed: 'False', partner_outlook_currentStep: '1', partner_outlook_totalSteps: '7', partner_outlook_points: '[5,5,10,10,15,15,100]', partner_outlook_streakEnabled: 'False',
    partner_visualsearch_completed: 'False', partner_visualsearch_currentStep: '1', partner_visualsearch_totalSteps: '7', partner_visualsearch_points: '[5,5,10,10,15,15,100]', partner_visualsearch_streakEnabled: 'False'
  });
  fly.userInfo.catalogItems = [
    { name: '000400000253', price: 1465, attributes: { title: '$1.25 Microsoft Gift Card', category: 'Shop' } },
    { name: '000800000064', price: 13000, attributes: { title: '$10 Amazon.com Gift Card', category: 'Shop' } }
  ];
  const head = '<header><a href="https://rewards.bing.com/redeem"><p>Available points</p><p class="text-title1 font-semibold">11,458</p></a>'
    + '<button aria-expanded="false"><p>Today\'s points</p><p class="text-title1 font-semibold">417</p></button>'
    + '<div role="progressbar" aria-label="Bing search" aria-valuenow="200" aria-valuemax="200"></div></header>';
  const redeemHtml = '<!doctype html><html><head><title>Redeem - Microsoft Rewards</title></head><body>' + head
    + '<main><h1>Redeem rewards</h1><p>Amazon.com Gift Card</p></main></body></html>';
  const { ctx, page } = await pageFor(1440, 900, { goal: null, url: 'https://rewards.bing.com/redeem', rewardsHtml: redeemHtml, flyout: fly, noClaim: true, wait: 2600 });
  await page.evaluate(() => { document.querySelector('#ra-host').shadowRoot.querySelector('.uimode').click(); });
  await page.waitForTimeout(300);
  const m = await metrics(page);
  await page.screenshot({ path: path.join(outDir, 'panel-redeem-streaks-fix-advanced-1440x900.png') });
  result.redeemStreaksFix = {
    goals: m.goals, goalGroups: m.goalGroups, liveText: m.liveText, liveMore: m.liveMore,
    goalName: m.goalName, inside: m.inside, overflow: m.overflow
  };
  await ctx.close();
}

// 9s) 2.86.0: /earn gets the lifetime total from the flight XHR (/dashboard,
// read before the flyout fetch: the flyout answer clears the Rewards session
// cookie rn_S and then / redirects to /about with no data). The flyout comes
// from www.bing.com with GM_xmlhttpRequest on Rewards pages (the same-origin
// answer clears rn_S and the next click does a full sign-in redirect). The
// Star bonus goal row has thousands separators: 50/3,500.
{
  const fly = FLYOUT();
  fly.userInfo.balance = '11458';
  fly.userInfo.promotions.forEach((p) => { if (p && p.attributes && p.attributes.daily_set_date) p.attributes.complete = 'True'; });
  const li = fly.userInfo.promotions.find((p) => p.name === 'level_info');
  li.attributes.todays_points = '417';
  li.attributes.claimable_points_breakdown = '{"TotalClaimablePoints":0}';
  li.attributes.level = 'newLevel3';
  li.attributes.progress = '6523';
  li.attributes.max = '750';
  li.attributes.current_year_progress = '64317';
  li.attributes.level_up_actions_progress = '6';
  const sp = fly.userInfo.promotions.find((p) => p.attributes && p.attributes.type === 'StreakProtection');
  sp.attributes.streakCount = '110';
  sp.attributes.remainingDays = '0';
  sp.attributes.streakProtectionStatus = 'False';
  const srch = fly.userInfo.promotions.find((p) => p.attributes && p.attributes.type === 'search');
  srch.attributes.progress = '200'; srch.attributes.max = '200';
  const ci = fly.userInfo.promotions.find((p) => p.attributes && p.attributes.type === 'daily_checkin');
  Object.assign(ci.attributes, {
    activityProgress: '8', activity_max: '12', point_max: '1000',
    partner_bing_completed: 'True', partner_bing_currentStep: '2', partner_bing_totalSteps: '7', partner_bing_points: '[5,5,5,5,5,5,100]', partner_bing_streakEnabled: 'True',
    partner_dset_completed: 'False', partner_dset_currentStep: '6', partner_dset_totalSteps: '7', partner_dset_points: '[30,30,30,30,30,30,100]', partner_dset_streakEnabled: 'True',
    partner_sapphire_completed: 'True', partner_sapphire_currentStep: '2', partner_sapphire_totalSteps: '7', partner_sapphire_points: '[5,5,10,10,15,15,50]', partner_sapphire_streakEnabled: 'True',
    partner_edge_completed: 'False', partner_edge_currentStep: '1', partner_edge_totalSteps: '7', partner_edge_points: '[5,10,20,30,40,80,120]', partner_edge_streakEnabled: 'True', partner_edge_toggleDescription: 'Deactivated',
    partner_outlook_completed: 'False', partner_outlook_currentStep: '1', partner_outlook_totalSteps: '7', partner_outlook_points: '[5,5,10,10,15,15,100]', partner_outlook_streakEnabled: 'False',
    partner_visualsearch_completed: 'False', partner_visualsearch_currentStep: '1', partner_visualsearch_totalSteps: '7', partner_visualsearch_points: '[5,5,10,10,15,15,100]', partner_visualsearch_streakEnabled: 'False'
  });
  const sb = fly.userInfo.promotions.find((p) => p.attributes && p.attributes.type === 'streakbonus');
  sb.attributes.activity_max = '10'; sb.attributes.activity_progress = '6'; sb.attributes.description = '4 days left for your 150 point bonus';
  fly.userInfo.promotions.push({ name: 'Restructure_Weekly_Bonus_Flyout_HVA', attributes: { progress: '50', max: '3500', complete: 'False', description: 'Earn up to 3500 bonus points each month when you use Bing for genuine searches and follow our guidelines.' } });
  fly.userInfo.catalogItems = [
    { name: '000400000253', price: 1465, attributes: { title: '$1.25 Microsoft Gift Card', category: 'Shop' } },
    { name: '000800000064', price: 13000, attributes: { title: '$10 Amazon.com Gift Card', category: 'Shop' } }
  ];
  const head = '<header><a href="https://rewards.bing.com/redeem"><p>Available points</p><p class="text-title1 font-semibold">11,458</p></a>'
    + '<button aria-expanded="false"><p>Today\'s points</p><p class="text-title1 font-semibold">417</p></button>'
    + '<div role="progressbar" aria-label="Bing search" aria-valuenow="200" aria-valuemax="200"></div></header>';
  const earnHtml3 = '<!doctype html><html><head><title>Earn - Microsoft Rewards</title></head><body>' + head
    + '<main><h1>Earn rewards</h1><p>Daily set 3/3</p></main></body></html>';
  const rsc = { lifetimeEarn: 99208, streaks: [
    { partner: 'bing', activitiesCompleted: 1, activitiesTotal: 1, completedDays: 2, currentDay: 2, totalDays: 7, isCurrentDayCompleted: true, isEnabled: true, dailyPoints: [5, 5, 5, 5, 5, 5, 100] },
    { partner: 'dailyset', activitiesCompleted: 0, activitiesTotal: 3, completedDays: 5, currentDay: 5, totalDays: 7, isCurrentDayCompleted: false, isEnabled: true, dailyPoints: [30, 30, 30, 30, 30, 30, 100] },
    { partner: 'bingapp', activitiesCompleted: 1, activitiesTotal: 1, completedDays: 2, currentDay: 2, totalDays: 7, isCurrentDayCompleted: true, isEnabled: true, dailyPoints: [5, 5, 10, 10, 15, 15, 50] },
    { partner: 'edge', activitiesCompleted: 0, activitiesTotal: 30, completedDays: 0, currentDay: 1, totalDays: 7, isCurrentDayCompleted: false, isEnabled: false, dailyPoints: [5, 10, 20, 30, 40, 80, 120] }
  ] };
  const rscScript = '<script>self.__next_f=self.__next_f||[];self.__next_f.push([1,"' + JSON.stringify(rsc).replace(/\\/g, '\\\\').replace(/"/g, '\\"') + '"])</script>';
  const dashHtml = '<!doctype html><html><head><title>Dashboard - Microsoft Rewards</title></head><body><main><h1>Dashboard</h1></main>' + rscScript + '</body></html>';
  const { ctx, page } = await pageFor(1440, 900, { goal: null, url: 'https://rewards.bing.com/earn', rewardsHtml: earnHtml3, flyout: fly, dashHtml: dashHtml, noClaim: true, wait: 2600 });
  await page.evaluate(() => { document.querySelector('#ra-host').shadowRoot.querySelector('.uimode').click(); });
  await page.waitForTimeout(300);
  const m = await metrics(page);
  await page.screenshot({ path: path.join(outDir, 'panel-earn-lifetime-fix-advanced-1440x900.png') });
  result.earnLifetimeFix = {
    ptsLine: m.ptsLine, liveText: m.liveText, liveMore: m.liveMore,
    goals: m.goals, goalGroups: m.goalGroups, goalName: m.goalName, inside: m.inside, overflow: m.overflow
  };
  await ctx.close();
}

// 9t) 2.87.0: Simple mode shows the streak warning when the Bing day is close
// to its end. The UI pass keeps text selectable, numbers lined up, the panel
// scroll contained and the goal titles reachable in a tooltip.
{
  const pacKey = (ms) => { const p = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Los_Angeles', year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(new Date(ms)); const g = (t) => (p.find((x) => x.type === t) || {}).value || ''; return g('year') + '-' + g('month') + '-' + g('day'); };
  const resetAt = (ms) => { let lo = ms; let hi = ms + 26 * 3600000; const k = pacKey(ms); while (hi - lo > 1000) { const mid = Math.floor((lo + hi) / 2); if (pacKey(mid) === k) lo = mid; else hi = mid; } return hi; };
  const clockOffset = resetAt(Date.now()) - 30 * 60000 - Date.now();
  const fly = FLYOUT();
  const ci = fly.userInfo.promotions.find((p) => p.attributes && p.attributes.type === 'daily_checkin');
  ci.attributes.partner_bing_completed = 'False';
  ci.attributes.partner_bing_currentStep = '108';
  ci.attributes.partner_dset_completed = 'False';
  const { ctx, page } = await pageFor(1440, 900, { goal: null, url: 'https://rewards.bing.com/', flyout: fly, clockOffset, wait: 2600 });
  const m = await metrics(page);
  await page.screenshot({ path: path.join(outDir, 'panel-simple-streak-risk-1440x900.png') });
  result.streakRisk = {
    ui: m.ui, riskShown: m.riskLineShown, riskText: m.riskLineText, todayMetaShown: m.todayMetaShown,
    simpleStatShown: m.simpleStatShown, simpleStat: m.simpleStat,
    leftStatShown: m.leftStatShown, leftStat: m.leftStat,
    streakBarShown: m.streakBarShown, streakBarText: m.streakBarText, streakBarTone: m.streakBarTone,
    statusRole: m.statusRole, userSelect: m.cardUserSelect, overscroll: m.cardOverscroll, tabular: m.cardTabular,
    weekSumStreak: m.weekSumStreak, weekSumRisk: m.weekSumRisk, weekRecapShown: m.weekRecapShown, weekRecapStreak: m.weekRecapStreak, weekRecapStreakRisk: m.weekRecapStreakRisk, csvSimpleShown: m.csvSimpleShown,
    guardShown: m.guardShown, guardLevel: m.guardLevel, guardTitle: m.guardTitle, guardTime: m.guardTime, guardSub: m.guardSub,
    guardCards: m.guardCards, guardProt: m.guardProt, guardProtWarn: m.guardProtWarn, guardText: m.guardText,
    goalNameTitle: m.goalNameTitle, gtTitles: m.gtTitles, inside: m.inside, overflow: m.overflow
  };
  await ctx.close();
}

// 9u) 2.94.0: the Daily set guard: the streak is already kept by the searches
// (200/200) but the Daily set cards are still open and the Bing day ends in
// 30 minutes. Simple says "daily set not done" with the cards left and the
// protection days; the risk pill stays hidden.
{
  const pacKey = (ms) => { const p = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Los_Angeles', year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(new Date(ms)); const g = (t) => (p.find((x) => x.type === t) || {}).value || ''; return g('year') + '-' + g('month') + '-' + g('day'); };
  const resetAt = (ms) => { let lo = ms; let hi = ms + 26 * 3600000; const k = pacKey(ms); while (hi - lo > 1000) { const mid = Math.floor((lo + hi) / 2); if (pacKey(mid) === k) lo = mid; else hi = mid; } return hi; };
  const clockOffset = resetAt(Date.now()) - 30 * 60000 - Date.now();
  const fly = FLYOUT();
  const srch = fly.userInfo.promotions.find((p) => p.attributes && p.attributes.type === 'search');
  srch.attributes.progress = '200'; srch.attributes.max = '200';
  const sp = fly.userInfo.promotions.find((p) => p.attributes && p.attributes.type === 'StreakProtection');
  sp.attributes.streakProtectionStatus = 'True';
  sp.attributes.remainingDays = '14';
  sp.attributes.streakCount = '105';
  sp.attributes.isTodayStreakComplete = 'True';
  const { ctx, page } = await pageFor(1440, 900, { goal: null, url: 'https://rewards.bing.com/', flyout: fly, clockOffset, wait: 2600 });
  const m = await metrics(page);
  await page.screenshot({ path: path.join(outDir, 'panel-simple-dset-guard-1440x900.png') });
  result.dsetGuard = {
    ui: m.ui, guardShown: m.guardShown, guardLevel: m.guardLevel, guardTitle: m.guardTitle, guardTime: m.guardTime, guardSub: m.guardSub,
    guardCards: m.guardCards, guardProt: m.guardProt, guardProtWarn: m.guardProtWarn, guardText: m.guardText,
    riskShown: m.riskLineShown, simpleStatShown: m.simpleStatShown, simpleStat: m.simpleStat,
    leftStatShown: m.leftStatShown, leftStat: m.leftStat, streakBarShown: m.streakBarShown, streakBarText: m.streakBarText, streakBarTone: m.streakBarTone, inside: m.inside, overflow: m.overflow
  };
  await ctx.close();
}

// 9v) 2.94.0: the history sparkline: Advanced shows the smooth line, the soft
// area, the dots (today ringed, best day light), the axis row and the 14 day
// columns with their heights. Screenshot scrolled to the Points history block.
{
  const { ctx, page } = await pageFor(1440, 900, { goal: null, url: 'https://rewards.bing.com/', wait: 2600 });
  await page.evaluate(() => { const sh = document.querySelector('#ra-host').shadowRoot; const u = sh.querySelector('.uimode'); if (u && u.textContent === 'advanced') u.click(); });
  await page.waitForTimeout(300);
  await page.evaluate(() => { const sh = document.querySelector('#ra-host').shadowRoot; const h = sh.querySelector('.history'); if (h && h.scrollIntoView) h.scrollIntoView({ block: 'center' }); });
  await page.waitForTimeout(300);
  const m = await metrics(page);
  await page.screenshot({ path: path.join(outDir, 'panel-history-advanced-1440x900.png') });
  result.historySpark = {
    ui: m.ui, sparkShown: m.sparkShown, sparkLine: m.sparkLine, sparkArea: m.sparkArea, sparkBase: m.sparkBase,
    sparkDots: m.sparkDots, sparkDotsToday: m.sparkDotsToday, sparkDotsBest: m.sparkDotsBest, haxis: m.haxis,
    hbarHeights: m.hbarHeights, historyBars: m.historyBars, historyHits: m.historyHits, historyToday: m.historyToday,
    historySum: m.historySum, historyWeeks: m.historyWeeks, inside: m.inside, overflow: m.overflow
  };
  await ctx.close();
}

// 9z) 2.97.0: the report card of the day in Simple: what was done today, the
// points earned and the time saved, built from today's log, the run and the
// live numbers.
{
  const pac = (() => { const parts = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Los_Angeles', year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(new Date()); const g = (t) => (parts.find((x) => x.type === t) || {}).value || ''; return g('year') + '-' + g('month') + '-' + g('day'); })();
  const now = Date.now();
  const log = { day: pac, items: [
    { at: now - 90 * 60000, text: 'Searches: 40 searches', pts: 200 },
    { at: now - 85 * 60000, text: 'Daily set: This or that', pts: 10 },
    { at: now - 80 * 60000, text: 'Daily set: Bing homepage quiz', pts: 30 },
    { at: now - 75 * 60000, text: 'Daily set: Daily poll', pts: 10 },
    { at: now - 70 * 60000, text: 'Explore: Take off soon', pts: 10 },
    { at: now - 65 * 60000, text: 'Explore: Park with ease', pts: 10 },
    { at: now - 60 * 60000, text: 'Explore: Send a smile', pts: 10 },
    { at: now - 55 * 60000, text: 'Explore: Stream your favorites', pts: 10 },
    { at: now - 50 * 60000, text: 'Keep earning: Quote of the day', pts: 15 },
    { at: now - 45 * 60000, text: 'Keep earning: Ancient remedies', pts: 15 },
    { at: now - 40 * 60000, text: 'Claim', pts: 423 },
    { at: now - 35 * 60000, text: 'Read to earn', pts: 18 },
    { at: now - 30 * 60000, text: 'App check-in', pts: 5 },
    { at: now - 25 * 60000, text: 'More activity: Trending on Bing', pts: 5 },
    { at: now - 20 * 60000, text: 'Explore: Park with ease failed, retry in 1 min', pts: 0, kind: 'retry' }
  ] };
  const html = '<!doctype html><html><head><title>Earn - Microsoft Rewards</title></head><body><main><h1>Earn rewards</h1><p>Today\'s points 771</p><p>Bing search 0/200 +60</p><p>Daily streak 108</p></main></body></html>';
  const extra = { ra_actlog_v1: JSON.stringify(log) };
  const { ctx, page } = await pageFor(1440, 900, { url: 'https://rewards.bing.com/earn', rewardsHtml: html, extra: extra, noClaim: true, wait: 2600, clipboard: true });
  await page.evaluate(() => { const sh = document.querySelector('#ra-host').shadowRoot; const b = sh.querySelector('.ball'); if (b && sh.querySelector('.card') && sh.querySelector('.card').getAttribute('data-open') === 'false') b.click(); });
  await page.waitForTimeout(200);
  const m = await metrics(page);
  await page.screenshot({ path: path.join(outDir, 'panel-report-simple-1440x900.png') });
  await page.evaluate(() => { const sh = document.querySelector('#ra-host').shadowRoot; const b = sh.querySelector('.reportcard .rc-copy'); if (b) b.click(); });
  await page.waitForTimeout(400);
  const copied = await page.evaluate(async () => {
    const sh = document.querySelector('#ra-host').shadowRoot;
    const b = sh.querySelector('.reportcard .rc-copy');
    const say = sh.querySelector('.reportcard .rc-say');
    let clip = '';
    try { clip = await navigator.clipboard.readText(); } catch (e) { clip = 'ERR ' + e; }
    return { label: b ? b.textContent : '', copied: b ? b.getAttribute('data-copied') : '', say: say ? say.textContent : '', clip: clip };
  });
  await page.waitForTimeout(2100);
  const back = await page.evaluate(() => {
    const sh = document.querySelector('#ra-host').shadowRoot;
    const b = sh.querySelector('.reportcard .rc-copy');
    const say = sh.querySelector('.reportcard .rc-say');
    return { label: b ? b.textContent : '', copied: b ? b.getAttribute('data-copied') : '', say: say ? say.textContent : '' };
  });
  result.report = {
    ui: m.ui, reportShown: m.reportShown, reportBadge: m.reportBadge, reportPtsShown: m.reportPtsShown, reportPts: m.reportPts,
    reportDone: m.reportDone, reportSaved: m.reportSaved, reportItems: m.reportItems, reportItemPts: m.reportItemPts,
    reportItemTitles: m.reportItemTitles, reportTitle: m.reportTitle, inside: m.inside, overflow: m.overflow,
    copyShown: m.reportCopyShown, copyText: m.reportCopyText, copyLabel: copied.label, copyCopied: copied.copied, copySay: copied.say,
    copyClip: copied.clip, copyBack: back,
    weekShown: m.weekShown, weekPtsShown: m.weekPtsShown, weekPts: m.weekPts, weekDoneShown: m.weekDoneShown, weekDone: m.weekDone,
    weekSavedShown: m.weekSavedShown, weekSaved: m.weekSaved, weekTitle: m.weekTitle,
    weekRecapShown: m.weekRecapShown, weekRecapThis: m.weekRecapThis, weekRecapPrev: m.weekRecapPrev, weekRecapDelta: m.weekRecapDelta, weekRecapDeltaKind: m.weekRecapDeltaKind,
    weekRecapBest: m.weekRecapBest, weekRecapBestLabel: m.weekRecapBestLabel, weekRecapStreak: m.weekRecapStreak, weekRecapGoalKind: m.weekRecapGoalKind,
    weekRecapGoalTitle: m.weekRecapGoalTitle, weekRecapGoalBtn: m.weekRecapGoalBtn, weekRecapTasks: m.weekRecapTasks, weekRecapTitle: m.weekRecapTitle
  };
  await ctx.close();
}

// 9za) 3.0.0: the what's new note: shown once, "got it" hides it and stores
// the version, and a later visit with the stored version keeps it hidden.
{
  const { ctx, page } = await pageFor(1440, 900, { goal: GOAL, wait: 1600 });
  const first = await metrics(page);
  await page.screenshot({ path: path.join(outDir, 'panel-whatsnew-1440x900.png') });
  await page.evaluate(() => { const b = document.querySelector('#ra-host').shadowRoot.querySelector('.whatsnew .wn-close'); if (b) b.click(); });
  await page.waitForTimeout(250);
  const after = await metrics(page);
  const stored = await page.evaluate(() => { try { return JSON.parse(window.__ra.store.ra_whatsnew_v1 || '""'); } catch (e) { return ''; } });
  await ctx.close();
  const again = await pageFor(1440, 900, { goal: GOAL, extra: { ra_whatsnew_v1: JSON.stringify('3.49.0') }, wait: 1600 });
  const second = await metrics(again.page);
  result.whatsNew = {
    first: { shown: first.whatsNewShown, title: first.whatsNewTitle, text: first.whatsNewText, close: first.whatsNewClose },
    after: { shown: after.whatsNewShown },
    stored: stored,
    second: { shown: second.whatsNewShown }
  };
  await again.ctx.close();
}

// 9zb) 3.0.1: the theme toggle: dark by default, one click flips to the light
// palette on the card and the chip, stores ra_theme_v1, and the light choice
// survives a reload. The light Simple card still fits 1440x900.
{
  const { ctx, page } = await pageFor(1440, 900, { goal: GOAL, clockOffset: midDayOffset(), noClaim: true, wait: 1600 });
  const dark = await metrics(page);
  await page.screenshot({ path: path.join(outDir, 'panel-theme-dark-1440x900.png') });
  await page.evaluate(() => { const b = document.querySelector('#ra-host').shadowRoot.querySelector('.themebtn'); if (b) b.click(); });
  await page.waitForTimeout(350);
  const light = await metrics(page);
  await page.screenshot({ path: path.join(outDir, 'panel-theme-light-1440x900.png') });
  const stored = await page.evaluate(() => window.__ra.store.ra_theme_v1 || '');
  await page.evaluate(() => { document.querySelector('#ra-host').shadowRoot.querySelector('.uimode').click(); });
  await page.waitForTimeout(350);
  const advLight = await metrics(page);
  await page.screenshot({ path: path.join(outDir, 'panel-theme-light-advanced-1440x900.png') });
  await ctx.close();
  const again = await pageFor(1440, 900, { goal: GOAL, extra: { ra_theme_v1: 'light' }, clockOffset: midDayOffset(), noClaim: true, wait: 1600 });
  const reload = await metrics(again.page);
  await again.ctx.close();
  const pick = (m) => ({ shown: m.themeShown, text: m.themeText, pressed: m.themePressed, title: m.themeTitle, sun: m.themeSunShown, moon: m.themeMoonShown, wrap: m.wrapTheme, card: m.cardTheme, ball: m.ballTheme, wrapBg: m.wrapBg, cardBg: m.cardBg, ballBg: m.ballBg, ctaColor: m.ctaColor, offColor: m.streakCalOffColor, futureColor: m.streakCalFutureColor });
  result.theme = {
    dark: pick(dark),
    light: Object.assign(pick(light), { cardScroll: light.cardScroll }),
    stored: stored,
    reload: { wrap: reload.wrapTheme, card: reload.cardTheme, ball: reload.ballTheme, text: reload.themeText, pressed: reload.themePressed, title: reload.themeTitle, stored: reload.themeStored, wrapBg: reload.wrapBg, cardBg: reload.cardBg, ballBg: reload.ballBg, ctaColor: reload.ctaColor },
    advanced: { ui: advLight.ui, wrap: advLight.wrapTheme, card: advLight.cardTheme, ball: advLight.ballTheme, text: advLight.themeText, pressed: advLight.themePressed, title: advLight.themeTitle, wrapBg: advLight.wrapBg, cardBg: advLight.cardBg, ballBg: advLight.ballBg, ctaColor: advLight.ctaColor }
  };
}

// 9zc) 3.0.2: the streak calendar with the live streak (105 days, today not
// done yet): the streak days fill the month up to yesterday, today gets the
// ring, the future days stay dim. The light theme keeps the same marks.
{
  const { ctx, page } = await pageFor(1440, 900, { goal: GOAL, flyout: true, noClaim: true, wait: 1800 });
  const simple = await metrics(page);
  await page.screenshot({ path: path.join(outDir, 'panel-streak-simple-1440x900.png') });
  await page.evaluate(() => { document.querySelector('#ra-host').shadowRoot.querySelector('.uimode').click(); });
  await page.waitForTimeout(350);
  const advanced = await metrics(page);
  await page.evaluate(() => { const sh = document.querySelector('#ra-host').shadowRoot; const c = sh.querySelector('.streakcal'); if (c && c.scrollIntoView) c.scrollIntoView({ block: 'center' }); });
  await page.waitForTimeout(350);
  await page.screenshot({ path: path.join(outDir, 'panel-streak-1440x900.png') });
  await page.evaluate(() => { const b = document.querySelector('#ra-host').shadowRoot.querySelector('.themebtn'); if (b) b.click(); });
  await page.waitForTimeout(350);
  await page.evaluate(() => { const sh = document.querySelector('#ra-host').shadowRoot; const c = sh.querySelector('.streakcal'); if (c && c.scrollIntoView) c.scrollIntoView({ block: 'center' }); });
  await page.waitForTimeout(300);
  const light = await metrics(page);
  await page.screenshot({ path: path.join(outDir, 'panel-streak-light-1440x900.png') });
  const hostReady = async () => { try { await page.waitForFunction(() => !!document.querySelector('#ra-host'), null, { timeout: 8000 }); } catch (e) { /* the host never came back */ } };
  const clickNav = async (sel) => {
    await hostReady();
    await page.evaluate((s) => { const h = document.querySelector('#ra-host'); const b = h && h.shadowRoot ? h.shadowRoot.querySelector(s) : null; if (b) b.click(); }, sel);
    await page.waitForTimeout(250);
    return metrics(page);
  };
  const prev1 = await clickNav('.streakcal .sc-prev');
  await page.screenshot({ path: path.join(outDir, 'panel-streak-prev-1440x900.png') });
  const prev2 = await clickNav('.streakcal .sc-prev');
  const prev3 = await clickNav('.streakcal .sc-prev');
  await page.screenshot({ path: path.join(outDir, 'panel-streak-prev3-1440x900.png') });
  const prev4 = prev3.streakCalPrevDisabled ? null : await clickNav('.streakcal .sc-prev');
  const back = await clickNav('.streakcal .sc-next');
  await ctx.close();
  const pick = (m) => ({ barShown: m.streakBarShown, barText: m.streakBarText, barTone: m.streakBarTone, barTitle: m.streakBarTitle, calShown: m.streakCalShown, calHeadShown: m.streakCalHeadShown, month: m.streakCalMonth, sum: m.streakCalSum, days: m.streakCalDays, on: m.streakCalOn, hit: m.streakCalHit, off: m.streakCalOff, future: m.streakCalFuture, today: m.streakCalToday, todayTitle: m.streakCalTodayTitle, firstOn: m.streakCalFirstOn, legend: m.streakCalLegend, onBg: m.streakCalOnBg, onColor: m.streakCalOnColor, prevDisabled: m.streakCalPrevDisabled, nextDisabled: m.streakCalNextDisabled, prevLabel: m.streakCalPrevLabel, nextLabel: m.streakCalNextLabel, prevTitle: m.streakCalPrevTitle, nextTitle: m.streakCalNextTitle, prevText: m.streakCalPrevText, nextText: m.streakCalNextText, cellH: m.streakCalCellH, navW: m.streakCalNavW, calOverflow: m.streakCalOverflow, offColor: m.streakCalOffColor, futureColor: m.streakCalFutureColor });
  result.streak = { simple: pick(simple), advanced: pick(advanced), light: pick(light), prev1: pick(prev1), prev2: pick(prev2), prev3: pick(prev3), prev4: prev4 ? pick(prev4) : null, back: pick(back) };
}

// 9zd) 3.0.3: the streak calendar on a phone (390x844): the calendar fits the
// card, the arrows are easy to tap, the streak line stays on one line and the
// light theme looks the same as the dark one.
{
  const { ctx, page } = await pageFor(390, 844, { goal: GOAL, flyout: true, noClaim: true, wait: 1800 });
  const simple = await metrics(page);
  await page.screenshot({ path: path.join(outDir, 'panel-streak-mobile-390x844.png') });
  await page.evaluate(() => { document.querySelector('#ra-host').shadowRoot.querySelector('.uimode').click(); });
  await page.waitForTimeout(350);
  await page.evaluate(() => { const sh = document.querySelector('#ra-host').shadowRoot; const c = sh.querySelector('.streakcal'); if (c && c.scrollIntoView) c.scrollIntoView({ block: 'center' }); });
  await page.waitForTimeout(350);
  const dark = await metrics(page);
  await page.screenshot({ path: path.join(outDir, 'panel-streak-mobile-dark-390x844.png') });
  await page.evaluate(() => { const b = document.querySelector('#ra-host').shadowRoot.querySelector('.themebtn'); if (b) b.click(); });
  await page.waitForTimeout(350);
  await page.evaluate(() => { const sh = document.querySelector('#ra-host').shadowRoot; const c = sh.querySelector('.streakcal'); if (c && c.scrollIntoView) c.scrollIntoView({ block: 'center' }); });
  await page.waitForTimeout(300);
  const light = await metrics(page);
  await page.screenshot({ path: path.join(outDir, 'panel-streak-mobile-light-390x844.png') });
  await ctx.close();
  const pickM = (m) => ({ barShown: m.streakBarShown, barText: m.streakBarText, barH: m.streakBarH, barOverflow: m.streakBarOverflow, calShown: m.streakCalShown, month: m.streakCalMonth, sum: m.streakCalSum, days: m.streakCalDays, on: m.streakCalOn, hit: m.streakCalHit, future: m.streakCalFuture, today: m.streakCalToday, cellH: m.streakCalCellH, navW: m.streakCalNavW, calOverflow: m.streakCalOverflow, legendH: m.streakCalLegendH, cardW: m.card && m.card.w, cardRight: m.card ? m.card.x + m.card.w : null, overflow: m.overflow, inside: m.inside, prevDisabled: m.streakCalPrevDisabled, nextDisabled: m.streakCalNextDisabled, onBg: m.streakCalOnBg, onColor: m.streakCalOnColor });
  result.streakMobile = { simple: pickM(simple), dark: pickM(dark), light: pickM(light) };
}

// 9ze) 3.0.3: the install help line in Advanced: hidden in Simple, closed by
// default, one click opens the browser list with the install link.
{
  const { ctx, page } = await pageFor(1440, 900, { goal: GOAL, wait: 1600 });
  const simple = await metrics(page);
  await page.evaluate(() => { document.querySelector('#ra-host').shadowRoot.querySelector('.uimode').click(); });
  await page.waitForTimeout(350);
  const closed = await metrics(page);
  await page.evaluate(() => { const sh = document.querySelector('#ra-host').shadowRoot; const d = sh.querySelector('.installhelp'); if (d) { d.querySelector('summary').click(); } });
  await page.waitForTimeout(350);
  await page.evaluate(() => { const sh = document.querySelector('#ra-host').shadowRoot; const c = sh.querySelector('.card'); if (c) c.scrollTop = c.scrollHeight; });
  await page.waitForTimeout(250);
  const open = await metrics(page);
  await page.screenshot({ path: path.join(outDir, 'panel-installhelp-1440x900.png') });
  await ctx.close();
  const pickI = (m) => ({ shown: m.installHelpShown, open: m.installHelpOpen, summary: m.installHelpSummary, rows: m.installHelpRows, link: m.installHelpLink, href: m.installHelpHref, note: m.installHelpNote, cardScroll: m.cardScroll });
  result.installHelp = { simple: pickI(simple), closed: pickI(closed), open: pickI(open) };
}

// 9zf) 3.0.4: the Diagnose command: hidden by default, the Advanced button
// shows, the menu command opens the panel and the box with the version, the
// page, the GM functions and the storage test. Then the page drops the host
// and Show panel puts it back.
{
  const { ctx, page } = await pageFor(1440, 900, { goal: GOAL, wait: 1600 });
  const simple = await metrics(page);
  await page.evaluate(() => { document.querySelector('#ra-host').shadowRoot.querySelector('.uimode').click(); });
  await page.waitForTimeout(350);
  const advanced = await metrics(page);
  await page.evaluate(() => { const m = window.__ra.menu || {}; const k = Object.keys(m).find((n) => n.indexOf('Diagnose') === 0); if (k) m[k](); });
  await page.waitForTimeout(350);
  const diag = await metrics(page);
  await page.screenshot({ path: path.join(outDir, 'panel-diagnose-1440x900.png') });
  await page.evaluate(() => { const h = document.getElementById('ra-host'); if (h && h.parentNode) h.parentNode.removeChild(h); });
  const gone = await page.evaluate(() => !document.getElementById('ra-host'));
  await page.evaluate(() => { const m = window.__ra.menu || {}; const k = Object.keys(m).find((n) => n.indexOf('Show panel') === 0); if (k) m[k](); });
  await page.waitForTimeout(350);
  const back = await metrics(page);
  const backHost = await page.evaluate(() => !!document.getElementById('ra-host'));
  await ctx.close();
  const pickD = (m) => ({ diagShown: m.diagShown, diagText: m.diagText, diagBtnShown: m.diagBtnShown, diagBtnText: m.diagBtnText, cardShown: m.cardShown, ballShown: m.ballShown, installHelpEdge: m.installHelpEdge, installHelpDiag: m.installHelpDiag });
  result.diagnose = { simple: pickD(simple), advanced: pickD(advanced), diag: pickD(diag), gone: gone, back: pickD(back), backHost: backHost };
}

// 3.0.7: the More ways to earn card with the live flyout data (streak
// partners, monthly bonuses, Bing app check-in and the ready claim). Simple
// hides the card; Advanced lists the rows with no overflow.
{
  const fly = FLYOUT();
  const { ctx, page } = await pageFor(1440, 900, { goal: GOAL, flyout: fly, wait: 2400 });
  const simple = await metrics(page);
  await page.evaluate(() => { document.querySelector('#ra-host').shadowRoot.querySelector('.uimode').click(); });
  await page.waitForTimeout(350);
  const advanced = await metrics(page);
  await page.screenshot({ path: path.join(outDir, 'panel-earn-more-1440x900.png') });
  const pick = (m) => ({ shown: m.earnMoreShown, sum: m.earnMoreSum, rows: m.earnMoreRows, labels: m.earnMoreLabels, texts: m.earnMoreTexts, pts: m.earnMorePts, done: m.earnMoreDone, overflow: m.earnMoreOverflow });
  result.earnMore = { simple: pick(simple), advanced: pick(advanced) };
  await ctx.close();
}

// 3.0.9: Edge mode. On Bing with an Edge user agent the panel opens and the
// Edge mode pill shows. On the Rewards page the blocked notice shows instead.
{
  const edgeUa = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/159.0.0.0 Safari/537.36 Edg/159.0.0.0';
  const { ctx, page } = await pageFor(1440, 900, { goal: GOAL, url: 'https://www.bing.com/', ua: edgeUa, clockOffset: midDayOffset(), wait: 1600 });
  const bing = await page.evaluate(() => {
    const sh = document.querySelector('#ra-host').shadowRoot;
    const shown = (node) => !!node && node.getClientRects().length > 0;
    const pill = sh.querySelector('.edgepill');
    return { cardShown: shown(sh.querySelector('.card')), ballShown: shown(sh.querySelector('.ball')), edgePillShown: shown(pill), edgePillText: pill ? pill.textContent : '', edgeCardShown: shown(sh.querySelector('.edgecard')) };
  });
  await ctx.close();
  const { ctx: ctx2, page: page2 } = await pageFor(1440, 900, { goal: GOAL, ua: edgeUa, clockOffset: midDayOffset(), wait: 1600 });
  const blocked = await page2.evaluate(() => {
    const sh = document.querySelector('#ra-host').shadowRoot;
    const shown = (node) => !!node && node.getClientRects().length > 0;
    const ec = sh.querySelector('.edgecard');
    return { cardShown: shown(sh.querySelector('.card')), ballShown: shown(sh.querySelector('.ball')), edgeCardShown: shown(ec), edgeText: ec ? ec.querySelector('.edgetext').textContent : '', edgeSub: ec ? ec.querySelector('.edgesub').textContent : '', edgeBtn: ec ? ec.querySelector('.edgebtn').textContent : '' };
  });
  await page2.screenshot({ path: path.join(outDir, 'panel-edge-blocked-1440x900.png') });
  await ctx2.close();
  result.edgeMode = { bing: bing, blocked: blocked };
}

// 3.1.0: the AI agent card. Simple hides it; Advanced shows the round and the
// config version, what it learned, the proposals with in / learned chips and
// the result. The card is hidden until the agent has run at least once.
{
  const now = Date.now();
  const mem = {
    v: 1, round: 1, at: now, version: 2, attempts: [],
    learned: [
      { id: 'fix:more:flyout', kind: 'fix', title: 'More activities: use the flyout report', why: 'max changes this round', at: now },
      { id: 'earn:keep', kind: 'earn', title: 'Keep earning: claim in the daily pass', why: 'max changes this round', at: now }
    ],
    applied: [
      { id: 'fix:search:frame', kind: 'fix', type: 'search', err: 'http-fail', key: 'via.search', from: 'http', to: 'frame', at: now, version: 1 },
      { id: 'fix:daily:dom', kind: 'fix', type: 'daily', err: 'stale-action', key: 'via.daily', from: 'rsc', to: 'dom', at: now, version: 2 }
    ],
    history: [
      { version: 1, at: now, id: 'fix:search:frame', kind: 'fix', title: 'Search: use the hidden frame', key: 'via.search', from: 'http', to: 'frame', result: 'entered' },
      { version: 2, at: now, id: 'fix:daily:dom', kind: 'fix', title: 'Daily set: use the page cards', key: 'via.daily', from: 'rsc', to: 'dom', result: 'entered' }
    ],
    last: { round: 1, at: now, entered: 2, learned: 2, rolled: 0, proposals: [
      { id: 'fix:search:frame', kind: 'fix', title: 'Search: use the hidden frame', detail: 'The HTTP search request failed. The hidden frame runs the real Bing page instead.', why: 'Search failed 2 of 2 times: the search request failed.', result: 'entered', why2: '' },
      { id: 'fix:daily:dom', kind: 'fix', title: 'Daily set: use the page cards', detail: 'The server action failed. The page cards are clicked on the page instead.', why: 'Daily set failed 2 of 2 times: the server action id was old.', result: 'entered', why2: '' },
      { id: 'fix:more:flyout', kind: 'fix', title: 'More activities: use the flyout report', detail: 'The server action failed. The flyout report endpoint is tried instead.', why: 'More activities failed 2 of 2 times: the server said no.', result: 'learned', why2: 'max changes this round' },
      { id: 'earn:keep', kind: 'earn', title: 'Keep earning: claim in the daily pass', detail: '1 Keep earning card is open. Claim them in the daily pass.', why: 'Keep earning cards pay 15 pts and none was claimed in the last 2 days.', result: 'learned', why2: 'max changes this round' }
    ] }
  };
  const cfg = { v: 1, version: 2, via: { search: 'frame', daily: 'dom' }, gapMs: 1200, earn: { keep: false, secondPass: 18 } };
  const journal = { v: 1, items: [
    { at: now - 3600000, t: 'search', ok: false, pts: 0, via: 'http', err: 'http-fail' },
    { at: now - 7200000, t: 'search', ok: false, pts: 0, via: 'http', err: 'http-fail' },
    { at: now - 3600000, t: 'daily', ok: false, pts: 0, via: 'reportActivity', err: 'stale-action' },
    { at: now - 7200000, t: 'daily', ok: false, pts: 0, via: 'reportActivity', err: 'stale-action' },
    { at: now - 3600000, t: 'more', ok: false, pts: 0, via: 'reportActivity', err: 'server-false' },
    { at: now - 7200000, t: 'more', ok: false, pts: 0, via: 'reportActivity', err: 'server-false' },
    { at: now - 86400000, t: 'claim', ok: true, pts: 423, via: 'claim-cta', err: '' }
  ] };
  const { ctx, page } = await pageFor(1440, 900, { goal: GOAL, extra: { ra_agent_mem_v1: JSON.stringify(mem), ra_agent_cfg_v1: JSON.stringify(cfg), ra_journal_v1: JSON.stringify(journal) }, wait: 1800 });
  const simple = await page.evaluate(() => {
    const sh = document.querySelector('#ra-host').shadowRoot;
    const shown = (n) => !!n && !n.hidden && n.getClientRects().length > 0;
    return { ui: sh.querySelector('.card').getAttribute('data-ui'), shown: shown(sh.querySelector('.agentcard')) };
  });
  await page.evaluate(() => { document.querySelector('#ra-host').shadowRoot.querySelector('.uimode').click(); });
  await page.waitForTimeout(400);
  const advanced = await page.evaluate(() => {
    const sh = document.querySelector('#ra-host').shadowRoot;
    const shown = (n) => !!n && !n.hidden && n.getClientRects().length > 0;
    const ac = sh.querySelector('.agentcard');
    const card = sh.querySelector('.card');
    const q = (s) => (ac ? ac.querySelector(s) : null);
    return {
      ui: card.getAttribute('data-ui'),
      shown: shown(ac),
      round: q('.ag-round') ? q('.ag-round').textContent : '',
      learned: q('.ag-learned') ? q('.ag-learned').textContent : '',
      insight: q('.ag-insight') ? q('.ag-insight').textContent : '',
      insightShown: shown(q('.ag-insight')),
      result: q('.ag-result') ? q('.ag-result').textContent : '',
      chips: ac ? Array.from(ac.querySelectorAll('.ag-chip')).map((n) => n.textContent) : [],
      titles: ac ? Array.from(ac.querySelectorAll('.ag-row-title')).map((n) => n.textContent) : [],
      runText: q('.ag-run') ? q('.ag-run').textContent : '',
      overflow: card.scrollWidth - card.clientWidth,
      text: ac ? ac.innerText.replace(/\s+/g, ' ').trim().slice(0, 400) : ''
    };
  });
  await page.evaluate(() => { const sh = document.querySelector('#ra-host').shadowRoot; const c = sh.querySelector('.agentcard'); if (c && c.scrollIntoView) c.scrollIntoView({ block: 'center' }); });
  await page.waitForTimeout(300);
  await page.screenshot({ path: path.join(outDir, 'panel-agent-1440x900.png') });
  await ctx.close();
  result.agent = { simple: simple, advanced: advanced, hour: String(new Date(now).getHours()).padStart(2, '0') + ':00' };
}

// 3.2.0: the appeal helper. When the account is suspended the panel shows the
// stop banner and the appeal card with the steps, the ready-to-copy text and
// the support link. The copy button copies the text and says so.
{
  const now = Date.now();
  const { ctx, page } = await pageFor(1440, 900, { goal: GOAL, extra: { ra_suspended_v1: { at: now, where: 'gate' } }, wait: 1800, clipboard: true });
  const simple = await page.evaluate(() => {
    const sh = document.querySelector('#ra-host').shadowRoot;
    const shown = (n) => !!n && !n.hidden && n.getClientRects().length > 0;
    const card = sh.querySelector('.card');
    const sb = sh.querySelector('.suspbanner');
    const ac = sh.querySelector('.appealcard');
    const q = (s) => (ac ? ac.querySelector(s) : null);
    const r = card.getBoundingClientRect();
    return {
      ui: card.getAttribute('data-ui'),
      suspended: card.getAttribute('data-suspended'),
      bannerShown: shown(sb),
      bannerTitle: sb ? sb.querySelector('.susp-title').textContent : '',
      bannerSub: sb ? sb.querySelector('.susp-sub').textContent : '',
      bannerLink: sb ? sb.querySelector('.susp-link').textContent : '',
      bannerHref: sb ? sb.querySelector('.susp-link').getAttribute('href') : '',
      backShown: shown(sb && sb.querySelector('.susp-back')),
      backText: sb && sb.querySelector('.susp-back') ? sb.querySelector('.susp-back').textContent : '',
      appealShown: shown(ac),
      title: q('.ap-title') ? q('.ap-title').textContent : '',
      copyText: q('.ap-copy') ? q('.ap-copy').textContent : '',
      copyTitle: q('.ap-copy') ? q('.ap-copy').getAttribute('title') : '',
      copyLabel: q('.ap-copy') ? q('.ap-copy').getAttribute('aria-label') : '',
      steps: ac ? Array.from(ac.querySelectorAll('.ap-steps li')).map((n) => n.textContent) : [],
      text: q('.ap-text') ? q('.ap-text').textContent : '',
      link: q('.ap-link') ? q('.ap-link').textContent : '',
      href: q('.ap-link') ? q('.ap-link').getAttribute('href') : '',
      ctaShown: shown(sh.querySelector('.cta')),
      overflow: card.scrollWidth - card.clientWidth,
      inside: r.left >= 0 && r.right <= innerWidth + 1
    };
  });
  await page.screenshot({ path: path.join(outDir, 'panel-suspended-appeal-1440x900.png') });
  await page.evaluate(() => { const sh = document.querySelector('#ra-host').shadowRoot; const b = sh.querySelector('.appealcard .ap-copy'); if (b) b.click(); });
  await page.waitForTimeout(400);
  const copied = await page.evaluate(async () => {
    const sh = document.querySelector('#ra-host').shadowRoot;
    const b = sh.querySelector('.appealcard .ap-copy');
    const say = sh.querySelector('.appealcard .ap-say');
    let clip = '';
    try { clip = await navigator.clipboard.readText(); } catch (e) { clip = 'ERR ' + e; }
    return { label: b ? b.textContent : '', say: say ? say.textContent : '', clip: clip };
  });
  await page.waitForTimeout(2100);
  const back = await page.evaluate(() => {
    const sh = document.querySelector('#ra-host').shadowRoot;
    const say = sh.querySelector('.appealcard .ap-say');
    return { say: say ? say.textContent : '' };
  });
  await ctx.close();
  result.appeal = { simple: simple, copied: copied, back: back };
}

// 3.3.0: the warm-up card after a suspension. Simple and Advanced show the
// day, the cap, the slower gap, the rail and the 3 day chips; end warm-up
// hides it.
{
  const now = Date.now();
  const { ctx, page } = await pageFor(1440, 900, { goal: GOAL, extra: { ra_warmup_v1: JSON.stringify({ at: now, where: 'button' }) }, wait: 1800 });
  const simple = await page.evaluate(() => {
    const sh = document.querySelector('#ra-host').shadowRoot;
    const shown = (n) => !!n && !n.hidden && n.getClientRects().length > 0;
    const card = sh.querySelector('.card');
    const wc = sh.querySelector('.warmupcard');
    const q = (s) => (wc ? wc.querySelector(s) : null);
    const r = card.getBoundingClientRect();
    return {
      ui: card.getAttribute('data-ui'),
      shown: shown(wc),
      day: q('.wu-day') ? q('.wu-day').textContent : '',
      line: q('.wu-line') ? q('.wu-line').textContent : '',
      title: q('.wu-title') ? q('.wu-title').textContent : '',
      endText: q('.wu-end') ? q('.wu-end').textContent : '',
      pips: wc ? Array.from(wc.querySelectorAll('.wu-pip')).map((n) => n.textContent + ':' + n.className) : [],
      fill: q('.wu-fill') ? q('.wu-fill').style.width : '',
      railTitle: q('.wu-rail') ? q('.wu-rail').title : '',
      overflow: card.scrollWidth - card.clientWidth,
      inside: r.left >= 0 && r.right <= innerWidth + 1
    };
  });
  await page.screenshot({ path: path.join(outDir, 'panel-warmup-1440x900.png') });
  await page.evaluate(() => { document.querySelector('#ra-host').shadowRoot.querySelector('.uimode').click(); });
  await page.waitForTimeout(400);
  const advanced = await page.evaluate(() => {
    const sh = document.querySelector('#ra-host').shadowRoot;
    const shown = (n) => !!n && !n.hidden && n.getClientRects().length > 0;
    const wc = sh.querySelector('.warmupcard');
    const card = sh.querySelector('.card');
    return { ui: card.getAttribute('data-ui'), shown: shown(wc), day: wc && wc.querySelector('.wu-day') ? wc.querySelector('.wu-day').textContent : '', overflow: card.scrollWidth - card.clientWidth };
  });
  await page.evaluate(() => { const sh = document.querySelector('#ra-host').shadowRoot; const c = sh.querySelector('.warmupcard'); if (c && c.scrollIntoView) c.scrollIntoView({ block: 'start' }); });
  await page.waitForTimeout(250);
  await page.screenshot({ path: path.join(outDir, 'panel-warmup-advanced-1440x900.png') });
  await page.evaluate(() => { const b = document.querySelector('#ra-host').shadowRoot.querySelector('.warmupcard .wu-end'); if (b) b.click(); });
  await page.waitForTimeout(350);
  const ended = await page.evaluate(() => {
    const sh = document.querySelector('#ra-host').shadowRoot;
    const wc = sh.querySelector('.warmupcard');
    return { shown: !!wc && !wc.hidden && wc.getClientRects().length > 0, stored: window.__ra.store.ra_warmup_v1 || '' };
  });
  await ctx.close();
  result.warmup = { simple: simple, advanced: advanced, ended: ended };
}

// 3.3.0: the health score card (Advanced). Fast gaps give a low gaps part and
// the too fast warning; Simple hides the card.
{
  const now = Date.now();
  const y = new Date(now);
  y.setDate(y.getDate() - 1);
  y.setHours(9, 0, 0, 0);
  const items = [];
  for (let i = 0; i < 5; i += 1) {
    items.push({ at: y.getTime() + i * 3600000, t: 'search', ok: true, pts: 5, via: 'http', err: '' });
    items.push({ at: y.getTime() + i * 3600000 + 5000, t: 'search', ok: true, pts: 5, via: 'http', err: '' });
  }
  const { ctx, page } = await pageFor(1440, 900, { goal: GOAL, extra: { ra_journal_v1: JSON.stringify({ v: 1, items: items }) }, wait: 1800 });
  const simple = await page.evaluate(() => {
    const sh = document.querySelector('#ra-host').shadowRoot;
    const hc = sh.querySelector('.healthcard');
    return { ui: sh.querySelector('.card').getAttribute('data-ui'), shown: !!hc && !hc.hidden && hc.getClientRects().length > 0 };
  });
  await page.evaluate(() => { document.querySelector('#ra-host').shadowRoot.querySelector('.uimode').click(); });
  await page.waitForTimeout(400);
  const advanced = await page.evaluate(() => {
    const sh = document.querySelector('#ra-host').shadowRoot;
    const shown = (n) => !!n && !n.hidden && n.getClientRects().length > 0;
    const hc = sh.querySelector('.healthcard');
    const card = sh.querySelector('.card');
    const q = (s) => (hc ? hc.querySelector(s) : null);
    return {
      ui: card.getAttribute('data-ui'),
      shown: shown(hc),
      score: q('.hl-score') ? q('.hl-score').textContent : '',
      level: q('.hl-level') ? q('.hl-level').textContent : '',
      levelAttr: q('.hl-level') ? q('.hl-level').getAttribute('data-level') : '',
      fill: q('.hl-fill') ? q('.hl-fill').style.width : '',
      parts: hc ? Array.from(hc.querySelectorAll('.hl-part')).map((n) => n.getAttribute('data-part') + ':' + n.querySelector('.hl-part-val').textContent) : [],
      warn: q('.hl-warn') ? q('.hl-warn').textContent : '',
      warnShown: shown(q('.hl-warn')),
      tips: q('.hl-tips') ? q('.hl-tips').textContent : '',
      overflow: card.scrollWidth - card.clientWidth
    };
  });
  await page.evaluate(() => { const sh = document.querySelector('#ra-host').shadowRoot; const c = sh.querySelector('.healthcard'); if (c && c.scrollIntoView) c.scrollIntoView({ block: 'center' }); });
  await page.waitForTimeout(300);
  await page.screenshot({ path: path.join(outDir, 'panel-health-1440x900.png') });
  await ctx.close();
  result.health = { simple: simple, advanced: advanced };
}

// 3.4.0: the points forecast card in Simple: the last 14 days as simple bars,
// the average per day and the next gift card (ready now with the live
// balance). Advanced hides the card and shows the forecast line in the
// Points history block.
{
  const { ctx, page } = await pageFor(1440, 900, { goal: GOAL, clockOffset: midDayOffset(), wait: 1800 });
  const simple = await metrics(page);
  await page.screenshot({ path: path.join(outDir, 'panel-forecast-simple-1440x900.png') });
  await page.evaluate(() => { document.querySelector('#ra-host').shadowRoot.querySelector('.uimode').click(); });
  await page.waitForTimeout(400);
  await page.evaluate(() => { const sh = document.querySelector('#ra-host').shadowRoot; const h = sh.querySelector('.history'); if (h && h.scrollIntoView) h.scrollIntoView({ block: 'center' }); });
  await page.waitForTimeout(300);
  const advanced = await metrics(page);
  await page.screenshot({ path: path.join(outDir, 'panel-forecast-advanced-1440x900.png') });
  result.forecast = {
    simple: { ui: simple.ui, shown: simple.fcShown, title: simple.fcTitle, avg: simple.fcAvg, bars: simple.fcBars, line: simple.fcLine, date: simple.fcDate, ready: simple.fcReady, lineTitle: simple.fcLineTitle, aria: simple.fcAria, h: simple.fcH, cardScroll: simple.cardScroll, inside: simple.inside, overflow: simple.overflow },
    advanced: { ui: advanced.ui, shown: advanced.fcShown, hforecast: advanced.hforecast, hforecastShown: advanced.hforecastShown, inside: advanced.inside, overflow: advanced.overflow }
  };
  await ctx.close();
}

// 3.4.0: the forecast with a low balance: the date the next gift card is
// reached at the average pace. The Simple card still fits 1440x900.
{
  const html = rewardsHtml(true, false, false).replace('9,346', '3,200');
  const { ctx, page } = await pageFor(1440, 900, { goal: GOAL, rewardsHtml: html, noApi: true, noClaim: true, clockOffset: midDayOffset(), wait: 1800 });
  const m = await metrics(page);
  await page.screenshot({ path: path.join(outDir, 'panel-forecast-low-1440x900.png') });
  result.forecastLow = {
    ui: m.ui, shown: m.fcShown, avg: m.fcAvg, bars: m.fcBars, line: m.fcLine, date: m.fcDate, ready: m.fcReady, lineTitle: m.fcLineTitle,
    cardScroll: m.cardScroll, inside: m.inside, overflow: m.overflow
  };
  await ctx.close();
}

// 3.4.0: the streak risk notice with 0 points today: the guard says today is
// still at 0 and asks for the Daily set first, with a button that runs the
// Daily set now and stores the cooldown.
{
  const pacKey = (ms) => { const p = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Los_Angeles', year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(new Date(ms)); const g = (t) => (p.find((x) => x.type === t) || {}).value || ''; return g('year') + '-' + g('month') + '-' + g('day'); };
  const resetAt = (ms) => { let lo = ms; let hi = ms + 26 * 3600000; const k = pacKey(ms); while (hi - lo > 1000) { const mid = Math.floor((lo + hi) / 2); if (pacKey(mid) === k) lo = mid; else hi = mid; } return hi; };
  const clockOffset = resetAt(Date.now()) - 30 * 60000 - Date.now();
  const fly = FLYOUT();
  const li = fly.userInfo.promotions.find((p) => p.attributes && p.attributes.todays_points != null);
  li.attributes.todays_points = '0';
  const ci = fly.userInfo.promotions.find((p) => p.attributes && p.attributes.type === 'daily_checkin');
  ci.attributes.partner_bing_completed = 'False';
  ci.attributes.partner_bing_currentStep = '108';
  ci.attributes.partner_dset_completed = 'False';
  const html = rewardsHtml(true, false, false).replace("Today's points</p><p class=\"text-title1 font-semibold\">120", "Today's points</p><p class=\"text-title1 font-semibold\">0");
  const { ctx, page } = await pageFor(1440, 900, { goal: null, url: 'https://rewards.bing.com/', flyout: fly, rewardsHtml: html, clockOffset, wait: 2600 });
  const m = await metrics(page);
  await page.screenshot({ path: path.join(outDir, 'panel-simple-streak-zero-1440x900.png') });
  await page.evaluate(() => { const b = document.querySelector('#ra-host').shadowRoot.querySelector('.guardline .guard-cta'); if (b) b.click(); });
  await page.waitForTimeout(500);
  const after = await page.evaluate(() => { let st = {}; try { st = JSON.parse(window.__ra.store.ra_state_v1 || '{}'); } catch (e) { st = {}; } return { at: Number(st.streakDailyAt) || 0, now: Date.now() }; });
  result.streakZero = {
    ui: m.ui, guardShown: m.guardShown, guardLevel: m.guardLevel, guardTitle: m.guardTitle, guardTime: m.guardTime, guardSub: m.guardSub,
    guardCards: m.guardCards, guardProt: m.guardProt, guardCta: m.guardCta, guardCtaShown: m.guardCtaShown,
    fcShown: m.fcShown, fcLine: m.fcLine, fcAvg: m.fcAvg, inside: m.inside, overflow: m.overflow, clicked: after.at > 0 && after.at <= after.now
  };
  await ctx.close();
}

// 3.5.0: the weekly report card: this week vs last week, best day, streak and
// the goal tracker (percent and days left). The goal button opens the goal
// picker, clear goal falls back to the auto-picked reward, and the card shows
// in Simple and Advanced. Simple still fits 1440x900.
{
  const { ctx, page } = await pageFor(1440, 900, { goal: GOAL, clockOffset: midDayOffset(), wait: 1800 });
  const simple = await metrics(page);
  await page.screenshot({ path: path.join(outDir, 'panel-weekrecap-simple-1440x900.png') });
  await page.evaluate(() => { const sh = document.querySelector('#ra-host').shadowRoot; const b = sh.querySelector('.weekrecap .wr-view'); if (b) b.click(); });
  await page.waitForTimeout(350);
  const month = await metrics(page);
  await page.screenshot({ path: path.join(outDir, 'panel-weekrecap-month-1440x900.png') });
  await page.evaluate(() => { const sh = document.querySelector('#ra-host').shadowRoot; const b = sh.querySelector('.weekrecap .wr-view'); if (b) b.click(); });
  await page.waitForTimeout(350);
  const year = await metrics(page);
  await page.screenshot({ path: path.join(outDir, 'panel-weekrecap-year-1440x900.png') });
  await page.evaluate(() => { const sh = document.querySelector('#ra-host').shadowRoot; const b = sh.querySelector('.weekrecap .wr-view'); if (b) b.click(); });
  await page.waitForTimeout(350);
  await page.evaluate(() => { const sh = document.querySelector('#ra-host').shadowRoot; const b = sh.querySelector('.weekrecap .wr-goal-btn'); if (b) b.click(); });
  await page.waitForTimeout(350);
  const open = await page.evaluate(() => {
    const sh = document.querySelector('#ra-host').shadowRoot;
    const card = sh.querySelector('.card');
    const form = sh.querySelector('.goal-form');
    return { formShown: !!(form && !form.hidden && form.getClientRects().length > 0), goalOpen: !!(card && card.classList.contains('goal-open')), btn: sh.querySelector('.weekrecap .wr-goal-btn') ? sh.querySelector('.weekrecap .wr-goal-btn').textContent : '' };
  });
  await page.screenshot({ path: path.join(outDir, 'panel-weekrecap-goal-open-1440x900.png') });
  await page.evaluate(() => { const sh = document.querySelector('#ra-host').shadowRoot; const b = sh.querySelector('.goal-clear'); if (b) b.click(); });
  await page.waitForTimeout(350);
  const none = await metrics(page);
  const cleared = await page.evaluate(() => {
    const sh = document.querySelector('#ra-host').shadowRoot;
    const card = sh.querySelector('.card');
    const form = sh.querySelector('.goal-form');
    return { formShown: !!(form && !form.hidden && form.getClientRects().length > 0), goalOpen: !!(card && card.classList.contains('goal-open')) };
  });
  await page.screenshot({ path: path.join(outDir, 'panel-weekrecap-cleared-1440x900.png') });
  await page.evaluate(() => { const sh = document.querySelector('#ra-host').shadowRoot; const b = sh.querySelector('.weekrecap .wr-goal-btn'); if (b) b.click(); });
  await page.waitForTimeout(300);
  const reopened = await page.evaluate(() => {
    const sh = document.querySelector('#ra-host').shadowRoot;
    const card = sh.querySelector('.card');
    const form = sh.querySelector('.goal-form');
    return { formShown: !!(form && !form.hidden && form.getClientRects().length > 0), goalOpen: !!(card && card.classList.contains('goal-open')) };
  });
  await page.evaluate(() => { const sh = document.querySelector('#ra-host').shadowRoot; const b = sh.querySelector('.goal-edit'); if (b) b.click(); });
  await page.waitForTimeout(300);
  const closed = await page.evaluate(() => {
    const sh = document.querySelector('#ra-host').shadowRoot;
    const card = sh.querySelector('.card');
    const form = sh.querySelector('.goal-form');
    return { formShown: !!(form && !form.hidden && form.getClientRects().length > 0), goalOpen: !!(card && card.classList.contains('goal-open')) };
  });
  await page.evaluate(() => { document.querySelector('#ra-host').shadowRoot.querySelector('.uimode').click(); });
  await page.waitForTimeout(350);
  const advanced = await metrics(page);
  await page.screenshot({ path: path.join(outDir, 'panel-weekrecap-advanced-1440x900.png') });
  await page.evaluate(() => { const sh = document.querySelector('#ra-host').shadowRoot; const c = sh.querySelector('.yearmap'); if (c && c.scrollIntoView) c.scrollIntoView({ block: 'center' }); });
  await page.waitForTimeout(250);
  await page.screenshot({ path: path.join(outDir, 'panel-yearmap-advanced-1440x900.png') });
  await ctx.close();
  result.weekRecap = {
    simple: { ui: simple.ui, shown: simple.weekRecapShown, range: simple.weekRecapRange, delta: simple.weekRecapDelta, deltaKind: simple.weekRecapDeltaKind, thisWeek: simple.weekRecapThis, prev: simple.weekRecapPrev, best: simple.weekRecapBest, bestLabel: simple.weekRecapBestLabel, streak: simple.weekRecapStreak, streakRisk: simple.weekRecapStreakRisk, goalKind: simple.weekRecapGoalKind, goalTitle: simple.weekRecapGoalTitle, goalPct: simple.weekRecapGoalPct, goalFill: simple.weekRecapGoalFill, goalLine: simple.weekRecapGoalLine, goalBtn: simple.weekRecapGoalBtn, tasks: simple.weekRecapTasks, csv: simple.weekRecapCsv, title: simple.weekRecapTitle, h: simple.weekRecapH, moneyShown: simple.weekRecapMoneyShown, moneyMonth: simple.weekRecapMoneyMonth, moneyWeek: simple.weekRecapMoneyWeek, moneyTotal: simple.weekRecapMoneyTotal, moneyRate: simple.weekRecapMoneyRate, moneyTitle: simple.weekRecapMoneyTitle, moneyOverflow: simple.weekRecapMoneyOverflow, cardScroll: simple.cardScroll, inside: simple.inside, overflow: simple.overflow },
    open: open, cleared: cleared, reopened: reopened, closed: closed,
    month: { ui: month.ui, shown: month.weekRecapShown, title: month.weekRecapTitleTxt, thisLabel: month.weekRecapThisLabel, prevLabel: month.weekRecapPrevLabel, thisMonth: month.weekRecapThis, prevMonth: month.weekRecapPrev, delta: month.weekRecapDelta, deltaKind: month.weekRecapDeltaKind, range: month.weekRecapRange, view: month.weekRecapView, copy: month.weekRecapCopy, goalLine: month.weekRecapGoalLine, h: month.weekRecapH, inside: month.inside, overflow: month.overflow },
    year: { ui: year.ui, shown: year.weekRecapShown, title: year.weekRecapTitleTxt, thisLabel: year.weekRecapThisLabel, prevLabel: year.weekRecapPrevLabel, thisYear: year.weekRecapThis, prevYear: year.weekRecapPrev, best: year.weekRecapBest, bestLabel: year.weekRecapBestLabel, delta: year.weekRecapDelta, deltaKind: year.weekRecapDeltaKind, range: year.weekRecapRange, view: year.weekRecapView, copy: year.weekRecapCopy, streak: year.weekRecapStreak, goalLine: year.weekRecapGoalLine, titleTip: year.weekRecapTitle, h: year.weekRecapH, cardScroll: year.cardScroll, inside: year.inside, overflow: year.overflow },
    advanced: { ui: advanced.ui, shown: advanced.weekRecapShown, thisWeek: advanced.weekRecapThis, goalKind: advanced.weekRecapGoalKind, goalBtn: advanced.weekRecapGoalBtn, moneyShown: advanced.weekRecapMoneyShown, moneyMonth: advanced.weekRecapMoneyMonth, moneyWeek: advanced.weekRecapMoneyWeek, moneyTotal: advanced.weekRecapMoneyTotal, moneyRate: advanced.weekRecapMoneyRate, moneyOverflow: advanced.weekRecapMoneyOverflow, inside: advanced.inside, overflow: advanced.overflow,
      yearMap: { shown: advanced.yearMapShown, headShown: advanced.yearMapHeadShown, title: advanced.yearMapTitle, sum: advanced.yearMapSum, cells: advanced.yearMapCells, months: advanced.yearMapMonths, today: advanced.yearMapToday, todayTitle: advanced.yearMapTodayTitle, lit: advanced.yearMapLit, max: advanced.yearMapMax, legend: advanced.yearMapLegend, gridW: advanced.yearMapGridW, gridH: advanced.yearMapGridH, boxW: advanced.yearMapBoxW, cellW: advanced.yearMapCellW, cellH: advanced.yearMapCellH, inside: advanced.yearMapInside, overflow: advanced.yearMapOverflow, bg0: advanced.yearMapBg0, bg4: advanced.yearMapBg4 },
      quiet: { shown: advanced.quietBtnShown, text: advanced.quietBtnText, pressed: advanced.quietBtnPressed, on: advanced.quietBtnOn } },
    none: { ui: none.ui, shown: none.weekRecapShown, goalKind: none.weekRecapGoalKind, goalTitle: none.weekRecapGoalTitle, goalPct: none.weekRecapGoalPct, goalFill: none.weekRecapGoalFill, goalLine: none.weekRecapGoalLine, goalBtn: none.weekRecapGoalBtn, moneyShown: none.weekRecapMoneyShown, moneyMonth: none.weekRecapMoneyMonth, moneyWeek: none.weekRecapMoneyWeek, moneyTotal: none.weekRecapMoneyTotal, moneyRate: none.weekRecapMoneyRate, inside: none.inside, overflow: none.overflow }
  };
}

// 3.10.0: the daily target, weekend off, pause until tomorrow and the quiet
// hours presets. The clock sits on a Saturday noon local so weekend off is
// active. The target is 150 with 120 points today (not hit yet); then the
// target drops to 100 and the ring turns green (hit). Pause until tomorrow
// shows the paused status. Simple hides the new controls.
{
  const now = new Date();
  const sat = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 12, 0, 0, 0);
  sat.setDate(sat.getDate() + (sat.getDay() === 6 ? 0 : (6 - sat.getDay() + 7) % 7));
  const clockOffset = sat.getTime() - Date.now();
  const seed = JSON.stringify({ dailyTarget: 150, weekendOff: true, quietHours: true, quietFrom: 22, quietTo: 6, autoDaily: false });
  const { ctx, page } = await pageFor(1440, 900, { goal: GOAL, state: seed, clockOffset: clockOffset, wait: 1800, noClaim: true });
  await page.evaluate(() => { const A = window.__RA_AGENT__; A.stats.desktop = 120; A.stats.desktopMax = 200; A.stats.today = 120; A.render(); });
  await page.waitForTimeout(150);
  const simple = await metrics(page);
  await page.screenshot({ path: path.join(outDir, 'panel-target-weekend-simple-1440x900.png') });
  await page.evaluate(() => { document.querySelector('#ra-host').shadowRoot.querySelector('.uimode').click(); });
  await page.waitForTimeout(350);
  const advanced = await metrics(page);
  await page.screenshot({ path: path.join(outDir, 'panel-target-weekend-advanced-1440x900.png') });
  await page.evaluate(() => { const sh = document.querySelector('#ra-host').shadowRoot; const b = sh.querySelector('.weekendoff'); if (b) b.click(); });
  await page.waitForTimeout(250);
  const weekendOff = await metrics(page);
  await page.evaluate(() => { const A = window.__RA_AGENT__; A.state.dailyTarget = 100; A.render(); });
  await page.waitForTimeout(250);
  const hit = await metrics(page);
  await page.screenshot({ path: path.join(outDir, 'panel-target-hit-advanced-1440x900.png') });
  await page.evaluate(() => { const sh = document.querySelector('#ra-host').shadowRoot; const s = sh.querySelector('.quietwin'); if (s) { s.value = '2'; s.dispatchEvent(new Event('change', { bubbles: true })); } });
  await page.waitForTimeout(250);
  const preset = await metrics(page);
  await page.evaluate(() => { const A = window.__RA_AGENT__; A.state.autoDaily = true; A.render(); });
  await page.waitForTimeout(150);
  await page.evaluate(() => { const sh = document.querySelector('#ra-host').shadowRoot; const b = sh.querySelector('.pauseuntil'); if (b) b.click(); });
  await page.waitForTimeout(250);
  const paused = await metrics(page);
  await page.screenshot({ path: path.join(outDir, 'panel-pause-until-advanced-1440x900.png') });
  await ctx.close();
  result.targetWeekend = {
    simple: { ui: simple.ui, dailyFieldShown: simple.dailyFieldShown, quietWinShown: simple.quietWinShown, weekendBtnShown: simple.weekendBtnShown, pauseUntilShown: simple.pauseUntilShown, meterNum: simple.meterNum, meterOf: simple.meterOf, heroLabel: simple.heroLabel, meterHit: simple.meterHit, status: simple.statusText, inside: simple.inside, overflow: simple.overflow },
    advanced: { ui: advanced.ui, dailyFieldShown: advanced.dailyFieldShown, dailyFieldLabel: advanced.dailyFieldLabel, dailyFieldValue: advanced.dailyFieldValue, dailyFieldW: advanced.dailyFieldW, gridW: advanced.gridW, quietWinShown: advanced.quietWinShown, quietWinValue: advanced.quietWinValue, quietWinText: advanced.quietWinText, quietWinOptions: advanced.quietWinOptions, weekendBtnShown: advanced.weekendBtnShown, weekendBtnText: advanced.weekendBtnText, weekendBtnPressed: advanced.weekendBtnPressed, weekendBtnOn: advanced.weekendBtnOn, pauseUntilShown: advanced.pauseUntilShown, pauseUntilText: advanced.pauseUntilText, pauseUntilPressed: advanced.pauseUntilPressed, pauseUntilOn: advanced.pauseUntilOn, meterNum: advanced.meterNum, meterOf: advanced.meterOf, heroLabel: advanced.heroLabel, meterHit: advanced.meterHit, ringStroke: advanced.ringStroke, fillBg: advanced.fillBg, status: advanced.statusText, inside: advanced.inside, overflow: advanced.overflow },
    weekendOff: { weekendBtnPressed: weekendOff.weekendBtnPressed, weekendBtnOn: weekendOff.weekendBtnOn, status: weekendOff.statusText },
    hit: { meterNum: hit.meterNum, meterOf: hit.meterOf, heroLabel: hit.heroLabel, meterHit: hit.meterHit, ringStroke: hit.ringStroke, fillBg: hit.fillBg, status: hit.statusText },
    preset: { quietWinValue: preset.quietWinValue, quietWinText: preset.quietWinText, quietBtnText: preset.quietBtnText, quietWinOptions: preset.quietWinOptions },
    paused: { pauseUntilPressed: paused.pauseUntilPressed, pauseUntilOn: paused.pauseUntilOn, status: paused.statusText, ctaLabel: paused.ctaLabel }
  };
}

// 3.11.0: snooze, weekly target, gap presets and the settings backup. The
// clock sits on a Saturday noon local; the week has 840 pts, so a weekly
// target of 800 is hit. Snooze pauses auto for one hour. The gap preset sets
// Min and Max in one click. Copy and paste settings flash the status.
{
  const now = new Date();
  const sat = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 12, 0, 0, 0);
  sat.setDate(sat.getDate() + (sat.getDay() === 6 ? 0 : (6 - sat.getDay() + 7) % 7));
  const clockOffset = sat.getTime() - Date.now();
  const seed = JSON.stringify({ weeklyTarget: 800, autoDaily: false });
  const { ctx, page } = await pageFor(1440, 900, { goal: GOAL, state: seed, clockOffset: clockOffset, wait: 1800, clipboard: true, noClaim: true });
  await page.evaluate(() => { const A = window.__RA_AGENT__; A.stats.desktop = 120; A.stats.desktopMax = 200; A.stats.today = 120; A.render(); });
  await page.waitForTimeout(150);
  const simple = await metrics(page);
  await page.evaluate(() => { document.querySelector('#ra-host').shadowRoot.querySelector('.uimode').click(); });
  await page.waitForTimeout(350);
  const advanced = await metrics(page);
  await page.screenshot({ path: path.join(outDir, 'panel-snooze-weekly-advanced-1440x900.png') });
  await page.evaluate(() => { const A = window.__RA_AGENT__; A.state.autoDaily = true; A.render(); const sh = document.querySelector('#ra-host').shadowRoot; const b = sh.querySelector('.snooze'); if (b) b.click(); });
  await page.waitForTimeout(250);
  const snooze = await metrics(page);
  await page.evaluate(() => { document.querySelector('#ra-host').shadowRoot.querySelector('.uimode').click(); });
  await page.waitForTimeout(250);
  const snoozeSimple = await metrics(page);
  await page.evaluate(() => { document.querySelector('#ra-host').shadowRoot.querySelector('.uimode').click(); });
  await page.waitForTimeout(250);
  await page.evaluate(() => { const A = window.__RA_AGENT__; A.state.autoPaused = false; A.state.pausedUntil = 0; A.state.pausedKind = ''; A.state.autoDaily = false; A.render(); });
  await page.waitForTimeout(150);
  await page.evaluate(() => { const sh = document.querySelector('#ra-host').shadowRoot; const s = sh.querySelector('.gappreset'); if (s) { s.value = '1'; s.dispatchEvent(new Event('change', { bubbles: true })); } });
  await page.waitForTimeout(250);
  const gap = await metrics(page);
  await page.screenshot({ path: path.join(outDir, 'panel-settings-backup-advanced-1440x900.png') });
  // 3.14.0: the copy and paste flashes are read with a MutationObserver, so
  // the next tick cannot wipe the text before the check sees it.
  const copied = await page.evaluate(() => new Promise((resolve) => {
    const sh = document.querySelector('#ra-host').shadowRoot;
    const st = sh.querySelector('.status');
    const b = sh.querySelector('.copysettings');
    let done = false;
    const obs = new MutationObserver(() => {
      const t = st.textContent;
      if (!done && (t === 'Settings copied' || t === 'Copy failed')) { done = true; obs.disconnect(); resolve(t); }
    });
    obs.observe(st, { childList: true, characterData: true, subtree: true });
    if (b) b.click();
    setTimeout(() => { if (!done) { done = true; obs.disconnect(); resolve(st.textContent); } }, 3000);
  }));
  const restored = await page.evaluate(() => new Promise((resolve) => {
    const sh = document.querySelector('#ra-host').shadowRoot;
    const st = sh.querySelector('.status');
    const b = sh.querySelector('.pastesettings');
    let done = false;
    const obs = new MutationObserver(() => {
      const t = st.textContent;
      if (!done && (t === 'Settings restored' || t === 'Clipboard blocked' || t === 'Not rewards-automator settings')) { done = true; obs.disconnect(); resolve(t); }
    });
    obs.observe(st, { childList: true, characterData: true, subtree: true });
    if (b) b.click();
    setTimeout(() => { if (!done) { done = true; obs.disconnect(); resolve(st.textContent); } }, 3000);
  }));
  const afterPaste = await metrics(page);
  await ctx.close();
  result.snoozeWeekly = {
    simple: { ui: simple.ui, weeklyFieldShown: simple.weeklyFieldShown, gapPresetShown: simple.gapPresetShown, snoozeBtnShown: simple.snoozeBtnShown, copySettingsShown: simple.copySettingsShown, pasteSettingsShown: simple.pasteSettingsShown, status: simple.statusText, inside: simple.inside, overflow: simple.overflow },
    advanced: { ui: advanced.ui, weeklyFieldShown: advanced.weeklyFieldShown, weeklyFieldLabel: advanced.weeklyFieldLabel, weeklyFieldValue: advanced.weeklyFieldValue, weeklyFieldW: advanced.weeklyFieldW, gridW: advanced.gridW, gapFieldShown: advanced.gapFieldShown, gapFieldLabel: advanced.gapFieldLabel, gapPresetShown: advanced.gapPresetShown, gapPresetValue: advanced.gapPresetValue, gapPresetText: advanced.gapPresetText, gapPresetOptions: advanced.gapPresetOptions, snoozeBtnShown: advanced.snoozeBtnShown, snoozeBtnText: advanced.snoozeBtnText, snoozeBtnPressed: advanced.snoozeBtnPressed, snoozeBtnOn: advanced.snoozeBtnOn, copySettingsShown: advanced.copySettingsShown, copySettingsText: advanced.copySettingsText, pasteSettingsShown: advanced.pasteSettingsShown, pasteSettingsText: advanced.pasteSettingsText, status: advanced.statusText, inside: advanced.inside, overflow: advanced.overflow },
    snooze: { snoozeBtnPressed: snooze.snoozeBtnPressed, snoozeBtnOn: snooze.snoozeBtnOn, status: snooze.statusText, ctaLabel: snooze.ctaLabel },
    snoozeSimple: { status: snoozeSimple.statusText, snoozeBtnShown: snoozeSimple.snoozeBtnShown },
    gap: { gapPresetValue: gap.gapPresetValue, gapPresetText: gap.gapPresetText, status: gap.statusText },
    backup: { copied: copied, restored: restored, status: afterPaste.statusText, gapPresetValue: afterPaste.gapPresetValue, weeklyFieldValue: afterPaste.weeklyFieldValue }
  };
}

// 3.12.0: my search words, the weekly target progress, reset settings and the
// snooze presets. The clock sits on a Saturday noon local; the week has 840
// pts, so a weekly target of 900 is not hit yet (93%). The snooze select sets
// 15 min. Reset settings arms on the first click and resets on the second.
{
  const now = new Date();
  const sat = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 12, 0, 0, 0);
  sat.setDate(sat.getDate() + (sat.getDay() === 6 ? 0 : (6 - sat.getDay() + 7) % 7));
  const clockOffset = sat.getTime() - Date.now();
  const seed = JSON.stringify({ weeklyTarget: 900, autoDaily: false, customQueries: 'recipes, football, python', snoozeMin: 60 });
  const { ctx, page } = await pageFor(1440, 900, { goal: GOAL, state: seed, clockOffset: clockOffset, wait: 1800, clipboard: true, noClaim: true });
  await page.evaluate(() => { const A = window.__RA_AGENT__; A.stats.desktop = 120; A.stats.desktopMax = 200; A.stats.today = 120; A.render(); });
  await page.waitForTimeout(150);
  const simple = await metrics(page);
  await page.evaluate(() => { document.querySelector('#ra-host').shadowRoot.querySelector('.uimode').click(); });
  await page.waitForTimeout(350);
  const advanced = await metrics(page);
  await page.evaluate(() => { const sh = document.querySelector('#ra-host').shadowRoot; const c = sh.querySelector('.card'); const f = sh.querySelector('.field.custom'); if (c && f) { const cr = c.getBoundingClientRect(); const fr = f.getBoundingClientRect(); c.scrollTop += fr.top - cr.top - 300; } });
  await page.waitForTimeout(120);
  await page.screenshot({ path: path.join(outDir, 'panel-search-words-advanced-1440x900.png') });
  await page.evaluate(() => { const sh = document.querySelector('#ra-host').shadowRoot; const i = sh.querySelector('.customq'); if (i) { i.value = 'alpha, beta'; i.dispatchEvent(new Event('input', { bubbles: true })); } });
  await page.waitForTimeout(200);
  const typed = await metrics(page);
  await page.evaluate(() => { const sh = document.querySelector('#ra-host').shadowRoot; const s = sh.querySelector('.snoozewin'); if (s) { s.value = '0'; s.dispatchEvent(new Event('change', { bubbles: true })); } });
  await page.waitForTimeout(200);
  const snoozePick = await metrics(page);
  await page.evaluate(() => { const A = window.__RA_AGENT__; A.state.autoDaily = true; A.render(); const sh = document.querySelector('#ra-host').shadowRoot; const b = sh.querySelector('.snooze'); if (b) b.click(); });
  await page.waitForTimeout(250);
  const snooze = await metrics(page);
  await page.evaluate(() => { const sh = document.querySelector('#ra-host').shadowRoot; sh.querySelector('.uimode').click(); });
  await page.waitForTimeout(250);
  const snoozeSimple = await metrics(page);
  await page.evaluate(() => { const sh = document.querySelector('#ra-host').shadowRoot; sh.querySelector('.uimode').click(); });
  await page.waitForTimeout(250);
  await page.evaluate(() => { const A = window.__RA_AGENT__; A.state.autoPaused = false; A.state.pausedUntil = 0; A.state.pausedKind = ''; A.state.autoDaily = false; A.render(); });
  await page.waitForTimeout(150);
  await page.evaluate(() => { const sh = document.querySelector('#ra-host').shadowRoot; const b = sh.querySelector('.resetsettings'); if (b) b.click(); });
  await page.waitForTimeout(200);
  const armed = await metrics(page);
  await page.evaluate(() => { const sh = document.querySelector('#ra-host').shadowRoot; const c = sh.querySelector('.card'); const b = sh.querySelector('.resetsettings'); if (c && b) { const cr = c.getBoundingClientRect(); const br = b.getBoundingClientRect(); c.scrollTop += br.top - cr.top - 300; } });
  await page.waitForTimeout(120);
  await page.screenshot({ path: path.join(outDir, 'panel-reset-settings-advanced-1440x900.png') });
  await page.evaluate(() => { const sh = document.querySelector('#ra-host').shadowRoot; const b = sh.querySelector('.resetsettings'); if (b && !b.classList.contains('armed')) b.click(); });
  await page.waitForTimeout(120);
  const resetStatus = await page.evaluate(() => { const sh = document.querySelector('#ra-host').shadowRoot; const b = sh.querySelector('.resetsettings'); if (b) b.click(); return sh.querySelector('.status').textContent; });
  await page.waitForTimeout(200);
  const reset = await metrics(page);
  await ctx.close();
  result.customSnooze = {
    simple: { ui: simple.ui, customFieldShown: simple.customFieldShown, snoozeWinShown: simple.snoozeWinShown, resetSettingsShown: simple.resetSettingsShown, wrTargetShown: simple.wrTargetShown, wrTargetHit: simple.wrTargetHit, wrTargetPct: simple.wrTargetPct, wrTargetFill: simple.wrTargetFill, wrTargetLine: simple.wrTargetLine, status: simple.statusText, inside: simple.inside, overflow: simple.overflow },
    advanced: { ui: advanced.ui, customFieldShown: advanced.customFieldShown, customFieldLabel: advanced.customFieldLabel, customFieldValue: advanced.customFieldValue, customFieldW: advanced.customFieldW, gridW: advanced.gridW, snoozeWinShown: advanced.snoozeWinShown, snoozeWinValue: advanced.snoozeWinValue, snoozeWinText: advanced.snoozeWinText, snoozeWinOptions: advanced.snoozeWinOptions, resetSettingsShown: advanced.resetSettingsShown, resetSettingsText: advanced.resetSettingsText, resetSettingsPressed: advanced.resetSettingsPressed, resetSettingsArmed: advanced.resetSettingsArmed, wrTargetShown: advanced.wrTargetShown, wrTargetHit: advanced.wrTargetHit, wrTargetPct: advanced.wrTargetPct, wrTargetFill: advanced.wrTargetFill, wrTargetLine: advanced.wrTargetLine, status: advanced.statusText, inside: advanced.inside, overflow: advanced.overflow },
    typed: { customFieldValue: typed.customFieldValue },
    snoozePick: { snoozeWinValue: snoozePick.snoozeWinValue, snoozeWinText: snoozePick.snoozeWinText, snoozeBtnText: snoozePick.snoozeBtnText },
    snooze: { snoozeBtnPressed: snooze.snoozeBtnPressed, snoozeBtnOn: snooze.snoozeBtnOn, snoozeBtnText: snooze.snoozeBtnText, status: snooze.statusText, ctaLabel: snooze.ctaLabel },
    snoozeSimple: { status: snoozeSimple.statusText, snoozeWinShown: snoozeSimple.snoozeWinShown },
    armed: { resetSettingsText: armed.resetSettingsText, resetSettingsPressed: armed.resetSettingsPressed, resetSettingsArmed: armed.resetSettingsArmed, customFieldValue: armed.customFieldValue },
    reset: { statusSync: resetStatus, customFieldValue: reset.customFieldValue, snoozeWinValue: reset.snoozeWinValue, snoozeBtnText: reset.snoozeBtnText, weeklyFieldValue: reset.weeklyFieldValue, gapPresetValue: reset.gapPresetValue, gapPresetText: reset.gapPresetText, resetSettingsText: reset.resetSettingsText, resetSettingsArmed: reset.resetSettingsArmed, wrTargetShown: reset.wrTargetShown }
  };
}

// 3.13.0: word packs, the word count and the level card. The fixture has no
// level, so the case sets Gold. The pack fills My search words in one click.
{
  const seed = JSON.stringify({ customQueries: 'recipes, football, python', autoDaily: false });
  const { ctx, page } = await pageFor(1440, 900, { goal: GOAL, state: seed, wait: 1800, noClaim: true });
  const simple = await metrics(page);
  await page.evaluate(() => { document.querySelector('#ra-host').shadowRoot.querySelector('.uimode').click(); });
  await page.waitForTimeout(350);
  await page.evaluate(() => { const A = window.__RA_AGENT__; A.stats.tier = 'Gold'; A.stats.tierLevel = 3; A.render(); });
  await page.waitForTimeout(150);
  const advanced = await metrics(page);
  await page.evaluate(() => { const sh = document.querySelector('#ra-host').shadowRoot; const c = sh.querySelector('.card'); const t = sh.querySelector('.tiercard'); if (c && t) { const cr = c.getBoundingClientRect(); const tr = t.getBoundingClientRect(); c.scrollTop += tr.top - cr.top - 80; } });
  await page.waitForTimeout(120);
  await page.screenshot({ path: path.join(outDir, 'panel-level-advanced-1440x900.png') });
  const packStatus = await page.evaluate(() => { const sh = document.querySelector('#ra-host').shadowRoot; const s = sh.querySelector('.wordpack'); if (s) { s.value = '1'; s.dispatchEvent(new Event('change', { bubbles: true })); } return sh.querySelector('.status').textContent; });
  await page.waitForTimeout(200);
  const pack = await metrics(page);
  await page.evaluate(() => { const sh = document.querySelector('#ra-host').shadowRoot; const c = sh.querySelector('.card'); const f = sh.querySelector('.field.custom'); if (c && f) { const cr = c.getBoundingClientRect(); const fr = f.getBoundingClientRect(); c.scrollTop += fr.top - cr.top - 300; } });
  await page.waitForTimeout(120);
  await page.screenshot({ path: path.join(outDir, 'panel-word-packs-advanced-1440x900.png') });
  await page.evaluate(() => { const sh = document.querySelector('#ra-host').shadowRoot; const i = sh.querySelector('.customq'); if (i) { i.value = 'alpha, beta'; i.dispatchEvent(new Event('input', { bubbles: true })); } });
  await page.waitForTimeout(200);
  const typed = await metrics(page);
  await page.evaluate(() => { const sh = document.querySelector('#ra-host').shadowRoot; const i = sh.querySelector('.customq'); if (i) { i.value = 'alpha'; i.dispatchEvent(new Event('input', { bubbles: true })); } });
  await page.waitForTimeout(200);
  const one = await metrics(page);
  await page.evaluate(() => { const sh = document.querySelector('#ra-host').shadowRoot; const i = sh.querySelector('.customq'); if (i) { i.value = ''; i.dispatchEvent(new Event('input', { bubbles: true })); } });
  await page.waitForTimeout(200);
  const cleared = await metrics(page);
  await page.evaluate(() => { const A = window.__RA_AGENT__; A.stats.tier = ''; A.stats.tierLevel = 0; A.render(); });
  await page.waitForTimeout(150);
  const off = await metrics(page);
  const info = await page.evaluate(() => { const A = window.__RA_AGENT__; return { gold: A.tierInfo('Gold'), silver: A.tierInfo('Silver'), member: A.tierInfo('Member'), none: A.tierInfo(null), level: A.tierInfo('', 3), run: A.runDoneText(5, 5, 120), runNoPts: A.runDoneText(5, 5, null) }; });
  await page.evaluate(() => { const A = window.__RA_AGENT__; A.stats.tier = 'Gold'; A.stats.tierLevel = 3; A.render(); const sh = document.querySelector('#ra-host').shadowRoot; sh.querySelector('.uimode').click(); });
  await page.waitForTimeout(250);
  const simpleGold = await metrics(page);
  await ctx.close();
  result.wordPacksLevel = {
    simple: { ui: simple.ui, tierCardShown: simple.tierCardShown, customFieldShown: simple.customFieldShown, wordPackShown: simple.wordPackShown, inside: simple.inside, overflow: simple.overflow },
    advanced: { ui: advanced.ui, tierCardShown: advanced.tierCardShown, tierTitle: advanced.tierTitle, tierName: advanced.tierName, tierLine: advanced.tierLine, tierLevel: advanced.tierLevel, customFieldShown: advanced.customFieldShown, customFieldValue: advanced.customFieldValue, customCount: advanced.customCount, wordPackShown: advanced.wordPackShown, wordPackValue: advanced.wordPackValue, wordPackOptions: advanced.wordPackOptions, inside: advanced.inside, overflow: advanced.overflow },
    pack: { customFieldValue: pack.customFieldValue, customCount: pack.customCount, wordPackValue: pack.wordPackValue, status: packStatus },
    typed: { customFieldValue: typed.customFieldValue, customCount: typed.customCount, wordPackValue: typed.wordPackValue },
    one: { customCount: one.customCount },
    cleared: { customCount: cleared.customCount, wordPackValue: cleared.wordPackValue },
    off: { tierCardShown: off.tierCardShown },
    info: info,
    simpleGold: { tierCardShown: simpleGold.tierCardShown, customFieldShown: simpleGold.customFieldShown, wordPackShown: simpleGold.wordPackShown }
  };
}

// 3.14.0: the level progress, the clear words button, the test notification
// and the click-to-copy diagnose box. The fixture has no level, so the case
// sets Silver with 600 points this month.
{
  const seed = JSON.stringify({ customQueries: 'alpha, beta', autoDaily: false });
  const { ctx, page } = await pageFor(1440, 900, { goal: GOAL, state: seed, wait: 1800, noClaim: true, clipboard: true });
  await page.evaluate(() => { document.querySelector('#ra-host').shadowRoot.querySelector('.uimode').click(); });
  await page.waitForTimeout(350);
  await page.evaluate(() => { const A = window.__RA_AGENT__; A.stats.tier = 'Silver'; A.stats.tierLevel = 2; A.stats.month = 600; A.stats.monthlyBonuses = { actions: { done: 1, need: 2 } }; A.render(); });
  await page.waitForTimeout(150);
  const advanced = await metrics(page);
  await page.evaluate(() => { const sh = document.querySelector('#ra-host').shadowRoot; const c = sh.querySelector('.card'); const t = sh.querySelector('.tiercard'); if (c && t) { const cr = c.getBoundingClientRect(); const tr = t.getBoundingClientRect(); c.scrollTop += tr.top - cr.top - 80; } });
  await page.waitForTimeout(120);
  await page.screenshot({ path: path.join(outDir, 'panel-level-progress-advanced-1440x900.png') });
  await page.screenshot({ path: path.join(outDir, 'panel-level-perks-advanced-1440x900.png') });
  await page.evaluate(() => { const sh = document.querySelector('#ra-host').shadowRoot; const c = sh.querySelector('.card'); const f = sh.querySelector('.field.custom'); if (c && f) { const cr = c.getBoundingClientRect(); const fr = f.getBoundingClientRect(); c.scrollTop += fr.top - cr.top - 300; } });
  await page.waitForTimeout(120);
  await page.screenshot({ path: path.join(outDir, 'panel-clear-words-advanced-1440x900.png') });
  const notifyStatus = await page.evaluate(() => { const sh = document.querySelector('#ra-host').shadowRoot; const b = sh.querySelector('.testnotify'); if (b) b.click(); return sh.querySelector('.status').textContent; });
  await page.waitForTimeout(120);
  const notify = await metrics(page);
  const clearStatus = await page.evaluate(() => { const sh = document.querySelector('#ra-host').shadowRoot; const b = sh.querySelector('.clearwords'); if (b) b.click(); return sh.querySelector('.status').textContent; });
  await page.waitForTimeout(120);
  const cleared = await metrics(page);
  const diag = await page.evaluate(async () => {
    const sh = document.querySelector('#ra-host').shadowRoot;
    const b = sh.querySelector('.diagbtn');
    if (b) b.click();
    await new Promise((r) => setTimeout(r, 120));
    const box = sh.querySelector('.diagbox');
    const text = box ? box.textContent : '';
    const title = box ? box.title : '';
    if (box) box.click();
    await new Promise((r) => setTimeout(r, 80));
    let clip = '';
    try { clip = await navigator.clipboard.readText(); } catch (e) { clip = ''; }
    return { shown: !!box && !box.hidden && box.getClientRects().length > 0, title: title, text: text, clip: clip.replace(/\r\n/g, '\n'), status: sh.querySelector('.status').textContent };
  });
  const info = await page.evaluate(() => { const A = window.__RA_AGENT__; return { m: A.tierNext('Member', 160), mHit: A.tierNext('Member', 500), s: A.tierNext('Silver', 600), g: A.tierNext('Gold', 900), none: A.tierNext(null), lvl: A.tierNext('', 100, 2), nul: A.tierNext('Silver', null), bad: A.tierNext('Member', 'x'), perks: A.tierPerks('Silver', 2, { actions: { done: 1, need: 2 } }), perksGold: A.tierPerks('Gold', 3, null), perksNone: A.tierPerks(null), srnA: A.streakRiskNote({ level: 'risk' }, { notify: true }, '2026-12-25'), srnB: A.streakRiskNote({ level: 'risk' }, { notify: true, streakRiskDay: '2026-12-25' }, '2026-12-25') }; });
  await ctx.close();
  result.levelProgress = {
    advanced: { ui: advanced.ui, tierCardShown: advanced.tierCardShown, tierName: advanced.tierName, tierLine: advanced.tierLine, tierNextShown: advanced.tierNextShown, tierNextText: advanced.tierNextText, tierPerksShown: advanced.tierPerksShown, tierPerksText: advanced.tierPerksText, clearWordsShown: advanced.clearWordsShown, clearWordsText: advanced.clearWordsText, testNotifyShown: advanced.testNotifyShown, testNotifyText: advanced.testNotifyText, customCount: advanced.customCount, inside: advanced.inside, overflow: advanced.overflow },
    notify: { status: notifyStatus, shown: notify.testNotifyShown, text: notify.testNotifyText },
    cleared: { status: clearStatus, customCount: cleared.customCount, clearWordsShown: cleared.clearWordsShown, customFieldValue: cleared.customFieldValue, wordPackValue: cleared.wordPackValue },
    diag: { shown: diag.shown, title: diag.title, text: diag.text, clip: diag.clip, status: diag.status },
    info: info
  };
}

await browser.close();

const views = Object.values(result.views);
const nowD = new Date();
const dimNow = new Date(nowD.getFullYear(), nowD.getMonth() + 1, 0).getDate();
const domNow = nowD.getDate();
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const monthTitle = MONTHS[nowD.getMonth()] + ' ' + nowD.getFullYear();
const monthShort = MONTHS[nowD.getMonth()].slice(0, 3);
const histDone = Math.min(15, domNow);
const histDoneText = histDone + (histDone === 1 ? ' day' : ' days') + ' done';
const histDoneLine = histDoneText + ' this month';
const histDoneTitle = 'Daily streak from your Rewards account · ' + histDoneText + ' in ' + monthTitle;
const streakDone = domNow;
const streakDoneText = streakDone + (streakDone === 1 ? ' day' : ' days') + ' done';
const streakDoneLine = streakDoneText + ' this month';
const dayKeyOf = (d) => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
const streakStartD = new Date(nowD.getFullYear(), nowD.getMonth(), nowD.getDate() - 105, 12);
const monthInfo = (d) => {
  const dim = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
  let on = 0;
  for (let i = 1; i <= dim; i += 1) { if (dayKeyOf(new Date(d.getFullYear(), d.getMonth(), i, 12)) >= dayKeyOf(streakStartD)) on += 1; }
  return { title: MONTHS[d.getMonth()] + ' ' + d.getFullYear(), dim: dim, on: on, off: dim - on, sum: on + (on === 1 ? ' day' : ' days') + ' done', canPrev: dayKeyOf(streakStartD) < dayKeyOf(new Date(d.getFullYear(), d.getMonth(), 1, 12)) };
};
const prev1M = monthInfo(new Date(nowD.getFullYear(), nowD.getMonth() - 1, 1, 12));
const prev2M = monthInfo(new Date(nowD.getFullYear(), nowD.getMonth() - 2, 1, 12));
const prev3M = monthInfo(new Date(nowD.getFullYear(), nowD.getMonth() - 3, 1, 12));
const prev4M = monthInfo(new Date(nowD.getFullYear(), nowD.getMonth() - 4, 1, 12));
const ok = result.errors.length === 0
  && views.every((v) => v.simple.inside && v.simple.overflow <= 1 && v.simple.ui === 'simple' && v.simple.uiBtn === 'advanced' && !v.simple.gridShown && v.simple.updHidden === false && !v.simple.changelogShown
      && v.simple.goalShown && v.simple.goalInside && v.simple.goalName === '1 month Game Pass Ultimate' && v.simple.goalText === GOAL_TEXT && v.simple.goalFill === '62.3%'
      && v.simple.goalRailShown && !v.simple.goalSubShown && !v.simple.goalSepShown && !v.simple.goalClaimShown && !v.simple.goalEditShown && !v.simple.goalLabelShown
      && !v.simple.chartShown && !v.simple.goalDropShown && !v.simple.ptsLineShown && !v.simple.goalWorthShown
      && v.simple.ringShown && v.simple.ringOffset === '95' && v.simple.heroLabel === 'Points today' && v.simple.meterNum === '10' && v.simple.meterOf === 'of 200 pts' && !v.simple.pctShown
      && !v.simple.modesShown && !v.simple.phasesShown && !v.simple.rgbShown && !v.simple.pillShown && !v.simple.subtitleShown
      && !v.simple.todayShown && !v.simple.goalsShown && !v.simple.dailyItemsShown && !v.simple.resetShown && !v.simple.lastRunShown && !v.simple.todayMetaShown && !v.simple.streakRowShown && !v.simple.planShown && !v.simple.goalsBtnShown
      && v.simple.labelsShown.length === 0 && v.simple.statusText === 'Not searching' && v.simple.statusTone === 'idle'
      && v.simple.dailyItems.length === 3 && v.simple.goals.length === 5 && v.simple.goals.some((g) => /Bing Star/.test(g))
      && v.simple.goalMain === '5,654 pts to go' && v.simple.modePressed.length === 3 && v.simple.modePressed.every((p) => p === 'true' || p === 'false')
      && v.simple.simpleStatShown === true && /^120 pts earned today/.test(v.simple.simpleStat || '')
      && v.simple.leftStatShown === true && v.simple.leftStat === '613 pts left today' && /^Points you can still get today/.test(v.simple.leftStatTitle || '')
      && v.simple.weekLineShown === false && v.simple.weekShown === false && v.simple.weekRecapShown === true && /^[A-Z][a-z]{2} \d{1,2} – [A-Z][a-z]{2} \d{1,2}$/.test(v.simple.weekRecapRange || '') && v.simple.weekRecapDelta === '-60 pts vs last week' && v.simple.weekRecapDeltaKind === 'down' && v.simple.weekRecapThis === '+840 pts' && v.simple.weekRecapPrev === '+900 pts' && v.simple.weekRecapBest === '120 pts' && /^best · \d\d\/\d\d$/.test(v.simple.weekRecapBestLabel || '') && v.simple.weekRecapStreak === '—' && v.simple.weekRecapStreakRisk === 'false' && v.simple.weekRecapGoalKind === 'open' && v.simple.weekRecapGoalTitle === '1 month Game Pass Ultimate' && v.simple.weekRecapGoalPct === '62%' && v.simple.weekRecapGoalFill === '62%' && v.simple.weekRecapGoalLine === '5,654 pts to go ≈ $4.71 · ~48 days at 120/day' && v.simple.weekRecapGoalBtn === 'change goal' && v.simple.weekRecapTasks === '5 tasks done · ~2 min saved' && v.simple.weekRecapCsv === 'export CSV' && /^this week \+840 pts · avg 120\/day · last week \+900 pts · -60 pts vs last week · best day 120 pts on \d\d\/\d\d · [A-Z][a-z]{2} \d{1,2} – [A-Z][a-z]{2} \d{1,2}$/.test(v.simple.weekRecapTitle || '') && v.simple.csvSimpleShown === true && v.simple.csvSimpleText === 'export CSV'
      && v.simple.valueLineShown === true && v.simple.valueLine === 'best value: $10 Xbox gift card · 1,200 pts per $1' && /^Best value: \$10 Xbox gift card \(1,200 pts per \$1\)\. Next: \$5 gift card \(1,300 pts per \$1\)\./.test(v.simple.valueLineTitle || '')
      && v.simple.historyShown === false && v.simple.valueBoxShown === false
      && v.simple.goalPctShown === true && v.simple.goalPct === '62%' && v.simple.goalPickShown === true && v.simple.goalPickText === 'pick reward'
      && v.simple.goalReadyShown === false && v.simple.goalCouponShown === false && v.simple.goalRedeemCouponShown === false
      && v.simple.todayPlanShown === true && v.simple.todayPlanSum === '7 left' && v.simple.todayPlanDone === 'false'
      && v.simple.todayPlanItems.join('|') === 'claim points +423 pts|38 searches +190 pts|3 daily set cards|Bing Star|Monthly level-up|Default search|Explore on Bing'
      && v.simple.todayPlanPts.join('|') === '423|190|||||' && v.simple.todayPlanBadges.join('|') === '+423 pts|+190 pts'
      && v.simple.todayPlanTitles[0] === 'claim points · +423 pts' && v.simple.todayPlanTitles[1] === '38 searches · +190 pts' && v.simple.todayPlanTitles[2] === '3 daily set cards'
      && v.simple.todayPlanGoalShown === true && v.simple.todayPlanGoalKind === 'open' && v.simple.todayPlanGoalText === '5,654 pts to go' && v.simple.todayPlanGoalSub === '~48 days at 120/day'
      && v.simple.reportShown === true && /^[A-Z][a-z]{2} \d{1,2}$/.test(v.simple.reportBadge || '') && v.simple.reportPtsShown === true && v.simple.reportPts === '+120 pts' && v.simple.reportDone === '5' && v.simple.reportSaved === '~2 min'
      && v.simple.reportItems.join('|') === '5 searches' && v.simple.reportItemPts.join('|') === '' && v.simple.reportItemTitles.join('|') === '5 searches' && v.simple.reportTitle === '5 tasks done · +120 pts earned today · ~2 min saved'
      && v.simple.reportCopyShown === true && v.simple.reportCopyText === 'copy report' && v.simple.reportCopyCopied === '' && v.simple.reportCopySay === ''
      && v.simple.weekShown === false && v.simple.weekRecapShown === true && v.simple.weekRecapH > 90 && v.simple.weekRecapH < 150
      && v.simple.whatsNewShown === true && v.simple.whatsNewTitle === 'New in 3.49.0' && v.simple.whatsNewText === 'New in 3.49.0: repo agent: header fix, cooldown, context rates, explore · repo agent: observe, decide, act, learn · goal milestones, copy sources, small fixes' && v.simple.whatsNewClose === 'got it'
      && v.simple.themeShown === true && v.simple.themeText === 'dark' && v.simple.themePressed === 'false' && v.simple.themeTitle === 'Switch to light theme' && v.simple.themeSunShown === false && v.simple.themeMoonShown === true
      && v.simple.wrapTheme === 'dark' && v.simple.cardTheme === 'dark' && v.simple.themeStored === '' && /rgb\(22, 28, 43\)/.test(v.simple.cardBg || '') && /rgb\(32, 40, 57\)/.test(v.simple.ballBg || '') && v.simple.ctaColor === 'rgb(26, 19, 5)'
      && v.simple.streakBarShown === true && v.simple.streakBarText === histDoneLine && v.simple.streakBarTone === 'idle' && v.simple.streakBarTitle === histDoneTitle
      && v.simple.pillsShown === true && v.simple.pillsRow.join('|') === 'simplestat|leftstat' && v.simple.pillsTop.length === 2 && v.simple.pillsTop[0] === v.simple.pillsTop[1]
      && v.simple.streakCalShown === false && v.simple.streakCalHeadShown === false && v.simple.installHelpShown === false && v.simple.earnMoreShown === false
      && v.simple.yearMapShown === false && v.simple.yearMapHeadShown === false && v.simple.quietBtnShown === false
      && v.simple.guardShown === false
      && v.simple.goalForecastShown === true && /^at this pace: 15,000 pts on (Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec) \d{1,2}(, \d{4})? · 48 days to go$/.test(v.simple.goalForecast || '') && /^15,000 pts on (Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec) \d{1,2}(, \d{4})?$/.test(v.simple.goalForecastDate || '') && v.simple.goalForecastDays === ' · 48 days to go' && /^At 120 pts a day, the goal is reached on .+ \(48 days from today\)$/.test(v.simple.goalForecastTitle || '') && /· on (Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec) \d{1,2}(, \d{4})?$/.test(v.simple.ballTitle || ''))
  && views.every((v) => v.advanced.inside && v.advanced.overflow <= 1 && v.advanced.ui === 'advanced' && v.advanced.uiBtn === 'simple' && v.advanced.gridShown && v.advanced.weekNoteShown && /best streak 3 days/.test(String(v.advanced.weekNote || ''))
      && v.advanced.ptsLineShown && /today 120/.test(v.advanced.ptsLine) && /month [\d,]+ tracked/.test(v.advanced.ptsLine) && /lifetime 50,120/.test(v.advanced.ptsLine) && !v.advanced.goalClaimHidden && /^(claiming…|423 pts ready to claim)$/.test(v.advanced.goalClaim)
      && v.advanced.chartShown && v.advanced.goalDropShown && /price drop · \$5 gift card 7,000 → 6,500 pts/.test(v.advanced.goalDrop || '')
      && v.advanced.modesShown && v.advanced.phasesShown && v.advanced.rgbShown && v.advanced.goalsShown && v.advanced.lastRunShown && v.advanced.todayMetaShown && v.advanced.goalWorthShown && v.advanced.labelsShown.includes('Last 7 days') && v.advanced.labelsShown.includes('Settings')
      && v.advanced.todayShown && v.advanced.dailyItemsShown && v.advanced.resetShown && v.advanced.changelogShown && v.advanced.goalSubShown && v.advanced.goalEditShown && v.advanced.goalLabelShown && v.advanced.pillShown && v.advanced.pctShown && v.advanced.planShown && v.advanced.goalsBtnShown
      && v.advanced.heroLabel === 'Points today' && v.advanced.meterNum === '10' && v.advanced.meterOf === 'of 200 pts' && v.advanced.meterPct === '5%'
      && v.advanced.goalMain === '5,654 pts to go' && !v.advanced.goalSepShown
      && v.advanced.weekTitles.length === 7 && v.advanced.weekTitles.every((t) => /\+120 pts$/.test(t))
      && v.advanced.simpleStatShown === false && v.advanced.leftStatShown === false && v.advanced.weekLineShown === false && v.advanced.valueLineShown === false
      && v.advanced.historyShown === true && v.advanced.historyBars === 14 && v.advanced.historyHits === 14 && v.advanced.historyToday === 1
      && /^14 days: \+1,740 pts · avg \+124\/day · best 180 on \d\d\/\d\d$/.test(v.advanced.historySum || '')
      && v.advanced.historyWeeks.length === 3 && /^This week\+840 pts7 days$/.test(v.advanced.historyWeeks[0]) && /^Last week\+900 pts7 days$/.test(v.advanced.historyWeeks[1]) && /^2 weeks ago\+120 pts1 day$/.test(v.advanced.historyWeeks[2])
      && v.advanced.historyBarTitles.length === 14 && /: \+120 pts$/.test(v.advanced.historyBarTitles[13]) && /: \+180 pts$/.test(v.advanced.historyBarTitles[4])
      && v.advanced.valueBoxShown === true && v.advanced.valueTitles.join('|') === '$10 Xbox gift card|$5 gift card' && v.advanced.valueRates.join('|') === '1,200 pts per $1|1,300 pts per $1' && v.advanced.valueSubs.join('|') === '12,000 pts|6,500 pts'
      && v.advanced.valueTip === 'Best value: $10 Xbox gift card (1,200 pts per $1). Next: $5 gift card (1,300 pts per $1). Xbox and Microsoft gift cards give the most value. Sweepstakes have no guaranteed value.'
      && v.advanced.goalPctShown === false && v.advanced.goalPickShown === false && v.advanced.goalReadyShown === false && v.advanced.goalCouponShown === false && v.advanced.goalRedeemCouponShown === false
      && v.advanced.todayPlanShown === false && v.advanced.reportShown === false && v.advanced.weekShown === false && v.advanced.weekRecapShown === true && v.advanced.weekRecapThis === '+840 pts' && v.advanced.weekRecapGoalBtn === 'change goal' && v.advanced.csvAdvShown === true && v.advanced.csvAdvText === 'export CSV' && v.advanced.guardShown === false
      && v.advanced.whatsNewShown === true && v.advanced.whatsNewTitle === 'New in 3.49.0' && v.advanced.whatsNewText === 'New in 3.49.0: repo agent: header fix, cooldown, context rates, explore · repo agent: observe, decide, act, learn · goal milestones, copy sources, small fixes' && v.advanced.whatsNewClose === 'got it'
      && v.advanced.themeShown === true && v.advanced.themeText === 'dark' && v.advanced.themePressed === 'false' && v.advanced.themeTitle === 'Switch to light theme' && v.advanced.themeSunShown === false && v.advanced.themeMoonShown === true
      && v.advanced.wrapTheme === 'dark' && v.advanced.cardTheme === 'dark' && v.advanced.themeStored === '' && /rgb\(22, 28, 43\)/.test(v.advanced.cardBg || '') && /rgb\(32, 40, 57\)/.test(v.advanced.ballBg || '') && v.advanced.ctaColor === 'rgb(26, 19, 5)'
      && v.advanced.streakBarShown === false && v.advanced.pillsShown === false
      && v.advanced.streakCalShown === true && v.advanced.streakCalHeadShown === true && v.advanced.streakCalMonth === monthTitle && v.advanced.streakCalSum === histDoneText
      && v.advanced.yearMapShown === true && v.advanced.yearMapHeadShown === true && v.advanced.yearMapTitle === 'Last 53 weeks' && v.advanced.yearMapSum === '1,860 pts · 15 days · best 180' && v.advanced.yearMapCells >= 365 && v.advanced.yearMapCells <= 371 && v.advanced.yearMapMonths.length >= 12 && v.advanced.yearMapToday === 1 && v.advanced.yearMapLit === 15 && v.advanced.yearMapMax === 1 && v.advanced.yearMapLegend.join('|') === '0|1|2|3|4' && v.advanced.yearMapGridW === 317 && v.advanced.yearMapGridH === 41 && v.advanced.yearMapCellW === 5 && v.advanced.yearMapCellH === 5 && v.advanced.yearMapInside === true && v.advanced.yearMapOverflow <= 1 && /0\.14\)$/.test(v.advanced.yearMapBg0 || '') && v.advanced.yearMapBg4 === 'rgb(233, 176, 74)'
      && v.advanced.quietBtnShown === true && v.advanced.quietBtnText === 'quiet hours 00–07' && v.advanced.quietBtnPressed === 'false' && v.advanced.quietBtnOn === false
      && v.advanced.streakCalDays === dimNow && v.advanced.streakCalOn === 0 && v.advanced.streakCalHit === histDone && v.advanced.streakCalOff === domNow - histDone && v.advanced.streakCalFuture === dimNow - domNow && v.advanced.streakCalToday === 1
      && v.advanced.streakCalTodayTitle === monthShort + ' ' + domNow + ': today · +120 pts' && v.advanced.streakCalLegend.join('|') === 'streak day|points day|today'
      && v.advanced.streakCalPrevDisabled === true && v.advanced.streakCalNextDisabled === true && v.advanced.streakCalPrevLabel === 'Previous month' && v.advanced.streakCalNextLabel === 'Next month' && v.advanced.streakCalPrevTitle === 'Previous month' && v.advanced.streakCalNextTitle === 'Next month' && v.advanced.streakCalPrevText === '‹' && v.advanced.streakCalNextText === '›'
      && v.advanced.streakCalOffColor === 'rgb(154, 164, 180)' && v.advanced.streakCalFutureColor !== v.advanced.streakCalOffColor && v.advanced.streakCalCellH === (v.advanced.vw <= 460 ? 26 : 24) && v.advanced.streakCalNavW === (v.advanced.vw <= 460 ? 26 : 22) && v.advanced.streakCalOverflow === 0
      && v.advanced.earnMoreShown === true && v.advanced.earnMoreOverflow === 0 && v.advanced.earnMoreRows.length === 2 && /^2 open · \+613 pts$/.test(v.advanced.earnMoreSum || '') && v.advanced.earnMoreLabels.join('|') === 'Daily searches|Claim points' && v.advanced.earnMoreTexts.join('|') === '38 left|ready' && v.advanced.earnMorePts.join('|') === '+190 pts|+423 pts' && v.advanced.earnMoreDone.join('|') === 'false|false'
  && result.earnMore.simple.shown === false && result.earnMore.advanced.shown === true && result.earnMore.advanced.overflow === 0 && result.earnMore.advanced.rows.length === 11 && /^7 open · \+1,825 pts$/.test(result.earnMore.advanced.sum || '') && result.earnMore.advanced.labels.join('|') === 'Bing search streak|Daily set streak|Bing app streak|Edge streak|Stamp bonus|Streak bonus|Monthly level bonus|Default search bonus|Star bonus|Daily searches|Claim points' && result.earnMore.advanced.texts.join('|') === '3/7 days|2/7 days|0/7 days|0/7 days|10/12|4/7|done|open|50/3,500|38 left|ready' && result.earnMore.advanced.pts.join('|') === '+50 pts|+120 pts|+1,000 pts|+105 pts|+350 pts|+190 pts|+10 pts' && result.earnMore.advanced.done.join('|') === 'true|true|false|false|false|false|true|false|true|false|false'
      && v.advanced.installHelpShown === true && v.advanced.installHelpOpen === false && v.advanced.installHelpSummary === 'install in other browsers' && v.advanced.installHelpRows.join('|') === 'ChromeTampermonkey or Violentmonkey|EdgeTampermonkey or Violentmonkey|FirefoxTampermonkey or Violentmonkey|BraveTampermonkey or Violentmonkey|OperaTampermonkey or Violentmonkey|SafariTampermonkey (Mac App Store)' && v.advanced.installHelpLink === 'rewards-automator.user.js' && v.advanced.installHelpHref === 'https://github.com/ezurinho/rewards-automator/releases/latest/download/rewards-automator.user.js' && v.advanced.installHelpNote === 'Updates come by themselves.'
      && v.advanced.goalForecastShown === true && /^at this pace: 15,000 pts on .+ · 48 days to go$/.test(v.advanced.goalForecast || ''))
  && result.edgeMode.bing.cardShown === true && result.edgeMode.bing.ballShown === false && result.edgeMode.bing.edgePillShown === true && result.edgeMode.bing.edgePillText === 'Edge mode' && result.edgeMode.bing.edgeCardShown === false
  && result.edgeMode.blocked.cardShown === false && result.edgeMode.blocked.ballShown === false && result.edgeMode.blocked.edgeCardShown === true && result.edgeMode.blocked.edgeText === 'Edge blocks this page. Open bing.com to run the tasks.' && result.edgeMode.blocked.edgeSub === 'The Rewards Automator extension runs on bing.com. Tampermonkey cannot run on rewards.bing.com in Edge.' && result.edgeMode.blocked.edgeBtn === 'Open bing.com'
  && result.ring.ring === true && result.ring.offset === '95' && result.ring.num === '10' && result.ring.of === 'of 200 pts' && result.ring.pct === '5%' && result.ring.fillWidth === '5%' && result.ring.railNow === '5'
  && result.ring.heroLabel === 'Points today'
  && result.ring.activeMode === 'desktop' && result.ring.pressed.join(',') === 'true,false,false' && result.ring.main === '5,654 pts to go' && /^9,346 of 15,000 pts/.test(result.ring.sub || '')
  && result.ring.sep === false && result.ring.modes === false && result.ring.phases === false && result.ring.labels.length === 0
  && result.points65.simple.meterNum === '65' && result.points65.simple.meterOf === 'of 200 pts' && result.points65.simple.meterPct === '33%' && result.points65.simple.heroLabel === 'Points today' && result.points65.simple.ringOffset === '67' && result.points65.simple.pctShown === false
  && result.points65.simple.planShown === false && result.points65.simple.todayShown === false
  && result.points65.simple.leftStatShown === true && result.points65.simple.leftStat === '558 pts left today' && result.points65.simple.todayPts === '~558 pts left today'
  && result.points65.simple.status === 'Not searching' && result.points65.simple.tone === 'idle'
  && result.points65.simple.modesShown === false && result.points65.simple.phasesShown === false && result.points65.simple.rgbShown === false && result.points65.simple.goalsShown === false && result.points65.simple.lastRunShown === false && result.points65.simple.todayMetaShown === false && result.points65.simple.goalWorthShown === false
  && result.points65.simple.cardScroll && result.points65.simple.cardScroll.sh <= result.points65.simple.cardScroll.h + 1
  && result.points65.simple.todayPlanShown === true && result.points65.simple.todayPlanSum === '7 left' && result.points65.simple.todayPlanItems.join('|') === 'claim points +423 pts|27 searches +135 pts|3 daily set cards|Bing Star|Monthly level-up|Default search|Explore on Bing' && result.points65.simple.todayPlanPts.join('|') === '423|135|||||' && result.points65.simple.todayPlanBadges.join('|') === '+423 pts|+135 pts' && result.points65.simple.todayPlanTitles[1] === '27 searches · +135 pts' && result.points65.simple.todayPlanGoalShown === true && result.points65.simple.todayPlanGoalKind === 'open' && result.points65.simple.todayPlanGoalText === '2,654 pts to go' && result.points65.simple.todayPlanGoalSub === '~23 days at 120/day'
  && result.points65.simple.goalForecastShown === true && /^at this pace: 12,000 pts on .+ · 23 days to go$/.test(result.points65.simple.goalForecast || '') && result.points65.simple.goalForecastDays === ' · 23 days to go'
  && result.points65.advanced.phaseDesk === '65/200' && result.points65.advanced.phaseMob === '0/0'
  && /^135 pts left · 27 searches/.test(result.points65.advanced.plan || '') && result.points65.advanced.status === 'Auto is off. Switch it on: 135 pts left (27 searches).' && result.points65.advanced.todayShown === true && result.points65.advanced.pctShown === true
  && result.points65.advanced.modesShown === true && result.points65.advanced.phasesShown === true && result.points65.advanced.rgbShown === true && result.points65.advanced.goalsShown === true && result.points65.advanced.lastRunShown === true && result.points65.advanced.todayMetaShown === true && result.points65.advanced.goalWorthShown === true
  && result.goalsToggle.first.shown === true && result.goalsToggle.first.count === 5 && result.goalsToggle.first.btn === 'hide goals' && result.goalsToggle.first.pressed === 'true' && result.goalsToggle.first.cls === true
  && result.goalsToggle.hidden.shown === false && result.goalsToggle.hidden.btn === 'show goals (5)' && result.goalsToggle.hidden.pressed === 'false' && result.goalsToggle.hidden.cls === false
  && result.goalsToggle.again.shown === true && result.goalsToggle.again.btn === 'hide goals' && result.goalsToggle.again.pressed === 'true'
  && result.noGoal.simple.goalShown === false && result.noGoal.simple.goalsShown === false && result.noGoal.simple.todayShown === false && result.noGoal.simple.count === 5 && result.noGoal.simple.btn === 'hide goals'
  && result.noGoal.advanced.goalShown === true && result.noGoal.advanced.goalName === 'no goal set' && result.noGoal.advanced.goalBtn === 'set goal' && result.noGoal.advanced.goalsShown === true && result.noGoal.advanced.count === 5 && result.noGoal.advanced.btn === 'hide goals'
  && result.updateStates.same.updHidden && !result.updateStates.same.changelogShown && !result.updateStates.same.hasRetry && !result.updateStates.same.hasUpToDate
  && result.updateStates.error.updHidden && !result.updateStates.error.changelogShown && !result.updateStates.error.hasRetry
  && result.tab.paused.paused === true && result.tab.paused.label === 'Resume auto' && result.tab.paused.status === 'Paused' && result.tab.paused.tone === 'warn' && result.tab.paused.running === 'false'
  && result.tab.resumed.open.length === result.tab.paused.open && result.tab.resumed.runner === 'http' && result.tab.resumed.label === 'Pause auto'
  && result.tab.resumed.href === result.tab.resumed.before && result.tab.resumed.running === true && result.tab.resumed.status === 'Searching…' && result.tab.resumed.tone === 'run' && result.tab.resumed.runningAttr === 'true'
  && result.tab.again.paused === true && result.tab.again.href === result.tab.resumed.before && result.tab.again.runner === ''
  && /^https:\/\/www\.bing\.com\/search\?q=Whitsunday\+Islands\+Azure.*[?&]ra=work$/.test(result.daily.href)
  && result.claim.early.clicks === 1 && result.claim.early.claims.length === 1 && result.claim.early.claims[0].points === 423 && result.claim.early.claims[0].before === 9346
  && result.claim.late.clicks === 1 && result.claim.late.claims[0].after === 9769 && result.claim.late.claims[0].ok === true
  && result.claim.late.goalText === '5,231 pts to go · 9,769 of 15,000 pts · 65.1% · ~44 days at 120/day' && result.claim.late.fill === '65.1%'
  && result.claim.late.panelClosed === true && /price drop · \$5 gift card 7,000 → 6,500 pts/.test(result.claim.late.goalDrop || '')
  && result.autoDaily.opens.length === 1 && result.autoDaily.opens[0].url === 'https://www.bing.com/?ra=work' && result.autoDaily.opens[0].active === false && result.autoDaily.opens[0].loadBg === true && result.autoDaily.opens[0].features === ''
  && result.autoDaily.dailyOnly === true && result.autoDaily.running === false
  && /claimed \+423 at \d\d:\d\d · balance 9,346 → 9,769/.test(result.claim.late.goalClaim) && result.claim.late.goalClaimHidden === false
  && result.claim.late.apiCalls >= 2
  && result.custom.stored.kind === 'custom' && result.custom.stored.title === 'My goal' && result.custom.stored.points === 8000
  && result.custom.goalText === 'goal reached · 9,346 pts' && result.custom.goalMain === 'goal reached' && result.custom.goalSub === '9,346 pts' && result.custom.goalSepShown === false && result.custom.goalFill === '100%' && result.custom.goalName === 'My goal' && result.custom.formHidden === true
  && result.signedOut.goalText === 'Sign in to Microsoft Rewards to see your points and goal.' && result.signedOut.goalMain === null && result.signedOut.goalSub === null && result.signedOut.goalFill === '0%' && result.signedOut.statsHidden === true
  && result.signedOut.ptsLine === 'Not signed in: no points data.' && result.signedOut.weekShown === false && !result.signedOut.stored.pts && !result.signedOut.stored.claims
  && result.flyout.valueTitles.join('|') === 'Xbox gift card $5|$5 gift card' && result.flyout.valueRates.join('|') === '979 pts per $1|1,300 pts per $1' && result.flyout.valueSubs.join('|') === '4,895 pts|6,500 pts'
  && result.flyout.valueTip === 'Best value: Xbox gift card $5 (979 pts per $1). Next: $5 gift card (1,300 pts per $1). Xbox and Microsoft gift cards give the most value. Game Pass is not a direct reward now: buy a gift card first. Sweepstakes have no guaranteed value.'
  && /^14 days: \+1,740 pts · avg \+124\/day · best 180 on \d\d\/\d\d$/.test(result.flyout.historySum || '') && result.flyout.historyWeeks.length === 3
  && result.ball.gball === 'goal 62.3%' && result.ball.gballHidden === false && result.ball.ballShown === true && result.ball.cardShown === false && result.ball.ballInside === true
  && /linear-gradient/.test(result.ball.styles.bg) && result.ball.styles.color === 'rgb(245, 241, 232)' && result.ball.styles.border !== 'rgb(255, 255, 255)'
  && result.ball.styles.markColor === 'rgb(233, 176, 74)' && result.ball.styles.badgeColor === 'rgb(233, 176, 74)' && result.ball.styles.gballColor === 'rgb(233, 176, 74)'
  && views.every((v) => v.w < 1000 || (v.simple.cardScroll && v.simple.cardScroll.sh <= v.simple.cardScroll.h + 1))
  && result.visibilityRewards.first.cardShown === true && result.visibilityRewards.first.ballShown === false && result.visibilityRewards.first.inside && result.visibilityRewards.first.overflow <= 1
  && result.visibilityRewards.host.hostDisplay !== 'none' && result.visibilityRewards.host.hostZ === '2147483647' && result.visibilityRewards.host.hostPos === 'fixed' && result.visibilityRewards.host.hostPE === 'none'
  && result.visibilityRewards.host.cardDisplay !== 'none' && result.visibilityRewards.host.ballDisplay === 'none' && result.visibilityRewards.host.ballExpanded === 'true'
  && result.visibilityRewards.host.minTitle === 'Minimize to the floating button' && result.visibilityRewards.host.minLabel === 'Minimize panel'
  && result.visibilityRewards.minimized.cardShown === false && result.visibilityRewards.minimized.ballShown === true && result.visibilityRewards.minimized.ballExpanded === 'false' && result.visibilityRewards.minimized.stored === false && result.visibilityRewards.minimized.ballInside === true
  && result.visibilityRewards.reopened.cardShown === true && result.visibilityRewards.reopened.ballShown === false && result.visibilityRewards.reopened.stored === true && result.visibilityRewards.reopened.inside && result.visibilityRewards.reopened.overflow <= 1
  && result.visibilityBing.first.cardShown === false && result.visibilityBing.first.ballShown === true && result.visibilityBing.first.ballInside === true && result.visibilityBing.first.ballExpanded === 'false' && result.visibilityBing.first.hostDisplay !== 'none'
  && result.visibilityBing.opened.cardShown === true && result.visibilityBing.opened.ballShown === false && result.visibilityBing.opened.stored === true && result.visibilityBing.opened.inside && result.visibilityBing.opened.overflow <= 1
  && result.visibilityBing.closed.cardShown === false && result.visibilityBing.closed.ballShown === true && result.visibilityBing.closed.stored === false && result.visibilityBing.closed.ballExpanded === 'false'
  && result.visibilitySearch.folded.cardShown === false && result.visibilitySearch.folded.ballShown === true && result.visibilitySearch.folded.ballExpanded === 'false'
  && result.visibilitySearch.opened.cardShown === true && result.visibilitySearch.opened.ballShown === false && result.visibilitySearch.opened.inside && result.visibilitySearch.opened.overflow <= 1
  && result.flyout.goalName === 'Roblox 1050 Robux' && /^7,404 pts to go · 9,346 of 16,750 pts · 55\.8% · ~62 days at 120\/day$/.test(result.flyout.goalText || '')
  && result.flyout.goalCouponShown === true && result.flyout.goalCoupon === 'Gold coupon: 200 pts off one reward this month' && result.flyout.goalReadyShown === false
  && /9,346 pts ≈ \$7\.19 · goal ≈ \$12\.88/.test(result.flyout.goalWorth || '') && /135 pts left · 27 searches · 2 daily set cards/.test(result.flyout.plan || '')
  && result.flyout.dailyItems.length === 3 && /This or that/.test(result.flyout.dailyItems[0]) && /Daily poll/.test(result.flyout.dailyItems[1])
  && result.flyout.streakChips.some((c) => /search 3\/7/.test(c)) && result.flyout.streakChips.some((c) => /daily set 2\/7/.test(c))
  && result.flyout.streakChips.some((c) => /app 0\/7/.test(c)) && !result.flyout.streakChips.some((c) => /edge 0\/7/.test(c))
  && result.flyout.streakChips.some((c) => /stamps 10\/12 · 1,000 pts/.test(c)) && result.flyout.streakChips.some((c) => /streak bonus 4\/7 · 105 pts/.test(c))
  && result.flyout.streakChips.some((c) => /protection off/.test(c)) && result.flyout.stats === true && result.flyout.inside && result.flyout.overflow <= 1
  && result.flyoutMore.groups.join('|') === 'Streaks|Level up|Keep earning' && /^Daily set/.test(result.flyoutMore.goals[0] || '')
  && result.flyoutMore.goals.some((g) => /The roots of hip hop/.test(g) && /15 pts/.test(g))
  && result.flyoutMore.goals.some((g) => /Quote of the day/.test(g) && /5 pts/.test(g))
  && result.flyoutMore.goals.filter((g) => /Complete this puzzle/.test(g)).length === 2
  && result.flyoutMore.goals.some((g) => /Complete the Daily Set for 7 days in a row/.test(g) && /5\/7/.test(g))
  && result.flyoutMore.goals.some((g) => /Get XBOX Game Pass Ultimate/.test(g) && /0\/1/.test(g))
  && result.flyoutMore.goals.some((g) => /Level bonus/.test(g) && /700 pts/.test(g) && /done/.test(g))
  && result.flyoutMore.goals.some((g) => /Default search engine bonus/.test(g) && /350 pts/.test(g) && /pending/.test(g))
  && result.flyoutMore.goals.some((g) => /Star bonus/.test(g) && /50\/3,500/.test(g))
  && result.earnWait.groups.join('|') === 'Quests'
  && result.earnWait.goals.some((g) => /Discord Nitro/.test(g) && /2\/4/.test(g) && new RegExp('waiting · next look ' + result.earnWait.next).test(g) && new RegExp('next: ' + result.earnWait.nextStep).test(g))
  && result.earnWait.goals.some((g) => /December trends to explore/.test(g) && /1\/5/.test(g) && /pending/.test(g) && !/waiting/.test(g) && !/next:/.test(g))
  && result.earnWait.links.length === 2 && result.earnWait.links.some((l) => l.href === 'https://rewards.bing.com/earn/quest/WW_pcparent_DiscordNitro3M_punchcard' && l.text === 'open') && result.earnWait.links.some((l) => l.href === 'https://rewards.bing.com/earn/quest/ENWW_pcparent_FY27_BingMonthlyPC_Dec_punchcard' && l.text === 'open')
  && result.earnWait.inside && result.earnWait.overflow <= 1
  && /135 pts left · 27 searches · 2 daily set cards · 4 keep earning cards · claim 10 pts/.test(result.flyoutMore.plan || '')
  && result.flyoutMore.todayPts === '~220 pts left today'
  && result.flyoutMore.streakChips.some((c) => /protection used up/.test(c)) && !result.flyoutMore.streakChips.some((c) => /protection off/.test(c))
  && result.flyoutMore.inside && result.flyoutMore.overflow <= 1
  && result.dapi.token === null && result.dapi.posts.length === 0
  && result.dapi.reports.length === 3
  && result.dapi.reports[0].id === 'WW_Rewards_locked_level2_Dec26w4_offer1' && result.dapi.reports[0].hash === 'h-hiphop' && result.dapi.reports[0].channel === 'BingFlyout' && result.dapi.reports[0].partner === 'BingRewards' && result.dapi.reports[0].user === 'B7520F'
  && result.dapi.reports[1].id === 'WW_Rewards_locked_level2_Dec26w4_offer2' && result.dapi.reports[1].hash === 'h-wonders'
  && result.dapi.reports[2].id === 'ENstar_Rewards_DailyGlobalOffer_Evergreen_VerB_Locked_level2' && result.dapi.reports[2].hash === 'h-puzzle'
  && result.dapi.checkin === '' && result.dapi.tried === ''
  && /WW_Rewards_locked_level2_Dec26w4_offer1/.test(result.dapi.flyTried || '') && /WW_Rewards_locked_level2_Dec26w4_offer2/.test(result.dapi.flyTried || '') && /ENstar_Rewards_DailyGlobalOffer_Evergreen_VerB_Locked_level2/.test(result.dapi.flyTried || '')
  && result.dapi.groups.join('|') === 'Streaks|Level up|Keep earning' && /^Daily set/.test(result.dapi.goals[0] || '')
  && result.dapi.goals.some((g) => /The roots of hip hop/.test(g) && /15 pts/.test(g) && /done/.test(g))
  && result.dapi.goals.some((g) => /Natural wonders/.test(g) && /15 pts/.test(g) && /done/.test(g))
  && result.dapi.goals.some((g) => /Complete this puzzle/.test(g) && /10 pts/.test(g) && /done/.test(g))
  && !result.dapi.goals.some((g) => /Read to earn/.test(g))
  && result.dapi.goals.some((g) => /Level bonus/.test(g) && /700 pts/.test(g) && /done/.test(g))
  && result.dapi.goals.some((g) => /Default search engine bonus/.test(g) && /350 pts/.test(g) && /pending/.test(g))
  && result.dapi.todayPts === '~185 pts left today'
  && !/app /.test(result.dapi.debug || '')
  && /level 620 pts/.test(result.dapi.debug || '') && /actions 6\/2/.test(result.dapi.debug || '')
  && result.dapi.inside && result.dapi.overflow <= 1
  && result.visibilityLoud.cardShown === true && result.visibilityLoud.ballShown === false && result.visibilityLoud.inside && result.visibilityLoud.overflow <= 1
  && result.visibilityLoud.host.hostZ === '2147483647' && result.visibilityLoud.host.cardZ === '2147483647' && result.visibilityLoud.host.card.w === 400 && result.visibilityLoud.host.card.x >= 0 && result.visibilityLoud.host.card.x + result.visibilityLoud.host.card.w <= 1441
  && /Segoe UI/.test(result.visibilityLoud.host.cardFont) && result.visibilityLoud.host.cardColor === 'rgb(245, 241, 232)'
  && result.workerClose.finish.closed === true && result.workerClose.finish.running === false && result.workerClose.finish.workTab === false && result.workerClose.finish.workTabPing === 0 && result.workerClose.finish.closeRequested > 0 && result.workerClose.finish.pending === null && result.workerClose.finish.pages === 1
  && result.workerClose.captcha.closed === true && result.workerClose.captcha.paused === 'captcha' && result.workerClose.captcha.workTabPing === 0 && result.workerClose.captcha.pages === 1
  && result.workerClose.daily.closed === true && result.workerClose.daily.running === false && result.workerClose.daily.dailyOnly === false && result.workerClose.daily.workTabPing === 0 && result.workerClose.daily.pages === 1
  && result.rgb.before.text === 'rgb' && result.rgb.before.attrs === 'off' && result.rgb.before.brass === ''
  && result.rgb.on1.text === 'rgb on' && result.rgb.on1.pressed === 'true' && result.rgb.on1.attrs === 'on' && /^hsl\(/.test(result.rgb.on1.brass)
  && result.rgb.on2.brass !== result.rgb.on1.brass && /^hsl\(/.test(result.rgb.on2.brass)
  && result.rgb.off.text === 'rgb' && result.rgb.off.pressed === 'false' && result.rgb.off.attrs === 'off' && result.rgb.off.brass === ''
  && result.earn.desktopCount === 20 && result.earn.mobileCount === 10 && result.earn.running === true && result.earn.runner === 'http' && result.earn.open === 0 && result.earn.label === 'Pause auto' && result.earn.pill === 'AUTO ON'
  && result.earn.heroLabel === 'Points today' && result.earn.meterNum === '0' && result.earn.meterOf === 'of 200 pts' && result.earn.meterPct === '0%'
  && (result.earn.status === 'Searching…' || /^Next search in \d+s$/.test(result.earn.status)) && /200 pts left/.test(result.earn.statusAdvanced) && /0\/30 done/.test(result.earn.statusAdvanced)
  && result.earn.streakHidden === false && /^streak 108 days( · (at risk|kept today))?$/.test(result.earn.streak) && ['true', 'false'].includes(result.earn.streakRisk)
  && result.earn.ptsLeftHidden === false && result.earn.ptsLeft === '~623 pts left today'
  && result.earn.streakShown === false && result.earn.ptsLeftShown === false && result.earn.streakShownAdvanced === true && result.earn.ptsLeftShownAdvanced === true
  && result.streaks.simple.display === 'none' && result.streaks.simple.chips.length === 3
  && result.streaks.advanced.display === 'flex' && result.streaks.advanced.hidden === false
  && result.streaks.advanced.chips.length === 3 && result.streaks.advanced.chips[0].text === '✓ search 3/7' && result.streaks.advanced.chips[0].done === true
  && result.streaks.advanced.chips[1].text === '○ daily set 5/7' && result.streaks.advanced.chips[1].done === false
  && result.streaks.advanced.chips[2].text === '○ visual 1/7'
  && result.noCredit.text === 'Searches are not counting now.' && result.noCredit.tone === 'warn'
  && /^Searches are not counting now\. Auto tries again at \d\d:\d\d\.$/.test(result.noCredit.advanced.text) && result.noCredit.advanced.tone === 'warn'
  && result.actLog.simple.lastActShown === true && /^last: Searches: 40 searches \+200 · \d\d:\d\d$/.test(result.actLog.simple.lastAct) && result.actLog.simple.logShown === false
  && result.actLog.simple.reportShown === true && result.actLog.simple.reportPts === '+656 pts' && result.actLog.simple.reportDone === '46' && result.actLog.simple.reportSaved === '~17 min'
  && result.actLog.simple.reportItems.join('|') === 'claim +423 pts|40 searches +200 pts|1 daily set card +10 pts|1 explore card +10 pts|1 more activity +5 pts|app check-in +5 pts|read to earn +3 pts'
  && result.actLog.simple.reportItemPts.join('|') === '423|200|10|10|5|5|3' && result.actLog.simple.reportTitle === '46 tasks done · +656 pts earned today · ~17 min saved'
  && result.actLog.adv.logShown === true && result.actLog.adv.lastActShown === false
  && result.actLog.adv.head === "Today's log7 actions · +656 pts"
  && result.actLog.adv.rows.length === 7 && /Searches: 40 searches\+200$/.test(result.actLog.adv.rows[0]) && /Daily set: Daily poll\+10$/.test(result.actLog.adv.rows[6])
  && result.actLog.goals.some((g) => /Take off soon/.test(g) && /10 pts/.test(g) && /unlocks tomorrow/.test(g) && !/locked/.test(g))
  && result.actLog.goals.some((g) => /Park with ease/.test(g) && /unlocks tomorrow/.test(g))
  && result.actLog.inside && result.actLog.overflow <= 1
  && result.actLogExpand.collapsed.rows.length === 9 && /Action 9\+25$/.test(result.actLogExpand.collapsed.rows[0]) && /Action 2\+10$/.test(result.actLogExpand.collapsed.rows[7]) && result.actLogExpand.collapsed.moreTag === 'BUTTON' && result.actLogExpand.collapsed.moreText === '+2 earlier today' && result.actLogExpand.collapsed.moreExpanded === 'false'
  && result.actLogExpand.expanded.rows.length === 11 && /Action 9\+25$/.test(result.actLogExpand.expanded.rows[0]) && /Action 0\+10$/.test(result.actLogExpand.expanded.rows[9]) && result.actLogExpand.expanded.moreText === 'show less' && result.actLogExpand.expanded.moreExpanded === 'true'
  && result.actLogExpand.back.rows.length === 9 && result.actLogExpand.back.moreText === '+2 earlier today' && result.actLogExpand.back.moreExpanded === 'false'
  && /^claimed \+50 on \d\d-\d\d at \d\d:\d\d · balance 11,403 → 11,453 \(verified \+50\)$/.test(result.actLogExpand.collapsed.goalClaim) && result.actLogExpand.collapsed.goalClaimHidden === false
  && result.actLogExpand.inside && result.actLogExpand.overflow <= 1
  && result.weekRedeem.simple.ui === 'simple' && result.weekRedeem.simple.redeemShown === true && result.weekRedeem.simple.redeemHref === 'https://rewards.bing.com/redeem' && result.weekRedeem.simple.redeemText === 'open redeem page' && result.weekRedeem.simple.redeemTarget === '_blank' && result.weekRedeem.simple.runNowShown === false && result.weekRedeem.simple.weekPtsShown === false && result.weekRedeem.simple.goalReadyShown === true && result.weekRedeem.simple.goalReady === 'you can redeem it now' && result.weekRedeem.simple.goalReadyKind === 'yes' && result.weekRedeem.simple.goalPctShown === true && result.weekRedeem.simple.goalPct === '100%' && result.weekRedeem.simple.goalPickShown === true && result.weekRedeem.simple.goalText === 'goal reached · 9,346 pts'
  && result.weekRedeem.adv.ui === 'advanced' && result.weekRedeem.adv.redeemShown === true && result.weekRedeem.adv.redeemHref === 'https://rewards.bing.com/redeem' && result.weekRedeem.adv.goalReadyShown === true && result.weekRedeem.adv.goalReady === 'you can redeem it now' && result.weekRedeem.adv.goalReadyKind === 'yes' && result.weekRedeem.adv.runNowShown === true && result.weekRedeem.adv.runNowText === 'run daily tasks now' && result.weekRedeem.adv.runNowBeforeAuto === true
  && result.weekRedeem.adv.weekPtsShown === true && result.weekRedeem.adv.weekPts === '+840 pts this week' && /best streak 3 days\+840 pts this week$/.test(result.weekRedeem.adv.weekNote) && /^Last 7 days: 4 active, streak 3, \+840 pts$/.test(result.weekRedeem.adv.weekTitle)
  && result.weekRedeem.runClick.status === 'Daily tasks started.' && result.weekRedeem.inside && result.weekRedeem.overflow <= 1
  && result.hideDone.first.count === 22 && result.hideDone.first.doneBtn === 'hide done (6)' && result.hideDone.first.pressed === 'false' && result.hideDone.first.shown === true
  && result.hideDone.first.goals.some((g) => /^Daily set3\/3 · 100% · done$/.test(g)) && result.hideDone.first.daily === 'daily set · done · 3/3 today'
  && /9,346 pts ≈ \$7\.19 · goal ≈ \$12\.88/.test(result.hideDone.first.worth || '') && result.hideDone.first.drop === ''
  && result.hideDone.hidden.count === 16 && result.hideDone.hidden.doneBtn === 'show done (6)' && result.hideDone.hidden.pressed === 'true' && result.hideDone.hidden.stored === true
  && !result.hideDone.hidden.goals.some((g) => /· done$/.test(g))
  && result.hideDone.again.count === 22 && result.hideDone.again.doneBtn === 'hide done (6)' && result.hideDone.again.pressed === 'false'
  && result.dailyFix.daily === 'daily set · done · 3/3 today' && result.dailyFix.dailyTitle === 'Tomorrow: 3 cards · 50 pts' && result.dailyFix.plan === 'all done for today'
  && result.dailyFix.dailyItems.length === 3 && result.dailyFix.dailyItems.every((t) => /^✓/.test(t))
  && /11,453 pts · today 412 · 200\/200/.test(result.dailyFix.stats || '')
  && result.dailyFix.streakChips.some((c) => /search 2\/7/.test(c)) && result.dailyFix.streakChips.some((c) => /2x search cap/.test(c))
  && result.dailyFix.goalName === '$10 Amazon.com Gift Card' && /^1,547 pts to go · 11,453 of 13,000 pts · 88\.1% · ~4 days at 412\/day$/.test(result.dailyFix.goalText || '')
  && /11,453 pts ≈ \$11\.45 · goal ≈ \$13\.00/.test(result.dailyFix.goalWorth || '') && result.dailyFix.inside && result.dailyFix.overflow <= 1
  && result.goalAutoPick.goalName === '$10 Amazon.com Gift Card' && result.goalAutoPick.stored.id === '000800000064' && result.goalAutoPick.stored.points === 13000 && result.goalAutoPick.stored.auto === true
  && /^1,547 pts to go · 11,453 of 13,000 pts · 88\.1% · ~4 days at 412\/day$/.test(result.goalAutoPick.goalText || '')
  && /11,453 pts ≈ \$11\.45 · goal ≈ \$13\.00/.test(result.goalAutoPick.goalWorth || '') && result.goalAutoPick.inside && result.goalAutoPick.overflow <= 1
  && result.redeemFixes.stats === '11,453 pts · today 412 · 200/200 · streak 110'
  && result.redeemFixes.daily === 'daily set · done · 3/3 today'
  && result.redeemFixes.dailyItems.length === 3 && result.redeemFixes.dailyItems.every((t) => /^✓/.test(t))
  && result.redeemFixes.dailyItemTitles.length === 3 && result.redeemFixes.dailyItemTitles.every((t) => /· \+10 pts · done$/.test(t))
  && result.redeemFixes.goalName === '$10 Amazon.com Gift Card'
  && /^1,547 pts to go · 11,453 of 13,000 pts · 88\.1% · ~4 days at 412\/day$/.test(result.redeemFixes.goalText || '')
  && /11,453 pts ≈ \$11\.45 · goal ≈ \$13\.00/.test(result.redeemFixes.goalWorth || '')
  && result.redeemFixes.inside && result.redeemFixes.overflow <= 1
  && result.dashActivity.goals.length === 11
  && !result.dashActivity.goals.some((g) => /^(?:Bing|Daily Set|Edge|Mobile App)(?:\d+ pts|pending)/.test(g))
  && result.dashActivity.goals.some((g) => /^Bing Search Streak2\/7 · 29% · 100 pts · done$/.test(g))
  && result.dashActivity.goals.some((g) => /^Daily Set Streak5\/7 · 71% · 100 pts · pending · cards done$/.test(g))
  && result.dashActivity.goals.some((g) => /^Bing App Streak2\/7 · 29% · 50 pts · done$/.test(g))
  && result.dashActivity.goals.some((g) => /^Edge Browsing Streak0\/7 · 0% · 120 pts · off$/.test(g))
  && result.dashActivity.goalGroups.join('|') === 'Streaks|Level up'
  && /^live · 11,453 pts · today 412 · streak 110 days · goals 6\/11 · ready to claim 0$/.test(result.dashActivity.liveText || '')
  && /^Bing search 200\/200 · Daily set 3\/3 · this month 620 · this year 50,120 · tier Silver$/.test(result.dashActivity.liveMore || '')
  && result.dashActivity.goalName === '$10 Amazon.com Gift Card' && result.dashActivity.inside && result.dashActivity.overflow <= 1
  && result.earnPending.goals.length === 12 && result.earnPending.goalGroups.join('|') === 'Streaks|Explore on Bing|Level up'
  && result.earnPending.goals.some((g) => /^Level up activities6\/2 · 100% · done$/.test(g))
  && result.earnPending.goals.some((g) => /^Bank smarter10 pts · done$/.test(g))
  && !/pending:/.test(result.earnPending.liveMore || '')
  && /^Bing search 200\/200 · Daily set 3\/3 · this month 620 · this year 50,120 · tier Silver$/.test(result.earnPending.liveMore || '')
  && result.earnPending.goalName === '$10 Amazon.com Gift Card' && result.earnPending.inside && result.earnPending.overflow <= 1
  && result.dashMobileFix.meterNum === '200' && result.dashMobileFix.meterOf === 'of 200 pts'
  && result.dashMobileFix.phaseDesk === '200/200' && result.dashMobileFix.phaseMob === '0/0'
  && result.dashMobileFix.ballBadge === '200/200'
  && result.dashMobileFix.goals.length === 13 && result.dashMobileFix.goalGroups.join('|') === 'Streaks|Explore on Bing|Level up'
  && result.dashMobileFix.goals.some((g) => /^Take off soon10 pts · unlocks tomorrow$/.test(g))
  && result.dashMobileFix.goals.some((g) => /^Bank smarter10 pts · done$/.test(g))
  && result.dashMobileFix.goals.some((g) => /^Daily Set Streak5\/7 · 71% · 100 pts · pending · cards done$/.test(g))
  && result.dashMobileFix.goalTitles.some((t) => /Daily set cards are done today/.test(t))
  && result.dashMobileFix.streakChipTitles.some((t) => /^search streak: done today · 2 of 7 days · stamp in 5 days · prize 100 pts$/.test(t))
  && result.dashMobileFix.streakChipTitles.some((t) => /^daily set streak: not done today · 5 of 7 days · stamp in 2 days · prize 100 pts$/.test(t))
  && result.dashMobileFix.streakChipTitles.some((t) => /^app streak: done today · 2 of 7 days · stamp in 5 days · prize 50 pts$/.test(t))
  && /^live · 11,453 pts · today 412 · streak 110 days · goals 7\/13 · ready to claim 0$/.test(result.dashMobileFix.liveText || '')
  && /^Bing search 200\/200 · Daily set 3\/3 · this month 620 · this year 50,120 · tier Silver$/.test(result.dashMobileFix.liveMore || '')
  && result.dashMobileFix.goalName === '$10 Amazon.com Gift Card' && result.dashMobileFix.inside && result.dashMobileFix.overflow <= 1
  && /^today 417 · month 620 · year 50,120 · lifetime 99,208$/.test(result.dashLifetimeFix.ptsLine || '')
  && /^live · 11,458 pts · today 417 · streak 110 days · goals 6\/11 · ready to claim 0$/.test(result.dashLifetimeFix.liveText || '')
  && /^Bing search 200\/200 · Daily set 3\/3 · this month 620 · this year 50,120 · lifetime 99,208 · tier Silver$/.test(result.dashLifetimeFix.liveMore || '')
  && result.dashLifetimeFix.goals.length === 11 && result.dashLifetimeFix.goalGroups.join('|') === 'Streaks|Level up'
  && result.dashLifetimeFix.goals.some((g) => /^Bing Search Streak2\/7 · 29% · 100 pts · done$/.test(g))
  && result.dashLifetimeFix.goals.some((g) => /^Edge Browsing Streak0\/7 · 0% · 120 pts · off$/.test(g))
  && !result.dashLifetimeFix.goals.some((g) => /Outlook Streak|Visual Search Streak/.test(g))
  && result.dashLifetimeFix.goalName === '$10 Amazon.com Gift Card' && result.dashLifetimeFix.inside && result.dashLifetimeFix.overflow <= 1
  && result.redeemStreaksFix.goals.length === 11 && result.redeemStreaksFix.goalGroups.join('|') === 'Streaks|Level up'
  && result.redeemStreaksFix.goals.some((g) => /^Bing Search Streak2\/7 · 29% · 100 pts · done$/.test(g))
  && result.redeemStreaksFix.goals.some((g) => /^Daily Set Streak5\/7 · 71% · 100 pts · pending · cards done$/.test(g))
  && result.redeemStreaksFix.goals.some((g) => /^Bing App Streak2\/7 · 29% · 50 pts · done$/.test(g))
  && result.redeemStreaksFix.goals.some((g) => /^Edge Browsing Streak0\/7 · 0% · 120 pts · off$/.test(g))
  && !result.redeemStreaksFix.goals.some((g) => /Outlook Streak|Visual Search Streak/.test(g))
  && /^live · 11,458 pts · today 417 · streak 110 days · goals 6\/11 · ready to claim 0$/.test(result.redeemStreaksFix.liveText || '')
  && result.redeemStreaksFix.goalName === '$10 Amazon.com Gift Card' && result.redeemStreaksFix.inside && result.redeemStreaksFix.overflow <= 1
  && /^today 417 · month 6,523 · year 64,317 · lifetime 99,208$/.test(result.earnLifetimeFix.ptsLine || '')
  && /^live · 11,458 pts · today 417 · streak 110 days · goals 6\/11 · ready to claim 0$/.test(result.earnLifetimeFix.liveText || '')
  && /^Bing search 200\/200 · Daily set 3\/3 · this month 6,523 · this year 64,317 · lifetime 99,208 · tier Gold · star 50\/3,500$/.test(result.earnLifetimeFix.liveMore || '')
  && result.earnLifetimeFix.goals.some((g) => /^Star bonus50\/3,500 · 1% · 3,500 pts · done$/.test(g))
  && result.earnLifetimeFix.goals.some((g) => /^Stamp bonus8\/12 · 67% · 1,000 pts · pending$/.test(g))
  && result.earnLifetimeFix.goals.some((g) => /^Streak bonus6\/10 · 60% · 150 pts · pending$/.test(g))
  && result.earnLifetimeFix.goals.some((g) => /^Bing Search Streak2\/7 · 29% · 100 pts · done$/.test(g))
  && result.earnLifetimeFix.goals.some((g) => /^Daily Set Streak5\/7 · 71% · 100 pts · pending · cards done$/.test(g))
  && result.earnLifetimeFix.goals.some((g) => /^Edge Browsing Streak0\/7 · 0% · 120 pts · off$/.test(g))
  && !result.earnLifetimeFix.goals.some((g) => /Outlook Streak|Visual Search Streak/.test(g))
  && result.earnLifetimeFix.goalName === '$10 Amazon.com Gift Card' && result.earnLifetimeFix.inside && result.earnLifetimeFix.overflow <= 1
  && result.coupon.simple.ui === 'simple' && result.coupon.simple.goalName === 'My goal' && /^154 pts to go · 9,346 of 9,500 pts · 98\.4% · ~2 days at 120\/day$/.test(result.coupon.simple.goalText || '')
  && result.coupon.simple.goalPctShown === true && result.coupon.simple.goalPct === '98%' && result.coupon.simple.goalPickShown === true
  && result.coupon.simple.goalReadyShown === true && result.coupon.simple.goalReady === 'ready with your 200 pts coupon' && result.coupon.simple.goalReadyKind === 'coupon'
  && result.coupon.simple.goalCouponShown === false && result.coupon.simple.goalForecastShown === false && result.coupon.simple.goalRedeemShown === false && result.coupon.simple.goalRedeemCouponShown === true && result.coupon.simple.goalRedeemCouponHref === 'https://rewards.bing.com/redeem' && result.coupon.simple.inside && result.coupon.simple.overflow <= 1
  && result.coupon.simple.todayPlanShown === true && result.coupon.simple.todayPlanItems.join('|') === '27 searches +135 pts|2 daily set cards +40 pts|claim points +10 pts' && result.coupon.simple.todayPlanPts.join('|') === '135|40|10' && result.coupon.simple.todayPlanBadges.join('|') === '+135 pts|+40 pts|+10 pts' && result.coupon.simple.todayPlanTitles[0] === '27 searches · +135 pts' && result.coupon.simple.todayPlanGoalShown === true && result.coupon.simple.todayPlanGoalKind === 'coupon' && result.coupon.simple.todayPlanGoalText === '154 pts to go' && result.coupon.simple.todayPlanGoalSub === 'ready with your 200 pts coupon'
  && result.coupon.adv.todayPlanShown === false
  && result.coupon.adv.ui === 'advanced' && result.coupon.adv.goalPctShown === false && result.coupon.adv.goalPickShown === false && result.coupon.adv.goalCouponShown === true && result.coupon.adv.goalCoupon === 'Gold coupon: 200 pts off one reward this month' && result.coupon.adv.goalForecastShown === false
  && result.coupon.adv.goalReadyShown === true && result.coupon.adv.goalReady === 'ready with your 200 pts coupon' && result.coupon.adv.goalRedeemShown === false && result.coupon.adv.goalRedeemCouponShown === true && result.coupon.adv.inside && result.coupon.adv.overflow <= 1
  && result.goalPick.before.ui === 'simple' && result.goalPick.before.pickShown === true && result.goalPick.before.pickText === 'pick reward' && result.goalPick.before.formShown === false
  && result.goalPick.open.formShown === true && result.goalPick.open.options === 4 && result.goalPick.open.pickShown === true && result.goalPick.closed.formShown === false
  && result.streakRisk.ui === 'simple' && result.streakRisk.riskShown === false && result.streakRisk.guardShown === true && result.streakRisk.guardLevel === 'risk' && result.streakRisk.guardTitle === 'streak at risk' && /^resets in \d+m \d\ds$/.test(result.streakRisk.guardTime || '') && result.streakRisk.guardSub === 'do 1 search or the daily set to keep it' && result.streakRisk.guardCards === 'daily set: 2 cards left' && result.streakRisk.guardProt === 'protection is off' && result.streakRisk.guardProtWarn === true
  && result.streakRisk.todayMetaShown === false && result.streakRisk.statusRole === 'status'
  && result.streakRisk.simpleStatShown === false && result.streakRisk.leftStatShown === false
  && result.streakRisk.streakBarShown === true && /^streak 105 days · at risk · \d+ days? done this month$/.test(result.streakRisk.streakBarText || '') && result.streakRisk.streakBarTone === 'warn'
  && result.streakRisk.userSelect === 'auto' && result.streakRisk.overscroll === 'contain' && result.streakRisk.tabular === 'tabular-nums'
  && result.streakRisk.goalNameTitle === result.streakRisk.goalNameTitle && String(result.streakRisk.goalNameTitle || '').length > 0
  && result.streakRisk.gtTitles.length > 0 && result.streakRisk.gtTitles.every((t) => t.length > 0)
  && result.streakRisk.inside && result.streakRisk.overflow <= 1
  && result.streakRisk.weekRecapShown === true && result.streakRisk.weekRecapStreak === '105 days' && result.streakRisk.weekRecapStreakRisk === 'true' && result.streakRisk.csvSimpleShown === true
  && result.dsetGuard.ui === 'simple' && result.dsetGuard.guardShown === true && result.dsetGuard.guardLevel === 'dset' && result.dsetGuard.guardTitle === 'daily set not done' && /^resets in \d+m \d\ds$/.test(result.dsetGuard.guardTime || '') && result.dsetGuard.guardSub === 'finish the daily set for the points' && result.dsetGuard.guardCards === '2 cards left' && result.dsetGuard.guardProt === 'protection: 14 days left' && result.dsetGuard.guardProtWarn === false
  && result.dsetGuard.riskShown === false && result.dsetGuard.simpleStatShown === true && result.dsetGuard.simpleStat === '120 pts earned today' && result.dsetGuard.streakBarShown === true && /^streak 105 days · kept today · \d+ days? done this month$/.test(result.dsetGuard.streakBarText || '') && result.dsetGuard.streakBarTone === 'ok' && result.dsetGuard.leftStatShown === true && result.dsetGuard.leftStat === '240 pts left today' && result.dsetGuard.inside && result.dsetGuard.overflow <= 1
  && result.historySpark.ui === 'advanced' && result.historySpark.sparkShown === true && /^M4 [\d.]+( C[\d.]+ [\d.]+ [\d.]+ [\d.]+ [\d.]+ [\d.]+){13}$/.test(result.historySpark.sparkLine || '') && / L96 96 L4 96 Z$/.test(result.historySpark.sparkArea || '') && result.historySpark.sparkBase === '96'
  && result.historySpark.sparkDots === 14 && result.historySpark.sparkDotsToday === 1 && result.historySpark.sparkDotsBest === 1 && /^\d\d\/\d\d(today)$/.test(result.historySpark.haxis || '')
  && result.historySpark.hbarHeights.length === 14 && result.historySpark.hbarHeights[4] === '92%' && result.historySpark.hbarHeights[13] === '63%' && result.historySpark.historyBars === 14 && result.historySpark.historyHits === 14 && result.historySpark.historyToday === 1 && result.historySpark.inside && result.historySpark.overflow <= 1
  && result.weekRedeem.simple.todayPlanShown === true && result.weekRedeem.simple.todayPlanItems.join('|') === 'claim points +423 pts|38 searches +190 pts|3 daily set cards|Bing Star|Monthly level-up|Default search|Explore on Bing' && result.weekRedeem.simple.todayPlanPts.join('|') === '423|190|||||' && result.weekRedeem.simple.todayPlanBadges.join('|') === '+423 pts|+190 pts' && result.weekRedeem.simple.todayPlanGoalShown === true && result.weekRedeem.simple.todayPlanGoalKind === 'reached' && result.weekRedeem.simple.todayPlanGoalText === 'Goal reached' && result.weekRedeem.simple.todayPlanGoalSub === 'you can redeem it now'
  && result.weekRedeem.simple.goalForecastShown === false && result.weekRedeem.adv.goalForecastShown === false
  && result.weekRedeem.adv.todayPlanShown === false
  && result.retryLog.simple.lastActShown === true && /^last: Explore: Park with ease failed, retry in 1 min · \d\d:\d\d$/.test(result.retryLog.simple.lastAct) && result.retryLog.simple.lastActKind === 'retry' && result.retryLog.simple.logShown === false
  && result.retryLog.adv.logShown === true && result.retryLog.adv.head === "Today's log2 actions · +15 pts · 2 retries"
  && result.retryLog.adv.rows.length === 4
  && result.retryLog.adv.rows[0].cls === 'actrow retry' && result.retryLog.adv.rows[0].tag === 'retry' && /^\d\d:\d\dExplore: Park with ease failed, retry in 1 minretry$/.test(result.retryLog.adv.rows[0].text)
  && result.retryLog.adv.rows[1].cls === 'actrow' && /^\d\d:\d\dClaim\+5$/.test(result.retryLog.adv.rows[1].text)
  && result.retryLog.adv.rows[2].cls === 'actrow retry' && result.retryLog.adv.rows[2].tag === 'retry'
  && result.retryLog.adv.rows[3].cls === 'actrow' && /^\d\d:\d\dDaily set: Daily poll\+10$/.test(result.retryLog.adv.rows[3].text)
  && result.retryLog.inside && result.retryLog.overflow <= 1
  && result.csvExport.simpleBtn && result.csvExport.simpleBtn.shown === true && result.csvExport.simpleBtn.text === 'export CSV'
  && result.csvExport.advBtn && result.csvExport.advBtn.shown === true && result.csvExport.advBtn.text === 'export CSV'
  && result.csvExport.simpleAfter === 'saved'
  && /^rewards-history-\d{4}-\d{2}-\d{2}\.csv$/.test(result.csvExport.name1) && result.csvExport.name1 === result.csvExport.name2
  && result.csvExport.bom === true && result.csvExport.sameCsv === true
  && result.csvExport.head === 'date,earned,points,lifetime,today' && result.csvExport.count === 16
  && /^\d{4}-\d{2}-\d{2},120,7666,48440,120$/.test(result.csvExport.first)
  && /^\d{4}-\d{2}-\d{2},120,9346,50120,120$/.test(result.csvExport.last)
  && result.csvExport.inside && result.csvExport.overflow <= 1
  && result.report.ui === 'simple' && result.report.reportShown === true && /^[A-Z][a-z]{2} \d{1,2}$/.test(result.report.reportBadge || '')
  && result.report.reportPtsShown === true && result.report.reportPts === '+771 pts' && result.report.reportDone === '53' && result.report.reportSaved === '~21 min'
  && result.report.reportItems.join('|') === 'claim +423 pts|40 searches +200 pts|3 daily set cards +50 pts|4 explore cards +40 pts|2 keep earning cards +30 pts|read to earn +18 pts|1 more activity +5 pts|app check-in +5 pts'
  && result.report.reportItemPts.join('|') === '423|200|50|40|30|18|5|5'
  && result.report.reportItemTitles.join('|') === 'claim · +423 pts|40 searches · +200 pts|3 daily set cards · +50 pts|4 explore cards · +40 pts|2 keep earning cards · +30 pts|read to earn · +18 pts|1 more activity · +5 pts|app check-in · +5 pts'
  && result.report.reportTitle === '53 tasks done · +771 pts earned today · ~21 min saved'
  && result.report.copyShown === true && result.report.copyText === 'copy report'
  && result.report.copyLabel === 'copied' && result.report.copyCopied === 'yes' && result.report.copySay === 'Report copied'
  && result.report.copyClip.replace(/\r\n/g, '\n') === "Today's report · " + result.report.reportBadge + '\n' + result.report.reportTitle + '\n\n' + result.report.reportItems.join('\n')
  && result.report.copyBack.label === 'copy report' && result.report.copyBack.copied === '' && result.report.copyBack.say === ''
  && result.report.weekShown === false && result.report.weekRecapShown === true && result.report.weekRecapThis === '+1,491 pts' && result.report.weekRecapPrev === '+900 pts' && result.report.weekRecapDelta === '+591 pts vs last week' && result.report.weekRecapDeltaKind === 'up' && result.report.weekRecapBest === '771 pts' && /^best · \d\d\/\d\d$/.test(result.report.weekRecapBestLabel || '') && result.report.weekRecapStreak === '108 days' && result.report.weekRecapGoalKind === 'open' && result.report.weekRecapGoalTitle === '$10 Xbox gift card' && result.report.weekRecapGoalBtn === 'change goal' && result.report.weekRecapTasks === '53 tasks done · ~21 min saved' && /^this week \+1,491 pts · avg \d+\/day · last week \+900 pts · \+591 pts vs last week · best day 771 pts on \d\d\/\d\d · streak 108 days · [A-Z][a-z]{2} \d{1,2} – [A-Z][a-z]{2} \d{1,2}$/.test(result.report.weekRecapTitle || '')
  && result.report.inside && result.report.overflow <= 1
  && result.whatsNew.first.shown === true && result.whatsNew.first.title === 'New in 3.49.0' && result.whatsNew.first.text === 'New in 3.49.0: repo agent: header fix, cooldown, context rates, explore · repo agent: observe, decide, act, learn · goal milestones, copy sources, small fixes' && result.whatsNew.first.close === 'got it'
  && result.whatsNew.after.shown === false && result.whatsNew.stored === '3.49.0' && result.whatsNew.second.shown === false
  && result.theme.dark.shown === true && result.theme.dark.text === 'dark' && result.theme.dark.pressed === 'false' && result.theme.dark.title === 'Switch to light theme' && result.theme.dark.sun === false && result.theme.dark.moon === true
  && result.theme.dark.wrap === 'dark' && result.theme.dark.card === 'dark' && /rgb\(22, 28, 43\)/.test(result.theme.dark.cardBg || '') && /rgb\(32, 40, 57\)/.test(result.theme.dark.ballBg || '') && result.theme.dark.ctaColor === 'rgb(26, 19, 5)'
  && result.theme.light.shown === true && result.theme.light.text === 'light' && result.theme.light.pressed === 'true' && result.theme.light.title === 'Switch to dark theme' && result.theme.light.sun === true && result.theme.light.moon === false
  && result.theme.dark.offColor === 'rgb(154, 164, 180)' && result.theme.dark.futureColor !== result.theme.dark.offColor
  && result.theme.light.wrap === 'light' && result.theme.light.card === 'light' && /rgb\(255, 253, 248\)/.test(result.theme.light.cardBg || '') && /rgb\(255, 253, 248\)/.test(result.theme.light.ballBg || '') && result.theme.light.ctaColor === 'rgb(255, 248, 234)' && result.theme.light.offColor === 'rgb(90, 100, 116)' && result.theme.light.futureColor !== result.theme.light.offColor
  && result.theme.light.cardScroll && result.theme.light.cardScroll.sh <= result.theme.light.cardScroll.h + 1
  && result.theme.stored === 'light'
  && result.theme.reload.wrap === 'light' && result.theme.reload.card === 'light' && result.theme.reload.text === 'light' && result.theme.reload.pressed === 'true' && result.theme.reload.title === 'Switch to dark theme' && result.theme.reload.stored === 'light' && /rgb\(255, 253, 248\)/.test(result.theme.reload.cardBg || '') && /rgb\(255, 253, 248\)/.test(result.theme.reload.ballBg || '') && result.theme.reload.ctaColor === 'rgb(255, 248, 234)'
  && result.theme.advanced.ui === 'advanced' && result.theme.advanced.wrap === 'light' && result.theme.advanced.card === 'light' && result.theme.advanced.text === 'light' && result.theme.advanced.pressed === 'true' && result.theme.advanced.title === 'Switch to dark theme' && /rgb\(255, 253, 248\)/.test(result.theme.advanced.cardBg || '') && /rgb\(255, 253, 248\)/.test(result.theme.advanced.ballBg || '') && result.theme.advanced.ctaColor === 'rgb(255, 248, 234)'
  && result.streak.simple.barShown === true && new RegExp('^streak 105 days · (not done yet|at risk) · ' + streakDoneLine + '$').test(result.streak.simple.barText || '') && (result.streak.simple.barTone === 'idle' || result.streak.simple.barTone === 'warn') && result.streak.simple.calShown === false && result.streak.simple.calHeadShown === false
  && result.streak.advanced.barShown === false && result.streak.advanced.calShown === true && result.streak.advanced.calHeadShown === true && result.streak.advanced.month === monthTitle && result.streak.advanced.sum === streakDoneText
  && result.streak.advanced.days === dimNow && result.streak.advanced.on === domNow - 1 && result.streak.advanced.hit === 1 && result.streak.advanced.off === 0 && result.streak.advanced.future === dimNow - domNow && result.streak.advanced.today === 1
  && result.streak.advanced.todayTitle === monthShort + ' ' + domNow + ': today · +120 pts' && result.streak.advanced.firstOn === monthShort + ' 1: streak day' && result.streak.advanced.legend.join('|') === 'streak day|points day|today'
  && result.streak.advanced.onBg === 'rgb(233, 176, 74)' && result.streak.advanced.onColor === 'rgb(26, 19, 5)'
  && result.streak.light.calShown === true && result.streak.light.month === monthTitle && result.streak.light.sum === streakDoneText && result.streak.light.on === domNow - 1 && result.streak.light.hit === 1 && result.streak.light.today === 1 && result.streak.light.onBg === 'rgb(143, 88, 12)' && result.streak.light.onColor === 'rgb(255, 248, 234)'
  && result.streak.advanced.prevDisabled === false && result.streak.advanced.nextDisabled === true && result.streak.advanced.prevLabel === 'Previous month' && result.streak.advanced.nextLabel === 'Next month' && result.streak.advanced.prevTitle === 'Previous month' && result.streak.advanced.nextTitle === 'Next month' && result.streak.advanced.prevText === '‹' && result.streak.advanced.nextText === '›'
  && result.streak.advanced.cellH === 24 && result.streak.advanced.navW === 22 && result.streak.advanced.calOverflow === 0
  && result.streak.light.prevDisabled === false && result.streak.light.nextDisabled === true && result.streak.light.cellH === 24 && result.streak.light.navW === 22 && result.streak.light.calOverflow === 0
  && result.streak.prev1.month === prev1M.title && result.streak.prev1.sum === prev1M.sum && result.streak.prev1.days === prev1M.dim && result.streak.prev1.on === prev1M.on && result.streak.prev1.off === prev1M.off && result.streak.prev1.hit === 0 && result.streak.prev1.future === 0 && result.streak.prev1.today === 0 && result.streak.prev1.prevDisabled === !prev1M.canPrev && result.streak.prev1.nextDisabled === false
  && result.streak.prev2.month === prev2M.title && result.streak.prev2.sum === prev2M.sum && result.streak.prev2.days === prev2M.dim && result.streak.prev2.on === prev2M.on && result.streak.prev2.off === prev2M.off && result.streak.prev2.prevDisabled === !prev2M.canPrev && result.streak.prev2.nextDisabled === false
  && result.streak.prev3.month === prev3M.title && result.streak.prev3.sum === prev3M.sum && result.streak.prev3.days === prev3M.dim && result.streak.prev3.on === prev3M.on && result.streak.prev3.off === prev3M.off && result.streak.prev3.prevDisabled === !prev3M.canPrev && result.streak.prev3.nextDisabled === false
  && (prev3M.canPrev ? (result.streak.prev4 && result.streak.prev4.month === prev4M.title && result.streak.prev4.prevDisabled === true && result.streak.prev4.nextDisabled === false) : result.streak.prev4 === null)
  && result.streak.back.month === (prev3M.canPrev ? prev3M.title : prev2M.title) && result.streak.back.nextDisabled === false
  && result.streakMobile.simple.barShown === true && new RegExp('^streak 105 days · (not done yet|at risk) · ' + streakDoneLine + '$').test(result.streakMobile.simple.barText || '') && result.streakMobile.simple.barH <= 28 && result.streakMobile.simple.barOverflow <= 0 && result.streakMobile.simple.calShown === false && result.streakMobile.simple.inside === true && result.streakMobile.simple.overflow <= 1
  && result.streakMobile.dark.calShown === true && result.streakMobile.dark.month === monthTitle && result.streakMobile.dark.sum === streakDoneText && result.streakMobile.dark.days === dimNow && result.streakMobile.dark.on === domNow - 1 && result.streakMobile.dark.hit === 1 && result.streakMobile.dark.today === 1 && result.streakMobile.dark.onBg === 'rgb(233, 176, 74)' && result.streakMobile.dark.onColor === 'rgb(26, 19, 5)'
  && result.streakMobile.dark.cellH === 26 && result.streakMobile.dark.navW === 26 && result.streakMobile.dark.calOverflow === 0 && result.streakMobile.dark.legendH <= 16 && result.streakMobile.dark.inside === true && result.streakMobile.dark.overflow <= 1 && result.streakMobile.dark.prevDisabled === false && result.streakMobile.dark.nextDisabled === true
  && result.streakMobile.light.calShown === true && result.streakMobile.light.month === monthTitle && result.streakMobile.light.sum === streakDoneText && result.streakMobile.light.on === domNow - 1 && result.streakMobile.light.hit === 1 && result.streakMobile.light.today === 1 && result.streakMobile.light.onBg === 'rgb(143, 88, 12)' && result.streakMobile.light.onColor === 'rgb(255, 248, 234)'
  && result.streakMobile.light.cellH === 26 && result.streakMobile.light.navW === 26 && result.streakMobile.light.calOverflow === 0 && result.streakMobile.light.legendH <= 16 && result.streakMobile.light.inside === true && result.streakMobile.light.overflow <= 1 && result.streakMobile.light.prevDisabled === false && result.streakMobile.light.nextDisabled === true
  && result.installHelp.simple.shown === false
  && result.installHelp.closed.shown === true && result.installHelp.closed.open === false && result.installHelp.closed.summary === 'install in other browsers' && result.installHelp.closed.rows.join('|') === 'ChromeTampermonkey or Violentmonkey|EdgeTampermonkey or Violentmonkey|FirefoxTampermonkey or Violentmonkey|BraveTampermonkey or Violentmonkey|OperaTampermonkey or Violentmonkey|SafariTampermonkey (Mac App Store)' && result.installHelp.closed.link === 'rewards-automator.user.js' && result.installHelp.closed.href === 'https://github.com/ezurinho/rewards-automator/releases/latest/download/rewards-automator.user.js' && result.installHelp.closed.note === 'Updates come by themselves.'
  && result.installHelp.open.open === true && result.installHelp.open.rows.length === 6
  && result.diagnose.simple.diagShown === false && result.diagnose.simple.diagBtnShown === false
  && result.diagnose.advanced.diagShown === false && result.diagnose.advanced.diagBtnShown === true && result.diagnose.advanced.diagBtnText === 'diagnose'
  && result.diagnose.advanced.installHelpEdge === 'Edge: open edge://extensions, click Details on Tampermonkey, turn on Allow user scripts, then reload the tab.'
  && result.diagnose.advanced.installHelpDiag === 'Panel not showing? Click Diagnose in the Tampermonkey menu.'
  && result.diagnose.diag.diagShown === true && /^Rewards Automator v3\.49\.0\npage: rewards\.bing\.com\/\npanel open: yes · ui: advanced · running: no\nGM: getValue, setValue, deleteValue, xmlhttpRequest, openInTab, notification, menu\nstorage: ok$/.test(result.diagnose.diag.diagText || '')
  && result.diagnose.diag.cardShown === true && result.diagnose.diag.ballShown === false
  && result.diagnose.gone === true && result.diagnose.backHost === true && result.diagnose.back.cardShown === true && result.diagnose.back.diagShown === true
  && result.agent.simple.ui === 'simple' && result.agent.simple.shown === false
  && result.agent.advanced.ui === 'advanced' && result.agent.advanced.shown === true && result.agent.advanced.overflow <= 1
  && result.agent.advanced.round === 'round 1 · v2' && result.agent.advanced.learned === 'learned: Keep earning: claim in the daily pass (max changes this round)'
  && result.agent.advanced.result === '2 in · 2 learned' && result.agent.advanced.runText === 'run now'
  && result.agent.advanced.chips.join('|') === 'in|in|learned|learned'
  && result.agent.advanced.titles.join('|') === 'Search: use the hidden frame|Daily set: use the page cards|More activities: use the flyout report|Keep earning: claim in the daily pass'
  && result.agent.advanced.insightShown === true && result.agent.advanced.insight === 'Claim pays most: 423 pts a task · Daily set fails 2 of 2: the server action id was old · best hour: ' + result.agent.hour
  && result.appeal.simple.ui === 'simple' && result.appeal.simple.suspended === 'true' && result.appeal.simple.bannerShown === true && result.appeal.simple.bannerTitle === 'Account suspended — automation stopped' && result.appeal.simple.bannerSub === 'Microsoft suspended this Rewards account. The automator is off and will not retry.' && result.appeal.simple.bannerLink === 'How to appeal →' && result.appeal.simple.bannerHref === 'https://rewards.bing.com/support'
  && result.appeal.simple.appealShown === true && result.appeal.simple.title === 'Appeal helper' && result.appeal.simple.copyText === 'copy appeal text' && result.appeal.simple.copyTitle === 'Copy the appeal text' && result.appeal.simple.copyLabel === 'Copy the appeal text'
  && result.appeal.simple.steps.length === 4 && result.appeal.simple.steps[0] === 'Open the support page and sign in with the suspended account.' && result.appeal.simple.steps[3] === 'Keep the confirmation number. Support answers by email in a few days.'
  && /^Hello Microsoft Rewards Support,\n\nMy Microsoft Rewards account was suspended on or around \[DATE\]\./.test(result.appeal.simple.text || '') && /\[YOUR NAME\]\n\[THE EMAIL OF THE ACCOUNT\]$/.test(result.appeal.simple.text || '')
  && result.appeal.simple.link === 'open support page →' && result.appeal.simple.href === 'https://rewards.bing.com/support' && result.appeal.simple.ctaShown === false
  && result.appeal.simple.overflow <= 1 && result.appeal.simple.inside === true
  && result.appeal.copied.label === 'copy appeal text' && result.appeal.copied.say === 'copied' && result.appeal.copied.clip.replace(/\r\n/g, '\n') === result.appeal.simple.text
  && result.appeal.back.say === ''
  && result.appeal.simple.backShown === true && result.appeal.simple.backText === "I'm back"
  && result.warmup.simple.ui === 'simple' && result.warmup.simple.shown === true && result.warmup.simple.day === 'day 1 of 3' && result.warmup.simple.line === '10 searches today · gaps 2–4 min · daily set and claim only' && result.warmup.simple.title === 'Warm-up' && result.warmup.simple.endText === 'end warm-up' && result.warmup.simple.pips.length === 3 && /^day 1:.*\bon\b/.test(result.warmup.simple.pips[0]) && result.warmup.simple.fill === '0%' && result.warmup.simple.railTitle === 'today 0 of 10 searches' && result.warmup.simple.overflow <= 1 && result.warmup.simple.inside === true
  && result.warmup.advanced.ui === 'advanced' && result.warmup.advanced.shown === true && result.warmup.advanced.day === 'day 1 of 3' && result.warmup.advanced.overflow <= 1
  && result.warmup.ended.shown === false && result.warmup.ended.stored === ''
  && result.health.simple.ui === 'simple' && result.health.simple.shown === false
  && result.health.advanced.ui === 'advanced' && result.health.advanced.shown === true && result.health.advanced.score === '75' && result.health.advanced.level === 'ok' && result.health.advanced.levelAttr === 'ok' && result.health.advanced.fill === '75%' && result.health.advanced.parts.join('|') === 'gaps:0|fails:25|speed:25|hours:25' && result.health.advanced.warnShown === true && result.health.advanced.warn === 'too fast: searches 5 s apart (safe 45 s or more)' && result.health.advanced.tips === 'slow the search gap' && result.health.advanced.overflow <= 1
  && result.forecast.simple.ui === 'simple' && result.forecast.simple.shown === true && result.forecast.simple.title === 'Points forecast' && result.forecast.simple.avg === '+124 pts/day' && result.forecast.simple.bars.length === 14 && result.forecast.simple.bars.every((b) => /^fc-bar( now)? hit\|/.test(b)) && /now/.test(result.forecast.simple.bars[13]) && !/now/.test(result.forecast.simple.bars[12]) && result.forecast.simple.bars[4] === 'fc-bar hit|100%' && result.forecast.simple.bars[13] === 'fc-bar now hit|67%' && result.forecast.simple.line === 'next gift card: $5 gift card (6,500 pts) — ready now' && result.forecast.simple.date === null && result.forecast.simple.ready === ' — ready now' && /^14 days: \+1,740 pts · avg \+124\/day · best 180 on \d\d\/\d\d$/.test(result.forecast.simple.lineTitle || '') && /^Points earned on the last 14 days, best 180 on \d\d\/\d\d, avg \+124 per day$/.test(result.forecast.simple.aria || '') && result.forecast.simple.h > 60 && result.forecast.simple.h < 90 && result.forecast.simple.cardScroll.sh <= result.forecast.simple.cardScroll.h + 1 && result.forecast.simple.inside && result.forecast.simple.overflow <= 1
  && result.forecast.advanced.ui === 'advanced' && result.forecast.advanced.shown === false && result.forecast.advanced.hforecastShown === true && result.forecast.advanced.hforecast === 'next gift card: $5 gift card (6,500 pts) — ready now' && result.forecast.advanced.inside && result.forecast.advanced.overflow <= 1
  && result.forecastLow.ui === 'simple' && result.forecastLow.shown === true && result.forecastLow.avg === '+124 pts/day' && result.forecastLow.bars.length === 14 && /^next gift card: \$5 gift card \(6,500 pts\) → (Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec) \d{1,2}(, \d{4})? · 27 days at \+124\/day$/.test(result.forecastLow.line || '') && /^(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec) \d{1,2}(, \d{4})?$/.test(result.forecastLow.date || '') && result.forecastLow.ready === null && /^14 days: \+1,740 pts · avg \+124\/day · best 180 on \d\d\/\d\d$/.test(result.forecastLow.lineTitle || '') && result.forecastLow.cardScroll.sh <= result.forecastLow.cardScroll.h + 1 && result.forecastLow.inside && result.forecastLow.overflow <= 1
  && result.streakZero.ui === 'simple' && result.streakZero.guardShown === true && result.streakZero.guardLevel === 'risk' && result.streakZero.guardTitle === 'streak at risk' && /^resets in \d+m \d\ds$/.test(result.streakZero.guardTime || '') && result.streakZero.guardSub === 'today 0 pts — do the daily set first' && result.streakZero.guardCards === 'daily set: 2 cards left' && result.streakZero.guardProt === 'protection is off' && result.streakZero.guardCta === 'do daily set now' && result.streakZero.guardCtaShown === true && result.streakZero.fcShown === true && result.streakZero.fcLine === 'next gift card: Xbox gift card $5 (4,895 pts) — ready now' && result.streakZero.fcAvg === '+124 pts/day' && result.streakZero.clicked === true && result.streakZero.inside && result.streakZero.overflow <= 1
  && result.weekRecap.simple.ui === 'simple' && result.weekRecap.simple.shown === true && /^[A-Z][a-z]{2} \d{1,2} – [A-Z][a-z]{2} \d{1,2}$/.test(result.weekRecap.simple.range || '') && result.weekRecap.simple.delta === '-60 pts vs last week' && result.weekRecap.simple.deltaKind === 'down' && result.weekRecap.simple.thisWeek === '+840 pts' && result.weekRecap.simple.prev === '+900 pts' && result.weekRecap.simple.best === '120 pts' && /^best · \d\d\/\d\d$/.test(result.weekRecap.simple.bestLabel || '') && result.weekRecap.simple.streak === '—' && result.weekRecap.simple.streakRisk === 'false' && result.weekRecap.simple.goalKind === 'open' && result.weekRecap.simple.goalTitle === '1 month Game Pass Ultimate' && result.weekRecap.simple.goalPct === '62%' && result.weekRecap.simple.goalFill === '62%' && result.weekRecap.simple.goalLine === '5,654 pts to go ≈ $4.71 · ~48 days at 120/day' && result.weekRecap.simple.goalBtn === 'change goal' && result.weekRecap.simple.tasks === '5 tasks done · ~2 min saved' && result.weekRecap.simple.csv === 'export CSV' && /^this week \+840 pts · avg 120\/day · last week \+900 pts · -60 pts vs last week · best day 120 pts on \d\d\/\d\d · [A-Z][a-z]{2} \d{1,2} – [A-Z][a-z]{2} \d{1,2}$/.test(result.weekRecap.simple.title || '') && result.weekRecap.simple.h > 90 && result.weekRecap.simple.h < 160 && result.weekRecap.simple.moneyShown === true && result.weekRecap.simple.moneyMonth === '≈ $1.55' && result.weekRecap.simple.moneyWeek === '≈ $0.70' && result.weekRecap.simple.moneyTotal === '≈ $41.77' && result.weekRecap.simple.moneyRate === '1,200 pts ≈ $1' && result.weekRecap.simple.moneyTitle === 'this month ≈ $1.55 · this week ≈ $0.70 · total ≈ $41.77 · 1,200 pts ≈ $1' && result.weekRecap.simple.moneyOverflow <= 1 && result.weekRecap.simple.cardScroll.sh <= result.weekRecap.simple.cardScroll.h + 1 && result.weekRecap.simple.inside && result.weekRecap.simple.overflow <= 1
  && result.weekRecap.open.formShown === true && result.weekRecap.open.goalOpen === true && result.weekRecap.open.btn === 'change goal' && result.weekRecap.cleared.formShown === false && result.weekRecap.cleared.goalOpen === false && result.weekRecap.reopened.formShown === true && result.weekRecap.reopened.goalOpen === true && result.weekRecap.closed.formShown === false && result.weekRecap.closed.goalOpen === false
  && result.weekRecap.month.ui === 'simple' && result.weekRecap.month.shown === true && result.weekRecap.month.title === 'Monthly report' && result.weekRecap.month.thisLabel === 'this month' && result.weekRecap.month.prevLabel === 'last month' && result.weekRecap.month.thisMonth === '+1,860 pts' && result.weekRecap.month.prevMonth === '+0 pts' && result.weekRecap.month.delta === 'first month' && result.weekRecap.month.deltaKind === 'first' && /^[A-Z][a-z]{2} 1 – [A-Z][a-z]{2} \d{1,2}$/.test(result.weekRecap.month.range || '') && result.weekRecap.month.view === 'year' && result.weekRecap.month.copy === 'copy month' && result.weekRecap.month.goalLine === '5,654 pts to go ≈ $4.71 · ~48 days at 120/day' && result.weekRecap.month.inside && result.weekRecap.month.overflow <= 1
  && result.weekRecap.year.ui === 'simple' && result.weekRecap.year.shown === true && result.weekRecap.year.title === 'Yearly report' && result.weekRecap.year.thisLabel === 'this year' && result.weekRecap.year.prevLabel === 'last year' && result.weekRecap.year.thisYear === '+1,860 pts' && result.weekRecap.year.prevYear === '+0 pts' && result.weekRecap.year.best === '1,860 pts' && result.weekRecap.year.bestLabel === 'best · Dec' && result.weekRecap.year.delta === 'first year' && result.weekRecap.year.deltaKind === 'first' && result.weekRecap.year.range === '2026' && result.weekRecap.year.view === 'week' && result.weekRecap.year.copy === 'copy year' && result.weekRecap.year.streak === '—' && result.weekRecap.year.goalLine === '5,654 pts to go ≈ $4.71 · ~48 days at 120/day' && /^this year \+1,860 pts · avg 124\/day · first year · best month Dec 1,860 pts · 2026$/.test(result.weekRecap.year.titleTip || '') && result.weekRecap.year.h > 90 && result.weekRecap.year.h < 160 && result.weekRecap.year.cardScroll.sh <= result.weekRecap.year.cardScroll.h + 1 && result.weekRecap.year.inside && result.weekRecap.year.overflow <= 1
  && result.weekRecap.advanced.ui === 'advanced' && result.weekRecap.advanced.shown === true && result.weekRecap.advanced.thisWeek === '+840 pts' && result.weekRecap.advanced.goalKind === 'open' && result.weekRecap.advanced.goalBtn === 'change goal' && result.weekRecap.advanced.moneyShown === true && result.weekRecap.advanced.moneyMonth === '≈ $1.55' && result.weekRecap.advanced.moneyWeek === '≈ $0.70' && result.weekRecap.advanced.moneyTotal === '≈ $41.77' && result.weekRecap.advanced.moneyRate === '1,200 pts ≈ $1' && result.weekRecap.advanced.moneyOverflow <= 1 && result.weekRecap.advanced.inside && result.weekRecap.advanced.overflow <= 1
  && result.weekRecap.advanced.yearMap.shown === true && result.weekRecap.advanced.yearMap.headShown === true && result.weekRecap.advanced.yearMap.title === 'Last 53 weeks' && result.weekRecap.advanced.yearMap.sum === '1,860 pts · 15 days · best 180' && result.weekRecap.advanced.yearMap.cells >= 365 && result.weekRecap.advanced.yearMap.cells <= 371 && result.weekRecap.advanced.yearMap.months.length >= 12 && result.weekRecap.advanced.yearMap.today === 1 && /^[A-Z][a-z]{2} \d{1,2}: today · \+120 pts$/.test(result.weekRecap.advanced.yearMap.todayTitle || '') && result.weekRecap.advanced.yearMap.lit === 15 && result.weekRecap.advanced.yearMap.max === 1 && result.weekRecap.advanced.yearMap.legend.join('|') === '0|1|2|3|4' && result.weekRecap.advanced.yearMap.gridW === 317 && result.weekRecap.advanced.yearMap.gridH === 41 && result.weekRecap.advanced.yearMap.cellW === 5 && result.weekRecap.advanced.yearMap.cellH === 5 && result.weekRecap.advanced.yearMap.inside === true && result.weekRecap.advanced.yearMap.overflow <= 1 && /0\.14\)$/.test(result.weekRecap.advanced.yearMap.bg0 || '') && result.weekRecap.advanced.yearMap.bg4 === 'rgb(233, 176, 74)'
  && result.weekRecap.advanced.quiet.shown === true && result.weekRecap.advanced.quiet.text === 'quiet hours 00–07' && result.weekRecap.advanced.quiet.pressed === 'false' && result.weekRecap.advanced.quiet.on === false
  && result.weekRecap.none.ui === 'simple' && result.weekRecap.none.shown === true && result.weekRecap.none.goalKind === 'open' && result.weekRecap.none.goalTitle === '$10 Xbox gift card' && result.weekRecap.none.goalPct === '78%' && result.weekRecap.none.goalFill === '78%' && result.weekRecap.none.goalLine === '2,654 pts to go ≈ $2.21 · ~23 days at 120/day' && result.weekRecap.none.goalBtn === 'change goal' && result.weekRecap.none.moneyShown === true && result.weekRecap.none.moneyMonth === '≈ $1.55' && result.weekRecap.none.moneyWeek === '≈ $0.70' && result.weekRecap.none.moneyTotal === '≈ $41.77' && result.weekRecap.none.moneyRate === '1,200 pts ≈ $1' && result.weekRecap.none.inside && result.weekRecap.none.overflow <= 1
  && result.targetWeekend.simple.ui === 'simple' && result.targetWeekend.simple.dailyFieldShown === false && result.targetWeekend.simple.quietWinShown === false && result.targetWeekend.simple.weekendBtnShown === false && result.targetWeekend.simple.pauseUntilShown === false && result.targetWeekend.simple.meterNum === '120' && result.targetWeekend.simple.meterOf === 'of 150 pts' && result.targetWeekend.simple.heroLabel === 'Daily target' && result.targetWeekend.simple.meterHit === 'false' && result.targetWeekend.simple.status === 'Weekend off' && result.targetWeekend.simple.inside && result.targetWeekend.simple.overflow <= 1
  && result.targetWeekend.advanced.ui === 'advanced' && result.targetWeekend.advanced.dailyFieldShown === true && result.targetWeekend.advanced.dailyFieldLabel === 'Daily target (0 = off)' && result.targetWeekend.advanced.dailyFieldValue === '150' && result.targetWeekend.advanced.dailyFieldW >= result.targetWeekend.advanced.gridW - 30 && result.targetWeekend.advanced.quietWinShown === true && result.targetWeekend.advanced.quietWinValue === '1' && result.targetWeekend.advanced.quietWinText === '22–06' && result.targetWeekend.advanced.quietWinOptions.join('|') === '00–07|22–06|23–07|21–08' && result.targetWeekend.advanced.weekendBtnShown === true && result.targetWeekend.advanced.weekendBtnText === 'weekend off' && result.targetWeekend.advanced.weekendBtnPressed === 'true' && result.targetWeekend.advanced.weekendBtnOn === true && result.targetWeekend.advanced.pauseUntilShown === true && result.targetWeekend.advanced.pauseUntilText === 'pause until tomorrow' && result.targetWeekend.advanced.pauseUntilPressed === 'false' && result.targetWeekend.advanced.pauseUntilOn === false && result.targetWeekend.advanced.meterNum === '120' && result.targetWeekend.advanced.meterOf === 'of 150 pts' && result.targetWeekend.advanced.heroLabel === 'Daily target' && result.targetWeekend.advanced.meterHit === 'false' && result.targetWeekend.advanced.ringStroke === 'rgb(233, 176, 74)' && /^Weekend off · resumes Mon 00:00 \(1d 11h 5[89]m\)\.$/.test(result.targetWeekend.advanced.status || '') && result.targetWeekend.advanced.inside && result.targetWeekend.advanced.overflow <= 1
  && result.targetWeekend.weekendOff.weekendBtnPressed === 'false' && result.targetWeekend.weekendOff.weekendBtnOn === false && result.targetWeekend.weekendOff.status === 'Auto is off. Switch it on: 30 pts left (6 searches).'
  && result.targetWeekend.hit.meterNum === '120' && result.targetWeekend.hit.meterOf === 'of 100 pts' && result.targetWeekend.hit.heroLabel === 'Daily target' && result.targetWeekend.hit.meterHit === 'true' && result.targetWeekend.hit.ringStroke === 'rgb(103, 211, 145)' && /rgb\(103, 211, 145\)/.test(result.targetWeekend.hit.fillBg || '') && result.targetWeekend.hit.status === 'Daily target reached · 100 pts · resumes after reset.'
  && result.targetWeekend.preset.quietWinValue === '2' && result.targetWeekend.preset.quietWinText === '23–07' && result.targetWeekend.preset.quietBtnText === 'quiet hours 23–07' && result.targetWeekend.preset.quietWinOptions.join('|') === '00–07|22–06|23–07|21–08'
  && result.targetWeekend.paused.pauseUntilPressed === 'true' && result.targetWeekend.paused.pauseUntilOn === true && /^Paused until tomorrow · resumes at \d\d:\d\d \(\d+h \d\dm\)\.$/.test(result.targetWeekend.paused.status || '') && result.targetWeekend.paused.ctaLabel === 'Resume auto'
  && result.snoozeWeekly.simple.ui === 'simple' && result.snoozeWeekly.simple.weeklyFieldShown === false && result.snoozeWeekly.simple.gapPresetShown === false && result.snoozeWeekly.simple.snoozeBtnShown === false && result.snoozeWeekly.simple.copySettingsShown === false && result.snoozeWeekly.simple.pasteSettingsShown === false && result.snoozeWeekly.simple.status === 'Weekly target reached' && result.snoozeWeekly.simple.inside && result.snoozeWeekly.simple.overflow <= 1
  && result.snoozeWeekly.advanced.ui === 'advanced' && result.snoozeWeekly.advanced.weeklyFieldShown === true && result.snoozeWeekly.advanced.weeklyFieldLabel === 'Weekly target (0 = off)' && result.snoozeWeekly.advanced.weeklyFieldValue === '800' && result.snoozeWeekly.advanced.weeklyFieldW >= result.snoozeWeekly.advanced.gridW - 30 && result.snoozeWeekly.advanced.gapFieldShown === true && result.snoozeWeekly.advanced.gapFieldLabel === 'Gap preset' && result.snoozeWeekly.advanced.gapPresetShown === true && result.snoozeWeekly.advanced.gapPresetValue === '3' && result.snoozeWeekly.advanced.gapPresetText === '45–150 s' && result.snoozeWeekly.advanced.gapPresetOptions.join('|') === 'custom|45–90 s|60–120 s|90–180 s|45–150 s' && result.snoozeWeekly.advanced.snoozeBtnShown === true && result.snoozeWeekly.advanced.snoozeBtnText === 'pause 1 hour' && result.snoozeWeekly.advanced.snoozeBtnPressed === 'false' && result.snoozeWeekly.advanced.snoozeBtnOn === false && result.snoozeWeekly.advanced.copySettingsShown === true && result.snoozeWeekly.advanced.copySettingsText === 'copy settings' && result.snoozeWeekly.advanced.pasteSettingsShown === true && result.snoozeWeekly.advanced.pasteSettingsText === 'paste settings' && /^Weekly target reached · 800 pts · resumes Mon 00:00 \(1d 11h 5[89]m\)\.$/.test(result.snoozeWeekly.advanced.status || '') && result.snoozeWeekly.advanced.inside && result.snoozeWeekly.advanced.overflow <= 1
  && result.snoozeWeekly.snooze.snoozeBtnPressed === 'true' && result.snoozeWeekly.snooze.snoozeBtnOn === true && /^Paused for 1 hour · resumes at \d\d:\d\d \((1h 00m|\d+m \d\ds)\)\.$/.test(result.snoozeWeekly.snooze.status || '') && result.snoozeWeekly.snooze.ctaLabel === 'Resume auto'
  && result.snoozeWeekly.snoozeSimple.status === 'Paused for 1 hour' && result.snoozeWeekly.snoozeSimple.snoozeBtnShown === false
  && result.snoozeWeekly.gap.gapPresetValue === '1' && result.snoozeWeekly.gap.gapPresetText === '60–120 s' && /^Weekly target reached · 800 pts/.test(result.snoozeWeekly.gap.status || '')
  && result.snoozeWeekly.backup.copied === 'Settings copied' && result.snoozeWeekly.backup.restored === 'Settings restored' && result.snoozeWeekly.backup.gapPresetValue === '1' && result.snoozeWeekly.backup.weeklyFieldValue === '800'
  && result.customSnooze.simple.ui === 'simple' && result.customSnooze.simple.customFieldShown === false && result.customSnooze.simple.snoozeWinShown === false && result.customSnooze.simple.resetSettingsShown === false && result.customSnooze.simple.wrTargetShown === true && result.customSnooze.simple.wrTargetHit === 'false' && result.customSnooze.simple.wrTargetPct === '93%' && result.customSnooze.simple.wrTargetFill === '93%' && result.customSnooze.simple.wrTargetLine === '840 of 900 pts · 60 to go' && result.customSnooze.simple.inside && result.customSnooze.simple.overflow <= 1
  && result.customSnooze.advanced.ui === 'advanced' && result.customSnooze.advanced.customFieldShown === true && result.customSnooze.advanced.customFieldLabel === 'My search words' && result.customSnooze.advanced.customFieldValue === 'recipes, football, python' && result.customSnooze.advanced.customFieldW >= result.customSnooze.advanced.gridW - 30 && result.customSnooze.advanced.snoozeWinShown === true && result.customSnooze.advanced.snoozeWinValue === '1' && result.customSnooze.advanced.snoozeWinText === '1 hour' && result.customSnooze.advanced.snoozeWinOptions.join('|') === '15 min|1 hour|4 hours' && result.customSnooze.advanced.resetSettingsShown === true && result.customSnooze.advanced.resetSettingsText === 'reset settings' && result.customSnooze.advanced.resetSettingsPressed === 'false' && result.customSnooze.advanced.resetSettingsArmed === false && result.customSnooze.advanced.wrTargetShown === true && result.customSnooze.advanced.wrTargetHit === 'false' && result.customSnooze.advanced.wrTargetPct === '93%' && result.customSnooze.advanced.wrTargetFill === '93%' && result.customSnooze.advanced.wrTargetLine === '840 of 900 pts · 60 to go' && result.customSnooze.advanced.inside && result.customSnooze.advanced.overflow <= 1
  && result.customSnooze.typed.customFieldValue === 'alpha, beta'
  && result.customSnooze.snoozePick.snoozeWinValue === '0' && result.customSnooze.snoozePick.snoozeWinText === '15 min' && result.customSnooze.snoozePick.snoozeBtnText === 'pause 15 min'
  && result.customSnooze.snooze.snoozeBtnPressed === 'true' && result.customSnooze.snooze.snoozeBtnOn === true && result.customSnooze.snooze.snoozeBtnText === 'pause 15 min' && /^Paused for 15 min · resumes at \d\d:\d\d \((15m 00s|\d+m \d\ds)\)\.$/.test(result.customSnooze.snooze.status || '') && result.customSnooze.snooze.ctaLabel === 'Resume auto'
  && result.customSnooze.snoozeSimple.status === 'Paused for 15 min' && result.customSnooze.snoozeSimple.snoozeWinShown === false
  && result.customSnooze.armed.resetSettingsText === 'press again to reset' && result.customSnooze.armed.resetSettingsPressed === 'true' && result.customSnooze.armed.resetSettingsArmed === true && result.customSnooze.armed.customFieldValue === 'alpha, beta'
  && result.customSnooze.reset.statusSync === 'Settings reset' && result.customSnooze.reset.customFieldValue === '' && result.customSnooze.reset.snoozeWinValue === '1' && result.customSnooze.reset.snoozeBtnText === 'pause 1 hour' && result.customSnooze.reset.weeklyFieldValue === '0' && result.customSnooze.reset.gapPresetValue === '3' && result.customSnooze.reset.gapPresetText === '45–150 s' && result.customSnooze.reset.resetSettingsText === 'reset settings' && result.customSnooze.reset.resetSettingsArmed === false && result.customSnooze.reset.wrTargetShown === false
  && result.wordPacksLevel.simple.ui === 'simple' && result.wordPacksLevel.simple.tierCardShown === false && result.wordPacksLevel.simple.customFieldShown === false && result.wordPacksLevel.simple.wordPackShown === false && result.wordPacksLevel.simple.inside && result.wordPacksLevel.simple.overflow <= 1
  && result.wordPacksLevel.advanced.ui === 'advanced' && result.wordPacksLevel.advanced.tierCardShown === true && result.wordPacksLevel.advanced.tierTitle === 'Your level' && result.wordPacksLevel.advanced.tierName === 'Gold' && result.wordPacksLevel.advanced.tierLine === '60 pts/day from searches · coupon 200 pts off one reward this month' && result.wordPacksLevel.advanced.tierLevel === '3' && result.wordPacksLevel.advanced.customFieldShown === true && result.wordPacksLevel.advanced.customFieldValue === 'recipes, football, python' && result.wordPacksLevel.advanced.customCount === '3 words' && result.wordPacksLevel.advanced.wordPackShown === true && result.wordPacksLevel.advanced.wordPackValue === 'custom' && result.wordPacksLevel.advanced.wordPackOptions.join('|') === 'custom|Food|Travel|Tech|Sports|Movies|Nature' && result.wordPacksLevel.advanced.inside && result.wordPacksLevel.advanced.overflow <= 1
  && result.wordPacksLevel.pack.customFieldValue === 'cheap flights, beach towns, road trip ideas, train travel, city guide, packing list, national parks, island hopping' && result.wordPacksLevel.pack.customCount === '8 words' && result.wordPacksLevel.pack.wordPackValue === '1' && result.wordPacksLevel.pack.status === 'Word pack added'
  && result.wordPacksLevel.typed.customFieldValue === 'alpha, beta' && result.wordPacksLevel.typed.customCount === '2 words' && result.wordPacksLevel.typed.wordPackValue === 'custom'
  && result.wordPacksLevel.one.customCount === '1 word'
  && result.wordPacksLevel.cleared.customCount === 'no words' && result.wordPacksLevel.cleared.wordPackValue === 'custom'
  && result.wordPacksLevel.off.tierCardShown === false
  && result.wordPacksLevel.info.gold.on === true && result.wordPacksLevel.info.gold.cap === 60 && result.wordPacksLevel.info.gold.coupon === 200 && result.wordPacksLevel.info.silver.cap === 30 && result.wordPacksLevel.info.silver.coupon === 100 && result.wordPacksLevel.info.silver.line === '30 pts/day from searches · coupon 100 pts off one reward this month' && result.wordPacksLevel.info.member.cap === 15 && result.wordPacksLevel.info.member.coupon === 0 && result.wordPacksLevel.info.member.line === '15 pts/day from searches' && result.wordPacksLevel.info.none.on === false && result.wordPacksLevel.info.level.name === 'Gold' && result.wordPacksLevel.info.run === 'Run finished: 5/5 searches · +120 pts today.' && result.wordPacksLevel.info.runNoPts === 'Run finished: 5/5 searches.'
  && result.wordPacksLevel.simpleGold.tierCardShown === false && result.wordPacksLevel.simpleGold.customFieldShown === false && result.wordPacksLevel.simpleGold.wordPackShown === false
  && result.levelProgress.advanced.ui === 'advanced' && result.levelProgress.advanced.tierCardShown === true && result.levelProgress.advanced.tierName === 'Silver' && result.levelProgress.advanced.tierLine === '30 pts/day from searches · coupon 100 pts off one reward this month' && result.levelProgress.advanced.tierNextShown === true && result.levelProgress.advanced.tierNextText === 'Gold at 750 pts this month · 150 to go' && result.levelProgress.advanced.tierPerksShown === true && result.levelProgress.advanced.tierPerksText === 'monthly bonus +180 pts · level-up activities 1/2' && result.levelProgress.advanced.clearWordsShown === true && result.levelProgress.advanced.clearWordsText === 'clear' && result.levelProgress.advanced.testNotifyShown === true && result.levelProgress.advanced.testNotifyText === 'test notification' && result.levelProgress.advanced.customCount === '2 words' && result.levelProgress.advanced.inside && result.levelProgress.advanced.overflow <= 1
  && result.levelProgress.notify.status === 'Test notification sent' && result.levelProgress.notify.shown === true && result.levelProgress.notify.text === 'test notification'
  && result.levelProgress.cleared.status === 'Search words cleared' && result.levelProgress.cleared.customCount === 'no words' && result.levelProgress.cleared.clearWordsShown === false && result.levelProgress.cleared.customFieldValue === '' && result.levelProgress.cleared.wordPackValue === 'custom'
  && result.levelProgress.diag.shown === true && result.levelProgress.diag.title === 'Click to copy' && /^Rewards Automator v3\.49\.0\n/.test(result.levelProgress.diag.text || '') && result.levelProgress.diag.clip === result.levelProgress.diag.text && result.levelProgress.diag.status === 'Diagnose copied'
  && result.levelProgress.info.m.line === 'Silver at 500 pts this month · 340 to go' && result.levelProgress.info.m.pct === 32 && result.levelProgress.info.m.bonus === 60 && result.levelProgress.info.mHit.line === 'Silver at 500 pts this month · done' && result.levelProgress.info.s.line === 'Gold at 750 pts this month · 150 to go' && result.levelProgress.info.s.pct === 80 && result.levelProgress.info.s.bonus === 180 && result.levelProgress.info.g.line === 'Gold kept · 750 pts a month' && result.levelProgress.info.g.bonus === 420 && result.levelProgress.info.none.on === false && result.levelProgress.info.lvl.line === 'Gold at 750 pts this month · 650 to go' && result.levelProgress.info.nul.line === 'Gold at 750 pts this month · 750 to go' && result.levelProgress.info.bad.have === 0 && result.levelProgress.info.perks.line === 'monthly bonus +180 pts · level-up activities 1/2' && result.levelProgress.info.perks.bonus === 180 && result.levelProgress.info.perks.acts.done === 1 && result.levelProgress.info.perksGold.line === 'monthly bonus +420 pts' && result.levelProgress.info.perksNone.on === false && result.levelProgress.info.srnA === true && result.levelProgress.info.srnB === false
;
result.ok = ok;
if (process.env.RENDER_OUT) fs.writeFileSync(process.env.RENDER_OUT, JSON.stringify(result, null, 2));
console.log(JSON.stringify(result, null, 2));
process.exit(ok ? 0 : 1);
