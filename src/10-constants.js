    // ---- constants ---------------------------------------------------------
    const VERSION = '3.49.0';
    // 3.0.7: the desktop app shows the panel in its own WebView2 window. In
    // that window the panel only shows the numbers: the app runs the tasks in
    // its hidden browser, so the panel never starts a second run.
    const APP_VIEWER = (function () { try { return typeof GM_getValue === 'function' && String(GM_getValue('ra_app_viewer_v1', '')) === '1'; } catch (e) { return false; } })();
    const PANEL_SETTING_KEYS = ['mode', 'desktopCount', 'mobileCount', 'minMs', 'maxMs', 'autoDaily', 'autoPaused', 'tabTitle', 'showGoals', 'hideDone', 'panelOpen', 'notify'];
    const STORE_KEY = 'ra_state_v1';
    const ROOT_KEY = 'ra_state';
    const BREAK_EVERY = 4;          // searches per group before a long pause
    const BREAK_MIN_MS = 6 * 60000;  // 3.0.9: 6 minutes (was 3)
    const BREAK_MAX_MS = 18 * 60000; // 3.0.9: 18 minutes (was 6)
    const SOFT_DAILY_CAP = 20;       // typical maximum credited searches per day
    // 3.0.9: safer pacing. Microsoft suspends accounts for bot-like search
    // patterns: rapid back-to-back searches, fixed gaps and app-only calls.
    // The defaults now wait 45 to 150 seconds, take a real break after every
    // 4 searches and stop at 30 searches a day.
    const MIN_DELAY = 45000;
    const SAFE_SEARCHES_PER_DAY = 30;
    const SUSPEND_KEY = 'ra_suspended_v1';
    const SUSPEND_RE = /account has been suspended|account (?:is|was) suspended|rewards account (?:has been |was )?suspended|suspended for violating/i;
    const SUSPEND_JSON_RE = /"(?:isSuspended|isBanned|suspended)"\s*:\s*true|"accountStatus"\s*:\s*"[^"]*suspend/i;
    const CHALLENGE_RE = /unusual traffic|verify you are human|are you a robot|unusual search activity|please solve the challenge|prove you are human|id="b_captcha"|id="challenge-form"/i;
    // 3.2.0: the appeal helper. The panel and the popup show the steps and the
    // ready-to-copy text when the account is suspended.
    const APPEAL_URL = 'https://rewards.bing.com/support';
    // 3.45.0: the streak restore helper. Microsoft may restore a broken Daily
    // Set streak through support: eligible users once every 60 days, 100+ day
    // streaks once a month. The panel and the popup show the steps and the link.
    const STREAK_RESTORE_URL = 'https://rewards.microsoft.com/support';
    const STREAK_RESTORE_STEPS = [
        'Open the Rewards support page and sign in.',
        'Pick Earning points, then Broken Streak.',
        'Describe the missed day and send the form.'
    ];
    // 3.46.0: the ready-to-copy restore request. The script never sends it;
    // the user copies it and fills the date, name and email.
    const STREAK_RESTORE_TEXT = [
        'Hello Microsoft Rewards Support,',
        '',
        'My Microsoft Rewards Daily Set streak of [DAYS] days broke on or around [DATE]. I would like to ask for a streak restore.',
        '',
        'I do the Daily set every day. I missed that day by mistake. Please check my account and restore my streak.',
        '',
        'Thank you for your time,',
        '[YOUR NAME]',
        '[THE EMAIL OF THE ACCOUNT]'
    ].join('\n');
    const APPEAL_STEPS = [
        'Open the support page and sign in with the suspended account.',
        'Pick the Rewards account topic (Account suspended).',
        'Paste the text below, fill the date, points and streak, then send.',
        'Keep the confirmation number. Support answers by email in a few days.'
    ];
    const APPEAL_TEXT = [
        'Hello Microsoft Rewards Support,',
        '',
        'My Microsoft Rewards account was suspended on or around [DATE]. The account had about [POINTS] points and a streak of [DAYS] days.',
        '',
        'I want to be honest with you: I used a browser script that did Bing searches and some Rewards tasks for me. I understand now that this breaks the Microsoft Rewards rules, which say not to use programs, bots or macros to search. I have turned the script off and removed it. I will not use it again.',
        '',
        'Please review my account by hand. I am sorry for the trouble, and I would like to earn points the normal way again. I can give you any more information you need.',
        '',
        'Thank you for your time,',
        '[YOUR NAME]',
        '[THE EMAIL OF THE ACCOUNT]'
    ].join('\n');
    const DAPI_ENABLED = false;
    const MAX_COUNT = 100;
    const DWELL_MIN_MS = 6000;
    const DWELL_MAX_MS = 14000;
    // 2.5.0: the run lives in ONE special tab (window.name = WORK_NAME). Every
    // search is a full navigation inside that tab, and the page that loads there
    // reads its watchdog state back from GM storage and carries on by itself.
    const WORK_NAME = 'rewards_automator_work';
    const STEP_TIMEOUT_MS = 45000;     // a step without any progress for this long is retried
    const LOAD_HARD_MS = 30000;        // navigation to a search page that never finished loading
    const RESULT_WAIT_MS = 6000;       // wait for results before the page is accepted anyway
    const SEARCH_ACCEPT_MS = 15000;    // a search page with no result block still counts after this
    const AUTO_RESUME_MS = 4 * 3600 * 1000; // daily run resumes by itself until this long after start
    const DAILY_DONE_KEY = 'ra_done_v1';
    const RUNS_KEY = 'ra_runs_v1';        // 2.6.0: {day: {done, planned}} for the last 14 days
    // 2.9.0: one background work tab for the whole run and the Daily set cards.
    const DAILY_URL = 'https://rewards.bing.com/?ra=work';
    const UI_MODE_KEY = 'ra_ui_mode_v1'; // 'simple' (default) or 'advanced', remembered
    const RGB_KEY = 'ra_rgb_v1'; // 2.39.0: 'on' cycles the accent hue, 'off' (default) keeps brass
    const THEME_KEY = 'ra_theme_v1'; // 3.0.1: 'dark' (default) or 'light', remembered
    const RECAP_VIEW_KEY = 'ra_recap_view_v1'; // 3.7.0: 'week' (default), 'month' or 'year' (3.8.0), remembered
    const AUTO_FALLBACK_DELAY_MS = 9000;     // 2.41.0: wait for live counters before the default plan
    const AUTO_FALLBACK_SEARCHES = 40;       // 2.53.0: 200 pts a day at 5 pts a search (the fallback plan)
    const AUTO_CAPTCHA_RETRY_MS = 10 * 60000; // 2.41.0: retry by itself after a verification pause
    // 2.46.0: More activities, punch card steps and the Bing sign-in check.
    const BONUS_TRIED_KEY = 'ra_bonus_tried_v1';   // { day, ids } More activities tried today
    const PUNCH_TRIED_KEY = 'ra_punch_tried_v1';   // { day, ids } Punch card steps tried today
    const PUNCH_WAIT_KEY = 'ra_punch_wait_v1';     // 2.74.0: { day, at } Punch cards with no open step: next look
    const PUNCH_WAIT_MS = 30 * 60000;              // 2.74.0: look again in 30 min when no step is open
    const QUEST_STEPS_KEY = 'ra_quest_steps_v1';   // 2.76.0: { day, byId } last read steps of each quest
    const BONUS_MAX_PER_PASS = 6;                  // More activities reported in one pass
    const PUNCH_MAX_PARENTS = 4;                   // Punch cards and quests opened in one pass
    const PUNCH_MAX_CHILDREN = 4;                  // Steps reported per punch card
    const BING_SIGNIN_URL = 'https://www.bing.com/fd/auth/signin?action=interactive&provider=windows_live_id&return_url=https%3A%2F%2Fwww.bing.com%2F';
    // 2.49.0: Bing autosuggest fills a small queue of fresh queries. The call
    // runs in the background and never blocks a search.
    const SUGGEST_URL = 'https://api.bing.com/osjson.aspx?query=';
    const SUGGEST_MAX = 10;
    const SUGGEST_QUEUE_MAX = 24;
    // 3.8.0: related searches read from the results page fill a small queue and
    // are used now and then as the next query, like a person clicking one.
    const RELATED_QUEUE_MAX = 6;
    const RELATED_PICK_CHANCE = 0.35;
    const STREAK_RISK_MS = 6 * 3600 * 1000; // warn when the Bing day ends in 6 hours or less
    // 2.52.0: stop a run when Bing stops counting searches (cap reached, a
    // cooldown or a bot check). Auto tries again after 30 minutes.
    const NO_CREDIT_STOP = 3;
    const NO_CREDIT_COOLDOWN_MS = 30 * 60000;
    // 2.58.0: a search credit can take a few seconds to show up in the live
    // numbers. The no-credit check waits for a read at least this long after
    // the search started before it counts a search as not credited.
    const CREDIT_GRACE_MS = 2500;
    // 2.39.0: RGB accent toggle helpers. Any stored value other than 'on' reads
    // as 'off', so a corrupt key never turns the motion on by accident.
    function rgbModeOf(v) {
        return String(v) === 'on' ? 'on' : 'off';
    }
    function nextRgbMode(v) {
        return rgbModeOf(v) === 'on' ? 'off' : 'on';
    }
    // 3.0.1: light or dark theme. Any stored value other than 'light' reads as
    // 'dark', so a bad key never leaves the panel unreadable.
    function themeOf(v) {
        return String(v) === 'light' ? 'light' : 'dark';
    }
    function nextTheme(v) {
        return themeOf(v) === 'light' ? 'dark' : 'light';
    }
    // 2.41.0: real RGB accent cycle. The old filter animation only touched a few
    // pieces and was easy to miss. Now the hue drives the --brass variable
    // itself every 90 ms, so every accent piece in the card changes together.
    const RGB_PERIOD_MS = 10000;
    let rgbLoop = null;
    function rgbHue(ms) {
        const t = Number(ms) || 0;
        return Math.round(((t % RGB_PERIOD_MS) + RGB_PERIOD_MS) % RGB_PERIOD_MS / RGB_PERIOD_MS * 360) % 360;
    }
    function rgbAccent(ms) {
        const h = rgbHue(ms);
        // 2.87.0: the blue hues run lighter so the dark ink stays readable on every hue.
        return 'hsl(' + h + ', 76%, ' + (h >= 200 && h <= 290 ? 68 : 59) + '%)';
    }
    function paintRgb(now) {
        if (!refs || !refs.card) return;
        const on = rgbModeOf(rgbMode) === 'on';
        refs.card.setAttribute('data-rgb', on ? 'on' : 'off');
        const setVar = function (name, value) {
            refs.card.style.setProperty(name, value);
            if (refs.wrap && refs.wrap.style) refs.wrap.style.setProperty(name, value);
        };
        const clearVar = function (name) {
            refs.card.style.removeProperty(name);
            if (refs.wrap && refs.wrap.style) refs.wrap.style.removeProperty(name);
        };
        if (!on) {
            clearVar('--brass');
            clearVar('--brass-ink');
            if (refs.rgbBtn) refs.rgbBtn.textContent = 'rgb';
            return;
        }
        // 2.50.0: RGB always cycles when it is on, also under reduced motion.
        // The old fixed violet looked like "RGB is broken, it is only purple".
        // The user turned RGB on, so the hue moves on the card and the chip.
        setVar('--brass', rgbAccent(now));
        setVar('--brass-ink', '#141005');
        if (refs.rgbBtn) refs.rgbBtn.textContent = 'rgb on';
    }
    function startRgbLoop() {
        if (rgbLoop) { clearInterval(rgbLoop); rgbLoop = null; }
        paintRgb(Date.now());
        if (rgbModeOf(rgbMode) !== 'on' || typeof setInterval !== 'function') return;
        rgbLoop = setInterval(function () { paintRgb(Date.now()); }, 90);
    }
    // 2.10.0: account-based goal, daily point snapshots and the claim log. All
    // read live from the signed-in account; nothing here is a sample number.
    const GOAL_KEY = 'ra_goal_v1';       // { kind: 'reward'|'custom', id, title, points }
    const PTS_KEY = 'ra_pts_v1';         // { 'YYYY-MM-DD': { points, lifetime, today } } last 60 days
    const SRC_KEY = 'ra_src_v1';         // 3.44.0: { 'YYYY-MM-DD': { kind: pts } } points by source, last 60 days
    const STREAK_KEY = 'ra_streak_v1';   // 3.45.0: { best, last, day } the best and last streak seen
    const CLAIMS_KEY = 'ra_claims_v1';   // last 20 claim records { at, points, before, after, ok }
    const CATALOG_KEY = 'ra_catalog_v1'; // { at, items: [{ id, title, points }] } from the live catalog
    const PRICE_KEY = 'ra_price_v1';     // { at, items, drops } last catalog read and 7-day price drop alerts
    const GOALS_SEEN_KEY = 'ra_goals_seen_v1'; // 2.29.0: { items: { id: { title, firstSeen, lastSeen } } } goals and Daily set cards already seen
    const ACTLOG_KEY = 'ra_actlog_v1';   // 2.77.0: { day, items: [{ at, text, pts }] } what the script did today
    const WEEK_KEY = 'ra_week_v1';       // 2.99.0: { days: { 'YYYY-MM-DD': { actions, savedSec, items: [{ key, count, pts }] } } } last 366 days (3.8.0: the yearly report reads it)
    const WHATS_NEW_KEY = 'ra_whatsnew_v1'; // 3.0.0: the version the user hid the what's new note for
    const WHATS_NEW = [                  // 3.0.0: the last rounds, newest first (the note shows the last three)
        { v: '3.49.0', text: 'repo agent: header fix, cooldown, context rates, explore' },
        { v: '3.48.0', text: 'repo agent: observe, decide, act, learn' },
        { v: '3.47.0', text: 'goal milestones, copy sources, small fixes' }
    ];
    const CLAIM_COOLDOWN_MS = 60000;     // one claim attempt a minute at most
    const CLAIM_LABEL = /(ready to claim|listo para reclamar|listos para reclamar|prêt à réclamer|prêts à réclamer|pronto para resgatar|abholbereit|ready to redeem)/i;
    const CLAIM_CTA = /^(claim|reclamar|réclamer|canjear|cobrar|obtener|claim points|reclamar puntos|canjear puntos|einlösen|resgatar|claim now|reclamar ahora|claim all)\b/i;

    const DEFAULTS = {
        running: false,
        mode: 'both',
        desktopCount: 5,
        mobileCount: 0,
        minMs: 45000,
        maxMs: 150000,
        autoDaily: true,     // full auto: start by itself on any Bing/Rewards tab, every day
        autoPaused: false,   // 2.41.0: the user paused automatic mode from the panel
        pausedAt: 0,         // 2.41.0: when the run paused (drives the captcha auto-retry)
        captchaStop: false,  // 3.0.9: a verification page stops the run; nothing retries by itself
        daySearches: null,   // 3.0.9: { day, n } searches credited today (safe mode cap)
        secondPassDay: '',   // 3.1.0: Bing day of the agent's second daily pass
        streakDailyAt: 0,    // 3.4.0: last time the daily set ran first for the streak
        fallbackDay: '',     // 2.41.0: the day the counter-free default plan was used
        mobileFallbackDay: '', // 3.0.6: the day mobile searches did not count and the plan ran as desktop
        runStartedAt: 0,     // 2.43.0: run start time (frame reload marker)
        runStartPoints: 0,   // 2.51.0: balance when the run started (earned points summary)
        runStartDesktop: null, // 2.52.0: search counter when the run started (no-credit check)
        runStartToday: null, // 2.52.0: today's points when the run started (no-credit check)
        stagnant: 0,         // 2.52.0: credited searches in a row with no points move
        creditCheck: null,   // 2.54.0: { at, base } waiting for a stats read newer than the search
        lastNoCreditAt: 0,   // 2.52.0: last time the run stopped because searches did not count
        tabTitle: false,     // 2.17.0: append the searches-left count to the browser tab title
        showGoals: true,     // 2.58.0: show every goal in the panel (the Goals button hides them)
        hideDone: false,     // 2.80.0: hide the goals that are already done (the Done button)
        runner: '',          // 2.58.0: how the run searches: 'http' (invisible), 'frame' or 'tab'
        recovered: 0,        // successful retries in this run (diagnostics only)
        failStreak: 0,       // consecutive failed steps (diagnostics only)
        progress: { desktop: 0, mobile: 0 },
        pending: null,      // { query, phase, at, credited }
        nextAt: 0,
        breakUntil: 0,
        paused: '',
        used: { date: '', queries: [] },
        suggestQueue: [],    // 2.49.0: fresh queries from Bing autosuggest, used before the corpus
        relatedQueue: [],    // 3.8.0: related searches read from the results page, used now and then as the next query
        quietHours: false,   // 3.9.0: no searches at night (daily set and claims still run)
        quietFrom: 0,        // 3.9.0: quiet hours start (local hour, 0-23)
        quietTo: 7,          // 3.9.0: quiet hours end (local hour, 0-24)
        dailyTarget: 0,      // 3.10.0: stop searching when today's points reach this number (0 = off)
        weekendOff: false,   // 3.10.0: no searches on Saturday and Sunday (daily set and claims still run)
        pausedUntil: 0,      // 3.10.0: pause until tomorrow: auto comes back by itself after this time
        pausedKind: '',      // 3.11.0: 'tomorrow' or 'snooze': what the pausedUntil pause is
        weeklyTarget: 0,     // 3.11.0: stop searching when this week's points reach this number (0 = off)
        snoozeMin: 60,       // 3.12.0: snooze length in minutes (15, 60 or 240; 5 to 720)
        customQueries: '',   // 3.12.0: the user's own search words, comma separated, mixed into the searches
        goalCelebrated: '',  // 3.9.0: the goal id already celebrated, so the glow and the note show once
        goalMile: '',        // 3.47.0: the goal milestone already noted, so the note shows once (id|percent)
        pos: null,
        panelOpen: null,     // 2.48.0: null = auto (open on Rewards, chip on Bing), true = open, false = closed to the chip
        notify: false,       // 2.43.0: notifications off by default (silent mode)
        workTab: false,      // true while the current tab is the dedicated search tab
        dailyOnly: false,    // 2.15.0: the hidden work window is only doing the Daily set
        quickOnly: false,    // 3.44.0: only the fast tasks: Daily set, claims, Read to earn, check-in, More activities
        streakRestoreDay: '', // 3.45.0: Bing day the streak restore note was hidden
        dailyOnlyAt: 0,      // 2.43.0: when the hidden dashboard worker started (claim grace)
        claimWorkerAt: 0,    // 2.43.0: last time a claim worker was opened
        claimCheckDay: '',   // 2.43.0: Bing day of the last claim check (no API number)
        closeRequested: 0,   // 2.17.0: a finished worker asks the dashboard to close it by handle
        autoCooldownUntil: 0, // 2.24.0: no auto start again until this time (ms)
        autoPlan: null,        // 2.24.0: searches the live counters still miss, set by autoStartDue
        goalNews: [],          // 2.29.0: goals first seen today [{ id, title, at, day }]
        goalSearchDay: '',     // 2.30.0: day the extra goal-only search push ran (Default search 93%)
        bonusDay: '',          // 2.46.0: Bing day the More activities and punch card pass ran
        autoRuns: 0,           // 2.50.0: auto starts on autoRunsDay (bounded by AUTO_MAX_RUNS)
        autoRunsDay: '',       // 2.50.0: Bing day of autoRuns
        // 2.9.0: Daily set cards of the day { date, done:[ids], finished, current, nextClickAt }
        dailySet: { date: '', done: [], finished: false, current: null, nextClickAt: 0 }
    };
    // 2.9.0: Simple by default, Advanced shows every control and stat. The choice
    // is remembered across reloads in GM storage.
    let uiMode = 'simple';
    try { if (typeof GM_getValue === 'function') uiMode = String(GM_getValue(UI_MODE_KEY, 'simple')) === 'advanced' ? 'advanced' : 'simple'; } catch (e) { uiMode = 'simple'; }
    let rgbMode = 'off';
    try { if (typeof GM_getValue === 'function') rgbMode = rgbModeOf(GM_getValue(RGB_KEY, 'off')); } catch (e) { rgbMode = 'off'; }
    let themeMode = 'dark';
    try { if (typeof GM_getValue === 'function') themeMode = themeOf(GM_getValue(THEME_KEY, 'dark')); } catch (e) { themeMode = 'dark'; }
    let recapView = 'week';
    try { if (typeof GM_getValue === 'function') { const rv = String(GM_getValue(RECAP_VIEW_KEY, 'week') || 'week'); recapView = rv === 'month' || rv === 'year' ? rv : 'week'; } } catch (e) { recapView = 'week'; }

