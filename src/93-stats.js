    // ---- live Rewards stats ------------------------------------------------
    // The Rewards dashboard is a React app, so the numbers are read from the
    // rendered page. Microsoft changes the markup from time to time, so each
    // number has several fallbacks: by label text (works in every language),
    // by the 2025-2026 selectors, then the dashboard API as a last resort.
    const REWARDS_API = 'https://rewards.bing.com/api/getuserinfo?type=1&X-Requested-With=XMLHttpRequest';
    let stats = { points: null, today: null, lifetime: null, desktop: null, desktopMax: null, desktopPoints: null, desktopPointsMax: null, mobile: null, mobileMax: null, offers: null, streak: null, claimable: null, month: null, year: null, dailySetDone: null, dailySetMax: null, dailySetPointsLeft: null, dailySetCards: null, bonusOffers: null, bonusDone: null, bonusMax: null, bonusOpen: null, punchCards: null, punchDone: null, punchMax: null, punchOpen: null, activities: [], goals: [], pointsPerSearch: null, exploreCards: null, exploreReport: null, streaks: null, exploreOffers: null, visualActivation: null, tier: null, tierLevel: null, stamps: null, streakProtection: null, streakBonus: null, checkIn: null, levelProgress: null, signedIn: null, starBonus: null, moreOffers: null, levelTasks: null, monthlyBonuses: null, dapi: null, liveAt: 0, at: 0, source: '', multiplier: null, dailySetTomorrow: null };
    let statsBusy = false;
    let statsFetchedAt = 0;
    let flightBusy = false;
    let flightTriedAt = 0;

    // ---- 2.10.0: account-based goal, point history, claim ---------------------
    // Live sources only: the dashboard API (availablePoints, lifetimePoints,
    // counters, catalog.catalogItems, pointClaimBannerPromotion.claimable_points)
    // and the dashboard DOM ("Ready to claim" card, labels). Nothing is invented:
    // with no signed-in data the panel says so and shows no numbers.
    let goalState = null;
    let catalog = [];
    let catalogAt = 0;
    let catalogTriedAt = 0;
    const CATALOG_TTL_MS = 6 * 3600 * 1000; // 2.54.0: refresh the catalog every 6 hours
    let claimBusy = false;
    let claimTriedAt = 0;
    let claimPasses = 0; // 2.28.0: extra passes while Ready to claim still shows a positive value
    let claimNote = '';
    let claimClickedAt = 0; // 2.19.0: the live API claimable counter wins right after a claim click
    // 2.40.0: called when the Bing day moves, so the new day starts with no
    // claim backoff, no extra-pass count and no note left from yesterday.
    // The saved claim records (ra_claims_v1) are history and stay untouched.
    function resetClaimForNewDay() {
        claimTriedAt = 0;
        claimPasses = 0;
        claimNote = '';
        claimClickedAt = 0;
        if (typeof render === 'function') render();
    }
    let goalSelSig = '';
    let priceDropNote = '';
    let priceDropNoteAt = 0;
    let chartSig = '';
    let todayGoalsSig = '';
    try {
        goalState = readGoal();
        const cached = readJsonKey(CATALOG_KEY, null);
        if (cached && Array.isArray(cached.items)) {
            catalog = cached.items;
            catalogAt = Number(cached.at) || 0;
            // 2.80.0: the catalog source decides which list wins (the flyout and
            // API lists carry dollar titles and ratios; the redeem page cards
            // do not). Old caches without a source are told apart by the titles.
            catalog.source = cached.source || (catalogDollarRate(cached.items) ? 'flyout' : 'redeem');
        }
    } catch (e) { /* storage blocked */ }

    function readJsonKey(key, fallback) {
        let raw = null;
        try { raw = GM_getValue(key, null); } catch (e) { raw = null; }
        if (raw == null || raw === '') return fallback;
        if (typeof raw === 'object') return raw;
        try { const out = JSON.parse(String(raw)); return out == null ? fallback : out; } catch (e) { return fallback; }
    }
    function writeJsonKey(key, value) {
        try { GM_setValue(key, JSON.stringify(value)); } catch (e) { /* storage blocked */ }
    }
    function readGoal() {
        const g = readJsonKey(GOAL_KEY, null);
        if (!g || typeof g !== 'object') return null;
        const title = String(g.title || '').replace(/\s+/g, ' ').trim().slice(0, 60);
        const cost = Number(g.points);
        if (!title && !(cost > 0)) return null;
        return { kind: g.kind === 'custom' ? 'custom' : 'reward', id: g.id == null ? '' : String(g.id).slice(0, 120), title: title || 'reward', points: cost > 0 ? Math.round(cost) : null, site: g.site === true, auto: g.auto === true };
    }
    function writeGoal(goal) {
        if (!goal) { try { GM_setValue(GOAL_KEY, ''); } catch (e) { /* storage blocked */ } return; }
        writeJsonKey(GOAL_KEY, goal);
    }
    // 2.17.0: portable panel settings (panel position, UI mode and goal) so a
    // second browser profile starts from the same place. Pure helpers, no GM_*.
    function settingsSnapshot(pos, mode, goal) {
        const out = { v: 1, ui: mode === 'advanced' ? 'advanced' : 'simple', pos: null, goal: null };
        if (pos && Number.isFinite(Number(pos.left)) && Number.isFinite(Number(pos.top))) {
            out.pos = { left: Math.round(Number(pos.left)), top: Math.round(Number(pos.top)) };
        }
        if (goal && typeof goal === 'object') {
            const title = String(goal.title || '').replace(/\s+/g, ' ').trim().slice(0, 60);
            const cost = Number(goal.points);
            if (title || cost > 0) {
                out.goal = { kind: goal.kind === 'custom' ? 'custom' : 'reward', id: goal.id == null ? '' : String(goal.id).slice(0, 120), title: title || 'reward', points: cost > 0 ? Math.round(cost) : null };
            }
        }
        return out;
    }
    function settingsFromJson(text) {
        let raw = null;
        try { raw = typeof text === 'string' ? JSON.parse(text) : text; } catch (e) { return null; }
        if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
        const out = { ui: raw.ui === 'advanced' ? 'advanced' : 'simple', pos: null, goal: null };
        if (raw.pos && typeof raw.pos === 'object' && Number.isFinite(Number(raw.pos.left)) && Number.isFinite(Number(raw.pos.top))) {
            out.pos = { left: Math.round(Number(raw.pos.left)), top: Math.round(Number(raw.pos.top)) };
        }
        if (raw.goal && typeof raw.goal === 'object') {
            const title = String(raw.goal.title || '').replace(/\s+/g, ' ').trim().slice(0, 60);
            const cost = Number(raw.goal.points);
            if (title || cost > 0) {
                out.goal = { kind: raw.goal.kind === 'custom' ? 'custom' : 'reward', id: raw.goal.id == null ? '' : String(raw.goal.id).slice(0, 120), title: title || 'reward', points: cost > 0 ? Math.round(cost) : null };
            }
        }
        return out;
    }

    // Catalog items straight from the dashboard payload (catalog.catalogItems):
    // each has a title and a price in points. Pure so tests feed a fixture.
    function catalogItemsFrom(data) {
        const out = [];
        if (!data || typeof data !== 'object') return out;
        const dash = data.dashboard && typeof data.dashboard === 'object' ? data.dashboard : null;
        const cat = data.catalog && typeof data.catalog === 'object' ? data.catalog : (dash && dash.catalog && typeof dash.catalog === 'object' ? dash.catalog : null);
        const items = cat && Array.isArray(cat.catalogItems) ? cat.catalogItems : (Array.isArray(data.catalogItems) ? data.catalogItems : (dash && Array.isArray(dash.catalogItems) ? dash.catalogItems : []));
        const seen = {};
        for (let i = 0; i < items.length && out.length < 80; i += 1) {
            const it = items[i] || {};
            // 2.57.0: the flyout catalog items carry the name in attributes.title
            // and the SKU in name; the dashboard items carry title and offerId.
            const attrs = it.attributes && typeof it.attributes === 'object' ? it.attributes : {};
            const title = String(attrs.title || attrs.english_title || it.title || it.name || '').replace(/\s+/g, ' ').trim().slice(0, 70);
            const price = Number(it.price != null ? it.price : it.originalPrice);
            if (!title || !(price > 0) || it.disabled === true) continue;
            const flag = function (v) { return v === true || String(v).toLowerCase() === 'true'; };
            if (flag(it.isWinnerItem) || flag(it.isHidden)) continue;
            if (attrs.category && String(attrs.category).toLowerCase() !== 'shop') continue;
            if (/\{0\}/.test(title)) continue;
            const id = String(it.offerId || it.productId || it.sku || it.catalogItemId || it.name || title).slice(0, 120);
            if (seen[id]) continue;
            seen[id] = 1;
            const item = { id: id, title: title, points: Math.round(price) };
            const ratio = Number(attrs.variableItemPointsToCurrencyConversionRatio);
            if (ratio > 0) item.ratio = ratio;
            out.push(item);
        }
        out.sort(function (a, b) { return a.points - b.points || a.title.localeCompare(b.title); });
        return out;
    }
    // Fallback catalog: the cards on rewards.bing.com/redeem (a[href*="/redeem/sku/"]).
    function catalogItemsFromPage(doc) {
        const d = doc || document;
        const out = [];
        try {
            const links = d.querySelectorAll('a[href*="/redeem/sku/"]');
            for (let i = 0; i < links.length && out.length < 80; i += 1) {
                const node = links[i];
                const text = (node.textContent || '').replace(/\s+/g, ' ').trim();
                const m = text.match(/([\d.,]+)\s*(?:pts?|points?|puntos?)\b/i);
                if (!m) continue;
                const points = toInt(m[1]);
                if (!(points > 0)) continue;
                const title = text.replace(m[0], '').trim().slice(0, 60) || 'reward';
                const id = String(node.getAttribute('href') || title).slice(0, 120);
                if (out.some(function (x) { return x.id === id; })) continue;
                out.push({ id: id, title: title, points: points });
            }
        } catch (e) { /* page mid-render */ }
        out.sort(function (a, b) { return a.points - b.points || a.title.localeCompare(b.title); });
        return out;
    }
    // 2.12.0: the Rewards dashboard is a Next.js app. Its numbers live in the
    // flight payload (self.__next_f.push chunks) as well as in the DOM: the
    // real session showed the old REST endpoint and the DOM labels can miss
    // while the payload still carries availablePoints, lifetimeEarn and
    // pointClaim.points. These helpers read that payload; pure, so tests feed
    // a fixture.
    function flightText(html) {
        const out = [];
        const re = /self\.__next_f\.push\(\[1,\s*"((?:[^"\\]|\\.)*)"\]\)/g;
        let m;
        const src = String(html || '');
        while ((m = re.exec(src)) && out.length < 4000) {
            try { out.push(JSON.parse('"' + m[1] + '"')); } catch (e) { out.push(m[1]); }
        }
        return out.join('');
    }
    // 2.85.0: the dashboard page text has no "Lifetime points" label now (it
    // shows badge lines like "1,997 lifetime points"). The page RSC payload
    // still has lifetimeEarn, so lifetime never depends on the flight XHR.
    function lifetimeFromRsc(html) {
        const text = (flightText(html) || String(html == null ? '' : html)).replace(/\\"/g, '"');
        if (!text) return null;
        let m; let v = null;
        const re = /"lifetimeEarn"\s*:\s*"?(\d+)"?(?=\s*[,}])/g;
        while ((m = re.exec(text))) { const n = Number(m[1]); if (Number.isFinite(n)) v = n; }
        return v != null && v >= 0 ? v : null;
    }
    // 2.13.0: the pointClaim object carries a nested entries array
    // ({ points: 423, entries: [{ category, description, points }] }), so a
    // flat regex misses it. Brace-match the object, parse it when it parses
    // and fall back to the first points field. Pure.
    function jsonBlockAt(text, key) {
        const src = String(text || '');
        const at = src.indexOf('"' + key + '"');
        if (at < 0) return null;
        const colon = src.indexOf(':', at + key.length + 2);
        if (colon < 0) return null;
        let i = colon + 1;
        while (i < src.length && /\s/.test(src[i])) i += 1;
        const open = src[i];
        if (open !== '{' && open !== '[') return null;
        const close = open === '{' ? '}' : ']';
        let depth = 0;
        let inStr = false;
        let esc = false;
        for (let j = i; j < src.length && j < i + 200000; j += 1) {
            const ch = src[j];
            if (inStr) {
                if (esc) esc = false;
                else if (ch === '\\') esc = true;
                else if (ch === '"') inStr = false;
                continue;
            }
            if (ch === '"') { inStr = true; continue; }
            if (ch === open) depth += 1;
            else if (ch === close) { depth -= 1; if (depth === 0) return src.slice(i, j + 1); }
        }
        return null;
    }
    function claimableFromText(text) {
        const block = jsonBlockAt(text, 'pointClaim');
        if (!block) return null;
        try {
            const pc = JSON.parse(block);
            if (pc == null) return null;
            const top = Number(pc.points);
            if (Number.isFinite(top) && top >= 0) return Math.round(top);
            if (Array.isArray(pc.entries)) {
                let sum = 0;
                pc.entries.forEach(function (e) { sum += Number(e && e.points) || 0; });
                return sum >= 0 ? sum : null;
            }
        } catch (e) { /* fall through to the flat read */ }
        const m = block.match(/"points"\s*:\s*"?(\d+)"?/);
        return m ? parseInt(m[1], 10) : null;
    }
    function statsFromFlight(html) {
        const out = {};
        const text = (flightText(html) || String(html == null ? '' : html)).replace(/\\"/g, '"');
        if (!text) return out;
        const lastNum = function (re) {
            let m; let v = null;
            while ((m = re.exec(text))) { const n = Number(m[1]); if (Number.isFinite(n)) v = n; }
            return v;
        };
        const avail = lastNum(/"availablePoints"\s*:\s*"?(\d+)"?(?=\s*[,}])/g);
        if (avail != null && avail >= 0) out.points = avail;
        const life = lastNum(/"lifetimeEarn"\s*:\s*"?(\d+)"?(?=\s*[,}])/g);
        if (life != null && life >= 0) out.lifetime = life;
        const today = lastNum(/"todayPoints"\s*:\s*"?(\d+)"?(?=\s*[,}])/g) ?? lastNum(/"pointsEarnedToday"\s*:\s*"?(\d+)"?(?=\s*[,}])/g);
        if (today != null && today >= 0) out.today = today;
        const streak = lastNum(/"dailyStreak"\s*:\s*"?(\d+)"?(?=\s*[,}])/g) ?? lastNum(/"streakCount"\s*:\s*"?(\d+)"?(?=\s*[,}])/g);
        if (streak != null && streak >= 0) out.streak = streak;
        const month = lastNum(/"pointsEarnedThisMonth"\s*:\s*"?(\d+)"?(?=\s*[,}])/g) ?? lastNum(/"monthlyPoints"\s*:\s*"?(\d+)"?(?=\s*[,}])/g);
        if (month != null && month >= 0) out.month = month;
        const year = lastNum(/"pointsEarnedThisYear"\s*:\s*"?(\d+)"?(?=\s*[,}])/g) ?? lastNum(/"yearlyPoints"\s*:\s*"?(\d+)"?(?=\s*[,}])/g);
        if (year != null && year >= 0) out.year = year;
        const claim = claimableFromText(text);
        if (claim != null && claim >= 0) out.claimable = claim;
        // counters block: search progress and daily set come as JSON arrays
        const countersBlock = jsonBlockAt(text, 'counters');
        if (countersBlock) {
            try {
                const c = JSON.parse(countersBlock);
                const sumPc = function (list) {
                    if (!Array.isArray(list) || !list.length) return null;
                    let a = 0; let b = 0;
                    list.forEach(function (x) { a += Number(x.pointProgress) || 0; b += Number(x.pointProgressMax || x.pointMax) || 0; });
                    return b > 0 ? { done: a, max: b } : null;
                };
                const pc = sumPc(c.pcSearch);
                const mob = sumPc(c.mobileSearch);
                if (pc) { out.desktop = pc.done; out.desktopMax = pc.max; }
                if (mob) { out.mobile = mob.done; out.mobileMax = mob.max; }
                const ds = Array.isArray(c.dailySet) ? c.dailySet : null;
                if (ds && ds.length) {
                    let done = 0;
                    ds.forEach(function (x) {
                        if (x && (x.completed === true || x.isCompleted === true || (x.pointProgress != null && Number(x.pointProgress) > 0 && Number(x.pointProgress) >= Number(x.pointProgressMax || x.pointMax || 1)))) done += 1;
                    });
                    out.dailySetDone = done;
                    out.dailySetMax = ds.length;
                }
            } catch (e) { /* counters not parseable */ }
        }
        // pending activities: activity cards that are not completed
        const acts = [];
        try {
            const actRe = /"(?:title|name|activityTitle)"\s*:\s*"([^"]{3,60})"[^{}]{0,400}?"(?:completed|isCompleted)"\s*:\s*false/g;
            let am;
            while ((am = actRe.exec(text)) && acts.length < 5) {
                let title = am[1].trim();
                try { title = JSON.parse('"' + title + '"'); } catch (e) { /* raw */ }
                if (title && acts.indexOf(title) < 0 && /activity|quiz|explore|search|level|points|earn|play/i.test(title)) acts.push(title);
            }
        } catch (e) { /* ignore */ }
        if (acts.length) out.activities = acts;
        // 2.51.0: the 2026-11 RSC payload counters (points) when the old
        // "counters" block is not there.
        try {
            const pc = parsePointsCounters(html);
            if (out.desktop == null && pc.desktop != null && pc.desktopMax != null) { out.desktop = pc.desktop; out.desktopMax = pc.desktopMax; }
            if (out.mobile == null && pc.mobile != null && pc.mobileMax != null) { out.mobile = pc.mobile; out.mobileMax = pc.mobileMax; }
            if (out.points == null && pc.points != null) out.points = pc.points;
            if (out.today == null && pc.today != null) out.today = pc.today;
            if (out.searches == null && pc.searches != null) { out.searches = pc.searches; out.searchesMax = pc.searchesMax; }
            if (pc.pointsPerSearch != null) out.pointsPerSearch = pc.pointsPerSearch;
        } catch (e) { /* optional */ }
        // 2.51.0: More activities and punch cards from the RSC offers when the
        // old API list is gone (the 2026-11 /api/getuserinfo answers 401).
        try {
            const offers = parseOffersRsc(html);
            if (offers.length) {
                const bonus = bonusOffersFromRsc(offers);
                let bmax = 0; let bdone = 0; let bopen = 0;
                bonus.forEach(function (o) {
                    if (!bonusOfferBase(o) || !(Number(o.points) > 0)) return;
                    bmax += 1;
                    if (o.complete) bdone += 1; else bopen += 1;
                });
                if (bmax > 0) { out.bonusOffers = bonus; out.bonusMax = bmax; out.bonusDone = bdone; out.bonusOpen = bopen; }
                // 2.52.0: quest links and ids join the punch card list; the
                // Explore cards and the Visual Search activation offer get
                // their own lists.
                const punch = mergePunchCards(punchCardsFromOffers(offers), questsFromHtml(html));
                let pmax = 0; let pdone = 0; let popen = 0;
                punch.forEach(function (c) {
                    if (!c || !(Number(c.points) > 0) || c.locked) return;
                    pmax += 1;
                    if (c.complete) pdone += 1; else popen += 1;
                });
                if (pmax > 0) { out.punchCards = punch; out.punchMax = pmax; out.punchDone = pdone; out.punchOpen = popen; }
                const explore = exploreOffersFromRsc(offers);
                if (explore.length) out.exploreOffers = explore;
                const activation = visualActivationFromOffers(offers);
                if (activation) out.visualActivation = activation;
            }
        } catch (e) { /* optional */ }
        // 2.52.0: streaks from the RSC payload (search, daily set, visual...).
        try {
            const streaks = parseStreaksRsc(html);
            if (streaks.length) out.streaks = streaks;
        } catch (e) { /* optional */ }
        // 2.55.0: the 2026 tier (Member, Silver, Gold) from the payload.
        try {
            const tier = parseLevelInfo(html);
            if (tier) { out.tier = tier.name; out.tierLevel = tier.level; }
        } catch (e) { /* optional */ }
        return out;
    }
    function catalogFromFlight(html) {
        const raw = flightText(html);
        const scan = function (text) {
            const at = text.indexOf('"catalogItems"');
            if (at < 0) return null;
            const start = text.indexOf('[', at);
            if (start < 0) return null;
            let depth = 0; let end = -1; let inStr = false; let esc = false;
            for (let i = start; i < text.length && i < start + 400000; i += 1) {
                const ch = text[i];
                if (inStr) {
                    if (esc) esc = false;
                    else if (ch === '\\') esc = true;
                    else if (ch === '"') inStr = false;
                    continue;
                }
                if (ch === '"') { inStr = true; continue; }
                if (ch === '[') depth += 1;
                else if (ch === ']') { depth -= 1; if (depth === 0) { end = i + 1; break; } }
            }
            if (end < 0) return null;
            try { return JSON.parse(text.slice(start, end)); } catch (e) { return null; }
        };
        let arr = scan(raw);
        if (!arr) arr = scan(raw.replace(/\\"/g, '"'));
        if (!arr) return [];
        return catalogItemsFrom({ catalog: { catalogItems: arr } });
    }
    // Fetch the dashboard HTML once a minute at most and read the flight
    // payload: the same numbers the page renders, without depending on the
    // old REST endpoint or on a label being on screen.
    function fetchFlightStats() {
        if (typeof suspendedNow === 'function' && suspendedNow()) return;
        const now = Date.now();
        if (flightBusy || now - flightTriedAt < 60000) return;
        flightBusy = true;
        flightTriedAt = now;
        const done = function (ok, html) {
            flightBusy = false;
            if (!ok || !html) return;
            try { if (typeof noteSuspendedText === 'function') noteSuspendedText(html, 'dashboard'); } catch (e) { /* optional */ }
            const out = statsFromFlight(html);
            const items = catalogFromFlight(html);
            if (items.length && (!catalog.length || (catalogAt && Date.now() - catalogAt > CATALOG_TTL_MS))) {
                noteCatalog(items);
                catalog = items;
                catalogAt = Date.now();
                catalog.source = 'flight';
                writeJsonKey(CATALOG_KEY, { at: catalogAt, items: items, source: 'flight' });
                autoPickGoal();
            }
            if (out.points != null || out.lifetime != null || out.claimable != null || out.month != null || out.year != null || out.streak != null || out.today != null || out.desktop != null || out.searches != null || out.bonusOffers != null || out.punchCards != null || out.streaks != null || out.exploreOffers != null || out.visualActivation != null || out.tier != null) {
                mergeStats(out, 'flight');
                recordPointsSnapshot(stats.points, stats.lifetime, stats.today);
                maybeClaim();
                render();
                fetchSiteGoal(false);
            }
        };
        try {
            // 2.86.0: /dashboard directly. The flyout response clears the
            // Rewards session cookie (rn_S), and then / redirects to /about
            // (no data) and /dashboard redirects to the sign-in page. The
            // flight read runs before the flyout fetch (see refreshStats).
            if (typeof GM_xmlhttpRequest === 'function') {
                GM_xmlhttpRequest({
                    method: 'GET', url: rewardsBase() + '/dashboard', timeout: 8000,
                    onload: function (res) { done(res.status >= 200 && res.status < 300, res.responseText); },
                    onerror: function () { done(false, null); },
                    ontimeout: function () { done(false, null); }
                });
            } else if (typeof fetch === 'function') {
                fetch(rewardsBase() + '/dashboard', { credentials: 'include', cache: 'no-store' })
                    .then(function (r) { if (!r.ok) throw new Error('bad'); return r.text(); })
                    .then(function (t) { done(true, t); })
                    .catch(function () { done(false, null); });
            } else { flightBusy = false; }
        } catch (e) { flightBusy = false; }
    }
    function fetchCatalog() {
        if (typeof suspendedNow === 'function' && suspendedNow()) return;
        const now = Date.now();
        // 2.54.0: refresh the catalog when it is older than 6 hours, not only
        // when it is empty. The 5 minute throttle still applies.
        if (now - catalogTriedAt < 5 * 60000) return;
        if (catalog.length && catalogAt && now - catalogAt < CATALOG_TTL_MS) return;
        catalogTriedAt = now;
        const done = function (ok, html) {
            if (!ok || !html) return;
            let items = [];
            try {
                if (typeof DOMParser === 'function') items = catalogItemsFromPage(new DOMParser().parseFromString(html, 'text/html'));
            } catch (e) { items = []; }
            if (!items.length) items = catalogFromFlight(html);
            if (items.length) {
                // 2.80.0: the redeem page cards carry no dollar titles; never
                // replace the rich flyout/API catalog with them.
                if (catalog.source && catalog.source !== 'redeem') return;
                noteCatalog(items);
                catalog = items;
                catalogAt = Date.now();
                catalog.source = 'redeem';
                writeJsonKey(CATALOG_KEY, { at: catalogAt, items: items, source: 'redeem' });
                autoPickGoal();
                render();
            }
        };
        try {
            if (typeof GM_xmlhttpRequest === 'function') {
                GM_xmlhttpRequest({
                    method: 'GET', url: rewardsBase() + '/redeem', timeout: 8000,
                    onload: function (res) { done(res.status >= 200 && res.status < 300, res.responseText); },
                    onerror: function () { done(false, null); },
                    ontimeout: function () { done(false, null); }
                });
            } else if (typeof fetch === 'function') {
                fetch(rewardsBase() + '/redeem', { credentials: 'include', cache: 'no-store' })
                    .then(function (r) { if (!r.ok) throw new Error('bad'); return r.text(); })
                    .then(function (t) { done(true, t); })
                    .catch(function () { done(false, null); });
            }
        } catch (e) { /* ignore */ }
    }
    // 3.4.0: the next gift card: the cheapest gift card in the live catalog,
    // else the cheapest dollar reward, else the default $5 gift card.
    const NEXT_GIFT_PTS = 6500;
    const NEXT_GIFT_TITLE = '$5 gift card';
    // Daily point snapshots: one per local day, kept 60 days. Real observations
    // only, so the daily pace and the period totals come from the account itself.
    function readPtsHistory() {
        const h = readJsonKey(PTS_KEY, {});
        return h && typeof h === 'object' && !Array.isArray(h) ? h : {};
    }
    function recordPointsSnapshot(points, lifetime, today) {
        if (points == null && lifetime == null && today == null) return;
        const h = readPtsHistory();
        const key = todayKey();
        const prev = h[key] || {};
        const row = {
            points: points != null ? Math.round(points) : (prev.points != null ? prev.points : null),
            lifetime: lifetime != null ? Math.round(lifetime) : (prev.lifetime != null ? prev.lifetime : null),
            today: today != null ? Math.round(today) : (prev.today != null ? prev.today : null)
        };
        if (prev.points === row.points && prev.lifetime === row.lifetime && prev.today === row.today) return;
        h[key] = row;
        const keys = Object.keys(h).sort();
        if (keys.length > 60) keys.slice(0, keys.length - 60).forEach(function (k) { delete h[k]; });
        writeJsonKey(PTS_KEY, h);
    }
    // Real daily pace in points/day: today's own figure when the page has one
    // (and it is above zero), else the average of the positive day-over-day
    // gains in the stored snapshots (last 14 days). Null when there is no basis.
    function paceOf(history, todayPoints, today) {
        if (todayPoints != null && Number(todayPoints) > 0) return Math.round(Number(todayPoints));
        const keys = Object.keys(history || {}).sort().slice(-15);
        const dayKey = String(today || '');
        let sum = 0; let n = 0;
        for (let i = 1; i < keys.length; i += 1) {
            if (dayKey && keys[i] > dayKey) break;
            const a = history[keys[i - 1]] || {}; const b = history[keys[i]] || {};
            const pa = a.points != null ? Number(a.points) : null;
            const pb = b.points != null ? Number(b.points) : null;
            if (pa == null || pb == null) continue;
            const gain = pb - pa;
            if (gain > 0) { sum += gain; n += 1; }
        }
        return n > 0 ? Math.round(sum / n) : null;
    }
    // Month and year earned on the days this script recorded (real snapshots,
    // partial by nature: they start the first day the script ran). `today` is
    // used when the dashboard gave it, else the lifetime (or balance) gain.
    function periodTotals(history, today) {
        const keys = Object.keys(history || {}).sort();
        const dayKey = String(today || keys[keys.length - 1] || '');
        const ym = dayKey.slice(0, 7); const yr = dayKey.slice(0, 4);
        let month = 0; let year = 0; let mSeen = 0; let ySeen = 0;
        for (let i = 0; i < keys.length; i += 1) {
            const k = keys[i]; const row = history[k] || {};
            let earned = row.today != null ? Number(row.today) : null;
            if (!(earned > 0) && i > 0) {
                const prev = history[keys[i - 1]] || {};
                if (row.lifetime != null && prev.lifetime != null) earned = Math.max(0, Number(row.lifetime) - Number(prev.lifetime));
                else if (row.points != null && prev.points != null) earned = Math.max(0, Number(row.points) - Number(prev.points));
            }
            earned = earned != null && earned > 0 ? earned : 0;
            if (k.slice(0, 4) === yr) { year += earned; ySeen += 1; }
            if (k.slice(0, 7) === ym) { month += earned; mSeen += 1; }
        }
        return { month: mSeen ? month : null, year: ySeen ? year : null, since: keys.length ? keys[0] : '' };
    }
    // 2.80.0: the points earned on one recorded day: the day's own figure when
    // it is above zero, else the lifetime (or balance) gain over the previous
    // recorded day. Same rule as periodTotals and weekPts, so the week strip
    // chip and the week total always agree.
    function dayEarned(history, key) {
        const h = history && typeof history === 'object' ? history : {};
        const keys = Object.keys(h).sort();
        const i = keys.indexOf(String(key));
        if (i < 0) return 0;
        const row = h[keys[i]] || {};
        let earned = row.today != null ? Number(row.today) : null;
        if (!(earned > 0) && i > 0) {
            const prev = h[keys[i - 1]] || {};
            if (row.lifetime != null && prev.lifetime != null) earned = Math.max(0, Number(row.lifetime) - Number(prev.lifetime));
            else if (row.points != null && prev.points != null) earned = Math.max(0, Number(row.points) - Number(prev.points));
        }
        return earned != null && earned > 0 ? earned : 0;
    }
    // 2.78.0: points earned on the last seven local days (today and the six
    // before), from the recorded snapshots. Same earned rule as periodTotals:
    // the day's own figure when it is above zero, else the lifetime (or
    // balance) gain over the previous recorded day. Null when no day in the
    // window was recorded, so a fresh install shows no pill.
    function weekPts(history, today) {
        const h = history && typeof history === 'object' ? history : {};
        const keys = Object.keys(h).sort();
        if (!keys.length) return null;
        const dayKey = String(today || keys[keys.length - 1] || '');
        const base = new Date(dayKey + 'T12:00:00');
        if (isNaN(base.getTime())) return null;
        const from = new Date(base.getTime());
        from.setDate(from.getDate() - 6);
        const fromKey = from.getFullYear() + '-' + String(from.getMonth() + 1).padStart(2, '0') + '-' + String(from.getDate()).padStart(2, '0');
        let pts = 0; let seen = 0;
        for (let i = 0; i < keys.length; i += 1) {
            const k = keys[i];
            if (k < fromKey || k > dayKey) continue;
            pts += dayEarned(h, k);
            seen += 1;
        }
        return seen ? pts : null;
    }
    // 2.90.0: the last n local days of the points history, oldest first. Each
    // row has the day key, the short label (12/23), the points earned that day
    // (same rule as dayEarned) and whether the day was recorded at all.
    function historyDays(history, today, n) {
        const h = history && typeof history === 'object' ? history : {};
        const count = Math.max(1, Math.min(60, Number(n) || 14));
        const dayKey = String(today || todayKey());
        const base = new Date(dayKey + 'T12:00:00');
        if (isNaN(base.getTime())) return [];
        const out = [];
        for (let back = count - 1; back >= 0; back -= 1) {
            const d = new Date(base.getTime());
            d.setDate(d.getDate() - back);
            const key = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
            const row = h[key];
            out.push({ key: key, label: String(d.getMonth() + 1).padStart(2, '0') + '/' + String(d.getDate()).padStart(2, '0'), earned: row ? dayEarned(h, key) : 0, recorded: !!row, today: back === 0 });
        }
        return out;
    }
    // 2.90.0: the last n rolling weeks (7 days each, ending today), newest
    // first. A week with no recorded day has days: 0 and pts: 0.
    function historyWeeks(history, today, n) {
        const h = history && typeof history === 'object' ? history : {};
        const count = Math.max(1, Math.min(8, Number(n) || 4));
        const dayKey = String(today || todayKey());
        const base = new Date(dayKey + 'T12:00:00');
        if (isNaN(base.getTime())) return [];
        const labels = ['This week', 'Last week', '2 weeks ago', '3 weeks ago', '4 weeks ago', '5 weeks ago', '6 weeks ago', '7 weeks ago'];
        const out = [];
        for (let w = 0; w < count; w += 1) {
            let pts = 0;
            let days = 0;
            for (let k = 0; k < 7; k += 1) {
                const d = new Date(base.getTime());
                d.setDate(d.getDate() - (w * 7 + k));
                const key = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
                if (!h[key]) continue;
                days += 1;
                pts += dayEarned(h, key);
            }
            out.push({ label: labels[w] || (w + ' weeks ago'), pts: pts, days: days });
        }
        return out;
    }
    // 2.90.0: one summary for the last n days: total, average per recorded day
    // and the best day. Null when no day in the window was recorded.
    function historySummary(history, today, n) {
        const days = historyDays(history, today, n || 14);
        let total = 0;
        let seen = 0;
        let best = null;
        days.forEach(function (d) {
            if (!d.recorded) return;
            seen += 1;
            total += d.earned;
            if (d.earned > 0 && (!best || d.earned > best.earned)) best = { key: d.key, label: d.label, earned: d.earned };
        });
        if (!seen) return null;
        return { total: total, days: seen, avg: Math.round(total / seen), best: best };
    }
    // 2.93.0: the Simple weekly summary: points of the week, best day and the
    // streak in one small card. Null when there is no week data and no streak.
    function weekSummary(history, today, streak) {
        const pts = weekPts(history, today);
        const sum = historySummary(history, today, 7);
        const days = streak && Number(streak.days) > 0 ? Math.floor(Number(streak.days)) : null;
        if (pts == null && days == null) return null;
        return {
            pts: pts,
            best: sum && sum.best ? { key: sum.best.key, label: sum.best.label, earned: sum.best.earned } : null,
            streakDays: days,
            atRisk: !!(streak && streak.atRisk)
        };
    }
    // 3.7.0: the goal tracker shared by the weekly and the monthly report:
    // percent, days left and the line under the bar. With a live dollar rate
    // the line adds what is still missing in dollars (≈ $4.71).
    function goalTracker(goal, day) {
        if (!goal || !goal.title || !(Number(goal.need) > 0)) return null;
        const m = goalMath(goal.have, goal.need, goal.pace, goal.coupon);
        if (!m) return null;
        const fc = goalForecast(m, day);
        const money = !m.reached && !m.reachedWithCoupon && goal.rate ? worthText(m.missing, goal.rate) : '';
        let line;
        if (m.reached) line = 'goal reached · ' + fmtPts(m.have) + ' pts';
        else if (m.reachedWithCoupon) line = 'ready with your ' + fmtPts(m.coupon) + ' pts coupon';
        else if (m.days == null) line = fmtPts(m.missing) + ' pts to go' + (money ? ' ' + money : '') + ' · needs a daily pace';
        else line = fmtPts(m.missing) + ' pts to go' + (money ? ' ' + money : '') + ' · ~' + m.days + (m.days === 1 ? ' day' : ' days') + (m.pace ? ' at ' + fmtPts(m.pace) + '/day' : '');
        return {
            title: String(goal.title),
            have: m.have, need: m.need, missing: m.missing, percent: m.percent, days: m.days, pace: m.pace,
            reached: m.reached, reachedWithCoupon: !!m.reachedWithCoupon, coupon: m.coupon || 0,
            date: fc ? fc.label : '', dateKey: fc ? fc.key : '',
            moneyText: money,
            pctText: m.reached ? 'ready' : Math.round(m.percent) + '%',
            line: line
        };
    }
    // 3.9.0: celebrate a reached goal once. Returns true the first time the
    // goal is reached, then false until the goal changes or the points drop
    // below it again (after a redeem).
    function goalCelebrate(st, goal, reached) {
        const s = st || {};
        const key = goal ? String(goal.id || goal.title || '') : '';
        const hit = !!(reached && reached.reached && key);
        if (!hit) { if (s.goalCelebrated) s.goalCelebrated = ''; return false; }
        if (s.goalCelebrated === key) return false;
        s.goalCelebrated = key;
        return true;
    }
    // 3.5.0: the weekly report: this week vs last week, the best day, the
    // streak and the goal tracker (percent and days left). `goal` is
    // { title, have, need, pace, coupon, rate } or null. Null when there is no
    // recorded day in the two weeks and no streak.
    function weekRecap(history, today, streak, goal) {
        const h = history && typeof history === 'object' ? history : {};
        const day = String(today || todayKey());
        const base = new Date(day + 'T12:00:00');
        if (isNaN(base.getTime())) return null;
        const weeks = historyWeeks(h, day, 2);
        const cur = weeks[0] || { pts: 0, days: 0 };
        const prev = weeks[1] || { pts: 0, days: 0 };
        const sum = historySummary(h, day, 7);
        const days7 = historyDays(h, day, 7);
        const streakDays = streak && Number(streak.days) > 0 ? Math.floor(Number(streak.days)) : null;
        if (!cur.days && !prev.days && streakDays == null) return null;
        const delta = cur.pts - prev.pts;
        let deltaKind = 'same';
        let deltaText = 'same as last week';
        if (!prev.days) { deltaKind = 'first'; deltaText = 'first week'; }
        else if (delta > 0) { deltaKind = 'up'; deltaText = '+' + fmtPts(delta) + ' pts vs last week'; }
        else if (delta < 0) { deltaKind = 'down'; deltaText = fmtPts(delta) + ' pts vs last week'; }
        const deltaPct = prev.pts > 0 ? Math.round(delta / prev.pts * 100) : null;
        const avg = cur.days ? Math.round(cur.pts / cur.days) : null;
        const best = sum && sum.best ? { key: sum.best.key, label: sum.best.label, earned: sum.best.earned } : null;
        const tracker = goalTracker(goal, day);
        const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
        const first = new Date(base.getTime());
        first.setDate(first.getDate() - 6);
        const range = months[first.getMonth()] + ' ' + first.getDate() + ' – ' + months[base.getMonth()] + ' ' + base.getDate();
        const bits = ['this week +' + fmtPts(cur.pts) + ' pts'];
        if (avg != null) bits.push('avg ' + fmtPts(avg) + '/day');
        if (prev.days) bits.push('last week +' + fmtPts(prev.pts) + ' pts');
        bits.push(deltaText);
        if (best) bits.push('best day ' + fmtPts(best.earned) + ' pts on ' + best.label);
        if (streakDays != null) bits.push('streak ' + streakDays + (streakDays === 1 ? ' day' : ' days'));
        return {
            range: range,
            thisWeek: cur.pts, lastWeek: prev.pts, days: cur.days, prevDays: prev.days,
            delta: delta, deltaKind: deltaKind, deltaText: deltaText, deltaPct: deltaPct,
            avg: avg, best: best, streakDays: streakDays, atRisk: !!(streak && streak.atRisk),
            days7: days7, goal: tracker, text: bits.join(' · ')
        };
    }
    // 3.7.0: the monthly report: this calendar month vs last month, the best
    // day, the streak and the goal tracker. Same shape as weekRecap, with
    // monthDays (every day of this month up to today) for the report text.
    // Null when there is no recorded day in the two months and no streak.
    function monthRecap(history, today, streak, goal) {
        const h = history && typeof history === 'object' ? history : {};
        const day = String(today || todayKey());
        const base = new Date(day + 'T12:00:00');
        if (isNaN(base.getTime())) return null;
        const y = base.getFullYear();
        const m = base.getMonth();
        const keyOf = function (d) { return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
        const labelOf = function (d) { return String(d.getMonth() + 1).padStart(2, '0') + '/' + String(d.getDate()).padStart(2, '0'); };
        const prevFirst = keyOf(new Date(y, m - 1, 1, 12));
        const prevLast = keyOf(new Date(y, m, 0, 12));
        let curPts = 0;
        let curDays = 0;
        let prevPts = 0;
        let prevDays = 0;
        let best = null;
        const monthDays = [];
        for (let d = 1; d <= base.getDate(); d += 1) {
            const dt = new Date(y, m, d, 12);
            const k = keyOf(dt);
            const row = h[k];
            const earned = row ? dayEarned(h, k) : 0;
            monthDays.push({ key: k, label: labelOf(dt), earned: earned, recorded: !!row, today: k === day });
            if (!row) continue;
            curDays += 1;
            curPts += earned;
            if (earned > 0 && (!best || earned > best.earned)) best = { key: k, label: labelOf(dt), earned: earned };
        }
        Object.keys(h).forEach(function (k) {
            if (k < prevFirst || k > prevLast) return;
            prevDays += 1;
            prevPts += dayEarned(h, k);
        });
        const streakDays = streak && Number(streak.days) > 0 ? Math.floor(Number(streak.days)) : null;
        if (!curDays && !prevDays && streakDays == null) return null;
        const delta = curPts - prevPts;
        let deltaKind = 'same';
        let deltaText = 'same as last month';
        if (!prevDays) { deltaKind = 'first'; deltaText = 'first month'; }
        else if (delta > 0) { deltaKind = 'up'; deltaText = '+' + fmtPts(delta) + ' pts vs last month'; }
        else if (delta < 0) { deltaKind = 'down'; deltaText = fmtPts(delta) + ' pts vs last month'; }
        const deltaPct = prevPts > 0 ? Math.round(delta / prevPts * 100) : null;
        const avg = curDays ? Math.round(curPts / curDays) : null;
        const tracker = goalTracker(goal, day);
        const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
        const range = months[m] + ' 1 – ' + months[m] + ' ' + base.getDate();
        const bits = ['this month +' + fmtPts(curPts) + ' pts'];
        if (avg != null) bits.push('avg ' + fmtPts(avg) + '/day');
        if (prevDays) bits.push('last month +' + fmtPts(prevPts) + ' pts');
        bits.push(deltaText);
        if (best) bits.push('best day ' + fmtPts(best.earned) + ' pts on ' + best.label);
        if (streakDays != null) bits.push('streak ' + streakDays + (streakDays === 1 ? ' day' : ' days'));
        return {
            range: range,
            thisMonth: curPts, lastMonth: prevPts, days: curDays, prevDays: prevDays,
            delta: delta, deltaKind: deltaKind, deltaText: deltaText, deltaPct: deltaPct,
            avg: avg, best: best, streakDays: streakDays, atRisk: !!(streak && streak.atRisk),
            monthDays: monthDays, goal: tracker, text: bits.join(' · ')
        };
    }
    // 3.8.0: the yearly report: this calendar year vs last year, the best
    // month, the best day, the streak and the goal tracker. Same shape as
    // monthRecap, with yearMonths (12 rows) for the report text.
    // Null when there is no recorded day in the two years and no streak.
    function yearRecap(history, today, streak, goal) {
        const h = history && typeof history === 'object' ? history : {};
        const day = String(today || todayKey());
        const base = new Date(day + 'T12:00:00');
        if (isNaN(base.getTime())) return null;
        const y = base.getFullYear();
        const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
        const labelOf = function (d) { return String(d.getMonth() + 1).padStart(2, '0') + '/' + String(d.getDate()).padStart(2, '0'); };
        const curFirst = y + '-01-01';
        const curLast = y + '-12-31';
        const prevFirst = (y - 1) + '-01-01';
        const prevLast = (y - 1) + '-12-31';
        let curPts = 0;
        let curDays = 0;
        let prevPts = 0;
        let prevDays = 0;
        let best = null;
        let bestMonth = null;
        const yearMonths = months.map(function (label, i) {
            return { key: y + '-' + String(i + 1).padStart(2, '0'), label: label, earned: 0, recorded: false, current: i === base.getMonth() };
        });
        Object.keys(h).sort().forEach(function (k) {
            if (k < curFirst || k > curLast || k > day) return;
            const earned = dayEarned(h, k);
            curDays += 1;
            curPts += earned;
            const mi = Number(k.slice(5, 7)) - 1;
            const row = yearMonths[mi];
            if (row) { row.recorded = true; row.earned += earned; }
            if (earned > 0) {
                const dt = new Date(k + 'T12:00:00');
                if (!isNaN(dt.getTime()) && (!best || earned > best.earned)) best = { key: k, label: labelOf(dt), earned: earned };
            }
        });
        yearMonths.forEach(function (row) {
            if (row.earned > 0 && (!bestMonth || row.earned > bestMonth.earned)) bestMonth = { key: row.key, label: row.label, earned: row.earned };
        });
        Object.keys(h).forEach(function (k) {
            if (k < prevFirst || k > prevLast) return;
            prevDays += 1;
            prevPts += dayEarned(h, k);
        });
        const streakDays = streak && Number(streak.days) > 0 ? Math.floor(Number(streak.days)) : null;
        if (!curDays && !prevDays && streakDays == null) return null;
        const delta = curPts - prevPts;
        let deltaKind = 'same';
        let deltaText = 'same as last year';
        if (!prevDays) { deltaKind = 'first'; deltaText = 'first year'; }
        else if (delta > 0) { deltaKind = 'up'; deltaText = '+' + fmtPts(delta) + ' pts vs last year'; }
        else if (delta < 0) { deltaKind = 'down'; deltaText = fmtPts(delta) + ' pts vs last year'; }
        const deltaPct = prevPts > 0 ? Math.round(delta / prevPts * 100) : null;
        const avg = curDays ? Math.round(curPts / curDays) : null;
        const tracker = goalTracker(goal, day);
        const range = String(y);
        const bits = ['this year +' + fmtPts(curPts) + ' pts'];
        if (avg != null) bits.push('avg ' + fmtPts(avg) + '/day');
        if (prevDays) bits.push('last year +' + fmtPts(prevPts) + ' pts');
        bits.push(deltaText);
        if (bestMonth) bits.push('best month ' + bestMonth.label + ' ' + fmtPts(bestMonth.earned) + ' pts');
        if (streakDays != null) bits.push('streak ' + streakDays + (streakDays === 1 ? ' day' : ' days'));
        return {
            range: range,
            thisYear: curPts, lastYear: prevPts, days: curDays, prevDays: prevDays,
            delta: delta, deltaKind: deltaKind, deltaText: deltaText, deltaPct: deltaPct,
            avg: avg, best: best, bestMonth: bestMonth, streakDays: streakDays, atRisk: !!(streak && streak.atRisk),
            yearMonths: yearMonths, goal: tracker, text: bits.join(' · ')
        };
    }
    // 3.0.2: the streak calendar for the current month: a grid of weeks
    // (Sunday first). A day is a streak day when it is inside the live streak
    // count (ending today when today is done, else yesterday), a points day
    // when the recorded points are above zero, today, or a future day. Null
    // when the date is bad.
    // 3.0.3: monthOffset shows an earlier month (0 = this month, -1 = last
    // month, down to -6). canPrev and canNext say which arrows make sense.
    function streakCalendar(history, today, streakDays, doneToday, monthOffset) {
        const h = history && typeof history === 'object' ? history : {};
        const dayKey = String(today || todayKey());
        const base = new Date(dayKey + 'T12:00:00');
        if (isNaN(base.getTime())) return null;
        const off = Math.max(-6, Math.min(0, Math.floor(Number(monthOffset) || 0)));
        const first = new Date(base.getFullYear(), base.getMonth() + off, 1, 12);
        const y = first.getFullYear();
        const m = first.getMonth();
        const dim = new Date(y, m + 1, 0).getDate();
        const firstDow = new Date(y, m, 1).getDay();
        const keyOf = function (d) { return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
        const streak = Math.max(0, Math.floor(Number(streakDays) || 0));
        const end = new Date(base.getTime());
        if (!doneToday) end.setDate(end.getDate() - 1);
        const start = new Date(end.getTime());
        start.setDate(start.getDate() - Math.max(0, streak - 1));
        const startKey = keyOf(start);
        const endKey = keyOf(end);
        const monthNames = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
        const monthShort = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
        const cells = [];
        let doneCount = 0;
        for (let day = 1; day <= dim; day += 1) {
            const d = new Date(y, m, day, 12);
            const key = keyOf(d);
            const isToday = key === dayKey;
            const future = key > dayKey;
            const inStreak = !future && streak > 0 && key >= startKey && key <= endKey;
            const earned = future ? 0 : dayEarned(h, key);
            const recorded = !future && !!h[key];
            const cls = future ? 'future' : (inStreak ? 'on' : (earned > 0 ? 'hit' : (recorded ? 'rec' : 'off')));
            if (inStreak || earned > 0) doneCount += 1;
            const label = monthShort[m] + ' ' + day;
            let tip = label + ': ';
            if (future) tip += 'later this month';
            else if (inStreak) tip += 'streak day' + (earned > 0 ? ' · +' + fmtPts(earned) + ' pts' : '');
            else if (earned > 0) tip += '+' + fmtPts(earned) + ' pts';
            else if (recorded) tip += 'no points';
            else tip += 'no data';
            if (isToday) tip = label + ': today' + (inStreak ? ' · streak day' : (earned > 0 ? ' · +' + fmtPts(earned) + ' pts' : ' · not done yet'));
            cells.push({ key: key, day: day, cls: cls, today: isToday, future: future, streak: inStreak, earned: earned, title: tip });
        }
        const weeks = [];
        let row = [];
        for (let i = 0; i < firstDow; i += 1) row.push(null);
        cells.forEach(function (c) {
            row.push(c);
            if (row.length === 7) { weeks.push(row); row = []; }
        });
        if (row.length) { while (row.length < 7) row.push(null); weeks.push(row); }
        const firstKey = keyOf(new Date(y, m, 1, 12));
        let hasData = false;
        let earlier = streak > 0 && startKey < firstKey;
        Object.keys(h).forEach(function (k) {
            if (k > dayKey || dayEarned(h, k) <= 0) return;
            hasData = true;
            if (k < firstKey) earlier = true;
        });
        return { year: y, month: m + 1, title: monthNames[m] + ' ' + y, weeks: weeks, cells: cells, doneCount: doneCount, streakDays: streak, todayDone: !!doneToday, offset: off, canPrev: off > -6 && earlier, canNext: off < 0, hasData: hasData };
    }
    // 3.9.0: the year in points: 53 weeks of small cells (Sunday first) ending
    // today, colored by the points earned that day. Null when no day earned
    // points.
    function yearHeatmap(history, today) {
        const h = history && typeof history === 'object' ? history : {};
        const dayKey = String(today || todayKey());
        const base = new Date(dayKey + 'T12:00:00');
        if (isNaN(base.getTime())) return null;
        const keyOf = function (d) { return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
        const monthShort = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
        const end = new Date(base.getFullYear(), base.getMonth(), base.getDate(), 12);
        const start = new Date(end.getTime());
        start.setDate(start.getDate() - start.getDay() - 52 * 7);
        const cells = [];
        let total = 0;
        let days = 0;
        let best = null;
        let max = 0;
        const d = new Date(start.getTime());
        while (d <= end) {
            const key = keyOf(d);
            const earned = dayEarned(h, key);
            const recorded = !!h[key];
            if (earned > 0) {
                total += earned;
                days += 1;
                if (!best || earned > best.earned) best = { key: key, label: monthShort[d.getMonth()] + ' ' + d.getDate(), earned: earned };
                if (earned > max) max = earned;
            }
            cells.push({ key: key, earned: earned, recorded: recorded, today: key === dayKey, month: d.getMonth(), day: d.getDate() });
            d.setDate(d.getDate() + 1);
        }
        if (!days) return null;
        cells.forEach(function (c) {
            c.level = c.earned > 0 ? Math.max(1, Math.min(4, Math.ceil(c.earned / max * 4))) : 0;
            const label = monthShort[c.month] + ' ' + c.day;
            if (c.today) c.title = label + ': today' + (c.earned > 0 ? ' · +' + fmtPts(c.earned) + ' pts' : ' · not done yet');
            else if (c.earned > 0) c.title = label + ': +' + fmtPts(c.earned) + ' pts';
            else c.title = label + ': ' + (c.recorded ? 'no points' : 'no data');
        });
        const weeks = [];
        for (let i = 0; i < cells.length; i += 7) weeks.push(cells.slice(i, i + 7));
        const months = [];
        let lastMonth = -1;
        cells.forEach(function (c, i) {
            if (c.day <= 7 && c.month !== lastMonth) { lastMonth = c.month; months.push({ label: monthShort[c.month], col: Math.floor(i / 7) }); }
        });
        return { weeks: weeks, cells: cells, months: months, total: total, days: days, best: best, max: max, start: keyOf(start), end: dayKey };
    }
    // 3.0.2: the Simple streak line: the live streak, the state of today and
    // how many days of this month are done. Null when there is nothing to show.
    function streakLineInfo(history, today, streakDays, doneToday, atRisk) {
        const cal = streakCalendar(history, today, streakDays, doneToday);
        if (!cal) return null;
        const days = cal.streakDays;
        if (!(days > 0) && !(cal.doneCount > 0)) return null;
        const monthBit = cal.doneCount + (cal.doneCount === 1 ? ' day' : ' days') + ' done this month';
        if (!(days > 0)) return { main: monthBit, rest: '', tone: 'idle', text: monthBit, days: 0, doneCount: cal.doneCount, month: cal.title };
        const state = doneToday ? 'kept today' : (atRisk ? 'at risk' : 'not done yet');
        const main = 'streak ' + days + (days === 1 ? ' day' : ' days');
        const rest = state + ' · ' + monthBit;
        return { main: main, rest: rest, tone: doneToday ? 'ok' : (atRisk ? 'warn' : 'idle'), text: main + ' · ' + rest, days: days, doneCount: cal.doneCount, month: cal.title };
    }
    // 2.93.0: the points history as a CSV file: one row per recorded day,
    // oldest first. Columns: date, earned, points, lifetime, today.
    function historyCsv(history) {
        const h = history && typeof history === 'object' ? history : {};
        const keys = Object.keys(h).sort();
        const lines = ['date,earned,points,lifetime,today'];
        const num = function (v) { return v != null && Number.isFinite(Number(v)) ? String(Math.round(Number(v))) : ''; };
        keys.forEach(function (k) {
            const row = h[k] || {};
            lines.push([k, String(dayEarned(h, k)), num(row.points), num(row.lifetime), num(row.today)].join(','));
        });
        return lines.join('\r\n') + '\r\n';
    }
    function historyCsvName(today) {
        return 'rewards-history-' + String(today || todayKey()) + '.csv';
    }
    // 2.94.0: the 14-day points sparkline: one point per day (points earned),
    // placed in a 100 x 100 box (percent positions) so the SVG line and the
    // HTML dots fit any width. The line is a smooth curve; the area fills
    // under it down to the base line. Null when no day was recorded.
    function historySpark(history, today, n) {
        const days = historyDays(history, today, n || 14);
        const seen = days.filter(function (d) { return d.recorded; });
        if (!seen.length) return null;
        const max = days.reduce(function (m, d) { return Math.max(m, d.earned); }, 0) || 1;
        const top = 8; const bottom = 4; const span = 100 - top - bottom;
        const step = days.length > 1 ? (100 - 8) / (days.length - 1) : 0;
        const pts = days.map(function (d, i) {
            const x = Math.round((4 + i * step) * 10) / 10;
            const y = Math.round((100 - bottom - (d.earned / max) * span) * 10) / 10;
            return { key: d.key, label: d.label, earned: d.earned, recorded: d.recorded, today: d.today, x: x, y: y };
        });
        let d = 'M' + pts[0].x + ' ' + pts[0].y;
        for (let i = 1; i < pts.length; i += 1) {
            const a = pts[i - 1]; const b = pts[i];
            const cx = Math.round(((a.x + b.x) / 2) * 10) / 10;
            d += ' C' + cx + ' ' + a.y + ' ' + cx + ' ' + b.y + ' ' + b.x + ' ' + b.y;
        }
        const base = 100 - bottom;
        const area = d + ' L' + pts[pts.length - 1].x + ' ' + base + ' L' + pts[0].x + ' ' + base + ' Z';
        let best = null;
        pts.forEach(function (p) { if (p.earned > 0 && (!best || p.earned > best.earned)) best = p; });
        return { max: max, points: pts, d: d, area: area, base: base, best: best };
    }
    // 2.90.0: the dollar amount of one reward title ("$10 Amazon.com Gift Card"
    // -> 10, "$1.25 XBOX Gift Card" -> 1.25). Null when the title has no dollar
    // amount (sweepstakes, boosts, custom amounts with {0}).
    function rewardDollars(title) {
        const t = String(title == null ? '' : title).replace(/\s+/g, ' ').trim();
        if (!t || /\{0\}/.test(t)) return null;
        const m = t.match(/(\$|£|€)\s*([0-9]+(?:\.[0-9]{1,2})?)/) || t.match(/([0-9]+(?:\.[0-9]{1,2})?)\s*(usd|dollars?|gbp|eur)\b/i);
        if (!m) return null;
        let symbol = '$';
        let dollars = 0;
        if (m.length >= 3 && /^[0-9]/.test(m[1])) {
            dollars = Number(m[1]);
            symbol = /gbp/i.test(m[2]) ? '£' : (/eur/i.test(m[2]) ? '€' : '$');
        } else {
            symbol = m[1];
            dollars = Number(m[2]);
        }
        if (!(dollars > 0)) return null;
        return { dollars: dollars, symbol: symbol };
    }
    // 2.90.0: the rewards with the best value: the fewest points per $1 first.
    // Only rewards with a dollar amount count; one row per brand (the cheapest
    // card of each brand), so the list is not six Xbox cards in a row.
    function bestValueRewards(items, n) {
        const list = Array.isArray(items) ? items : [];
        const byBrand = {};
        for (let i = 0; i < list.length; i += 1) {
            const it = list[i];
            if (!it || !it.title || !(Number(it.points) > 0)) continue;
            const d = rewardDollars(it.title);
            if (!d) continue;
            const perDollar = Number(it.points) / d.dollars;
            if (!(perDollar > 0)) continue;
            const brand = String(it.title).toLowerCase().replace(/\$\s*[0-9]+(?:\.[0-9]{1,2})?/g, ' ').replace(/[^a-z]+/g, ' ').trim() || String(it.title).toLowerCase();
            const row = { id: it.id || brand, title: String(it.title), points: Math.round(Number(it.points)), dollars: d.dollars, symbol: d.symbol, perDollar: Math.round(perDollar) };
            const prev = byBrand[brand];
            if (!prev || row.perDollar < prev.perDollar || (row.perDollar === prev.perDollar && row.points < prev.points)) byBrand[brand] = row;
        }
        const out = Object.keys(byBrand).map(function (k) { return byBrand[k]; });
        out.sort(function (a, b) { return a.perDollar - b.perDollar || a.points - b.points || a.title.localeCompare(b.title); });
        return out.slice(0, n || 3);
    }
    // 2.90.0: one short tip from the live list: the best reward and the next
    // different one, in points per $1.
    function valueTip(rows) {
        const list = Array.isArray(rows) ? rows : [];
        if (!list.length) return '';
        const best = list[0];
        const other = list.find(function (r) { return r.perDollar > best.perDollar; });
        let text = 'Best value: ' + best.title + ' (' + fmtPts(best.perDollar) + ' pts per ' + best.symbol + '1)';
        if (other) text += '. Next: ' + other.title + ' (' + fmtPts(other.perDollar) + ' pts per ' + other.symbol + '1)';
        return text + '.';
    }
    // 2.90.0: the short note under the best value list. Data driven: the best
    // brand and whether the catalog has a Game Pass reward.
    function valueNote(rows, items) {
        const list = Array.isArray(rows) ? rows : [];
        if (!list.length) return '';
        const best = list[0];
        const all = Array.isArray(items) ? items : list;
        let text = /xbox|microsoft/i.test(best.title) ? 'Xbox and Microsoft gift cards give the most value.' : (best.title + ' gives the most value.');
        if (!all.some(function (r) { return r && /game pass/i.test(String(r.title || '')); })) text += ' Game Pass is not a direct reward now: buy a gift card first.';
        return text + ' Sweepstakes have no guaranteed value.';
    }
    // Inline SVG polyline for the last two weeks of recorded balances. Null with
    // fewer than two days, so a fresh install shows no empty box.
    function ptsSeries(history, limit) {
        const h = history && typeof history === 'object' ? history : {};
        const keys = Object.keys(h).filter(function (k) {
            return h[k] && h[k].points != null && Number.isFinite(Number(h[k].points));
        }).sort();
        return keys.slice(-(limit || 14)).map(function (k) { return { key: k, points: Number(h[k].points) }; });
    }
    function ptsChart(history, w, h) {
        const pts = ptsSeries(history, 14);
        const W = w || 180; const H = h || 38;
        if (pts.length < 2) return null;
        let lo = pts[0].points; let hi = pts[0].points;
        pts.forEach(function (p) { if (p.points < lo) lo = p.points; if (p.points > hi) hi = p.points; });
        const span = Math.max(1, hi - lo);
        const list = pts.map(function (p, i) {
            const x = Math.round(((i / (pts.length - 1)) * (W - 4) + 2) * 10) / 10;
            const y = Math.round((H - 5 - ((p.points - lo) / span) * (H - 10)) * 10) / 10;
            return { key: p.key, points: p.points, x: x, y: y };
        });
        return { w: W, h: H, lo: lo, hi: hi, points: list, d: list.map(function (p, i) { return (i ? 'L' : 'M') + p.x + ' ' + p.y; }).join(' ') };
    }
    // Catalog price drop: any reward that costs fewer points than the previous
    // catalog read. Pure so tests feed two item lists.
    function priceDrops(prevItems, nextItems) {
        const prev = {};
        (Array.isArray(prevItems) ? prevItems : []).forEach(function (it) {
            if (it && it.id && Number(it.points) > 0) prev[String(it.id)] = { title: it.title || String(it.id), points: Number(it.points) };
        });
        const out = [];
        (Array.isArray(nextItems) ? nextItems : []).forEach(function (it) {
            if (!it || !it.id || !(Number(it.points) > 0)) return;
            const p = prev[String(it.id)];
            if (p && Number(it.points) < p.points) out.push({ id: String(it.id), title: it.title || p.title, from: p.points, to: Number(it.points), drop: p.points - Number(it.points) });
        });
        return out;
    }
    function priceDropText(d) {
        if (!d) return '';
        return 'price drop · ' + d.title + ' ' + fmtPts(d.from) + ' → ' + fmtPts(d.to) + ' pts';
    }
    // Keep the last seen catalog and its 7-day drop alerts; notify when a reward
    // gets cheaper than the previous read.
    function noteCatalog(items) {
        if (!Array.isArray(items) || !items.length) return;
        const saved = readJsonKey(PRICE_KEY, null) || {};
        const prevItems = Array.isArray(saved.items) && saved.items.length ? saved.items : catalog;
        const drops = priceDrops(prevItems, items);
        const recent = [];
        (Array.isArray(saved.drops) ? saved.drops : []).forEach(function (d) {
            if (d && d.id && Date.now() - (Number(d.at) || 0) < 7 * 24 * 3600 * 1000) recent.push(d);
        });
        drops.forEach(function (d) {
            const hit = recent.find(function (x) { return x.id === d.id && x.to === d.to; });
            if (hit) { hit.at = Date.now(); return; }
            d.at = Date.now();
            recent.push(d);
            notify('Reward price drop', d.title + ' dropped ' + fmtPts(d.from) + ' → ' + fmtPts(d.to) + ' pts');
        });
        recent.sort(function (a, b) { return (Number(b.at) || 0) - (Number(a.at) || 0); });
        if (recent.length) { priceDropNote = priceDropText(recent[0]); priceDropNoteAt = Date.now(); }
        writeJsonKey(PRICE_KEY, { at: Date.now(), items: items.slice(0, 80), drops: recent.slice(0, 10) });
    }
    // Goal arithmetic: have and need in points, pace in points/day. The days
    // estimate is null when there is no real pace yet (the panel says so).
    function goalMath(have, need, pace, coupon) {
        if (have == null || need == null) return null;
        const h = Number(have); const n = Number(need);
        if (!Number.isFinite(h) || !Number.isFinite(n) || !(n > 0)) return null;
        const haveN = Math.max(0, Math.round(h));
        const needN = Math.round(n);
        const missing = Math.max(0, needN - haveN);
        const percent = Math.min(100, Math.round((haveN / needN) * 1000) / 10);
        const p = pace != null && Number(pace) > 0 ? Number(pace) : null;
        const days = missing === 0 ? 0 : (p ? Math.ceil(missing / p) : null);
        // 2.91.0: the 2026 monthly coupon takes points off one reward, so a goal
        // a little out of reach can already be ready with the coupon.
        const c = coupon != null && Number(coupon) > 0 ? Math.round(Number(coupon)) : 0;
        const out = { have: haveN, need: needN, missing: missing, percent: percent, days: days, pace: p, reached: missing === 0 };
        if (c > 0) {
            out.coupon = c;
            out.missingAfterCoupon = Math.max(0, needN - haveN - c);
            out.reachedWithCoupon = missing > 0 && out.missingAfterCoupon === 0;
        }
        return out;
    }
    function fmtPts(n) {
        if (n == null || !Number.isFinite(Number(n))) return '—';
        return String(Math.round(Number(n))).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
    }
    // One line under the goal bar, in plain words: how many points are still
    // missing, the have-of-need progress, percent and the days at the real pace.
    function goalLine(g, title) {
        if (!g) return '';
        const head = title ? title + ' · ' : '';
        if (g.reached) return head + 'goal reached · ' + fmtPts(g.have) + ' pts';
        const left = g.days == null ? 'days need a daily pace' : '~' + g.days + (g.days === 1 ? ' day' : ' days');
        const pace = g.pace ? ' at ' + fmtPts(g.pace) + '/day' : '';
        const step = left + pace;
        const tail = g.percent < 100 ? g.percent + '% · ' + step : step;
        return head + fmtPts(g.missing) + ' pts to go · ' + fmtPts(g.have) + ' of ' + fmtPts(g.need) + ' pts · ' + tail;
    }
    // 2.44.0: split the goal line into a big first part and a small rest. The
    // panel joins them again with the same text, so the full line never changes.
    function splitGoalLine(text) {
        const s = String(text || '');
        const cut = s.indexOf(' · ');
        if (cut < 0) return { main: s, sep: '', sub: '' };
        return { main: s.slice(0, cut), sep: ' · ', sub: s.slice(cut + 3) };
    }
    // 2.95.0: the simple points forecast: at today's pace, the date the goal is
    // reached and the days left. Null when the goal is reached, the coupon
    // already covers it, or there is no daily pace yet.
    function goalForecast(g, today) {
        if (!g || g.reached || g.reachedWithCoupon) return null;
        const days = Number(g.days);
        if (!Number.isFinite(days) || days <= 0 || !(Number(g.pace) > 0)) return null;
        const base = new Date(String(today || todayKey()) + 'T12:00:00');
        if (isNaN(base.getTime())) return null;
        const d = new Date(base.getTime());
        d.setDate(d.getDate() + days);
        const key = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
        const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
        const sameYear = d.getFullYear() === base.getFullYear();
        const label = months[d.getMonth()] + ' ' + d.getDate() + (sameYear ? '' : ', ' + d.getFullYear());
        return {
            key: key,
            label: label,
            days: days,
            need: g.need,
            pace: Number(g.pace),
            text: 'at this pace: ' + fmtPts(g.need) + ' pts on ' + label + ' · ' + days + (days === 1 ? ' day' : ' days') + ' to go'
        };
    }
    // 3.4.0: the next gift card: the cheapest gift card in the live catalog,
    // else the cheapest dollar reward, else the default $5 gift card.
    function nextGiftCard(items) {
        const list = Array.isArray(items) ? items : [];
        let best = null;
        for (let i = 0; i < list.length; i += 1) {
            const it = list[i];
            if (!it || !it.title || !(Number(it.points) > 0)) continue;
            if (!/gift\s*card/i.test(String(it.title))) continue;
            const pts = Number(it.points);
            if (!best || pts < best.points) best = { title: String(it.title), points: pts };
        }
        if (best) return best;
        const rate = catalogDollarRate(list);
        if (rate && rate.points > 0) return { title: rate.title, points: Number(rate.points) };
        return { title: NEXT_GIFT_TITLE, points: NEXT_GIFT_PTS };
    }
    // 3.4.0: the points history and forecast: the last 14 days (simple bars),
    // the average per recorded day and the date the next gift card is reached
    // at that average. Null when no day in the window was recorded.
    function pointsForecast(history, today, points, items) {
        const days = historyDays(history, today, 14);
        const sum = historySummary(history, today, 14);
        if (!sum || !sum.days) return null;
        const gift = nextGiftCard(items);
        const have = points != null && Number.isFinite(Number(points)) ? Math.max(0, Math.round(Number(points))) : null;
        const missing = have == null ? null : Math.max(0, gift.points - have);
        const avg = sum.avg > 0 ? sum.avg : null;
        const needDays = missing == null ? null : (missing === 0 ? 0 : (avg ? Math.ceil(missing / avg) : null));
        let label = '';
        let key = '';
        if (needDays != null) {
            const base = new Date(String(today || todayKey()) + 'T12:00:00');
            if (!isNaN(base.getTime())) {
                const d = new Date(base.getTime());
                d.setDate(d.getDate() + needDays);
                key = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
                const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
                label = months[d.getMonth()] + ' ' + d.getDate() + (d.getFullYear() === base.getFullYear() ? '' : ', ' + d.getFullYear());
            }
        }
        const reached = missing === 0;
        let text;
        if (have == null) text = 'next gift card: ' + gift.title + ' (' + fmtPts(gift.points) + ' pts)';
        else if (reached) text = 'next gift card: ' + gift.title + ' (' + fmtPts(gift.points) + ' pts) — ready now';
        else if (needDays == null) text = 'next gift card: ' + gift.title + ' (' + fmtPts(gift.points) + ' pts) — needs a daily pace';
        else text = 'next gift card: ' + gift.title + ' (' + fmtPts(gift.points) + ' pts) → ' + label + ' · ' + needDays + (needDays === 1 ? ' day' : ' days') + ' at +' + fmtPts(avg) + '/day';
        return { days: days, total: sum.total, avg: sum.avg, best: sum.best, gift: { title: gift.title, points: gift.points, missing: missing, days: needDays, date: key, label: label, reached: reached }, text: text };
    }
    // 3.44.0: the points projection: where the balance lands in 7 and 30 days
    // at the recent pace (the last 14 recorded days). Null when there is no
    // pace or no balance yet.
    function pointsProjection(history, today, points) {
        const have = points != null && Number.isFinite(Number(points)) ? Math.max(0, Math.round(Number(points))) : null;
        const sum = historySummary(history, today, 14);
        const avg = sum && sum.avg > 0 ? sum.avg : 0;
        if (!(avg > 0) || have == null) return { on: false, avg: 0, d7: null, d30: null, add7: 0, add30: 0, line: '' };
        const add7 = Math.round(avg * 7);
        const add30 = Math.round(avg * 30);
        const d7 = have + add7;
        const d30 = have + add30;
        return { on: true, avg: avg, d7: d7, d30: d30, add7: add7, add30: add30, line: 'in 7 days ' + fmtPts(d7) + ' pts (+' + fmtPts(add7) + ') · in 30 days ' + fmtPts(d30) + ' pts (+' + fmtPts(add30) + ')' };
    }
    // 3.44.0: points by source: where the points came from today, this week and
    // this month, from the per-day source log. Pure over the stored rows.
    const SRC_LABELS = { searches: 'Searches', dailySet: 'Daily set', explore: 'Explore', keep: 'Keep earning', bonus: 'More activities', punch: 'Punch cards', claim: 'Claims', read: 'Read to earn', app: 'App check-in', appBonus: 'App bonus', discovery: 'Discovery', protection: 'Streak protection', other: 'Other' };
    function pointsBySource(now) {
        const t = now == null ? Date.now() : Number(now);
        const h = typeof readSrcLog === 'function' ? readSrcLog() : {};
        const d = new Date(t);
        d.setHours(0, 0, 0, 0);
        const d0 = d.getTime();
        // 3.46.0: the week and the month follow the local calendar, like the
        // weekly and monthly reports (a rolling 30 days is not "this month").
        // Future days are left out too, so a clock change cannot add points.
        const w0 = new Date(d.getFullYear(), d.getMonth(), d.getDate() - 6).getTime();
        const m0 = new Date(d.getFullYear(), d.getMonth(), 1).getTime();
        const d1 = new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1).getTime();
        const rows = {};
        let today = 0;
        let week = 0;
        let month = 0;
        Object.keys(h).forEach(function (k) {
            const day = new Date(String(k) + 'T12:00:00').getTime();
            if (isNaN(day) || day < m0 || day >= d1) return;
            const row = h[k] && typeof h[k] === 'object' ? h[k] : {};
            Object.keys(row).forEach(function (kind) {
                const pts = Math.max(0, Math.round(Number(row[kind]) || 0));
                if (!(pts > 0)) return;
                const r = rows[kind] || (rows[kind] = { key: kind, label: SRC_LABELS[kind] || kind, today: 0, week: 0, month: 0 });
                r.month += pts; month += pts;
                if (day >= w0) { r.week += pts; week += pts; }
                if (day >= d0) { r.today += pts; today += pts; }
            });
        });
        const list = Object.keys(rows).map(function (k) { return rows[k]; }).sort(function (a, b) { return (b.month - a.month) || (b.week - a.week) || (a.key < b.key ? -1 : 1); });
        // 3.46.0: each row carries its share of this week, so the bars have a number.
        list.forEach(function (r) { r.share = week > 0 ? Math.round(r.week / week * 100) : 0; });
        const top = list.slice(0, 4);
        const line = top.length ? top.map(function (r) { return r.label.toLowerCase() + ' ' + fmtPts(r.week); }).join(' · ') : '';
        return { on: list.length > 0, today: today, week: week, month: month, list: list, top: top, line: line };
    }
    // 3.47.0: the points by source card as plain text for the copy button.
    function sourcesText(so) {
        if (!so || !so.on) return '';
        const top = Array.isArray(so.top) && so.top.length ? so.top : (Array.isArray(so.list) ? so.list.slice(0, 4) : []);
        if (!top.length) return '';
        const lines = ['Points by source · this week +' + fmtPts(so.week) + ' pts'];
        top.forEach(function (r) {
            const share = r.share != null ? Number(r.share) || 0 : (so.week > 0 ? Math.round((Number(r.week) || 0) / so.week * 100) : 0);
            lines.push(r.label + ' +' + fmtPts(r.week) + ' pts (' + share + '%) · today +' + fmtPts(r.today) + ' · this month +' + fmtPts(r.month));
        });
        lines.push('today +' + fmtPts(so.today) + ' pts · this month +' + fmtPts(so.month) + ' pts');
        return lines.join('\n');
    }
    // 2.51.0: what the points are worth in dollars, from the live catalog. The
    // cheapest dollar-priced reward gives the best rate (for example a $5 gift
    // card at 6,500 pts is 1,300 pts per dollar). Nothing is hardcoded: no
    // dollar reward in the catalog means no worth line.
    function catalogDollarRate(items) {
        const list = Array.isArray(items) ? items : [];
        let best = null;
        for (let i = 0; i < list.length; i += 1) {
            const it = list[i];
            if (!it || !it.title || !(Number(it.points) > 0)) continue;
            const t = String(it.title);
            // 2.57.0: the flyout catalog carries the exact points-per-currency
            // ratio on the variable amount items (Xbox and Microsoft Store
            // gift cards), so the worth line works in every market.
            const ratio = Number(it.ratio);
            if (ratio > 0) {
                const cm = t.match(/([A-Z]{3}|[^\s\d.,{}]{1,3})\s*\d/) || t.match(/\d\s*([A-Z]{3}|[^\s\d.,{}]{1,3})/);
                const sym = cm && cm[1] ? cm[1] : '$';
                if (!best || ratio < best.perDollar) best = { perDollar: ratio, dollars: 0, points: Number(it.points), title: t, symbol: sym };
                continue;
            }
            const m = t.match(/(\$|£|€)\s*([0-9]+(?:\.[0-9]{1,2})?)/) || t.match(/([0-9]+(?:\.[0-9]{1,2})?)\s*(usd|dollars?|gbp|eur)\b/i);
            if (!m) continue;
            let symbol = '$';
            let dollars = 0;
            if (m.length >= 3 && /^[0-9]/.test(m[1])) {
                dollars = Number(m[1]);
                symbol = /gbp/i.test(m[2]) ? '£' : (/eur/i.test(m[2]) ? '€' : '$');
            } else {
                symbol = m[1];
                dollars = Number(m[2]);
            }
            if (!(dollars > 0)) continue;
            const perDollar = Number(it.points) / dollars;
            if (!(perDollar > 0)) continue;
            if (!best || perDollar < best.perDollar) best = { perDollar: perDollar, dollars: dollars, points: Number(it.points), title: t, symbol: symbol };
        }
        return best;
    }
    function worthText(points, rate) {
        if (points == null || !rate || !(rate.perDollar > 0)) return '';
        const v = Number(points) / rate.perDollar;
        if (!Number.isFinite(v) || v < 0) return '';
        const sym = rate.symbol || '$';
        return '\u2248 ' + sym + (/[A-Za-z]$/.test(sym) ? ' ' : '') + v.toFixed(2);
    }
    // 3.6.0: the points as money. The live catalog rate wins (for example
    // 1,300 pts per $1 from the $5 gift card); with no catalog yet the default
    // 1,000 pts per $1 is used and the rate line says so. Month comes from the
    // dashboard (stats.month) or the recorded days, week from the last 7
    // recorded days and total from lifetime points (else the balance). Null
    // when there is nothing to show.
    const DEFAULT_PTS_PER_DOLLAR = 1000;
    function moneyRate(rate) {
        const live = !!(rate && Number(rate.perDollar) > 0);
        return live ? { perDollar: Number(rate.perDollar), symbol: rate.symbol || '$', live: true } : { perDollar: DEFAULT_PTS_PER_DOLLAR, symbol: '$', live: false };
    }
    function moneyRateText(rate) {
        const r = moneyRate(rate);
        return fmtPts(r.perDollar) + ' pts \u2248 ' + r.symbol + '1';
    }
    function moneySummary(history, today, stats, rate) {
        const st = stats && typeof stats === 'object' ? stats : {};
        const h = history && typeof history === 'object' ? history : {};
        const day = String(today || todayKey());
        const r = moneyRate(rate);
        const tot = periodTotals(h, day);
        const monthPts = st.month != null && Number.isFinite(Number(st.month)) ? Math.max(0, Number(st.month)) : (tot.month != null ? tot.month : null);
        const weekPtsV = weekPts(h, day);
        const totalPts = st.lifetime != null && Number.isFinite(Number(st.lifetime)) ? Math.max(0, Number(st.lifetime)) : (st.points != null && Number.isFinite(Number(st.points)) ? Math.max(0, Number(st.points)) : null);
        if (monthPts == null && weekPtsV == null && totalPts == null) return null;
        const month = monthPts != null ? { points: monthPts, text: worthText(monthPts, r) } : null;
        const week = weekPtsV != null ? { points: weekPtsV, text: worthText(weekPtsV, r) } : null;
        const total = totalPts != null ? { points: totalPts, text: worthText(totalPts, r) } : null;
        const rateText = moneyRateText(r);
        const bits = [];
        if (month) bits.push('this month ' + month.text);
        if (week) bits.push('this week ' + week.text);
        if (total) bits.push('total ' + total.text);
        return { rate: { perDollar: r.perDollar, symbol: r.symbol, live: r.live, text: rateText }, month: month, week: week, total: total, text: bits.join(' \u00b7 ') + ' \u00b7 ' + rateText };
    }
    // 2.82.0: the /redeem page cards use the full href as the id
    // ("/redeem/sku/000800000064?section=shop") while the flyout catalog uses
    // the bare SKU ("000800000064"): match both.
    function catalogSku(id) {
        const s = String(id == null ? '' : id);
        const m = s.match(/\/sku\/([^/?#]+)/i);
        return m ? m[1] : s;
    }
    function catalogHit(id) {
        if (!id) return null;
        const exact = catalog.find(function (it) { return it.id === id; });
        if (exact) return exact;
        const sku = catalogSku(id);
        if (!sku) return null;
        return catalog.find(function (it) { return catalogSku(it.id) === sku; }) || null;
    }
    function goalPointsLive(goal) {
        if (!goal) return null;
        if (goal.kind === 'reward' && goal.id) {
            const hit = catalog.find(function (it) { return it.id === goal.id; });
            if (hit && hit.points > 0) return hit.points;
            const bySku = catalogHit(goal.id);
            if (bySku && bySku.points > 0) return bySku.points;
        }
        return goal.points != null && goal.points > 0 ? goal.points : null;
    }
    // 2.82.0: the site goal title can be shorter than the catalog title
    // ("Amazon.com Gift Card" vs "$10 Amazon.com Gift Card"): show the catalog
    // title when the catalog has the same reward.
    function goalTitleLive(goal) {
        if (!goal) return '';
        if (goal.kind === 'reward' && goal.id) {
            const hit = catalogHit(goal.id);
            if (hit && hit.title && hit.title !== goal.title) return hit.title;
        }
        return goal.title;
    }
    // 2.11.0: with no saved goal, pick one from the live catalog so the panel
    // never sits on "no goal yet" when the catalog is there: the cheapest reward
    // that is not yet affordable, else the cheapest one. Persisted like a pick.
    function autoPickGoal() {
        if (goalState || !catalog.length) return false;
        // 2.81.0: wait for the real balance. A catalog read that lands before
        // the points must not pick the cheapest reward from a zero balance.
        if (stats.points == null) return false;
        const have = Number(stats.points) || 0;
        let pick = null;
        for (let i = 0; i < catalog.length; i += 1) {
            if (catalog[i].points > have) { pick = catalog[i]; break; }
        }
        if (!pick) pick = catalog[catalog.length - 1];
        if (!pick) return false;
        goalState = { kind: 'reward', id: pick.id, title: pick.title, points: pick.points, auto: true };
        writeGoal(goalState);
        return true;
    }
    // ---- 2.57.0: the goal the user set on the Rewards site ------------------
    // The flyout does not carry the site goal (catalogGoal is a placeholder),
    // but the redeem page HTML does: the RedeemGoalCard RSC payload has the
    // SKU link, the reward name, the balance and the price. Pure so tests feed
    // a fixture. Returns { state: 'unknown' } when the card is missing or the
    // page is signed out, { state: 'none' } when no goal is set, or
    // { state: 'goal', sku, title, price, value }.
    function parseSiteGoal(html) {
        const text = String(html || '')
            .replace(/\\u([0-9a-fA-F]{4})/g, function (m, h) { return String.fromCharCode(parseInt(h, 16)); })
            .replace(/\\"/g, '"');
        const at = text.indexOf('"name":"RedeemGoalCard"');
        if (at < 0) return { state: 'unknown' };
        if (!/"isSignedIn":true/.test(text.slice(at, at + 300))) return { state: 'unknown' };
        const hrefs = text.slice(Math.max(0, at - 400), at).match(/"href":"[^"]*"/g) || [];
        const href = hrefs.length ? hrefs[hrefs.length - 1].slice(8, -1) : '';
        const sku = /^\/redeem\/sku\/([A-Za-z0-9_-]+)/.exec(href);
        if (!sku) return { state: 'none' };
        let tail = text.slice(at + 20, at + 6000);
        const next = tail.indexOf('"instrument":{');
        if (next > 0) tail = tail.slice(0, next);
        const int = function (re) { const m = re.exec(tail); return m ? Number(m[1]) : 0; };
        const alt = /"alt":"([^"]{1,200})"/.exec(tail);
        return { state: 'goal', sku: sku[1], title: alt ? alt[1] : '', price: int(/"maxValue":(\d+)/), value: int(/"value":(\d+)/) };
    }
    // Apply a parsed site goal. A goal the user picked by hand (or a custom
    // goal) always wins; the site goal fills an empty goal, replaces the
    // auto-picked one and follows a change made on the Rewards site.
    function applySiteGoal(g) {
        if (!g || g.state === 'unknown') return false;
        if (g.state === 'goal') {
            if (!(g.price > 0)) return false;
            const title = String(g.title || '').replace(/\s+/g, ' ').trim().slice(0, 60) || 'reward';
            const sku = String(g.sku || '').slice(0, 120);
            const price = Math.round(g.price);
            if (!goalState || goalState.site || goalState.auto) {
                if (!goalState || !goalState.site || String(goalState.id) !== sku || Number(goalState.points) !== price || goalState.title !== title) {
                    goalState = { kind: 'reward', id: sku, title: title, points: price, site: true };
                    writeGoal(goalState);
                    return true;
                }
            }
            return false;
        }
        if (g.state === 'none' && goalState && goalState.site) {
            goalState = null;
            writeGoal(null);
            autoPickGoal();
            return true;
        }
        return false;
    }
    const SITE_GOAL_URL = 'https://rewards.bing.com/redeem';
    const SITE_GOAL_TTL_MS = 30 * 60 * 1000;
    let siteGoalBusy = false;
    let siteGoalTriedAt = 0;
    function siteGoalPageHtml() {
        try {
            if (!onRewardsHost() || !/^\/redeem/i.test(String(location.pathname || ''))) return null;
            const html = document.documentElement ? document.documentElement.innerHTML : '';
            return html && html.indexOf('RedeemGoalCard') >= 0 ? html : null;
        } catch (e) { return null; }
    }
    function fetchSiteGoal(force) {
        const now = Date.now();
        if (siteGoalBusy || (!force && now - siteGoalTriedAt < SITE_GOAL_TTL_MS)) return;
        if (stats.points == null || stats.signedIn === false) return;
        if (!onRewardsHost() && !isBingHost()) return;
        siteGoalBusy = true;
        siteGoalTriedAt = now;
        const done = function (html) {
            siteGoalBusy = false;
            if (!html) return;
            try {
                const g = parseSiteGoal(html);
                if (g.state === 'unknown') return;
                if (g.state === 'goal') {
                    const bal = Number(stats.points);
                    const same = g.value >= g.price ? bal >= g.price - 30 : Math.abs(g.value - bal) <= 30;
                    if (!same || !(g.price > 0)) return;
                }
                if (applySiteGoal(g)) render();
            } catch (e) { /* unexpected shape */ }
        };
        const pageHtml = siteGoalPageHtml();
        if (pageHtml) { done(pageHtml); return; }
        try {
            if (typeof GM_xmlhttpRequest === 'function') {
                GM_xmlhttpRequest({
                    method: 'GET', url: SITE_GOAL_URL, timeout: 12000,
                    onload: function (res) { done(res && res.status >= 200 && res.status < 300 ? String(res.responseText || '') : null); },
                    onerror: function () { done(null); },
                    ontimeout: function () { done(null); }
                });
            } else if (typeof fetch === 'function' && onRewardsHost()) {
                fetch(SITE_GOAL_URL, { credentials: 'include', cache: 'no-store' })
                    .then(function (r) { if (!r.ok) throw new Error('bad'); return r.text(); })
                    .then(function (t) { done(t); })
                    .catch(function () { done(null); });
            } else { siteGoalBusy = false; }
        } catch (e) { siteGoalBusy = false; }
    }
    function hasSignInPrompt() {
        try {
            if (document.querySelector('a[href*="login.live.com"], a[href*="login.microsoftonline"], a[href*="/auth/login"], a[href*="signin"], button[data-testid*="signin" i]')) return true;
            const txt = ((document.body && document.body.innerText) || '').slice(0, 3000);
            return /sign in to (start earning|earn|see your points)|inicia sesión para|iniciar sesión para|connectez-vous pour/i.test(txt);
        } catch (e) { return false; }
    }
    // The "Ready to claim" card: the label varies by locale, the points sit in
    // the title1 number and the CTA is the card's bg-rewardsBgAlpha1 button.
    // 2.11.0: the CTA can also live in the side panel that opens after clicking
    // the "Ready to claim" box, so the finder looks for any visible Claim button
    // in the document once the panel is open.
    // 2.13.0: the 2026-06 design overhaul moved the card to a React Aria
    // disclosure: button[data-rac][aria-expanded] with an img[alt="Ready to
    // claim"] (locale text) and the count in p.text-title1.font-semibold.
    // The label finder reads img alt and aria-label first, then visible text.
    function claimLabelNode(doc) {
        const d = doc || document;
        try {
            const alts = d.querySelectorAll('img[alt], [aria-label]');
            for (let i = 0; i < alts.length && i < 1500; i += 1) {
                const node = alts[i];
                const label = String(node.getAttribute('alt') || node.getAttribute('aria-label') || '').trim();
                if (!label || label.length > 60 || !CLAIM_LABEL.test(label)) continue;
                const holder = (node.closest && node.closest('button, [role="button"], [data-rac], [aria-expanded]')) || node;
                return holder;
            }
            const nodes = d.querySelectorAll('p, span, div, h2, h3, button');
            for (let i = 0; i < nodes.length && i < 4000; i += 1) {
                const node = nodes[i];
                if (node.children && node.children.length > 1) continue;
                const text = (node.textContent || '').trim();
                if (text && text.length <= 60 && CLAIM_LABEL.test(text)) return node;
            }
        } catch (e) { /* page mid-render */ }
        return null;
    }
    function claimCtaNode(doc) {
        const d = doc || document;
        try {
            const all = d.querySelectorAll('button, [role="button"], [data-rac], [data-react-aria-pressable="true"], div[class*="bg-rewardsBgAlpha1"], a[class*="bg-rewardsBgAlpha1"]');
            for (let i = 0; i < all.length && i < 4000; i += 1) {
                const node = all[i];
                const text = (node.textContent || '').replace(/\s+/g, ' ').trim();
                const aria = String((node.getAttribute && node.getAttribute('aria-label')) || '').replace(/\s+/g, ' ').trim();
                const okText = text && text.length <= 40 && CLAIM_CTA.test(text);
                const okAria = aria && aria.length <= 40 && CLAIM_CTA.test(aria);
                if (!okText && !okAria) continue;
                if (node.disabled) continue;
                const r = node.getBoundingClientRect ? node.getBoundingClientRect() : null;
                if (r && (r.width === 0 || r.height === 0)) continue;
                return node;
            }
        } catch (e) { /* page mid-render */ }
        return null;
    }
    // Every claim label node on the dashboard: several cards can sit under one
    // "Ready to claim" header, each with its own opener and Claim button.
    function claimCards(doc) {
        const d = doc || document;
        const out = [];
        try {
            const alts = d.querySelectorAll('img[alt], [aria-label]');
            for (let i = 0; i < alts.length && i < 1500; i += 1) {
                const node = alts[i];
                const label = String(node.getAttribute('alt') || node.getAttribute('aria-label') || '').trim();
                if (!label || label.length > 60 || !CLAIM_LABEL.test(label)) continue;
                const holder = (node.closest && node.closest('button, [role="button"], [data-rac], [aria-expanded]')) || node;
                if (out.indexOf(holder) < 0) out.push(holder);
            }
            if (!out.length) {
                const nodes = d.querySelectorAll('p, span, div, h2, h3, button');
                for (let i = 0; i < nodes.length && i < 4000; i += 1) {
                    const node = nodes[i];
                    if (node.children && node.children.length > 1) continue;
                    const text = (node.textContent || '').trim();
                    if (text && text.length <= 60 && CLAIM_LABEL.test(text) && out.indexOf(node) < 0) out.push(node);
                }
            }
        } catch (e) { /* page mid-render */ }
        return out;
    }
    function pendingCards(doc) {
        try { return claimCards(doc).length; } catch (e) { return 0; }
    }
    // Every visible, enabled Claim button on the page (up to 12). 2.15.0: a
    // button that carries aria-expanded is the claim card TRIGGER (clicking it
    // opens the panel) and must never be clicked as the Claim CTA: that was why
    // the panel opened and then closed again with nothing claimed. Nodes inside
    // a claim card trigger, or holding the "Ready to claim" label image, are
    // skipped the same way.
    function claimCtaNodes(doc) {
        const d = doc || document;
        const out = [];
        try {
            const all = d.querySelectorAll('button, [role="button"], [data-rac], [data-react-aria-pressable="true"], div[class*="bg-rewardsBgAlpha1"], a[class*="bg-rewardsBgAlpha1"], input[type="button"], input[type="submit"]');
            for (let i = 0; i < all.length && i < 4000 && out.length < 12; i += 1) {
                const node = all[i];
                if (node.getAttribute && node.getAttribute('aria-expanded') != null) continue;
                if (node.hasAttribute && node.hasAttribute('aria-expanded')) continue;
                let inTrigger = false;
                try {
                    const trg = node.closest ? node.closest('[aria-expanded]') : null;
                    if (trg) {
                        const trgAlt = trg.querySelector ? trg.querySelector('img[alt]') : null;
                        const trgLabel = String((trgAlt && trgAlt.getAttribute && trgAlt.getAttribute('alt')) || '');
                        if ((trgLabel && CLAIM_LABEL.test(trgLabel)) || CLAIM_LABEL.test(trg.textContent || '')) inTrigger = true;
                    }
                } catch (e) { inTrigger = false; }
                if (inTrigger) continue;
                let holdsLabel = false;
                try {
                    const im = node.querySelector ? node.querySelector('img[alt]') : null;
                    const al = String((im && im.getAttribute && im.getAttribute('alt')) || '');
                    if (al && CLAIM_LABEL.test(al)) holdsLabel = true;
                } catch (e) { holdsLabel = false; }
                if (holdsLabel) continue;
                const text = (node.textContent || '').replace(/\s+/g, ' ').trim() || String((node.value || '')).trim();
                const aria = String((node.getAttribute && node.getAttribute('aria-label')) || '').replace(/\s+/g, ' ').trim();
                const okText = text && text.length <= 40 && CLAIM_CTA.test(text);
                const okAria = aria && aria.length <= 40 && CLAIM_CTA.test(aria);
                if (!okText && !okAria) continue;
                if (node.disabled) continue;
                let visible = true;
                try {
                    if (node.getClientRects) visible = node.getClientRects().length > 0;
                    else if (node.getBoundingClientRect) { const r = node.getBoundingClientRect(); visible = !(r.width === 0 || r.height === 0); }
                } catch (e) { visible = true; }
                if (!visible) continue;
                if (out.indexOf(node) < 0) out.push(node);
            }
        } catch (e) { /* page mid-render */ }
        return out;
    }
    // The disclosure trigger(s) of the "Ready to claim" card(s): clicking one
    // opens the Claim panel where the Claim button lives.
    function claimOpeners(doc) {
        const d = doc || document;
        const out = [];
        try {
            const cards = claimCards(d);
            cards.forEach(function (n) {
                let o = n;
                try {
                    o = (n && n.closest && (n.closest('button[data-rac][aria-expanded]') || n.closest('button[aria-expanded]') || n.closest('[role="button"][aria-expanded]') || n.closest('[aria-expanded]') || n.closest('button, [role="button"]'))) || n;
                } catch (e) { o = n; }
                if (o && out.indexOf(o) < 0) out.push(o);
            });
        } catch (e) { /* page mid-render */ }
        return out;
    }
    // Collapse the Claim panel again after claiming so it never stays open on
    // the dashboard. Clicks every open (aria-expanded="true") trigger that
    // belongs to a claim card. Returns how many it collapsed.
    function claimClosePanel(doc) {
        const d = doc || document;
        let closed = 0;
        try {
            const open = d.querySelectorAll('[aria-expanded="true"]');
            for (let i = 0; i < open.length && i < 40; i += 1) {
                const node = open[i];
                if (node.closest && node.closest('#ra-host')) continue;
                const text = String(node.textContent || '');
                let label = '';
                try {
                    const im = node.querySelector ? node.querySelector('img[alt]') : null;
                    label = String((im && im.getAttribute && im.getAttribute('alt')) || '');
                } catch (e) { label = ''; }
                const cls = typeof node.className === 'string' ? node.className : '';
                if (!CLAIM_LABEL.test(text) && !(label && CLAIM_LABEL.test(label)) && !/pointClaim|claim/i.test(cls)) continue;
                try { node.click(); closed += 1; } catch (e) { /* ignore */ }
            }
        } catch (e) { /* page mid-render */ }
        return closed;
    }
    // One click pass: click every visible Claim button not clicked yet this
    // attempt. `clicked` is the list of nodes already clicked (kept by the caller).
    function claimClickStep(doc, clicked) {
        const d = doc || document;
        const out = { clicked: 0, visible: 0 };
        const ctas = claimCtaNodes(d);
        out.visible = ctas.length;
        ctas.forEach(function (cta) {
            if (clicked && clicked.indexOf(cta) >= 0) return;
            try {
                cta.click();
                out.clicked += 1;
                if (clicked) clicked.push(cta);
            } catch (e) { /* ignore */ }
        });
        return out;
    }
    // 2.35.0: the number inside the claim card itself: "Ready to claim0Claim"
    // (2026-12 card text) or "Ready to claim 1,234 Claim". Never an ancestor
    // container: climbing into the page header once read the "10" of the
    // "10,239" balance and the panel said `ready to claim 10` on a page whose
    // card said `Ready to claim 0`.
    function claimOwnNumber(text) {
        const own = String(text == null ? '' : text).replace(/\s+/g, ' ').trim();
        const m = own.match(/(?:ready to claim|listo para reclamar|listos para reclamar)[^\d]{0,12}(\d{1,3}(?:,\d{3})+|\d{1,7})/i);
        if (!m) return null;
        const n = parseInt(String(m[1]).replace(/,/g, ''), 10);
        return Number.isFinite(n) && n >= 0 ? n : null;
    }
    function claimCardInfo(doc) {
        const d = doc || document;
        try {
            const label = claimLabelNode(d);
            if (!label) return null;
            let box = label;
            let points = null;
            for (let up = 0; up < 7 && box; up += 1) {
                // 2.54.0: stop at the card. A box that no longer holds the label,
                // or that holds another claim label, is a list of cards, not
                // this card: never read a number there.
                if (up > 0) {
                    if (typeof box.contains === 'function' && !box.contains(label)) break;
                    if (box.querySelectorAll) {
                        let labels = 0;
                        try { labels = box.querySelectorAll('[class*="text-caption1Stronger"], [class*="text-caption1"]').length; } catch (e) { labels = 0; }
                        if (labels > 1) break;
                    }
                }
                // 2.35.0: the claim number uses text-title1 (older cards) or
                // text-pageHeader (2026-12 card: `Ready to claim` 0 Claim).
                const num = box.querySelector && box.querySelector('[class*="text-title1"], [class*="text-pageHeader"]');
                if (num && num !== label) { const n = toInt(num.textContent); if (n != null) { points = n; break; } }
                // Fallback: the label's own box only (never an ancestor).
                if (up === 0 && box.textContent) {
                    const own = claimOwnNumber(box.textContent);
                    if (own != null) { points = own; break; }
                }
                const btn = box.querySelector && box.querySelector('[class*="bg-rewardsBgAlpha1"]');
                if (btn && CLAIM_CTA.test((btn.textContent || '').trim())) return { points: points, button: btn, label: label };
                box = box.parentElement;
            }
            return { points: points, button: claimCtaNode(d), label: label };
        } catch (e) { return null; }
    }
    function readClaimableFromPage() {
        const info = claimCardInfo();
        return info && info.points != null ? info.points : null;
    }
    function readClaims() {
        const list = readJsonKey(CLAIMS_KEY, []);
        return Array.isArray(list) ? list.filter(function (x) { return x && typeof x === 'object' && x.at; }).slice(-20) : [];
    }
    function writeClaims(list) { writeJsonKey(CLAIMS_KEY, list.slice(-20)); }
    // Claim the points the account shows in its "Ready to claim" cards. It
    // clicks the page's own Claim buttons (the same request the dashboard
    // sends), all of them across up to 9 rounds while the panel mounts, at most
    // once a minute, records the points and the balance before, then re-reads
    // the balance to confirm.
    // 2.15.0: the flow never clicks the card header as the CTA (the disclosure
    // trigger carries aria-expanded; clicking it closed the panel again), and
    // always collapses the Claim panel when it finishes so it never stays open
    // over the dashboard.
    // ---- 2.19.0: claim flow that really claims --------------------------------
    // Ezur's 2026-12 capture: "Ready to claim 10" card -> modal "Claim points"
    // (badge Pending, activity "First search of the day - December 2026") ->
    // the panel said "no claim button found" and the 10 points stayed unclaimed.
    // Two bugs in the 2.15 flow: openPanel() ran again on a later tick and
    // TOGGLED the panel closed, and the finder skipped any node under an
    // [aria-expanded] ancestor (the modal can live inside the disclosure) and
    // clicked with .click() only (React Aria pressables want pointer events).
    const PRESSABLE = 'button, [role="button"], [data-rac], [data-react-aria-pressable="true"], div[class*="bg-rewardsBgAlpha1"], a[class*="bg-rewardsBgAlpha1"], input[type="button"], input[type="submit"]';
    function isVisible(node) {
        try {
            if (node.getClientRects) return node.getClientRects().length > 0;
            if (node.getBoundingClientRect) { const r = node.getBoundingClientRect(); return !(r.width === 0 || r.height === 0); }
        } catch (e) { /* assume visible */ }
        return true;
    }
    function claimModalNode(doc) {
        const d = doc || document;
        try {
            const mods = d.querySelectorAll('[role="dialog"], [role="alertdialog"], [aria-modal="true"], dialog[open], .react-aria-ModalOverlay, .react-aria-Popover[data-trigger="DialogTrigger"], div[data-testid="underlay"]');
            for (let i = 0; i < mods.length && i < 30; i += 1) {
                const m = mods[i];
                if (m.closest && m.closest('#ra-host')) continue;
                if (!isVisible(m)) continue;
                // a react-aria overlay/underlay wraps the dialog: return the real dialog if it has one
                if (m.matches && m.matches('.react-aria-ModalOverlay, [data-testid="underlay"]')) {
                    const inner = m.querySelector('[role="dialog"], [aria-modal="true"], section');
                    if (inner && isVisible(inner)) return inner;
                }
                return m;
            }
        } catch (e) { /* page mid-render */ }
        return null;
    }
    // Every visible, enabled real Claim button. The trigger itself (it carries
    // aria-expanded) and any node holding the "Ready to claim" label image are
    // never clicked; a Claim button inside a dialog is ALWAYS a target.
    function claimTargetNodes(doc) {
        const d = doc || document;
        const modal = claimModalNode(d);
        const out = [];
        const seen = [];
        const badText = /\b(claimed|pending|close|cancel|not now|maybe later|terms|learn more|privacy|dismiss)\b/i;
        const modalText = modal ? String(modal.textContent || '') : '';
        try {
            const all = d.querySelectorAll(PRESSABLE);
            for (let i = 0; i < all.length && i < 4000 && out.length < 16; i += 1) {
                let node = all[i];
                if (node.closest && node.closest('#ra-host')) continue;
                const inModal = !!(modal && modal.contains && modal.contains(node));
                if (inModal && node.closest) {
                    // 2.21.0: React Aria can put the press handler on a wrapper
                    // or a child span; always click the button inside the dialog
                    const up = node.closest('button, [role="button"], [data-rac], a');
                    if (up && modal.contains(up)) node = up;
                }
                if (seen.indexOf(node) >= 0) continue;
                if (!inModal) {
                    if (node.getAttribute && node.getAttribute('aria-expanded') != null) continue;
                    if (node.hasAttribute && node.hasAttribute('aria-expanded')) continue;
                }
                let holdsLabel = false;
                try {
                    const im = node.querySelector ? node.querySelector('img[alt]') : null;
                    const al = String((im && im.getAttribute && im.getAttribute('alt')) || '');
                    if (al && CLAIM_LABEL.test(al)) holdsLabel = true;
                } catch (e) { holdsLabel = false; }
                if (holdsLabel && !inModal) continue;
                const text = (node.textContent || '').replace(/\s+/g, ' ').trim() || String(node.value || '').trim();
                const aria = String((node.getAttribute && node.getAttribute('aria-label')) || '').replace(/\s+/g, ' ').trim();
                if (!inModal && CLAIM_LABEL.test(text) && !CLAIM_CTA.test(text)) continue;
                let okText = !!(text && text.length <= 60 && CLAIM_CTA.test(text));
                let okAria = !!(aria && aria.length <= 60 && CLAIM_CTA.test(aria));
                // 2.21.0: inside the open claim dialog any visible pressable whose
                // label mentions claim is a target (e.g. "Claim points (+10)" or
                // "Claim your points"), as long as it is not Pending/Claimed/Close.
                if (inModal && !okText && !okAria && text && text.length <= 80 && /\bclaim\b/i.test(text) && !badText.test(text)) okText = true;
                // 2.22.0: a short numeric or action label inside the claim dialog (e.g. "+10", "Get", "Collect") is the CTA when the dialog itself talks about claiming/pending and the label is not a close/terms word.
                if (inModal && !okText && !okAria && text && text.length <= 40 && !badText.test(text) && !/^[×x✕]$/i.test(text) && /\bclaim|pending|points?|pts\b/i.test(modalText) && (/\d/.test(text) || /^(get|collect|redeem|open|go|start|continue|verify)$/i.test(text))) okText = true;
                if (!okText && !okAria) continue;
                if (node.disabled || (node.getAttribute && node.getAttribute('aria-disabled') === 'true')) continue;
                if (!isVisible(node)) continue;
                if (inModal) out.unshift(node); else out.push(node);
                seen.push(node);
            }
        } catch (e) { /* page mid-render */ }
        return Array.from(new Set(out));
    }
    // Click like a person: pointer + mouse sequence (React Aria pressables), and
    // a plain click() when the node is not a pressable.
    function pressNode(node) {
        if (!node) return false;
        try {
            if (typeof node.click !== 'function') return false;
            const pressable = node.hasAttribute && (node.hasAttribute('data-react-aria-pressable') || node.hasAttribute('data-rac') || node.getAttribute('role') === 'button');
            if (pressable && typeof node.dispatchEvent === 'function' && typeof window !== 'undefined' && typeof window.PointerEvent === 'function') {
                const r = node.getBoundingClientRect ? node.getBoundingClientRect() : { left: 0, top: 0, width: 0, height: 0 };
                const x = r.left + r.width / 2; const y = r.top + r.height / 2;
                const mk = function (type, Ctor) {
                    try { return new Ctor(type, { bubbles: true, cancelable: true, clientX: x, clientY: y, button: 0, pointerId: 1, pointerType: 'mouse', isPrimary: true, view: window }); } catch (e) { return null; }
                };
                const pd = mk('pointerdown', window.PointerEvent) || mk('pointerdown', window.MouseEvent);
                const md = mk('mousedown', window.MouseEvent);
                const pu = mk('pointerup', window.PointerEvent) || mk('pointerup', window.MouseEvent);
                const mu = mk('mouseup', window.MouseEvent);
                if (pd) node.dispatchEvent(pd);
                if (md) node.dispatchEvent(md);
                if (pu) node.dispatchEvent(pu);
                if (mu) node.dispatchEvent(mu);
                // a plain click() after the pointer sequence: React Aria pressables
                // take onPress from pointerup, plain buttons listen to click
                node.click();
                return true;
            }
            node.click();
            return true;
        } catch (e) { return false; }
    }
    // 2.20.0: the new React Aria site opens the claim modal as a route modal:
    // /dashboard?modal=pointsclaim. When clicking the card opener does not bring
    // up a dialog, go straight to that URL; after the claim, strip the param so a
    // reload does not reopen an empty modal.
    function claimRouteUrl(href) {
        try {
            const u = new URL(String(href || (typeof location !== 'undefined' ? location.href : '')));
            u.searchParams.set('modal', 'pointsclaim');
            return u.href;
        } catch (e) { return ''; }
    }
    function cleanClaimRoute() {
        try {
            if (typeof history === 'undefined' || !history.replaceState) return false;
            const u = new URL(location.href);
            if (u.searchParams.get('modal') !== 'pointsclaim') return false;
            u.searchParams.delete('modal');
            history.replaceState(history.state, '', u.pathname + (u.search || '') + (u.hash || ''));
            return true;
        } catch (e) { return false; }
    }
    function claimPanelOpen(doc) {
        if (claimModalNode(doc)) return true;
        try {
            const trg = claimOpeners(doc || document);
            for (let i = 0; i < trg.length; i += 1) {
                if (trg[i] && trg[i].getAttribute && trg[i].getAttribute('aria-expanded') === 'true') return true;
            }
        } catch (e) { /* ignore */ }
        return false;
    }
    // 2.27.0: "Pending" on a streak or activity card (Bing Star, Monthly
    // level-up, Explore on Bing) is progress, never a claim in flight. Only the
    // open claim dialog or a Ready to claim card can be pending: a submission
    // phrase or a Pending badge there. A Pending badge anywhere else is ignored
    // and never blocks a real claim.
    function pagePending(doc) {
        const d = doc || document;
        try {
            const modal = claimModalNode(d);
            let scope = modal;
            if (!scope) {
                const cards = claimCards(d);
                scope = cards.length ? cards[0] : null;
            }
            if (!scope) return false;
            const txt = String(scope.innerText || scope.textContent || '');
            return /\bpending\b|\bpendiente\b|claim in progress|request in progress|submitting|processing your/i.test(txt);
        } catch (e) { return false; }
    }
    function readReadyFromPage() {
        try {
            const txt = (document.body && document.body.innerText) ? document.body.innerText : '';
            const p = parseRewardsText(txt);
            if (p.claimable != null) return p.claimable;
        } catch (e) { /* ignore */ }
        const info = claimCardInfo();
        return info && info.points != null ? info.points : null;
    }
    // 2.24.0: what to do about claiming, from the live numbers only.
    // 2.26.0: the page's own "Ready to claim 0" is a known zero too, even when
    // the API did not send claimable: a 0 card with a 0 Claim button is not a
    // claim. Bing Star, Monthly level-up and Default search are streak cards,
    // never claims; only a real Ready to claim / Claim points value above 0 is.
    //   'none'    -> Ready to claim is known to be 0: nothing to claim, stop.
    //   'pending' -> the claim dialog / claim card is still submitting.
    //   'claim'   -> a real positive value is on screen (Ready to claim above 0
    //                or a Claim card value above 0). 2.27.0: an unknown number
    //                is not a claim: wait for the positive number.
    function claimDecision(s) {
        if (!s) return 'idle';
        if (s.claimableKnown && s.claimable != null && Number(s.claimable) === 0) return 'none';
        if (s.readyPage != null && s.readyPage !== '' && Number(s.readyPage) === 0) return 'none';
        if (s.infoPoints != null && s.infoPoints !== '' && Number(s.infoPoints) === 0 && (s.claimable == null || s.claimable === '')) return 'none';
        if (s.pending) return 'pending';
        if ((s.claimable != null && Number(s.claimable) > 0) || (s.readyPage != null && Number(s.readyPage) > 0) || (s.infoPoints != null && Number(s.infoPoints) > 0)) return 'claim';
        return 'idle';
    }
    // 2.24.0: the dashboard's claim is a Next.js server action named
    // reportClaimAllPoints: POST the dashboard URL with the Next-Action header
    // (the id is discovered in the site's JS chunks) and an empty JSON array.
    // Reference: TheNetsky/Microsoft-Rewards-Script (ClaimBonusPoints.ts,
    // ServerActions.ts, ActionMetadata.ts). Clicking the modal button made the
    // site's own request fail with network errors; the direct action, with a
    // fresh id for the current build, is the primary path and the click flow
    // stays as the fallback.
    const CLAIM_ACTION_NAME = 'reportClaimAllPoints';
    const CLAIM_ACTION_KEY = ROOT_KEY + '_claim_action_v1';
    function nextRouterStateTree(seg) {
        const tree = ['', { children: ['(nav)', { children: [seg, { children: ['__PAGE__', {}, null, null, 0] }, null, null, 0] }, null, null, 0] }, null, null, 16];
        return encodeURIComponent(JSON.stringify(tree));
    }
    function parseClaimActionId(jsText) {
        const text = String(jsText || '');
        const HEX = '[a-f0-9]{40,64}';
        const nameRe = new RegExp('\\b' + CLAIM_ACTION_NAME + '\\b');
        const re = new RegExp('(?:create|register)ServerReference\\s*\\)?\\s*\\(\\s*(?:"(' + HEX + ')"|[^,]{1,80},\\s*"(' + HEX + ')")([\\s\\S]{0,800}?)\\)', 'g');
        let m;
        while ((m = re.exec(text))) {
            const id = m[1] || m[2];
            if (id && nameRe.test(m[3] || '')) return id;
        }
        const near = new RegExp('(' + HEX + ')[^\\n]{0,300}' + CLAIM_ACTION_NAME + '|' + CLAIM_ACTION_NAME + '[^\\n]{0,300}?(' + HEX + ')');
        const m2 = text.match(near);
        return m2 ? (m2[1] || m2[2] || '') : '';
    }
    function parseBuildId(html) {
        const t = String(html || '');
        let m = t.match(/"buildId"\s*:\s*"([^"]{4,80})"/);
        if (m) return m[1];
        m = t.match(/\/_next\/static\/([^\/"']+)\/_buildManifest\.js/);
        return m ? m[1] : '';
    }
    // 2.27.0: the server action ack needs a real acknowledgement: RSC `1:true`,
    // `"acknowledged":true` or an `availablePoints` payload. A gateway error
    // page or any random 200 HTML is not a claim.
    function parseServerActionAck(text) {
        const t = String(text || '');
        const bad = /failed to find server action|\bHTTP 4\d\d\b|It's not you, it's us|<html/i.test(t);
        const pts = t.match(/availablePoints\\?"\s*:\s*(\d+)/) || t.match(/availablePoints["']?\s*[:=]\s*(\d+)/);
        const acked = /1:true\b/.test(t) || /"acknowledged"\s*:\s*true/.test(t) || !!pts;
        return { ok: !bad && acked, availablePoints: pts ? parseInt(pts[1], 10) : null };
    }
    let claimActionMem = null;
    async function discoverClaimActionId(force) {
        const rf = (typeof rewardsFetch === 'function') ? rewardsFetch : function (w, u, o) { return fetch(u, o); };
        if (!claimActionMem || force) {
            try { claimActionMem = readJsonKey(CLAIM_ACTION_KEY, null) || null; } catch (e) { claimActionMem = null; }
        }
        try {
            if (typeof fetch !== 'function' || !(typeof rewardsApiMode === 'function' ? rewardsApiMode() : onRewardsHost())) return null;
            const base = (typeof rewardsBase === 'function') ? rewardsBase() : 'https://rewards.bing.com';
            // 2.54.0: the 2026-11 site moved the dashboard to /earn. Try both
            // routes and remember the one that carried the action.
            const routes = claimActionMem && claimActionMem.route === 'earn' ? ['earn', 'dashboard'] : ['dashboard', 'earn'];
            for (let rt = 0; rt < routes.length; rt += 1) {
                const route = routes[rt];
                const res = await rf(typeof window !== 'undefined' ? window : null, base + '/' + route, { credentials: 'include', headers: { Accept: 'text/html' } });
                if (!res || !res.ok) continue;
                const html = await res.text();
                const build = parseBuildId(html);
                if (!force && claimActionMem && claimActionMem.id && (!build || claimActionMem.build === build)) {
                    if (!claimActionMem.route) claimActionMem.route = route;
                    return claimActionMem.id;
                }
                const paths = [];
                const seen = {};
                const re = /(?:\/_next\/)?(static\/(?:chunks|immutable|media)\/[\w\-./()]+?\.js)/g;
                let m;
                while ((m = re.exec(html)) && paths.length < 80) {
                    const p = '/_next/' + m[1];
                    if (!seen[p]) { seen[p] = true; paths.push(p); }
                }
                for (let i = 0; i < paths.length; i += 1) {
                    try {
                        const r = await rf(typeof window !== 'undefined' ? window : null, base + paths[i], { credentials: 'include' });
                        if (!r || !r.ok) continue;
                        const js = await r.text();
                        const id = parseClaimActionId(js);
                        if (id) {
                            claimActionMem = { id: id, build: build, route: route, at: Date.now() };
                            writeJsonKey(CLAIM_ACTION_KEY, claimActionMem);
                            return id;
                        }
                    } catch (e) { /* next chunk */ }
                }
            }
        } catch (e) { /* offline or blocked */ }
        return null;
    }
    async function postClaimServerAction() {
        const rf = (typeof rewardsFetch === 'function') ? rewardsFetch : function (w, u, o) { return fetch(u, o); };
        if (typeof fetch !== 'function' || !(typeof rewardsApiMode === 'function' ? rewardsApiMode() : onRewardsHost())) return { ok: false, reason: 'no-host' };
        for (let attempt = 0; attempt < 2; attempt += 1) {
            const actionId = attempt === 0 ? await discoverClaimActionId(false) : await discoverClaimActionId(true);
            if (!actionId) return { ok: false, reason: 'no-action-id' };
            // 2.54.0: post to the route the action was found on (/dashboard or /earn).
            const route = claimActionMem && claimActionMem.route === 'earn' ? 'earn' : 'dashboard';
            const url = ((typeof rewardsBase === 'function') ? rewardsBase() : 'https://rewards.bing.com') + '/' + route;
            const tree = nextRouterStateTree(route);
            try {
                const r = await rf(typeof window !== 'undefined' ? window : null, url, {
                    method: 'POST',
                    credentials: 'include',
                    headers: {
                        Accept: 'text/x-component',
                        'Content-Type': 'text/plain;charset=UTF-8',
                        'Next-Action': actionId,
                        'Next-Router-State-Tree': tree
                    },
                    body: '[]'
                });
                const text = await r.text();
                const ack = parseServerActionAck(text);
                if (r && r.ok && ack.ok) return { ok: true, status: r.status, availablePoints: ack.availablePoints };
                if (r && r.status >= 400 && r.status < 500 && attempt === 0) continue; // stale action id: rediscover once
                return { ok: false, reason: 'http ' + (r ? r.status : '?') };
            } catch (e) { return { ok: false, reason: 'network' }; }
        }
        return { ok: false, reason: 'http' };
    }
    let claimTimer = null;
    function stopClaimTimer() { try { if (claimTimer) clearTimeout(claimTimer); } catch (e) { /* ignore */ } claimTimer = null; }
    // 2.27.0: nothing left to do today: no searches left and the Daily set is done.
    function noWorkLeft(st) {
        const s = st || stats;
        const left = searchesLeft(s);
        if (left !== 0) return false;
        // 2.46.0: keep the hidden dashboard worker for one More activities and
        // punch card pass per Bing day before it closes.
        const extrasOpen = (s.bonusOpen != null && Number(s.bonusOpen) > 0) || (s.punchOpen != null && Number(s.punchOpen) > 0);
        if (extrasOpen && typeof dailyDayKey === 'function' && state.bonusDay !== dailyDayKey()) return false;
        // 3.0.5: Explore cards and Visual Search are work left too. The hidden
        // worker must stay open while they run: closing it here killed the
        // Explore card in the middle of its calls.
        try {
            if (typeof readExplore === 'function') {
                const ex = readExplore();
                if (ex && ex.current) return false;
                if (typeof exploreTodo === 'function' && exploreTodo(document).todo.length) return false;
            }
            if (typeof readVisual === 'function') {
                const v = readVisual();
                if (v && v.stage && !v.done && !v.tried) return false;
            }
            if (typeof visualSearchPending === 'function' && visualSearchPending(s)) return false;
        } catch (e) { /* optional */ }
        if (s.dailySetDone != null && s.dailySetMax != null) return Number(s.dailySetDone) >= Number(s.dailySetMax);
        return !!(state.dailySet && state.dailySet.date === dailyDayKey() && state.dailySet.finished);
    }
    // 2.27.0: one line "nothing to claim", close the hidden tab and stop. No
    // retry timer, no loop, no second attempt.
    function stopNothingToClaim() {
        const workerHere = !!state.workTab;
        claimNote = 'nothing to claim';
        stopClaimTimer();
        state.running = false;
        state.workTab = false;
        state.dailyOnly = false;
        state.dailyOnlyAt = 0;
        state.pending = null;
        state.pendingSince = 0;
        state.nextAt = 0;
        state.breakUntil = 0;
        state.paused = '';
        state.pausedAt = 0;
        state.failStreak = 0;
        activityToken += 1;
        closeWorkTab();
        if (workerHere) shutdownWorker(); else save();
        render();
    }
    // 2.50.0: a sent claim turns verified when the balance rises later, even
    // after the first confirmation window closed.
    function verifyLastClaim() {
        const list = readClaims();
        const last = list[list.length - 1];
        if (!last || last.verified || last.before == null || stats.points == null) return;
        if (Date.now() - (Number(last.at) || 0) > 30 * 60 * 1000) return;
        const chk = claimBalanceCheck(last.before, stats.points, last.points);
        if (!chk.verified) return;
        last.after = stats.points;
        last.ok = true;
        last.verified = true;
        last.delta = chk.delta;
        last.check = chk.text;
        writeClaims(list);
        try { noteAct('Claim', last.points); } catch (e) { /* optional */ }
        try { journalNote('claim', true, last.points, 'claim-cta', ''); } catch (e) { /* optional */ }
        render();
    }
    function maybeClaim() {
        if (typeof suspendedNow === 'function' && suspendedNow()) return;
        if (typeof agentVia === 'function' && agentVia('claim') === 'edge') return;
        if (claimBusy || !onRewardsHost()) return;
        const info = claimCardInfo();
        const cards = claimCards();
        const claimable = stats.claimable != null ? Number(stats.claimable) : null;
        const readyPage = readReadyFromPage();
        // 2.24.0: with Ready to claim known to be 0, never try to claim and never
        // leave a claim panel / route modal open: say there is nothing to claim.
        const infoPoints = info && info.points != null ? info.points : null;
        const decision = claimDecision({ claimableKnown: claimable != null || readyPage != null, claimable: claimable, readyPage: readyPage, infoPoints: infoPoints, cards: cards.length, info: !!info, modalOpen: claimPanelOpen(document), pending: pagePending(document) });
        if (decision === 'none') {
            claimPasses = 0;
            try { if (claimPanelOpen(document)) claimClosePanel(document); } catch (e) { /* optional */ }
            try { cleanClaimRoute(); } catch (e) { /* optional */ }
            const lastOk = readClaims().slice(-1)[0];
            const justClaimed = !!(lastOk && lastOk.ok && (Date.now() - lastOk.at) < 600000);
            // 2.27.0: nothing to claim and nothing left today (no searches, Daily
            // set done): one line, close the hidden tab, stop. No timer stays on.
            if (!justClaimed && noWorkLeft(stats) && (state.running || state.dailyOnly || state.workTab)) {
                stopNothingToClaim();
                return;
            }
            if (!justClaimed && claimNote !== 'nothing to claim') { claimNote = 'nothing to claim'; render(); }
            return;
        }
        if (decision === 'idle') return;
        const now = Date.now();
        if (now - claimTriedAt < CLAIM_COOLDOWN_MS) return;
        claimTriedAt = now;
        claimBusy = true;
        const before = stats.points != null ? stats.points : null;
        const pts = info && info.points != null ? info.points : (claimable > 0 ? claimable : (readyPage != null && readyPage > 0 ? readyPage : null));
        const rec = { at: now, points: pts, before: before, after: null, ok: false, clicks: 0, cards: cards.length };
        const list = readClaims();
        list.push(rec);
        writeClaims(list);
        claimNote = cards.length > 1 ? 'claiming ' + cards.length + ' cards\u2026' : 'claiming\u2026';
        render();
        const run = { clicks: 0, rounds: 0, lastClickRound: -9, lastOpenRound: -9, opens: 0, done: false };
        const saveClicks = function () {
            const l = readClaims();
            for (let i = l.length - 1; i >= 0; i -= 1) {
                if (l[i].at === rec.at) { l[i].clicks = run.clicks; writeClaims(l); break; }
            }
        };
        const finish = function (clicked) {
            if (run.done) return;
            run.done = true;
            stopClaimTimer();
            const pendingAtFinish = pagePending(document);
            try { if (claimPanelOpen(document)) claimClosePanel(document); } catch (e) { /* optional */ }
            try { cleanClaimRoute(); } catch (e) { /* optional */ }
            saveClicks();
            claimBusy = false;
            claimNote = clicked > 0 ? 'claiming\u2026' : 'no claim button found';
            if (clicked <= 0 && pendingAtFinish) claimNote = 'claim pending\u2026';
            // 2.92.0: a failed claim is noted in today's log and tried again.
            if (clicked <= 0) { try { journalNote('claim', false, 0, 'claim-cta', (pendingAtFinish ? 'pending' : 'not-claimed')); } catch (e) { /* optional */ } }
            if (clicked <= 0 && pendingAtFinish) { try { noteRetry('Claim: still pending, retry in 1 min'); } catch (e) { /* optional */ } }
            else if (clicked <= 0 && !pendingAtFinish && readReadyFromPage() !== 0) { try { noteRetry('Claim: no button found, retry in 1 min'); } catch (e) { /* optional */ } }
            // 2.26.0: nothing was clicked on a page that says Ready to claim 0:
            // say nothing to claim once and do not try again for 10 minutes.
            if (clicked <= 0 && !pendingAtFinish && readReadyFromPage() === 0) { claimNote = 'nothing to claim'; claimTriedAt = Date.now() + 600000; }
            // 2.27.0: an empty claim round with nothing left today stops here and
            // closes the hidden tab; no 10-minute timer keeps the worker alive.
            if (clicked <= 0 && claimNote === 'nothing to claim' && noWorkLeft(stats) && (state.running || state.dailyOnly || state.workTab)) { stopNothingToClaim(); return; }
            render();
            if (clicked <= 0) return;
            const confirmAt = function (delay, last) {
                setTimeout(function () {
                    fetchStatsApi(true);
                    // the API answer is async: read the numbers once it had time to land
                    setTimeout(function () {
                    const after = stats.points;
                    const dropped = readReadyFromPage();
                    const zero = (stats.claimable === 0) || dropped === 0 || (rec.points != null && rec.points > 0 && dropped != null && dropped < rec.points);
                    const chk = claimBalanceCheck(rec.before, after, rec.points, zero);
                    const grew = chk.verified;
                    // 2.50.0: a claim the page accepted (clicked > 0) is a sent
                    // claim even when the balance takes a minute to update. The
                    // record turns verified as soon as the balance rises.
                    // 2.54.0: a click alone is not a claim. It is a sent claim
                    // (sent: true) that turns ok when the numbers confirm it.
                    const ok = grew || zero;
                    const sent = clicked > 0 && !ok;
                    if (!grew && !zero && !last) { confirmAt(5000, true); return; }
                    const l2 = readClaims();
                    for (let i = l2.length - 1; i >= 0; i -= 1) {
                        if (l2[i].at === rec.at) {
                            l2[i].after = after != null ? after : rec.after;
                            l2[i].ok = ok;
                            l2[i].sent = sent;
                            l2[i].verified = chk.verified === true;
                            l2[i].delta = chk.delta;
                            if (chk.verified) l2[i].check = chk.text;
                            writeClaims(l2);
                            break;
                        }
                    }
                    if (ok) { try { noteAct('Claim', rec.points); } catch (e) { /* optional */ } try { journalNote('claim', true, rec.points, 'claim-cta', ''); } catch (e) { /* optional */ } }
                    else { try { journalNote('claim', false, 0, 'claim-cta', 'not-claimed'); } catch (e) { /* optional */ } try { noteRetry('Claim: not confirmed, retry in 1 min'); } catch (e) { /* optional */ } }
                    // 2.28.0: every Ready to claim item: when the claim landed and
                    // the page still shows a positive amount ready (a second card),
                    // run another pass (max 3) instead of leaving it unclaimed.
                    if (ok && claimPasses < 2) {
                        let stillReady = null;
                        try { stillReady = readReadyFromPage(); } catch (e) { stillReady = null; }
                        const live = stats.claimable != null ? Number(stats.claimable) : null;
                        if ((stillReady != null && Number(stillReady) > 0) || (live != null && live > 0)) {
                            claimPasses += 1;
                            claimTriedAt = 0;
                            setTimeout(function () { maybeClaim(); }, 1500);
                        } else claimPasses = 0;
                    } else if (!ok) claimPasses = 0;
                    claimNote = '';
                    render();
                    }, 900);
                }, delay);
            };
            confirmAt(1800, false);
        };
        const step = function () {
            if (run.done) return;
            run.rounds += 1;
            // 2.24.0: the claim is a Next.js server action. It runs first while the
            // claim is being submitted; the modal clicks below stay as fallback.
            if (run.claiming) {
                if (run.rounds >= 44) { finish(0); return; }
                claimTimer = setTimeout(step, 800);
                return;
            }
            if (run.clicks === 0 && !run.routeClaim && onRewardsHost()) {
                run.routeClaim = true;
                run.claiming = true;
                postClaimServerAction().then(function (r) {
                    if (run.done) return;
                    run.claiming = false;
                    if (r && r.ok) {
                        run.clicks = 1;
                        run.lastClickRound = run.rounds;
                        claimClickedAt = Date.now();
                        saveClicks();
                        claimNote = 'claiming\u2026';
                        render();
                        setTimeout(function () {
                            fetchStatsApi(true);
                            setTimeout(function () { fetchStatsApi(true); setTimeout(function () { finish(run.clicks); }, 1600); }, 1200);
                        }, 900);
                    }
                    // failed: the click flow below keeps running on the next tick
                });
            }
            const ctas = claimTargetNodes(document);
            const nowReady = readReadyFromPage();
            const pend = pagePending(document);
            if (run.clicks > 0 && !pend && nowReady === 0) { finish(run.clicks); return; }
            if (run.clicks > 0 && !pend && stats.claimable === 0) { finish(run.clicks); return; }
            if (run.clicks > 0 && rec.before != null && stats.points != null && stats.points > rec.before) { finish(run.clicks); return; }
            // one forced live refresh two ticks after the click, so the balance /
            // claimable counter confirms the claim without waiting the 5 s timer
            if (run.clicks > 0 && !ctas.length && run.rounds - run.lastClickRound === 2) fetchStatsApi(true);
            if (ctas.length && (run.rounds - run.lastClickRound >= 3 || run.clicks === 0) && run.clicks < 6) {
                pressNode(ctas[0]);
                run.clicks += 1;
                run.lastClickRound = run.rounds;
                claimClickedAt = Date.now();
                saveClicks();
                claimNote = 'claiming\u2026';
            } else if (!ctas.length && !claimPanelOpen(document) && run.opens < 3 && run.rounds - run.lastOpenRound >= 6) {
                // open the card panel once; never click the opener while it is open
                run.opens += 1;
                run.lastOpenRound = run.rounds;
                const openers = claimOpeners(document);
                openers.forEach(function (o) { pressNode(o); });
                // second failed opener: the modal is a route modal (?modal=pointsclaim)
                if (run.opens >= 2 && !run.routed && onRewardsHost()) {
                    const target = claimRouteUrl(location.href);
                    if (target && target !== location.href) { run.routed = true; claimNote = 'opening claim modal\u2026'; render(); location.assign(target); return; }
                }
            }
            if (run.rounds >= ((claimPanelOpen(document) || pend) ? 44 : 22)) { finish(run.clicks); return; }
            claimTimer = setTimeout(step, 800);
        };
        claimTimer = setTimeout(step, 300);
    }
    // 3.0.8: Edge claim from the Bing tab. The rewards page cannot run the
    // script there, so the claim is the same server action the dashboard
    // button sends (reportClaimAllPoints), with the fresh action id.
    let claimEdgeAt = 0;
    let claimEdgeBusy = false;
    function maybeClaimEdge(now) {
        const t = now == null ? Date.now() : now;
        if (typeof agentVia === 'function' && agentVia('claim') === 'cta') return;
        if (claimEdgeBusy || !(typeof EDGE_API !== 'undefined' && EDGE_API) || onRewardsHost()) return;
        if (state.running || state.paused) return;
        const claimable = stats.claimable != null ? Number(stats.claimable) : null;
        if (claimable === 0) return;
        if (claimable == null && !stats.at) return;
        if (t - claimEdgeAt < 10 * 60000) return;
        if (claimable == null && state.claimCheckDay === todayKey()) return;
        claimEdgeAt = t;
        claimEdgeBusy = true;
        const before = stats.points != null ? Number(stats.points) : null;
        const pts = claimable != null ? claimable : null;
        postClaimServerAction().then(function (r) {
            claimEdgeBusy = false;
            if (!r || !r.ok) {
                try { journalNote('claim', false, 0, 'claim-edge', 'not-claimed'); } catch (e) { /* optional */ }
                if (claimable == null) state.claimCheckDay = todayKey();
                try { noteRetry('Claim: no claim button found, retry in 10 min'); } catch (e) { /* optional */ }
                save();
                return;
            }
            const rec = { at: Date.now(), points: pts, before: before, after: null, ok: false, sent: true, clicks: 1, cards: 1 };
            const list = readClaims();
            list.push(rec);
            writeClaims(list);
            claimNote = 'claiming\u2026';
            render();
            setTimeout(function () {
                fetchStatsApi(true);
                setTimeout(function () {
                    const after = stats.points;
                    const ok = before != null && after != null && Number(after) > before;
                    const l2 = readClaims();
                    for (let i = l2.length - 1; i >= 0; i -= 1) {
                        if (l2[i].at === rec.at) { l2[i].after = after != null ? after : null; l2[i].ok = ok; l2[i].verified = ok; writeClaims(l2); break; }
                    }
                    if (ok) { try { noteAct('Claim', pts); } catch (e) { /* optional */ } try { journalNote('claim', true, pts, 'claim-edge', ''); } catch (e) { /* optional */ } }
                    else { try { journalNote('claim', false, 0, 'claim-edge', 'not-claimed'); } catch (e) { /* optional */ } try { noteRetry('Claim: not confirmed, retry in 10 min'); } catch (e) { /* optional */ } }
                    claimNote = '';
                    render();
                }, 1800);
            }, 1200);
        }).catch(function () { claimEdgeBusy = false; });
    }
    function toInt(text) {
        const raw = String(text == null ? '' : text).replace(/[\u00a0\u202f\s]/g, '');
        const m = raw.match(/-?\d[\d.,]*/);
        if (!m) return null;
        let s = m[0];
        const lastComma = s.lastIndexOf(',');
        const lastDot = s.lastIndexOf('.');
        if (lastComma >= 0 && lastDot >= 0) {
            const dec = lastComma > lastDot ? ',' : '.';
            const thou = dec === ',' ? '.' : ',';
            s = s.split(thou).join('').replace(dec, '.');
        } else if (lastComma >= 0) {
            if (/^-?\d{1,3}(,\d{3})+$/.test(s)) s = s.split(',').join('');
            else if (s.indexOf(',') === lastComma) s = s.replace(',', '.');
            else s = s.split(',').join('');
        } else if (lastDot >= 0) {
            if (/^-?\d{1,3}(\.\d{3})+$/.test(s)) s = s.split('.').join('');
            else if (s.indexOf('.') !== lastDot) s = s.split('.').join('');
        }
        const n = parseFloat(s);
        return Number.isFinite(n) ? Math.trunc(n) : null;
    }

    // Labels in the languages the dashboard ships: English, Spanish (the user's
    // account), French, German, Portuguese.
    const LBL_AVAILABLE = /(available points|puntos disponibles|points disponibles|verfügbare punkte|pontos disponíveis|available)/i;
    // 2.32.0: no bare "today": the Daily set quiz card says "today's Bing homepage
    // quiz" and its +10 was read as today's points.
    const LBL_TODAY = /(today['\u2019]?s points|today points|points earned today|puntos de hoy|puntos ganados hoy|points du jour|punkte von heute|pontos de hoje)/i;
    const LBL_SEARCH = /(bing search|búsqueda de bing|buscar en bing|recherche bing|bing-suche|pesquisa do bing)/i;

    function readPointsByLabel(labelRe) {
        try {
            const all = document.querySelectorAll('p, p *, a[href*="/redeem"] *, button *, div, span, h2, h3');
            for (let i = 0; i < all.length; i += 1) {
                const node = all[i];
                if (node.children && node.children.length > 2) continue;
                const text = (node.textContent || '').trim();
                if (!text || text.length > 80 || !labelRe.test(text)) continue;
                // the number is in the same node ("Today's points 120") or in a
                // sibling / parent small container
                const inline = toInt(text.replace(labelRe, ''));
                if (inline != null) return inline;
                const parent = node.parentElement;
                if (parent) {
                    const boxes = parent.querySelectorAll('p, span, b, strong, div');
                    for (let j = 0; j < boxes.length; j += 1) {
                        if (boxes[j] === node) continue;
                        const t = (boxes[j].textContent || '').trim();
                        if (t && t.length <= 12 && /\d/.test(t) && !/[a-z]{3,}/i.test(t.replace(/pts?|points?|puntos?/gi, ''))) {
                            const n = toInt(t);
                            if (n != null) return n;
                        }
                    }
                }
            }
        } catch (e) { /* page mid-render */ }
        return null;
    }

    function readSearchCounter() {
        // progress bars and text like "10/200", "10 / 200", "10 of 200"
        // 2.50.0: the 2026 dashboard shows "Desktop 28/30" and "Mobile 0/0".
        // Read those labels first, and never pick a goal card ("Explore on Bing
        // 0/40") as the search counter.
        try {
            const text = document.body ? document.body.innerText || '' : '';
            const dm = text.match(/\bdesktop\b[^\d]{0,12}(\d{1,4})\s*\/\s*(\d{1,4})/i);
            if (dm) return { done: parseInt(dm[1], 10), max: parseInt(dm[2], 10) };
            const bars = document.querySelectorAll('[role="progressbar"]');
            for (let i = 0; i < bars.length; i += 1) {
                const b = bars[i];
                const label = ((b.getAttribute('aria-label') || '') + ' ' + (b.getAttribute('aria-valuetext') || '')).toLowerCase();
                if (!/bing search|searches|search points|búsqueda|buscar|recherche|suche|pesquisa/.test(label)) continue;
                if (/explore|quiz|punch|daily|level|streak|wrapped|smarts|default/.test(label)) continue;
                const max = toInt(b.getAttribute('aria-valuemax'));
                const nowV = toInt(b.getAttribute('aria-valuenow'));
                if (max && max >= 10) return { done: nowV != null ? nowV : 0, max: max };
            }
            const m2 = text.match(/(?:bing search|búsqueda de bing|buscar en bing)[^\d]{0,30}(\d{1,3})\D{1,12}(\d{1,4})/i);
            // 2.58.0: 'Bing Search Streak Day 1 of 7' is a streak, not the search counter.
            if (m2 && !/streak|day|día|jour|tag/i.test(m2[0])) return { done: parseInt(m2[1], 10), max: parseInt(m2[2], 10) };
            const m = text.match(/\b(\d{1,3})\s*\/\s*(\d{1,4})\b/);
            if (m && parseInt(m[2], 10) >= 20 && parseInt(m[2], 10) <= 1000) {
                const around = text.slice(Math.max(0, m.index - 60), m.index + m[0].length + 20).toLowerCase();
                if (!/explore|quiz|daily set|level|punch|wrapped|smarts|default/.test(around)) return { done: parseInt(m[1], 10), max: parseInt(m[2], 10) };
            }
        } catch (e) { /* ignore */ }
        return null;
    }

    function readOffers() {
        try {
            // offer cards: the points badge number inside each card
            const cards = document.querySelectorAll('section#offers [class*="min-h-22"], section#offers .react-aria-Disclosure');
            if (!cards.length) return null;
            let sum = 0; let n = 0;
            for (let i = 0; i < cards.length && i < 40; i += 1) {
                const t = (cards[i].textContent || '');
                // 2.82.0: the 2026 "Your perks" section holds the monthly bonus
                // cards (Bing Star, level bonus, default search bonus) and the
                // sweepstakes card, not offers. The More activities cards are
                // tracked as goals. Skip both.
                if (/earned last month|your perks|bing star bonus|monthly level up bonus|default search bonus|total prize drop|sweepstakes|bonus entries/i.test(t)) continue;
                const m = t.match(/([\d,]{1,7})\s*(?:pts?|points?|puntos?)/i);
                if (m) { const v = toInt(m[1]); if (v != null && v > 0) { sum += v; n += 1; } }
            }
            return n ? sum : null;
        } catch (e) { return null; }
    }

    // ---- 2.22.0: every goal on the page, today's plan, Daily set items ------
    // The dashboard shows goal cards beyond the Daily set: Bing Star, Monthly
    // level-up, Default search, Explore on Bing, Level up activities... Each one
    // is read from the card text: title, progress (x/y or x of y), reward points
    // and status (pending, claim or done). Nothing is hardcoded: a goal that is
    // not on the page is not shown.
    const GOAL_DEFS = [
        { id: 'bing-star', title: 'Bing Star', re: /bing star/i },
        { id: 'monthly-level', title: 'Monthly level-up', re: /monthly level[- ]?up|monthly level|level \d+ (?:perk|bonus|reward)|level up activities/i },
        { id: 'default-search', title: 'Default search', re: /default search|set (?:bing|microsoft) as (?:your )?default|bing as default/i },
        { id: 'daily-set', title: 'Daily set', re: /daily set/i },
        { id: 'explore-bing', title: 'Explore on Bing', re: /explore on bing/i },
        { id: 'level-up', title: 'Level up activities', re: /level up activities/i },
        { id: 'mobile-search', title: 'Mobile search', re: /mobile search/i },
        { id: 'wrapped-quiz', title: 'Wrapped quiz', re: /wrapped quiz/i },
        { id: 'test-your-smarts', title: 'Test your smarts', re: /test your smarts/i },
        { id: 'visual-search', title: 'Visual Search', re: /visual search/i }
    ];
    // 2.77.0: "Unlocks tomorrow" / "Unlocks in 2 days" on a locked card.
    function unlockNoteOf(text) {
        const m = String(text || '').match(/(?:^|[^a-z])unlocks?\s+(tomorrow|in\s+\d+\s+days?)\b/i);
        return m ? 'unlocks ' + m[1].toLowerCase().replace(/\s+/g, ' ') : '';
    }
    function goalStatusOf(text) {
        const t = String(text || '');
        // 2.54.0: negative phrases first: "not completed" is pending, not done.
        if (/\bnot\s+(?:yet\s+)?(?:done|completed|started|finished|earned)\b|\bincomplete\b|\bunfinished\b/i.test(t)) return 'pending';
        // 2.55.0: a card locked by level ("Locked", "Unlock at Silver") is not
        // work for this account today.
        if (/\blocked\b|\bunlocks? (?:at|with|by|when)\b|\bunlocks? (?:tomorrow|in \d+ days?)\b|\brequires? (?:level|silver|gold|member)\b/i.test(t)) return 'locked';
        if (/\bclaim(?:able)?\b|ready to claim/i.test(t)) return 'claim';
        if (/\bcompleted\b|\bdone\b|\bearned\b|\bclaimed\b|✔|✓/i.test(t)) return 'done';
        if (/\bpending\b|\bto do\b|\bavailable\b|\bin progress\b|\bstart(?:ed)?\b/i.test(t)) return 'pending';
        return '';
    }
    function goalFromCardText(text) {
        const raw = String(text == null ? '' : text).replace(/\s+/g, ' ').trim();
        if (!raw || raw.length < 4 || raw.length > 320) return null;
        let def = null;
        for (let i = 0; i < GOAL_DEFS.length; i += 1) { if (GOAL_DEFS[i].re.test(raw)) { def = GOAL_DEFS[i]; break; } }
        const ptsM = raw.match(/(?:earn\s+)?\+?\s*(\d{1,6})\s*(?:pts?|points?|puntos?)\b/i);
        const progM = raw.match(/\b(\d{1,4})\s*(?:\/|of|de)\s*(\d{1,4})\b/i);
        const pctM = !progM ? raw.match(/(\d{1,3})\s*%/) : null;
        const status = goalStatusOf(raw);
        if (!def && !status && !ptsM) return null;
        if (!def && !progM && !ptsM) return null;
        const title = def ? def.title : raw.replace(/(?:earn\s+)?\+?\s*\d{1,6}\s*(?:pts?|points?|puntos?)\b/ig, '').replace(/\b\d{1,4}\s*(?:\/|of|de)\s*\d{1,4}\b/ig, '').replace(/\b(pending|completed|done|claim|available|to do|in progress)\b/ig, '').replace(/[|·:]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 48);
        if (!title || title.length < 3) return null;
        const id = def ? def.id : title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
        if (!id) return null;
        let st = status || 'pending';
        if (progM && parseInt(progM[2], 10) > 0 && parseInt(progM[1], 10) >= parseInt(progM[2], 10) && st !== 'claim') st = 'done';
        // 2.30.0: a goal that reports only a percent ("Default search 93% pending")
        // gets progress done/max 93/100 so the panel shows its live bar.
        if (pctM && parseInt(pctM[1], 10) >= 100 && st !== 'claim') st = 'done';
        return {
            id: id,
            title: title,
            points: ptsM ? parseInt(ptsM[1], 10) : null,
            progress: progM ? { done: parseInt(progM[1], 10), max: parseInt(progM[2], 10) } : (pctM ? { done: Math.min(100, parseInt(pctM[1], 10)), max: 100 } : null),
            status: st
        };
    }
    function parseGoalsFromText(text) {
        const raw = String(text == null ? '' : text).replace(/[\u00a0\u202f]/g, ' ').replace(/[\u2018\u2019]/g, "'");
        const lines = raw.split(/\r?\n/).map(function (l) { return l.replace(/\s+/g, ' ').trim(); }).filter(Boolean);
        const out = [];
        const seen = {};
        const stopRe = /^(available points|today'?s points|daily streak|bing search|searches today|this month|this year|lifetime|ready to claim|desktop|mobile(?!\s*search))\b/i;
        const statusRe = /\b(pending|claim|claimable|completed|done|earned|to do|in progress|not started)\b|✔|✓/i;
        const progRe = /\b\d{1,4}\s*(?:\/|of|de)\s*\d{1,4}\b/;
        const titleRe = /^[A-Za-z][A-Za-z '&:+-]{1,40}$/;
        // 2.50.0: read every card, not only the known names. A known card starts
        // at any matching line. An unknown card ("Wrapped quiz 30 pts pending")
        // starts at a title line (no digits, no status word) and needs a status
        // or a progress bar in its context, so plain offer lines stay out.
        for (let i = 0; i < lines.length && i < 800; i += 1) {
            const line = lines[i];
            if (stopRe.test(line)) continue;
            const def = GOAL_DEFS.find(function (d) { return d.re.test(line); }) || null;
            if (!def && (/\d/.test(line) || !titleRe.test(line) || statusRe.test(line))) continue;
            const ctx = [line];
            for (let k = 1; k <= 4 && i + k < lines.length; k += 1) {
                const nx = lines[i + k];
                if (stopRe.test(nx)) break;
                if (GOAL_DEFS.some(function (g) { return g !== def && g.re.test(nx); })) break;
                ctx.push(nx);
            }
            const joined = ctx.join(' ');
            if (!def && !statusRe.test(joined) && !progRe.test(joined)) continue;
            const g = goalFromCardText(joined);
            if (!g || seen[g.id]) continue;
            seen[g.id] = true;
            if (def) { g.title = def.title; if (def.id === 'daily-set') g.points = null; }
            out.push(g);
        }
        return out;
    }
    // 2.58.0: read the goals from the live /earn page sections. Each section
    // (Streaks, Explore on Bing, Level up activities, Quests, Keep earning)
    // has a title, a progress counter and a grid of cards. The cards carry a
    // clean title and a real status, so the panel shows every goal without
    // the junk the plain text parser made.
    const EARN_SECTIONS = [
        { sel: '#streaks', group: 'Streaks' },
        { sel: '#exploreonbing', group: 'Explore on Bing' },
        { sel: '#levelup', group: 'Level up' },
        { sel: '#quests', group: 'Quests' },
        { sel: '#moreactivities', group: 'Keep earning' },
        { sel: '#microsoft', group: 'Microsoft' }
    ];
    function earnCardTitle(card) {
        if (!card || !card.querySelector) return '';
        const sels = ['h3', 'h2', 'p.text-globalBody2Strong', 'p.line-clamp-3', 'p.line-clamp-2', 'img[alt]'];
        for (let i = 0; i < sels.length; i += 1) {
            let n = null;
            try { n = card.querySelector(sels[i]); } catch (e) { n = null; }
            if (!n) continue;
            const alt = n.getAttribute ? n.getAttribute('alt') : '';
            const t = String(alt || n.textContent || '').replace(/[\u200b-\u200d\ufeff]/g, '').replace(/\s+/g, ' ').trim();
            if (t && t.length >= 2) return t.slice(0, 80);
        }
        return '';
    }
    function earnCardPoints(card, text) {
        if (card && card.querySelectorAll) {
            let nodes = [];
            try { nodes = card.querySelectorAll('p.text-metadata, [class*="text-metadata"]'); } catch (e) { nodes = []; }
            for (let i = 0; i < nodes.length && i < 8; i += 1) {
                const t = String(nodes[i].textContent || '').replace(/\s+/g, ' ').trim();
                const m = t.match(/^\+?\s*(\d{1,5})\s*(?:pts?|points?)?$/i);
                if (m) return parseInt(m[1], 10);
            }
        }
        const raw = String(text || '');
        let m = raw.match(/\+\s*(\d{1,5})\s*(?:pts?|points?)?\b/i);
        if (m) return parseInt(m[1], 10);
        m = raw.match(/(\d{1,5})\s*(?:pts?|points?)\b/i);
        if (m) return parseInt(m[1], 10);
        return null;
    }
    function earnSectionProgress(sec) {
        if (!sec || !sec.querySelectorAll) return null;
        let nodes = [];
        try { nodes = sec.querySelectorAll('p.text-metadata, [class*="text-metadata"]'); } catch (e) { nodes = []; }
        for (let i = 0; i < nodes.length && i < 6; i += 1) {
            const t = String(nodes[i].textContent || '').replace(/\s+/g, ' ').trim();
            const m = t.match(/^(\d{1,4})\s*\/\s*(\d{1,4})$/);
            if (m) return { done: parseInt(m[1], 10), max: parseInt(m[2], 10) };
        }
        return null;
    }
    // 2.66.0: HVA cards (the wallpaper card, the Star bonus) are one-time
    // action cards, not daily Keep earning cards: the report and the app list
    // do not credit them for points. The card link carries "hva=" in the URL.
    function earnCardHva(card) {
        if (!card) return false;
        const hrefs = [];
        try { if (card.getAttribute) { const h = card.getAttribute('href'); if (h) hrefs.push(h); } } catch (e) { /* no attr */ }
        try { if (card.closest) { const a = card.closest('a[href]'); if (a) hrefs.push(a.getAttribute('href') || ''); } } catch (e) { /* no closest */ }
        try {
            if (card.querySelectorAll) {
                const as = card.querySelectorAll('a[href]');
                for (let i = 0; i < as.length && i < 4; i += 1) hrefs.push(as[i].getAttribute('href') || '');
            }
        } catch (e) { /* no links */ }
        for (let i = 0; i < hrefs.length; i += 1) { if (/[?&]hva=/i.test(String(hrefs[i]))) return true; }
        return false;
    }
    function readEarnGoals(doc) {
        const d = doc || document;
        const out = [];
        const seen = {};
        EARN_SECTIONS.forEach(function (def) {
            let sec = null;
            try { sec = d.querySelector(def.sel); } catch (e) { sec = null; }
            if (!sec) return;
            let cards = [];
            try { cards = sec.querySelectorAll('[class*="group/ctrl"]'); } catch (e) { cards = []; }
            const secProg = earnSectionProgress(sec);
            let added = 0;
            for (let i = 0; i < cards.length && i < 60; i += 1) {
                const card = cards[i];
                if (card.closest && card.closest('#ra-host')) continue;
                if (earnCardHva(card)) continue;
                const raw = String(card.textContent || '').replace(/\s+/g, ' ').trim();
                if (!raw || raw.length < 3) continue;
                let title = earnCardTitle(card);
                if (!title && /stamps?/i.test(raw)) title = 'Stamp bonus';
                if (!title) continue;
                // 2.83.0: the dashboard "Your activity" cards (Bing, Daily Set,
                // Edge, Mobile App) are check-in partners, not goals: they show
                // a day count with no points word. The real streak goals come
                // from the flyout check-in data.
                if (def.sel === '#streaks' && /^(?:bing|daily set|edge|mobile app|outlook|visual search|new tab)$/i.test(title) && !/\b(?:pts?|points?)\b/i.test(raw)) continue;
                const points = earnCardPoints(card, raw);
                const key = (title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') + (points != null ? '-' + points : '')).slice(0, 48);
                if (!key || seen[key]) continue;
                seen[key] = true;
                let status = 'pending';
                let progress = null;
                // Progress from the card meta ("4/4 tasks", "Day 1/7", "Search: 1/1").
                let metas = [];
                try { metas = card.querySelectorAll('p.text-metadata, [class*="text-metadata"]'); } catch (e) { metas = []; }
                let taskProg = null;
                let dayProg = null;
                let todayProg = null;
                for (let k = 0; k < metas.length && k < 10; k += 1) {
                    const mt = String(metas[k].textContent || '').replace(/\s+/g, ' ').trim();
                    let mm = mt.match(/^(\d{1,4})\s*\/\s*(\d{1,4})\s*(?:tasks?|steps?)$/i);
                    if (mm && !taskProg) taskProg = { done: parseInt(mm[1], 10), max: parseInt(mm[2], 10) };
                    mm = mt.match(/^Day\s+(\d{1,3})\s*\/\s*(\d{1,3})$/i);
                    if (mm && !dayProg) dayProg = { done: parseInt(mm[1], 10), max: parseInt(mm[2], 10) };
                    mm = mt.match(/^(?:Search|Activity|Check-in|Browse|Visual search|Outlook|New tab):\s*(\d{1,3})\s*\/\s*(\d{1,3})$/i);
                    if (mm && !todayProg) todayProg = { done: parseInt(mm[1], 10), max: parseInt(mm[2], 10) };
                }
                const sm = raw.match(/Day\s+(\d{1,3})\s+of\s+(\d{1,3})/i);
                if (sm) dayProg = { done: parseInt(sm[1], 10), max: parseInt(sm[2], 10) };
                progress = taskProg || dayProg || null;
                if (taskProg && taskProg.max > 0 && taskProg.done >= taskProg.max) status = 'done';
                if (/stamps?/i.test(raw) && !points) {
                    let bar = null;
                    try { bar = card.querySelector('[role="progressbar"]'); } catch (e) { bar = null; }
                    if (bar) {
                        const now = parseInt(bar.getAttribute('aria-valuenow') || '0', 10);
                        const max = parseInt(bar.getAttribute('aria-valuemax') || '0', 10);
                        if (max > 0) { progress = { done: now, max: max }; status = now >= max ? 'done' : 'pending'; }
                    }
                }
                // 2.68.0: the card text has no space between the points and
                // the label ("+10Unlocks tomorrow", "10Completed"), so the
                // label starts after any non-letter, not only a word boundary.
                const wb = '(?:^|[^a-z])';
                if (new RegExp(wb + 'completed\\b|' + wb + 'done\\b|' + wb + 'claimed\\b', 'i').test(raw)) status = 'done';
                if (new RegExp(wb + 'claim\\b|' + wb + 'ready to claim\\b', 'i').test(raw)) status = 'claim';
                if (new RegExp(wb + 'in progress\\b|' + wb + 'started\\b', 'i').test(raw)) status = 'pending';
                if (new RegExp(wb + 'unlocks? tomorrow\\b|' + wb + 'blocked\\b|' + wb + 'unlock (?:at|with|by|when)\\b', 'i').test(raw)) status = 'locked';
                // 2.78.0: "Unlocks in 2 days" is a locked card too, not work for today.
                if (new RegExp(wb + 'unlocks? in \\d+ days?\\b', 'i').test(raw)) status = 'locked';
                // Streak cards: today's step ("Search: 1/1", "Check-in: 0/1") is
                // the real status; the "Day X of Y streak completed" line is
                // template text and can say completed with 0 days done.
                if (todayProg) status = todayProg.max > 0 && todayProg.done >= todayProg.max ? 'done' : 'pending';
                else if (dayProg && !taskProg) status = dayProg.done >= 1 ? 'done' : 'pending';
                // 2.60.0: Keep earning promo cards (sweepstakes, bonus entries)
                // carry no points and no progress: they are ads, not goals.
                if (def.sel === '#moreactivities' && points == null && !progress && status === 'pending') continue;
                // 2.75.0: a quest card links to /earn/quest/<id>. Keep the id
                // so the goals list can show a quest that is waiting for its
                // next look (no step open now).
                let offerId = '';
                try {
                    const href = card.getAttribute ? String(card.getAttribute('href') || '') : '';
                    const qm = /\/earn\/quest\/([A-Za-z0-9_%.-]+)/.exec(href);
                    if (qm) { try { offerId = decodeURIComponent(qm[1]); } catch (e) { offerId = qm[1]; } }
                } catch (e) { offerId = ''; }
                const goal = { id: 'earn-' + key, title: title, points: points, progress: progress, status: status, group: def.group };
                if (offerId) goal.offerId = offerId;
                const unlockNote = typeof unlockNoteOf === 'function' ? unlockNoteOf(raw) : '';
                if (unlockNote) goal.unlockNote = unlockNote;
                out.push(goal);
                added += 1;
            }
            if (!added && secProg && secProg.max > 0) {
                const id = 'earn-' + def.sel.replace(/[^a-z0-9]+/gi, '');
                if (!seen[id]) {
                    seen[id] = true;
                    out.push({ id: id, title: def.group, points: null, progress: { done: secProg.done, max: secProg.max }, status: secProg.done >= secProg.max ? 'done' : 'pending', group: def.group });
                }
            }
        });
        return out;
    }
    function readGoalsFromPage(doc) {
        const d = doc || document;
        const out = [];
        const seen = {};
        const add = function (g) { if (!g || !g.id || seen[g.id]) return; seen[g.id] = true; out.push(g); };
        // 2.58.0: the live /earn page sections first: clean titles, real
        // progress and every goal (streaks, Explore, Level up, Quests, Keep
        // earning). When they give goals, the old selectors and the plain text
        // parser are skipped so no junk goal gets in.
        let earn = [];
        try { earn = readEarnGoals(d); } catch (e) { earn = []; }
        if (earn.length) { earn.forEach(add); return out; }
        // 2.83.0: the 2026 dashboard has no goal cards: its "Your activity"
        // cards are check-in partners, not goals. The goals come from the
        // live numbers (goalsForDisplay).
        if (d.querySelector('#streaks') && d.querySelector('#dailyset')) return out;
        const sels = ['section#offers [class*="card" i]', 'section#offers .react-aria-Disclosure', '#moreactivities a[data-rac]', '#moreactivities [class*="card" i]', '[class*="goal" i][class*="card" i]', '[data-testid*="goal" i]', '[class*="earn" i] [class*="card" i]'];
        let nodes = [];
        try { nodes = d.querySelectorAll(sels.join(', ')); } catch (e) { nodes = []; }
        for (let i = 0; i < nodes.length && i < 120; i += 1) {
            const node = nodes[i];
            if (node.closest && node.closest('#ra-host')) continue;
            let nested = null;
            try { nested = node.querySelector && node.querySelector('[class*="card" i], [data-testid*="card" i]'); } catch (e) { nested = null; }
            if (nested) continue;
            add(goalFromCardText(node.textContent || ''));
        }
        try {
            const pageTxt = d.body && d.body.innerText ? d.body.innerText : '';
            parseGoalsFromText(pageTxt).forEach(add);
        } catch (e) { /* page mid-render */ }
        return out;
    }
    // ---- 2.29.0: live totals, new-goal watch, claim balance check ----------
    // Live totals the panel shows: balance, today's points, goals done out of
    // the goals read, ready to claim. Only fields the account really provided.
    function totalsFromStats(st) {
        if (!st) return null;
        const goals = goalsForDisplay(st);
        const num = function (v) { const n = Number(v); return v != null && Number.isFinite(n) ? n : null; };
        return {
            balance: num(st.points),
            today: num(st.today),
            claimable: num(st.claimable),
            goalsDone: goals.filter(function (g) { return g.status === 'done' || g.status === 'claim'; }).length,
            goalsTotal: goals.length,
            at: Number(st.at) || 0
        };
    }
    function totalsLine(st) {
        const t = totalsFromStats(st);
        if (!t) return '';
        const parts = [];
        if (t.balance != null) parts.push('balance ' + fmtPts(t.balance));
        if (t.today != null) parts.push('today ' + fmtPts(t.today));
        if (t.goalsTotal) parts.push('goals ' + t.goalsDone + '/' + t.goalsTotal);
        if (t.claimable != null) parts.push('ready ' + fmtPts(t.claimable));
        return parts.join(' · ');
    }
    // Goal watch: the first time a goal id or Daily set card is seen it is
    // remembered; any id never seen before is reported as new. Goals that
    // vanish from the page stay remembered so they are not "new" twice.
    function goalWatch(seen, goals, now) {
        const prev = seen && typeof seen === 'object' && seen.items && typeof seen.items === 'object' ? seen.items : {};
        const items = {};
        const fresh = [];
        (Array.isArray(goals) ? goals : []).forEach(function (g) {
            if (!g || !g.id) return;
            const id = String(g.id).slice(0, 80);
            const old = prev[id];
            const at = old && Number(old.firstSeen) > 0 ? Number(old.firstSeen) : now;
            items[id] = { title: String(g.title || (old && old.title) || id).slice(0, 80), firstSeen: at, lastSeen: now };
            if (!old) fresh.push({ id: id, title: items[id].title, at: now });
        });
        Object.keys(prev).forEach(function (id) { if (!items[id]) items[id] = prev[id]; });
        const keys = Object.keys(items);
        if (keys.length > 80) {
            keys.sort(function (a, b) { return (Number(items[a].lastSeen) || 0) - (Number(items[b].lastSeen) || 0); });
            keys.slice(0, keys.length - 80).forEach(function (id) { delete items[id]; });
        }
        return { seen: { items: items }, fresh: fresh };
    }
    let goalWatchBusy = false;
    // First sighting is the baseline (no news). After that, every new goal id
    // lands in state.goalNews for today and in the status line.
    function noteGoals(goals, now) {
        if (goalWatchBusy) return [];
        const ts = now || Date.now();
        let prev = null;
        try { prev = readJsonKey(GOALS_SEEN_KEY, null); } catch (e) { prev = null; }
        const res = goalWatch(prev, goals, ts);
        goalWatchBusy = true;
        try {
            if (!prev) { writeJsonKey(GOALS_SEEN_KEY, res.seen); return []; }
            if (!res.fresh.length) return [];
            writeJsonKey(GOALS_SEEN_KEY, res.seen);
            const day = todayKey();
            const freshIds = {};
            res.fresh.forEach(function (f) { freshIds[f.id] = true; });
            const kept = (Array.isArray(state.goalNews) ? state.goalNews : []).filter(function (n) { return n && n.day === day && n.id && !freshIds[n.id]; });
            res.fresh.forEach(function (f) { kept.unshift({ id: f.id, title: f.title, at: f.at, day: day }); });
            state.goalNews = kept.slice(0, 5);
            save();
            const names = res.fresh.map(function (f) { return f.title; }).join(', ');
            try { flashStatus('New goal: ' + names); } catch (e) { /* panel not ready */ }
            try { notify('Rewards Automator', 'New goal detected: ' + names); } catch (e) { /* optional */ }
            return res.fresh;
        } finally {
            goalWatchBusy = false;
        }
    }
    // Claim balance check: a claim counts as verified only when the balance
    // really went up; the delta is compared with the pending points when known.
    function claimBalanceCheck(before, after, pendingPoints, claimableDropped) {
        const b = before != null && Number.isFinite(Number(before)) ? Number(before) : null;
        const a = after != null && Number.isFinite(Number(after)) ? Number(after) : null;
        const exp = pendingPoints != null && Number(pendingPoints) > 0 ? Number(pendingPoints) : null;
        if (b == null || a == null) return { ok: false, verified: false, delta: null, expected: exp, exact: false, text: 'balance not read' };
        const delta = a - b;
        if (delta > 0) {
            const exact = exp != null && delta === exp;
            // 2.54.0: verified only when the rise matches the pending points, or
            // covers them and the claimable counter went down. Any other rise
            // (a search, another activity) is not proof of this claim.
            const covered = exp != null && delta >= exp && claimableDropped === true;
            const verified = exact || covered;
            let text = 'balance +' + fmtPts(delta);
            if (exp == null) text += ' · pending unknown';
            else if (exact) text += ' · matches ' + fmtPts(exp) + ' pending';
            else if (verified) text += ' · covers ' + fmtPts(exp) + ' pending';
            else text += ' · ' + fmtPts(exp) + ' was pending, does not match';
            return { ok: true, verified: verified, delta: delta, expected: exp, exact: exact, text: text };
        }
        return { ok: false, verified: false, delta: delta, expected: exp, exact: false, text: delta === 0 ? 'balance unchanged' : 'balance ' + fmtPts(delta) };
    }
    // Goals shown in the panel: every goal read from the page plus the Daily set
    // progress the counters know, without duplicates. 2.58.0: all the goals,
    // including the streaks, the stamp bonus and the streak bonus.
    function goalsForDisplay(st) {
        const list = Array.isArray(st && st.goals) ? st.goals.map(function (g) { const o = { id: g.id, title: g.title, points: g.points != null ? g.points : null, progress: g.progress ? { done: g.progress.done, max: g.progress.max } : null, status: g.status || 'pending', group: g.group || '' }; if (g.offerId) o.offerId = String(g.offerId); if (g.unlockNote) o.unlockNote = String(g.unlockNote); return o; }) : [];
        const has = function (id) { return list.some(function (g) { return g.id === id; }); };
        const hasTitle = function (title) { const t = String(title || '').toLowerCase(); return list.some(function (g) { return String(g.title || '').toLowerCase() === t; }); };
        const done = st && st.dailySetDone != null ? Number(st.dailySetDone) : (st && st.dailySet != null ? Number(st.dailySet) : null);
        const max = st && st.dailySetMax != null ? Number(st.dailySetMax) : null;
        if (max && max >= 2) {
            const hit = list.find(function (g) { return g.id === 'daily-set'; });
            if (hit) { hit.progress = { done: done || 0, max: max }; if (hit.status !== 'claim') hit.status = (done || 0) >= max ? 'done' : 'pending'; }
            else list.unshift({ id: 'daily-set', title: 'Daily set', points: null, progress: { done: done || 0, max: max }, status: (done || 0) >= max ? 'done' : 'pending', group: '' });
        }
        // 2.46.0: More activities and punch cards from the live API list.
        const bmax = st && st.bonusMax != null ? Number(st.bonusMax) : 0;
        if (bmax >= 1) {
            const bdone = Math.max(0, Math.min(bmax, st.bonusDone != null ? Number(st.bonusDone) : 0));
            const hitB = list.find(function (g) { return g.id === 'more-activities'; });
            const bStatus = bdone >= bmax ? 'done' : 'pending';
            if (hitB) { hitB.progress = { done: bdone, max: bmax }; if (hitB.status !== 'claim') hitB.status = bStatus; }
            else list.push({ id: 'more-activities', title: 'More activities', points: null, progress: { done: bdone, max: bmax }, status: bStatus, group: '' });
        }
        const pmax = st && st.punchMax != null ? Number(st.punchMax) : 0;
        if (pmax >= 1) {
            const pdone = Math.max(0, Math.min(pmax, st.punchDone != null ? Number(st.punchDone) : 0));
            const hitP = list.find(function (g) { return g.id === 'punch-cards'; });
            const pStatus = pdone >= pmax ? 'done' : 'pending';
            if (hitP) { hitP.progress = { done: pdone, max: pmax }; if (hitP.status !== 'claim') hitP.status = pStatus; }
            else list.push({ id: 'punch-cards', title: 'Punch cards', points: null, progress: { done: pdone, max: pmax }, status: pStatus, group: '' });
        }
        // 2.59.0: Explore on Bing cards from the flyout when the page has no
        // goal card for them (Bing pages). The flyout knows the lock state.
        // 2.60.0: the /earn card text does not say "Unlocks tomorrow", so the
        // flyout lock state also fixes a page goal with the same title.
        const exCards = Array.isArray(st && st.exploreCards) && st.exploreCards.length ? st.exploreCards : (st && st.exploreReport && Array.isArray(st.exploreReport.cards) ? st.exploreReport.cards : []);
        exCards.forEach(function (c) {
            if (!c || !c.title) return;
            const t = String(c.title).toLowerCase();
            const hit = list.find(function (g) { return String(g.title || '').toLowerCase() === t; });
            if (hit) {
                if (c.complete) hit.status = 'done';
                else if (c.unlocked === false && hit.status !== 'done') hit.status = 'locked';
                // 2.84.0: the flyout says when the next cards open.
                if (hit.status === 'locked' && c.unlocked === false && !hit.unlockNote && c.unlockNote) hit.unlockNote = String(c.unlockNote);
                return;
            }
            const id = 'explore-' + String(c.offerId || c.title).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40);
            if (has(id)) return;
            const status = c.complete ? 'done' : (c.unlocked === false ? 'locked' : 'pending');
            const goal = { id: id, title: c.title, points: Number(c.points) > 0 ? Number(c.points) : null, progress: null, status: status, group: 'Explore on Bing' };
            if (status === 'locked' && c.unlockNote) goal.unlockNote = String(c.unlockNote);
            list.push(goal);
        });
        // 2.62.0: the Keep earning cards from the flyout (Bing pages have no
        // goal cards for them). A page goal with the same title and points
        // wins, so nothing shows twice on /earn.
        const moreOffers = Array.isArray(st && st.moreOffers) ? st.moreOffers : [];
        moreOffers.forEach(function (o) {
            if (!o || !o.offerId || !o.title) return;
            const t = String(o.title).toLowerCase();
            const pts = Number(o.points) || 0;
            const hit = list.find(function (g) { return String(g.title || '').toLowerCase() === t && (g.points == null || Number(g.points) === pts); });
            if (hit) { if (o.complete) hit.status = 'done'; return; }
            const id = 'more-' + String(o.offerId).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 80);
            if (has(id)) return;
            list.push({ id: id, title: o.title, points: pts > 0 ? pts : null, progress: null, status: o.complete ? 'done' : 'pending', group: 'Keep earning' });
        });
        // 2.63.0: the read-to-earn task from the app channel (dapi).
        if (st && st.dapi && st.dapi.read && Number(st.dapi.read.max) > 0 && !has('dapi-read') && !hasTitle('Read to earn')) {
            const rd = Number(st.dapi.read.done) || 0;
            const rm = Number(st.dapi.read.max) || 0;
            list.push({ id: 'dapi-read', title: 'Read to earn', points: rm, progress: { done: rd, max: rm }, status: rd >= rm ? 'done' : 'pending', group: 'Keep earning' });
        }
        // 2.58.0: streak goals from the RSC streaks (or the flyout check-in
        // partners when the page has no streaks payload). A page card with the
        // same title wins, so nothing shows twice.
        const streaks = Array.isArray(st && st.streaks) ? st.streaks : [];
        const streakNames = { bing: 'Bing Search Streak', dailyset: 'Daily Set Streak', daily_set: 'Daily Set Streak', dset: 'Daily Set Streak', bingapp: 'Bing App Streak', app: 'Bing App Streak', sapphire: 'Bing App Streak', edge: 'Edge Browsing Streak', visualsearch: 'Visual Search Streak', visual: 'Visual Search Streak', outlook: 'Outlook Streak', ntp: 'New Tab Streak' };
        const addStreak = function (key, title, doneDays, totalDays, doneToday, enabled, prize) {
            const id = 'streak-' + key;
            if (has(id)) return;
            const maxD = Number(totalDays) || 0;
            const doneD = Math.max(0, Math.min(maxD || 999, Number(doneDays) || 0));
            const status = enabled === false ? 'off' : (doneToday ? 'done' : 'pending');
            const hit = list.find(function (g) { return String(g.title || '').toLowerCase() === String(title || '').toLowerCase(); });
            if (hit) {
                // 2.60.0: a page card with no day count ("How to activate")
                // gets the progress and the prize from the streak data.
                if (!hit.progress && maxD > 0) hit.progress = { done: doneD, max: maxD };
                // 2.67.0: the /earn card shows the next step points (5, 30);
                // the goal prize is the last step (100, 120). The prize wins
                // when it is bigger.
                if (prize > 0 && (hit.points == null || Number(hit.points) < prize)) hit.points = prize;
                // 2.67.0: a streak that is turned off shows as off, not pending.
                if (status === 'off' && hit.status !== 'done') hit.status = 'off';
                if (hit.status === 'pending' && status === 'done') hit.status = 'done';
                return;
            }
            const goal = { id: id, title: title, points: prize > 0 ? prize : null, progress: maxD > 0 ? { done: doneD, max: maxD } : null, status: status, group: 'Streaks' };
            // 2.67.0: keep the Streaks group together on /earn: a new streak
            // goes after the last Streaks goal, not at the end of the list.
            let at = -1;
            for (let i = list.length - 1; i >= 0; i -= 1) { if (list[i].group === 'Streaks') { at = i; break; } }
            if (at >= 0) list.splice(at + 1, 0, goal); else list.push(goal);
        };
        if (streaks.length) {
            streaks.forEach(function (s) {
                if (!s || !s.partner) return;
                const key = String(s.partner).toLowerCase();
                const title = streakNames[key] || (key.charAt(0).toUpperCase() + key.slice(1) + ' Streak');
                const pts = Array.isArray(s.dailyPoints) && s.dailyPoints.length ? Number(s.dailyPoints[s.dailyPoints.length - 1]) : 0;
                addStreak(key, title, s.completedDays, s.totalDays, s.isCurrentDayCompleted === true, s.isEnabled !== false, pts);
            });
        } else if (Array.isArray(st && st.checkIn)) {
            st.checkIn.forEach(function (p) {
                if (!p || !p.key) return;
                // 2.85.0: skip the partners that are not offered for this
                // account (Outlook, Visual Search), like the RSC streaks do.
                if (p.offered === false) return;
                const key = String(p.key).toLowerCase();
                const title = streakNames[key] || String(p.label || key).replace(/\([^)]*\)/g, '').trim() || (key + ' streak');
                const step = Number(p.step) || 0;
                const days = p.done === true ? step : Math.max(0, step - 1);
                addStreak(key, title, days, p.total, p.done === true, p.enabled !== false, Number(p.prize) || 0);
            });
        }
        // 2.84.0: the Daily Set check-in partner can stay 0/3 for a while
        // even when the 3 Daily set cards are done. Say so on the goal row.
        if (done != null && max != null && max >= 2 && done >= max) {
            const dsGoal = list.find(function (g) { return String(g.title || '').toLowerCase() === 'daily set streak'; });
            if (dsGoal && dsGoal.status === 'pending') {
                dsGoal.note = 'cards done';
                dsGoal.noteTitle = 'The Daily set cards are done today. Microsoft marks the Daily Set check-in partner; it can stay 0/3 for a while.';
            }
        }
        if (st && st.stamps && Number(st.stamps.max) > 0 && !has('stamps')) {
            const sd = Number(st.stamps.done) || 0;
            const sm = Number(st.stamps.max) || 0;
            const sp = Number(st.stamps.points) || null;
            const hitS = list.find(function (g) { return String(g.title || '').toLowerCase() === 'stamp bonus'; });
            if (hitS) {
                // 2.67.0: the /earn card has no points; the flyout stamps do.
                if (hitS.points == null && sp) hitS.points = sp;
                if (!hitS.progress) hitS.progress = { done: sd, max: sm };
                if (hitS.status === 'pending' && sd >= sm) hitS.status = 'done';
            } else {
                list.push({ id: 'stamps', title: 'Stamp bonus', points: sp, progress: { done: sd, max: sm }, status: sd >= sm ? 'done' : 'pending', group: 'Streaks' });
            }
        }
        if (st && st.streakBonus && Number(st.streakBonus.total) > 0 && !has('streak-bonus') && !hasTitle('Streak bonus')) {
            const bd = Number(st.streakBonus.done) || 0;
            const bt = Number(st.streakBonus.total) || 0;
            const bonusGoal = { id: 'streak-bonus', title: 'Streak bonus', points: Number(st.streakBonus.points) || null, progress: { done: bd, max: bt }, status: bd >= bt ? 'done' : 'pending', group: 'Streaks' };
            let at = -1;
            for (let i = list.length - 1; i >= 0; i -= 1) { if (list[i].group === 'Streaks') { at = i; break; } }
            if (at >= 0) list.splice(at + 1, 0, bonusGoal); else list.push(bonusGoal);
        }
        // 2.62.0: the Level up tasks from level_info (the hva_* fields). A
        // page goal with the same title gets the progress filled.
        const levelTasks = Array.isArray(st && st.levelTasks) ? st.levelTasks : [];
        levelTasks.forEach(function (t) {
            if (!t || !t.key || !t.title) return;
            const id = 'level-' + String(t.key).toLowerCase().replace(/[^a-z0-9]+/g, '-');
            if (has(id)) return;
            const title = String(t.title).toLowerCase();
            const hit = list.find(function (g) { return String(g.title || '').toLowerCase() === title; });
            if (hit) {
                if (!hit.progress && Number(t.max) > 0) hit.progress = { done: Number(t.done) || 0, max: Number(t.max) };
                if (t.complete && hit.status !== 'done') hit.status = 'done';
                return;
            }
            list.push({ id: id, title: t.title, points: null, progress: Number(t.max) > 0 ? { done: Number(t.done) || 0, max: Number(t.max) } : null, status: t.complete ? 'done' : 'pending', group: 'Level up' });
        });
        // 2.66.0: the monthly bonuses from level_info: the level bonus and the
        // default search engine bonus. A page goal with the same title wins.
        const mb = st && st.monthlyBonuses ? st.monthlyBonuses : null;
        const addBonus = function (id, title, points, done) {
            if (!(points > 0)) return;
            const hit = list.find(function (g) { return String(g.title || '').toLowerCase() === title.toLowerCase(); });
            if (hit) {
                if (hit.points == null) hit.points = points;
                if (done && hit.status !== 'done') hit.status = 'done';
                return;
            }
            if (has(id)) return;
            const goal = { id: id, title: title, points: points, progress: null, status: done ? 'done' : 'pending', group: 'Level up' };
            let at = -1;
            for (let i = list.length - 1; i >= 0; i -= 1) { if (list[i].group === 'Level up') { at = i; break; } }
            if (at >= 0) list.splice(at + 1, 0, goal); else list.push(goal);
        };
        if (mb && mb.level) addBonus('level-bonus', 'Level bonus', Number(mb.level.points) || 0, mb.level.done === true);
        if (mb && mb.dse) addBonus('dse-bonus', 'Default search engine bonus', Number(mb.dse.points) || 0, mb.dse.done === true);
        // 2.60.0: the 2026 Star bonus (monthly, up to 3500 pts for Gold).
        // 2.66.0: fall back to the level_info fields when the flyout card is
        // missing.
        // 2.68.0: the month's Star bonus is final when level_info says
        // COMPLETE (the dashboard shows "Earned last month: 50/3,500"), so
        // the goal is done even when the progress is under the max.
        const starDone = !!(mb && mb.star && mb.star.done === true);
        const star = st && st.starBonus && Number(st.starBonus.max) > 0 ? st.starBonus : (mb && mb.star && Number(mb.star.points) > 0 ? { done: Number(mb.star.progress) || 0, max: Number(mb.star.points) || 0, text: '' } : null);
        if (star && !has('star-bonus') && !hasTitle('Star bonus')) {
            const sd = Number(star.done) || 0;
            const sm = Number(star.max) || 0;
            const starGoal = { id: 'star-bonus', title: 'Star bonus', points: sm, progress: { done: sd, max: sm }, status: (sd >= sm || starDone) ? 'done' : 'pending', group: 'Level up' };
            let at = -1;
            for (let i = list.length - 1; i >= 0; i -= 1) { if (list[i].group === 'Level up') { at = i; break; } }
            if (at >= 0) list.splice(at + 1, 0, starGoal); else list.push(starGoal);
        } else if (starDone) {
            const hitStar = list.find(function (g) { return String(g.title || '').toLowerCase() === 'star bonus'; });
            if (hitStar && hitStar.status !== 'done') hitStar.status = 'done';
        }
        // 2.68.0: the level-up activities done this month, the same count the
        // /earn header shows ("Level up activities 6/2").
        // 2.71.0: it joins the other Level up goals instead of the end of the
        // list, so the panel shows one Level up group (no second header after
        // Keep earning).
        if (mb && mb.actions && Number(mb.actions.need) > 0 && !has('level-actions') && !hasTitle('Level up activities')) {
            const ad = Number(mb.actions.done) || 0;
            const an = Number(mb.actions.need) || 0;
            const actGoal = { id: 'level-actions', title: 'Level up activities', points: null, progress: { done: ad, max: an }, status: ad >= an ? 'done' : 'pending', group: 'Level up' };
            let at = -1;
            for (let i = list.length - 1; i >= 0; i -= 1) { if (list[i].group === 'Level up') { at = i; break; } }
            if (at >= 0) list.splice(at + 1, 0, actGoal); else list.push(actGoal);
        }
        // 2.75.0: a quest that is waiting for its next look (no step open
        // now, the steps unlock 24 hours after the step before) shows as
        // waiting, with the time of the next look. st.punchWait holds only
        // the waits still in the future (punchWaitNow).
        const pw = st && st.punchWait && typeof st.punchWait === 'object' ? st.punchWait : null;
        if (pw) {
            list.forEach(function (g) {
                if (!g.offerId || g.status !== 'pending') return;
                const at = Number(pw[g.offerId]) || 0;
                if (at > 0) { g.status = 'waiting'; g.waitAt = at; }
            });
        }
        // 2.76.0: the next step of each quest, from the last quest page read
        // (st.questSteps = questStepsNow()). The row shows "next: <step>".
        const qs = st && st.questSteps && typeof st.questSteps === 'object' ? st.questSteps : null;
        if (qs) {
            list.forEach(function (g) {
                if (!g.offerId) return;
                const info = qs[g.offerId];
                if (!info) return;
                if (info.next) g.nextStep = String(info.next).slice(0, 80);
                g.stepCounts = { done: Number(info.done) || 0, open: Number(info.open) || 0, locked: Number(info.locked) || 0 };
            });
        }
        // 2.73.0: one group order on every page. The flyout on Bing pages
        // lists Explore on Bing, Keep earning, Streaks and Level up in a
        // different order than the /earn page, so the panel showed the same
        // goals in a different order on each page. The list now always reads
        // Daily set, Streaks, Explore on Bing, Level up, Quests, Keep earning,
        // Microsoft, and any other group last. The sort is stable, so the
        // goals inside a group keep their order.
        const groupOrder = ['', 'Streaks', 'Explore on Bing', 'Level up', 'Quests', 'Keep earning', 'Microsoft'];
        const groupRank = function (g) { const at = groupOrder.indexOf(String((g && g.group) || '')); return at < 0 ? groupOrder.length : at; };
        list.sort(function (a, b) { return groupRank(a) - groupRank(b); });
        return list;
    }
    // Today's plan: what is left today, computed only from live numbers.
    function planActions(st) {
        if (!st) return null;
        const out = { searches: null, dailySet: null, claim: null, pointsLeft: null, steps: [] };
        const left = searchesLeft(st);
        if (left != null && left > 0) out.searches = left;
        // 2.53.0: real search points left today (65 of 200 -> 135 pts left).
        const ptsLeft = searchPointsLeft(st);
        if (ptsLeft != null) out.pointsLeft = ptsLeft;
        const dsd = st.dailySetDone != null ? Number(st.dailySetDone) : (st.dailySet != null ? Number(st.dailySet) : null);
        if (st.dailySetMax != null && dsd != null) out.dailySet = Math.max(0, Number(st.dailySetMax) - dsd);
        if (st.claimable != null && Number(st.claimable) > 0) out.claim = Number(st.claimable);
        if (out.pointsLeft != null && out.pointsLeft > 0) out.steps.push(fmtPts(out.pointsLeft) + ' pts left');
        if (out.searches) out.steps.push(out.searches + (out.searches === 1 ? ' search' : ' searches'));
        if (out.dailySet) out.steps.push(out.dailySet + ' daily set ' + (out.dailySet === 1 ? 'card' : 'cards'));
        const bopen = st.bonusOpen != null ? Number(st.bonusOpen) : 0;
        if (bopen > 0) out.steps.push(bopen + ' more ' + (bopen === 1 ? 'activity' : 'activities'));
        const popen = st.punchOpen != null ? Number(st.punchOpen) : 0;
        if (popen > 0) out.steps.push(popen + ' punch ' + (popen === 1 ? 'card' : 'cards'));
        // 2.60.0: the open Explore on Bing cards are part of today's plan.
        const exOpen = Array.isArray(st.exploreCards) ? st.exploreCards.filter(function (c) { return c && !c.complete && c.unlocked !== false; }).length : 0;
        if (exOpen > 0) out.steps.push(exOpen + ' explore ' + (exOpen === 1 ? 'card' : 'cards'));
        // 2.62.0: the open Keep earning cards are part of today's plan.
        const moreOpen = Array.isArray(st.moreOffers) ? st.moreOffers.filter(function (o) { return o && !o.complete; }).length : 0;
        if (moreOpen > 0) out.steps.push(moreOpen + ' keep earning ' + (moreOpen === 1 ? 'card' : 'cards'));
        if (out.claim) out.steps.push('claim ' + fmtPts(out.claim) + ' pts');
        const pend = goalsForDisplay(st).filter(function (g) { return g.status === 'pending' && g.id !== 'daily-set' && g.id !== 'more-activities' && g.id !== 'punch-cards' && !g.group; });
        if (pend.length) out.steps.push(pend.slice(0, 3).map(function (g) { return g.title; }).join(', '));
        if (st.signedIn === false) out.text = '';
        else if (out.steps.length) out.text = out.steps.join(' · ');
        else if (st.points == null) out.text = 'reading live numbers…';
        else out.text = 'all done for today';
        return out;
    }
    // 2.96.0: how many points each task of the today plan still gives today,
    // from live numbers only. A task with no live points is null.
    function todayPlanPoints(st) {
        const s = st || {};
        const out = { searches: null, dailySet: null, bonus: null, punch: null, explore: null, keep: null, claim: null, read: null };
        const sum = function (list, keepFn) {
            let total = 0;
            let known = false;
            (Array.isArray(list) ? list : []).forEach(function (o) {
                if (!o || !keepFn(o)) return;
                const pts = Number(o.points);
                if (Number.isFinite(pts) && pts > 0) { total += pts; known = true; }
            });
            return known ? Math.round(total) : null;
        };
        const sp = searchPointsLeft(s);
        if (sp != null && Number.isFinite(Number(sp)) && Number(sp) > 0) out.searches = Math.round(Number(sp));
        if (s.dailySetPointsLeft != null && Number.isFinite(Number(s.dailySetPointsLeft))) {
            if (Number(s.dailySetPointsLeft) > 0) out.dailySet = Math.round(Number(s.dailySetPointsLeft));
        } else if (Array.isArray(s.dailySetCards)) {
            out.dailySet = sum(s.dailySetCards, function (c) { return !c.done; });
        }
        out.bonus = sum(s.bonusOffers, function (o) { return !o.complete && (typeof bonusOfferBase !== 'function' || bonusOfferBase(o)); });
        out.punch = sum(s.punchCards, function (c) { return !c.complete && !c.locked; });
        out.explore = sum(s.exploreCards, function (c) { return !c.complete && c.unlocked !== false; });
        out.keep = sum(s.moreOffers, function (o) { return !o.complete; });
        if (s.claimable != null && Number.isFinite(Number(s.claimable)) && Number(s.claimable) > 0) out.claim = Math.round(Number(s.claimable));
        if (s.dapi && s.dapi.read && Number(s.dapi.read.max) > 0) {
            const left = Math.max(0, Number(s.dapi.read.max) - (Number(s.dapi.read.done) || 0));
            if (Number.isFinite(left) && left > 0) out.read = Math.round(left);
        }
        return out;
    }
    // 2.96.0: the today plan reads biggest points first. Tasks with no live
    // points keep their order after the ones with points.
    function planByPoints(items) {
        return (Array.isArray(items) ? items : []).map(function (it, i) { return { it: it, i: i }; }).sort(function (a, b) {
            const pa = a.it && Number(a.it.pts) > 0 ? Number(a.it.pts) : -1;
            const pb = b.it && Number(b.it.pts) > 0 ? Number(b.it.pts) : -1;
            return pb - pa || a.i - b.i;
        }).map(function (x) { return x.it; });
    }
    // 2.92.0: the Simple today plan: what is left to do today and how much is
    // left for the goal. Built from live numbers only. goalInfo is the goal
    // math from paintGoal (missing, days, pace, percent, reached, coupon,
    // reachedWithCoupon) or null when there is no goal.
    // 2.96.0: every task shows how many points it gives (+190 pts) and the
    // list reads biggest points first. Read to earn joins the plan too.
    function todayPlan(st, goalInfo) {
        const s = st || {};
        const out = { items: [], left: 0, goal: null, ready: false, text: '' };
        if (s.signedIn === false) return out;
        out.ready = s.points != null || Number(s.at) > 0;
        const pts = todayPlanPoints(s);
        const add = function (key, text, n) {
            const p = n != null && Number.isFinite(Number(n)) && Number(n) > 0 ? Math.round(Number(n)) : null;
            out.items.push({ key: key, text: text, pts: p, ptsText: p != null ? '+' + fmtPts(p) + ' pts' : '' });
        };
        const left = searchesLeft(s);
        if (left != null && left > 0) add('searches', left + (left === 1 ? ' search' : ' searches'), pts.searches);
        const dsd = s.dailySetDone != null ? Number(s.dailySetDone) : (s.dailySet != null ? Number(s.dailySet) : null);
        if (s.dailySetMax != null && dsd != null) {
            const n = Math.max(0, Number(s.dailySetMax) - dsd);
            if (n > 0) add('dailySet', n + ' daily set ' + (n === 1 ? 'card' : 'cards'), pts.dailySet);
        }
        const bopen = s.bonusOpen != null ? Number(s.bonusOpen) : 0;
        if (bopen > 0) add('bonus', bopen + ' more ' + (bopen === 1 ? 'activity' : 'activities'), pts.bonus);
        const popen = s.punchOpen != null ? Number(s.punchOpen) : 0;
        if (popen > 0) add('punch', popen + ' punch ' + (popen === 1 ? 'card' : 'cards'), pts.punch);
        const exOpen = Array.isArray(s.exploreCards) ? s.exploreCards.filter(function (c) { return c && !c.complete && c.unlocked !== false; }).length : 0;
        if (exOpen > 0) add('explore', exOpen + ' explore ' + (exOpen === 1 ? 'card' : 'cards'), pts.explore);
        const moreOpen = Array.isArray(s.moreOffers) ? s.moreOffers.filter(function (o) { return o && !o.complete; }).length : 0;
        if (moreOpen > 0) add('keep', moreOpen + ' keep earning ' + (moreOpen === 1 ? 'card' : 'cards'), pts.keep);
        if (s.claimable != null && Number(s.claimable) > 0) add('claim', 'claim points', pts.claim);
        if (pts.read != null) add('read', 'read to earn', pts.read);
        const pend = goalsForDisplay(s).filter(function (g) { return g.status === 'pending' && g.id !== 'daily-set' && g.id !== 'more-activities' && g.id !== 'punch-cards' && !g.group; });
        pend.sort(function (a, b) { return (Number(b.points) > 0 ? Number(b.points) : -1) - (Number(a.points) > 0 ? Number(a.points) : -1); });
        pend.slice(0, 4).forEach(function (g) { add('goal-' + g.id, g.title, g.points); });
        out.items = planByPoints(out.items);
        out.left = out.items.length;
        if (goalInfo && goalInfo.name) {
            if (goalInfo.reached) out.goal = { kind: 'reached', text: 'Goal reached', sub: 'you can redeem it now' };
            else if (goalInfo.reachedWithCoupon) out.goal = { kind: 'coupon', text: fmtPts(goalInfo.missing) + ' pts to go', sub: 'ready with your ' + fmtPts(goalInfo.coupon) + ' pts coupon' };
            else {
                const bits = [];
                if (goalInfo.days != null) bits.push('~' + goalInfo.days + (goalInfo.days === 1 ? ' day' : ' days') + (goalInfo.pace ? ' at ' + fmtPts(goalInfo.pace) + '/day' : ''));
                else if (goalInfo.percent != null) bits.push(goalInfo.percent + '%');
                if (goalInfo.coupon > 0) bits.push(fmtPts(goalInfo.coupon) + ' pts coupon');
                out.goal = { kind: 'open', text: fmtPts(goalInfo.missing) + ' pts to go', sub: bits.join(' · ') };
            }
        }
        out.text = out.items.length ? out.items.map(function (it) { return it.text + (it.pts != null ? ' ' + it.ptsText : ''); }).join(' · ') : (out.ready ? 'all done for today' : '');
        return out;
    }
    // 3.0.7: the extra ways to earn points that the Today plan does not list:
    // the streak partners, the level-up tasks, the monthly bonuses, the Bing
    // app check-in, Read to earn and the ready-to-claim points.
    // 3.0.8: the stamp bonus and the streak bonus, a progress bar on the rows
    // that have one, and a do-now button on the rows the script can do right
    // away (claim now, check in, read now, run now).
    const EARN_STREAK_LABELS = { bing: 'Bing search streak', dset: 'Daily set streak', dailyset: 'Daily set streak', daily_set: 'Daily set streak', sapphire: 'Bing app streak', bingapp: 'Bing app streak', app: 'Bing app streak', edge: 'Edge streak', visualsearch: 'Visual search streak', visual: 'Visual search streak', outlook: 'Outlook streak', ntp: 'New tab streak' };
    const EARN_LEVEL_LABELS = { dailyset: 'Daily set 7 days', dailystreaks_bing: 'Bing search 7 days', dailystreaks_mobile: 'Bing app check-in 7 days', dse: 'Bing as default search 14 days', gamepass: 'Xbox Game Pass', mastercard: 'Xbox Mastercard' };
    const EARN_ACT_LABELS = { claim: 'claim now', checkin: 'check in', read: 'read now', run: 'run now', search: 'search now', keep: 'claim now' };
    function earnWays(st) {
        const s = st || {};
        const out = [];
        const add = function (key, label, text, done, pts, hint, pct, act) {
            const p = Number(pts);
            const pc = Number(pct);
            out.push({ key: key, label: label, text: text, done: !!done, pts: Number.isFinite(p) && p > 0 ? Math.round(p) : null, hint: hint || '', pct: pct != null && Number.isFinite(pc) ? Math.max(0, Math.min(100, Math.round(pc))) : null, act: act || '' });
        };
        (Array.isArray(s.checkIn) ? s.checkIn : []).forEach(function (p) {
            if (!p || !p.key || p.offered === false) return;
            const key = String(p.key).toLowerCase();
            const total = Number(p.total) || 0;
            if (!(total > 0)) return;
            const step = Number(p.step) || 0;
            const days = p.done === true ? step : Math.max(0, step - 1);
            const label = EARN_STREAK_LABELS[key] || String(p.label || key).replace(/([^)]*)/g, '').trim() || (key + ' streak');
            add('streak-' + key, label, days + '/' + total + ' days', p.done === true, p.prize, 'Do it every day to keep the streak', days * 100 / total, 'run');
        });
        if (s.stamps && Number(s.stamps.max) > 0) {
            const sd = Number(s.stamps.done) || 0;
            const sm = Number(s.stamps.max) || 0;
            add('stamp', 'Stamp bonus', sd + '/' + sm, sd >= sm, s.stamps.points, 'Search every day to fill the stamp card', sd * 100 / sm, 'run');
        }
        if (s.streakBonus && Number(s.streakBonus.total) > 0) {
            const bd = Number(s.streakBonus.done) || 0;
            const bt = Number(s.streakBonus.total) || 0;
            add('streakbonus', 'Streak bonus', bd + '/' + bt, bd >= bt, s.streakBonus.points, String(s.streakBonus.text || 'Search every day to keep the streak bonus'), bd * 100 / bt, 'run');
        }
        (Array.isArray(s.levelTasks) ? s.levelTasks : []).forEach(function (t) {
            if (!t || !t.key) return;
            const max = Number(t.max) || 0;
            if (!(max > 0)) return;
            const label = EARN_LEVEL_LABELS[String(t.key).toLowerCase()] || String(t.title || t.key);
            add('level-' + t.key, label, (Number(t.done) || 0) + '/' + max, t.complete === true, null, String(t.title || ''), (Number(t.done) || 0) * 100 / max, '');
        });
        const mb = s.monthlyBonuses || null;
        if (mb && mb.level && Number(mb.level.points) > 0) add('month-level', 'Monthly level bonus', mb.level.done ? 'done' : 'open', mb.level.done === true, mb.level.points, 'Earn 750 points in the month', null, '');
        if (mb && mb.dse && Number(mb.dse.points) > 0) add('month-dse', 'Default search bonus', mb.dse.done ? 'done' : 'open', mb.dse.done === true, mb.dse.points, 'Set Bing as your default search engine', null, '');
        if (mb && mb.star && Number(mb.star.points) > 0) {
            const sd = Number(mb.star.progress) || 0;
            const sm = Number(mb.star.points) || 0;
            add('month-star', 'Star bonus', fmtPts(sd) + '/' + fmtPts(sm), mb.star.done === true || sd >= sm, sm, 'Search and earn points all month', sd * 100 / sm, '');
        }
        if (s.dapi && s.dapi.ok) {
            if (s.dapi.checkIn != null) add('app-checkin', 'Bing app check-in', s.dapi.checkIn ? 'done' : 'open', s.dapi.checkIn === true, null, 'Open the Bing app and check in', null, 'checkin');
            if (s.dapi.read && Number(s.dapi.read.max) > 0) {
                const rd = Number(s.dapi.read.done) || 0;
                const rm = Number(s.dapi.read.max) || 0;
                add('read', 'Read to earn', fmtPts(rd) + '/' + fmtPts(rm) + ' pts', rd >= rm, rm - rd > 0 ? rm - rd : null, 'Read articles in the Bing app', rd * 100 / rm, 'read');
            }
        }
        // 3.0.9: the daily searches, Explore on Bing, More activities, punch
        // cards and Keep earning cards join the list, each with its progress
        // and its do-now action.
        const sLeft = (typeof searchesLeft === 'function') ? searchesLeft(s) : null;
        const sPts = (typeof searchPointsLeft === 'function') ? searchPointsLeft(s) : null;
        if (sLeft != null && sPts != null) {
            const dMax = (Number(s.desktopMax) || 0) + (Number(s.mobileMax) || 0);
            const dDone = (Number(s.desktop) || 0) + (Number(s.mobile) || 0);
            add('searches', 'Daily searches', sLeft > 0 ? (sLeft + ' left') : 'done', sLeft === 0, sPts > 0 ? sPts : null, 'Search with Bing to earn points', dMax > 0 ? dDone * 100 / dMax : null, 'search');
        }
        const exList = Array.isArray(s.exploreCards) && s.exploreCards.length ? s.exploreCards : (s.exploreReport && Array.isArray(s.exploreReport.cards) ? s.exploreReport.cards : []);
        if (exList.length) {
            const exOpen = exList.filter(function (c) { return c && !c.complete && c.unlocked !== false; });
            const exPts = exOpen.reduce(function (a, c) { return a + (Number(c.points) || 0); }, 0);
            add('explore', 'Explore on Bing', exOpen.length ? (exOpen.length + ' left') : 'done', exOpen.length === 0, exPts > 0 ? exPts : null, 'Search the card topic on Bing', (exList.length - exOpen.length) * 100 / exList.length, 'run');
        }
        if (Number(s.bonusMax) > 0) {
            const bOpen = s.bonusOpen != null ? Number(s.bonusOpen) : Math.max(0, Number(s.bonusMax) - (Number(s.bonusDone) || 0));
            const bPts = (Array.isArray(s.bonusOffers) ? s.bonusOffers : []).filter(function (o) { return o && !o.complete; }).reduce(function (a, o) { return a + (Number(o.points) || 0); }, 0);
            add('more', 'More activities', bOpen > 0 ? (bOpen + ' left') : 'done', bOpen === 0, bPts > 0 ? bPts : null, 'Open the activity cards on Rewards', (Number(s.bonusDone) || 0) * 100 / Number(s.bonusMax), 'run');
        }
        if (Number(s.punchMax) > 0) {
            const pOpen = s.punchOpen != null ? Number(s.punchOpen) : Math.max(0, Number(s.punchMax) - (Number(s.punchDone) || 0));
            add('punch', 'Punch cards', pOpen > 0 ? (pOpen + ' left') : 'done', pOpen === 0, null, 'Finish the punch card steps', (Number(s.punchDone) || 0) * 100 / Number(s.punchMax), 'run');
        }
        if (Array.isArray(s.moreOffers) && s.moreOffers.length) {
            const kOpen = s.moreOffers.filter(function (o) { return o && !o.complete; });
            const kPts = kOpen.reduce(function (a, o) { return a + (Number(o.points) || 0); }, 0);
            add('keep', 'Keep earning', kOpen.length ? (kOpen.length + ' left') : 'done', kOpen.length === 0, kPts > 0 ? kPts : null, 'Claim the Keep earning cards', (s.moreOffers.length - kOpen.length) * 100 / s.moreOffers.length, 'keep');
        }
        if (s.claimable != null && Number(s.claimable) > 0) add('claim', 'Claim points', 'ready', false, s.claimable, 'Points ready to claim', null, 'claim');
        return out;
    }
    // 3.0.8: the do-now buttons on the More ways to earn card. In the app
    // window the command goes to the app; in the browser it runs right here.
    function earnDoNow(act) {
        const a = String(act || '');
        if (!a) return;
        if (APP_VIEWER) { appCommand(a === 'run' || a === 'search' ? 'start' : (a === 'keep' ? 'claim' : a)); return; }
        if (a === 'claim') { claimTriedAt = 0; try { maybeClaim(); } catch (e) { /* optional */ } return; }
        if (a === 'checkin' || a === 'read') { try { completeDapiOffers(true); } catch (e) { /* optional */ } return; }
        if (a === 'search') { try { if (typeof startRun === 'function') startRun(); } catch (e) { /* optional */ } return; }
        if (a === 'keep') { try { completeDapiOffers(true); } catch (e) { /* optional */ } try { if (typeof completeFlyoutMoreOffers === 'function') completeFlyoutMoreOffers(true); } catch (e) { /* optional */ } return; }
        if (a === 'run') { try { runDailyNow(); } catch (e) { /* optional */ } }
    }
    // 3.0.8: a do-now command from the app window reaches the hidden run
    // through the page store (the app sets ra_run_cmd_v1 with __raStoreSet).
    let runCmdSeen = 0;
    function runAppCommand() {
        if (typeof GM_getValue !== 'function') return;
        let raw = '';
        try { raw = String(GM_getValue('ra_run_cmd_v1', '') || ''); } catch (e) { return; }
        if (!raw) return;
        let o = null;
        try { o = JSON.parse(raw); } catch (e) { return; }
        if (!o || !o.cmd) return;
        const at = Number(o.at) || 0;
        if (at <= runCmdSeen) return;
        const cmd = String(o.cmd);
        if (typeof suspendedNow === 'function' && suspendedNow()) { runCmdSeen = at; return; }
        if (cmd === 'claim') {
            if (!onRewardsHost()) return;
            runCmdSeen = at;
            claimTriedAt = 0;
            try { maybeClaim(); } catch (e) { /* optional */ }
            return;
        }
        runCmdSeen = at;
        if (cmd === 'checkin' || cmd === 'read') { try { completeDapiOffers(true); } catch (e) { /* optional */ } }
        else if (cmd === 'daily') { try { runDailyNow(); } catch (e) { /* optional */ } }
    }
    // 2.97.0: the Simple report card of the day: what the script did today,
    // the points earned and the time saved. Time saved is a rough estimate:
    // how long each task takes by hand (seconds per task).
    const SAVED_SEC = { searches: 20, dailySet: 45, explore: 30, keep: 30, bonus: 45, punch: 45, claim: 15, read: 30, app: 30, appBonus: 30, discovery: 30, protection: 15, other: 30 };
    function actKind(text) {
        const t = String(text || '');
        if (/^Searches:\s*\d+/i.test(t)) return 'searches';
        if (/^Daily set( done)?:/i.test(t)) return 'dailySet';
        if (/^Explore:/i.test(t)) return 'explore';
        if (/^Keep earning( done)?:/i.test(t)) return 'keep';
        if (/^More activity:/i.test(t)) return 'bonus';
        if (/^(Punch card|Quest|App quest):/i.test(t)) return 'punch';
        if (/^Claim$/i.test(t)) return 'claim';
        if (/^Read to earn$/i.test(t)) return 'read';
        if (/^App check-in$/i.test(t)) return 'app';
        if (/^App bonus done:/i.test(t)) return 'appBonus';
        if (/^Discovery$/i.test(t)) return 'discovery';
        if (/^Streak protection on$/i.test(t)) return 'protection';
        return 'other';
    }
    function savedTimeText(sec) {
        const s = Math.max(0, Math.round(Number(sec) || 0));
        if (s <= 0) return '';
        if (s < 60) return '~' + s + 's';
        const m = Math.round(s / 60);
        if (m < 60) return '~' + m + ' min';
        const h = Math.floor(m / 60);
        const r = m % 60;
        return '~' + h + ' h' + (r ? ' ' + r + ' min' : '');
    }
    // 2.99.0: the plain words for a task count, shared by the report card of
    // the day and the weekly report card.
    function actLabel(key, n) {
        const k = String(key || 'other');
        const c = Math.max(0, Number(n) || 0);
        if (k === 'searches') return c + (c === 1 ? ' search' : ' searches');
        if (k === 'dailySet') return c + (c === 1 ? ' daily set card' : ' daily set cards');
        if (k === 'explore') return c + (c === 1 ? ' explore card' : ' explore cards');
        if (k === 'keep') return c + (c === 1 ? ' keep earning card' : ' keep earning cards');
        if (k === 'bonus') return c + (c === 1 ? ' more activity' : ' more activities');
        if (k === 'punch') return c + (c === 1 ? ' punch card' : ' punch cards');
        if (k === 'claim') return c === 1 ? 'claim' : c + ' claims';
        if (k === 'read') return c === 1 ? 'read to earn' : c + ' read to earn';
        if (k === 'app') return c === 1 ? 'app check-in' : c + ' app check-ins';
        if (k === 'appBonus') return c === 1 ? 'app bonus' : c + ' app bonuses';
        if (k === 'discovery') return c === 1 ? 'discovery' : c + ' discoveries';
        if (k === 'protection') return c === 1 ? 'streak protection on' : c + ' streak protection';
        return c === 1 ? 'other task' : c + ' other tasks';
    }
    function dayReport(st, log, runs, claims, history, today) {
        const s = st || {};
        const out = { ready: false, items: [], actions: 0, pts: null, savedSec: 0, savedText: '', dateLabel: '', text: '' };
        if (s.signedIn === false) return out;
        const day = String(today || todayKey());
        const groups = {};
        const add = function (key, count, pts) {
            const g = groups[key] || (groups[key] = { key: key, count: 0, pts: 0, hasPts: false });
            g.count += Math.max(0, Number(count) || 0);
            const p = Number(pts);
            if (Number.isFinite(p) && p > 0) { g.pts += p; g.hasPts = true; }
        };
        let logPts = 0;
        (Array.isArray(log && log.items) ? log.items : []).forEach(function (it) {
            if (!it || it.kind === 'retry' || !it.text) return;
            const kind = actKind(it.text);
            let count = 1;
            if (kind === 'searches') {
                const m = /^Searches:\s*(\d+)/i.exec(String(it.text));
                count = m ? Math.max(1, Number(m[1])) : 1;
            }
            add(kind, count, it.pts);
            logPts += Number(it.pts) || 0;
        });
        const runToday = runs && runs[day] ? runs[day] : null;
        const runDone = runToday ? Math.max(0, Number(runToday.done) || 0) : 0;
        if (runDone > 0) {
            if (!groups.searches) add('searches', runDone, runToday.earned);
            else if (runDone > groups.searches.count) groups.searches.count = runDone;
        }
        const dsDone = s.dailySetDone != null ? Math.max(0, Number(s.dailySetDone) || 0) : 0;
        if (dsDone > 0) {
            if (!groups.dailySet) add('dailySet', dsDone, null);
            else if (dsDone > groups.dailySet.count) groups.dailySet.count = dsDone;
        }
        const claimToday = (Array.isArray(claims) ? claims : []).filter(function (c) {
            if (!c || c.ok === false || !c.at) return false;
            const d = new Date(Number(c.at));
            if (isNaN(d.getTime())) return false;
            return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0') === day;
        });
        if (claimToday.length) {
            const cpts = claimToday.reduce(function (n, c) { return n + (Number(c.points) || 0); }, 0);
            if (!groups.claim) add('claim', claimToday.length, cpts);
            else if (claimToday.length > groups.claim.count) {
                groups.claim.count = claimToday.length;
                if (!groups.claim.hasPts && cpts > 0) { groups.claim.pts = cpts; groups.claim.hasPts = true; }
            }
        }
        const order = ['searches', 'dailySet', 'explore', 'keep', 'bonus', 'punch', 'claim', 'read', 'app', 'appBonus', 'discovery', 'protection', 'other'];
        let actions = 0;
        let savedSec = 0;
        order.forEach(function (key) {
            const g = groups[key];
            if (!g || g.count <= 0) return;
            const pts = g.hasPts && g.pts > 0 ? Math.round(g.pts) : null;
            out.items.push({ key: key, text: actLabel(key, g.count), count: g.count, pts: pts, ptsText: pts != null ? '+' + fmtPts(pts) + ' pts' : '' });
            actions += g.count;
            savedSec += g.count * (SAVED_SEC[key] || 30);
        });
        out.items = planByPoints(out.items);
        out.actions = actions;
        out.savedSec = savedSec;
        out.savedText = savedTimeText(savedSec);
        const live = s.today != null && Number.isFinite(Number(s.today)) ? Number(s.today) : null;
        if (live != null && live > 0) out.pts = Math.round(live);
        else if (logPts > 0) out.pts = Math.round(logPts);
        else { const hist = dayEarned(history, day); if (hist > 0) out.pts = Math.round(hist); }
        const d = new Date(day + 'T12:00:00');
        const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
        out.dateLabel = isNaN(d.getTime()) ? '' : months[d.getMonth()] + ' ' + d.getDate();
        out.ready = out.items.length > 0 || out.pts != null;
        const bits = [];
        if (out.actions > 0) bits.push(out.actions + (out.actions === 1 ? ' task done' : ' tasks done'));
        if (out.pts != null) bits.push('+' + fmtPts(out.pts) + ' pts earned today');
        if (out.savedText) bits.push(out.savedText + ' saved');
        out.text = bits.join(' · ');
        return out;
    }
    // 2.98.0: the report of the day as plain text for the copy button.
    function reportText(rep) {
        const r = rep || {};
        const lines = ["Today's report" + (r.dateLabel ? ' · ' + r.dateLabel : '')];
        if (r.text) lines.push(r.text);
        const items = Array.isArray(r.items) ? r.items : [];
        const rows = [];
        items.forEach(function (it) {
            if (!it || !it.text) return;
            rows.push(it.ptsText ? it.text + ' ' + it.ptsText : it.text);
        });
        if (rows.length) { lines.push(''); lines.push.apply(lines, rows); }
        return lines.join('\n');
    }
    // 3.7.0: the weekly or monthly report as plain text for the copy button:
    // the title and range, the summary line (points, tasks, time saved and
    // dollars), the goal line and one line per recorded day.
    // 3.8.0: the yearly report too (one line per month) and the daily average.
    function recapText(rec, wk, money, view) {
        if (!rec) return '';
        const year = view === 'year';
        const month = view === 'month';
        const lines = [(year ? 'Yearly report' : month ? 'Monthly report' : 'Weekly report') + (rec.range ? ' · ' + rec.range : '')];
        const days = wk && wk.days && typeof wk.days === 'object' ? wk.days : {};
        const list = year ? (rec.yearMonths || []) : (month ? (rec.monthDays || []) : (rec.days7 || []));
        const rowOf = function (d) {
            if (!year) return days[d.key] || null;
            let actions = 0;
            let savedSec = 0;
            let any = false;
            Object.keys(days).forEach(function (k) {
                if (String(k).slice(0, 7) !== d.key) return;
                const row = days[k] || {};
                any = true;
                actions += Math.max(0, Number(row.actions) || 0);
                savedSec += Math.max(0, Number(row.savedSec) || 0);
            });
            return any ? { actions: actions, savedSec: savedSec } : null;
        };
        let actions = 0;
        let savedSec = 0;
        list.forEach(function (d) {
            const row = rowOf(d);
            if (!row) return;
            actions += Math.max(0, Number(row.actions) || 0);
            savedSec += Math.max(0, Number(row.savedSec) || 0);
        });
        const pts = year ? rec.thisYear : (month ? rec.thisMonth : rec.thisWeek);
        const bits = ['+' + fmtPts(pts) + ' pts'];
        if (rec.avg > 0) bits.push('avg ' + fmtPts(rec.avg) + '/day');
        if (actions > 0) bits.push(actions + (actions === 1 ? ' task done' : ' tasks done'));
        if (actions > 0 && savedSec > 0) bits.push(savedTimeText(savedSec) + ' saved');
        const m = money ? (year ? { text: worthText(pts, money.rate) } : (month ? money.month : money.week)) : null;
        if (m && m.text) bits.push(m.text);
        lines.push(bits.join(' · '));
        if (rec.goal) lines.push('goal: ' + rec.goal.title + ' · ' + rec.goal.pctText + ' · ' + rec.goal.line);
        const rows = [];
        list.forEach(function (d) {
            if (!d.recorded && !(d.earned > 0)) return;
            const row = rowOf(d);
            const parts = ['+' + fmtPts(d.earned) + ' pts'];
            if (row && Number(row.actions) > 0) parts.push(Number(row.actions) + (Number(row.actions) === 1 ? ' task' : ' tasks'));
            rows.push(d.label + ' · ' + parts.join(' · '));
        });
        if (rows.length) { lines.push(''); lines.push.apply(lines, rows); }
        return lines.join('\n');
    }
    // 2.99.0: the weekly report card: the last 7 days of tasks and time saved
    // (from the stored day reports) and the points of the week (from the
    // points history). Same look as the report card of the day.
    function readWeekLog() {
        const raw = readJsonKey(WEEK_KEY, null);
        if (!raw || typeof raw !== 'object' || !raw.days || typeof raw.days !== 'object') return { days: {} };
        return { days: raw.days };
    }
    function writeWeekLog(wk, today) {
        const day = String(today || todayKey());
        const base = new Date(day + 'T12:00:00');
        const days = {};
        const src = wk && wk.days && typeof wk.days === 'object' ? wk.days : {};
        if (!isNaN(base.getTime())) {
            const from = new Date(base.getTime());
            from.setDate(from.getDate() - 365);
            const fromKey = from.getFullYear() + '-' + String(from.getMonth() + 1).padStart(2, '0') + '-' + String(from.getDate()).padStart(2, '0');
            Object.keys(src).forEach(function (k) { if (k >= fromKey && k <= day) days[k] = src[k]; });
        } else {
            Object.keys(src).forEach(function (k) { days[k] = src[k]; });
        }
        const out = { days: days };
        writeJsonKey(WEEK_KEY, out);
        return out;
    }
    function noteWeekDay(rep, today) {
        if (!rep || !rep.ready) return;
        const day = String(today || todayKey());
        const entry = {
            actions: Math.max(0, Number(rep.actions) || 0),
            savedSec: Math.max(0, Number(rep.savedSec) || 0),
            items: (Array.isArray(rep.items) ? rep.items : []).map(function (it) { return { key: it.key, count: it.count, pts: it.pts }; })
        };
        const wk = readWeekLog();
        if (wk.days[day] && JSON.stringify(wk.days[day]) === JSON.stringify(entry)) return;
        wk.days[day] = entry;
        writeWeekLog(wk, day);
    }
    function weekReport(wk, history, today, todayRep) {
        const day = String(today || todayKey());
        const base = new Date(day + 'T12:00:00');
        const out = { ready: false, items: [], actions: 0, pts: null, savedSec: 0, savedText: '', dateLabel: '', days: 0, text: '' };
        if (isNaN(base.getTime())) return out;
        const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
        const keys = [];
        for (let back = 6; back >= 0; back -= 1) {
            const d = new Date(base.getTime());
            d.setDate(d.getDate() - back);
            keys.push(d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'));
        }
        const stored = wk && wk.days && typeof wk.days === 'object' ? wk.days : {};
        const groups = {};
        let actions = 0;
        let savedSec = 0;
        let active = 0;
        keys.forEach(function (k) {
            let row = stored[k] || null;
            if (k === day && todayRep && todayRep.ready) row = { actions: todayRep.actions, savedSec: todayRep.savedSec, items: todayRep.items };
            if (!row) return;
            const a = Math.max(0, Number(row.actions) || 0);
            const s = Math.max(0, Number(row.savedSec) || 0);
            if (a > 0) active += 1;
            actions += a;
            savedSec += s;
            (Array.isArray(row.items) ? row.items : []).forEach(function (it) {
                if (!it || !it.key) return;
                const g = groups[it.key] || (groups[it.key] = { key: it.key, count: 0, pts: 0, hasPts: false });
                g.count += Math.max(0, Number(it.count) || 0);
                const p = Number(it.pts);
                if (Number.isFinite(p) && p > 0) { g.pts += p; g.hasPts = true; }
            });
        });
        const order = ['searches', 'dailySet', 'explore', 'keep', 'bonus', 'punch', 'claim', 'read', 'app', 'appBonus', 'discovery', 'protection', 'other'];
        const items = [];
        order.forEach(function (key) {
            const g = groups[key];
            if (!g || g.count <= 0) return;
            const pts = g.hasPts && g.pts > 0 ? Math.round(g.pts) : null;
            items.push({ key: key, text: actLabel(key, g.count), count: g.count, pts: pts, ptsText: pts != null ? '+' + fmtPts(pts) + ' pts' : '' });
        });
        items.sort(function (a, b) { return b.count - a.count || order.indexOf(a.key) - order.indexOf(b.key); });
        out.items = items;
        out.actions = actions;
        out.savedSec = savedSec;
        out.savedText = savedTimeText(savedSec);
        out.days = active;
        const pts = weekPts(history, day);
        out.pts = pts != null ? Math.round(pts) : null;
        const first = new Date(base.getTime());
        first.setDate(first.getDate() - 6);
        out.dateLabel = months[first.getMonth()] + ' ' + first.getDate() + ' – ' + months[base.getMonth()] + ' ' + base.getDate();
        out.ready = actions > 0 || out.pts != null;
        const bits = [];
        if (actions > 0) bits.push(actions + (actions === 1 ? ' task done' : ' tasks done'));
        if (out.pts != null) bits.push('+' + fmtPts(out.pts) + ' pts this week');
        if (out.savedText) bits.push(out.savedText + ' saved');
        out.text = bits.join(' · ');
        return out;
    }
    // 3.7.0: the monthly report of tasks and time saved: the same day log as
    // weekReport, from the 1st of this month to today. Used by the monthly
    // view of the report card and by the copy button.
    function monthReport(wk, history, today, todayRep) {
        const day = String(today || todayKey());
        const base = new Date(day + 'T12:00:00');
        const out = { ready: false, actions: 0, pts: null, savedSec: 0, savedText: '', days: 0, text: '' };
        if (isNaN(base.getTime())) return out;
        const y = base.getFullYear();
        const m = base.getMonth();
        const stored = wk && wk.days && typeof wk.days === 'object' ? wk.days : {};
        let actions = 0;
        let savedSec = 0;
        let active = 0;
        for (let d = 1; d <= base.getDate(); d += 1) {
            const k = y + '-' + String(m + 1).padStart(2, '0') + '-' + String(d).padStart(2, '0');
            let row = stored[k] || null;
            if (k === day && todayRep && todayRep.ready) row = { actions: todayRep.actions, savedSec: todayRep.savedSec, items: todayRep.items };
            if (!row) continue;
            const a = Math.max(0, Number(row.actions) || 0);
            const s = Math.max(0, Number(row.savedSec) || 0);
            if (a > 0) active += 1;
            actions += a;
            savedSec += s;
        }
        out.actions = actions;
        out.savedSec = savedSec;
        out.savedText = savedTimeText(savedSec);
        out.days = active;
        const rec = monthRecap(history, day, null, null);
        out.pts = rec ? rec.thisMonth : null;
        out.ready = actions > 0 || out.pts != null;
        const bits = [];
        if (actions > 0) bits.push(actions + (actions === 1 ? ' task done' : ' tasks done'));
        if (out.pts != null) bits.push('+' + fmtPts(out.pts) + ' pts this month');
        if (out.savedText) bits.push(out.savedText + ' saved');
        out.text = bits.join(' · ');
        return out;
    }
    // 3.8.0: the yearly report of tasks and time saved: the same day log as
    // weekReport, from January 1 to today. Used by the yearly view of the
    // report card and by the copy button.
    function yearReport(wk, history, today, todayRep) {
        const day = String(today || todayKey());
        const base = new Date(day + 'T12:00:00');
        const out = { ready: false, actions: 0, pts: null, savedSec: 0, savedText: '', days: 0, text: '' };
        if (isNaN(base.getTime())) return out;
        const y = base.getFullYear();
        const stored = wk && wk.days && typeof wk.days === 'object' ? wk.days : {};
        let actions = 0;
        let savedSec = 0;
        let active = 0;
        for (let m = 0; m < 12; m += 1) {
            const dim = new Date(y, m + 1, 0).getDate();
            for (let d = 1; d <= dim; d += 1) {
                const k = y + '-' + String(m + 1).padStart(2, '0') + '-' + String(d).padStart(2, '0');
                if (k > day) break;
                let row = stored[k] || null;
                if (k === day && todayRep && todayRep.ready) row = { actions: todayRep.actions, savedSec: todayRep.savedSec, items: todayRep.items };
                if (!row) continue;
                const a = Math.max(0, Number(row.actions) || 0);
                const s = Math.max(0, Number(row.savedSec) || 0);
                if (a > 0) active += 1;
                actions += a;
                savedSec += s;
            }
        }
        out.actions = actions;
        out.savedSec = savedSec;
        out.savedText = savedTimeText(savedSec);
        out.days = active;
        const rec = yearRecap(history, day, null, null);
        out.pts = rec ? rec.thisYear : null;
        out.ready = actions > 0 || out.pts != null;
        const bits = [];
        if (actions > 0) bits.push(actions + (actions === 1 ? ' task done' : ' tasks done'));
        if (out.pts != null) bits.push('+' + fmtPts(out.pts) + ' pts this year');
        if (out.savedText) bits.push(out.savedText + ' saved');
        out.text = bits.join(' · ');
        return out;
    }
    // 2.49.0: the 2026 Rewards streak is kept by one search or the Daily set
    // each Bing day. Show the streak and warn when the day is close to its end
    // and today has no search yet.
    function streakInfo(st, now, doneToday) {
        const s = st || {};
        const raw = s.streak != null ? Number(s.streak) : NaN;
        const days = Number.isFinite(raw) && raw > 0 ? Math.floor(raw) : null;
        if (days == null) return null;
        const t = now == null ? Date.now() : now;
        const resetIn = Math.max(0, dailyDayResetAt(t) - t);
        const done = !!doneToday;
        const atRisk = !done && resetIn <= STREAK_RISK_MS;
        let text = 'streak ' + days + (days === 1 ? ' day' : ' days');
        if (done) text += ' · kept today';
        else if (atRisk) text += ' · at risk';
        return { days: days, atRisk: atRisk, doneToday: done, resetIn: resetIn, text: text };
    }
    // 3.18.0: the best streak on record and the current run, from the points history.
    function streakBest(history, today) {
        const h = history && typeof history === 'object' ? history : {};
        const keys = Object.keys(h).filter(function (k) { return /^\d{4}-\d{2}-\d{2}$/.test(k) && (dayEarned(h, k) > 0 || !!(h[k] && h[k].recorded)); }).sort();
        let best = 0;
        let run = 0;
        let prev = null;
        for (let i = 0; i < keys.length; i += 1) {
            const t = new Date(keys[i] + 'T12:00:00').getTime();
            if (prev != null && Math.round((t - prev) / 86400000) === 1) run += 1;
            else run = 1;
            if (run > best) best = run;
            prev = t;
        }
        let current = 0;
        const base = String(today || todayKey());
        for (let back = 0; back < 400; back += 1) {
            const d = new Date(base + 'T12:00:00');
            d.setDate(d.getDate() - back);
            const k = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
            if (keys.indexOf(k) >= 0) current += 1;
            else if (back > 0) break;
        }
        return { current: current, best: Math.max(best, current) };
    }
    // 3.35.0: the streak milestone reached (7, 30, 50, 100, 200, 365 days).
    function streakMilestone(days, seen) {
        const d = Math.floor(Number(days) || 0);
        const was = Math.floor(Number(seen) || 0);
        if (!(d > 0)) return 0;
        const marks = [7, 30, 50, 100, 200, 365];
        let hit = 0;
        for (let i = 0; i < marks.length; i += 1) { if (d >= marks[i] && marks[i] > was) hit = marks[i]; }
        return hit;
    }
    // 3.27.0: one note when the goal is reached.
    function goalNote(reached, goal, st, day) {
        if (!st || !st.notify) return '';
        if (!day || !reached || !reached.reached || !goal) return '';
        if (st.goalDoneDay === day) return '';
        const t = (typeof goalTitleLive === 'function' ? goalTitleLive(goal) : String(goal.title || '')).trim();
        return 'Goal reached: ' + (t || 'your goal');
    }
    // 3.47.0: one note when the goal passes 25, 50 or 75 percent.
    const GOAL_MILESTONES = [25, 50, 75];
    function goalMilestone(reached, goal, st) {
        const s = st || {};
        if (!s.notify || !reached || reached.reached || !goal) return null;
        const pct = Number(reached.percent);
        if (!Number.isFinite(pct) || pct < 25 || pct >= 100) return null;
        let hit = 0;
        for (let i = 0; i < GOAL_MILESTONES.length; i += 1) { if (pct >= GOAL_MILESTONES[i]) hit = GOAL_MILESTONES[i]; }
        if (!hit) return null;
        const key = String(goal.id || goal.title || '');
        const seen = String(s.goalMile || '');
        const cut = seen.lastIndexOf('|');
        const seenKey = cut >= 0 ? seen.slice(0, cut) : '';
        const seenPct = cut >= 0 ? Number(seen.slice(cut + 1)) || 0 : 0;
        if (seenKey === key && seenPct >= hit) return null;
        const raw = typeof goalTitleLive === 'function' ? goalTitleLive(goal) : '';
        const title = String(raw || goal.title || '').trim() || 'your goal';
        return { pct: hit, key: key + '|' + hit, text: 'Goal ' + hit + '%: ' + title };
    }
    // 3.26.0: one note on Monday with last week's points.
    function weekSummaryNote(week, st, day, now) {
        if (!st || !st.notify) return '';
        if (!day || st.weekSumDay === day) return '';
        if (new Date(now == null ? Date.now() : now).getDay() !== 1) return '';
        if (!week || week.lastWeek == null) return '';
        return 'Last week: ' + fmtPts(week.lastWeek) + ' pts';
    }
    // 3.26.0: one note when the weekly target is still short and the week ends in 24 h.
    function weekEndNote(st, now) {
        if (!st || !st.notify) return '';
        const t = Math.max(0, Number(st.weeklyTarget) || 0);
        if (!(t > 0)) return '';
        const t0 = now == null ? Date.now() : now;
        const done = typeof weekPts === 'function' ? weekPts(readPtsHistory(), todayKey()) : 0;
        const left = t - (Number(done) || 0);
        if (!(left > 0)) return '';
        const until = typeof weekResetAt === 'function' ? weekResetAt(t0) : 0;
        if (!(until > t0) || until - t0 > 24 * 3600000) return '';
        if (st.weekEndDay === String(until)) return '';
        return 'Weekly target: ' + fmtPts(left) + ' pts to go';
    }
    // 3.23.0: a short chime when the day is done (sound setting on).
    function chime() {
        try {
            const AC = window.AudioContext || window.webkitAudioContext;
            if (!AC) return false;
            const ac = new AC();
            const o = ac.createOscillator();
            const g = ac.createGain();
            o.type = 'sine';
            o.frequency.value = 880;
            g.gain.value = 0.06;
            o.connect(g);
            g.connect(ac.destination);
            o.start();
            o.stop(ac.currentTime + 0.18);
            return true;
        } catch (e) { return false; }
    }
    function doneChime(st, plan, day) {
        if (!st || !st.soundOn) return false;
        if (!day || !plan) return false;
        if (!(plan.ready && plan.left === 0)) return false;
        if (st.chimeDay === day) return false;
        return true;
    }
    // 3.22.0: one note when the level goes up (Member, Silver, Gold).
    function levelUpNote(seen, level, tier, notifyOn) {
        if (!notifyOn) return '';
        const lvl = Math.max(0, Math.floor(Number(level) || 0));
        const was = Math.max(0, Math.floor(Number(seen) || 0));
        if (!(lvl > 0) || !(was > 0) || lvl <= was) return '';
        const name = String(tier || '').trim() || (lvl === 1 ? 'Member' : lvl === 2 ? 'Silver' : 'Gold');
        return 'Level up: ' + name;
    }
    // 3.21.0: one note when today's points reach the daily target.
    function targetDoneNote(st, day) {
        if (!st || !st.notify) return false;
        if (!day) return false;
        if (st.targetDoneDay === day) return false;
        if (!(Number(st.dailyTarget) > 0)) return false;
        return st.today != null && Number(st.today) >= Number(st.dailyTarget);
    }
    // 3.20.0: one note when the daily set has new cards for the day.
    function quizNewNote(cards, st, day) {
        if (!st || !st.notify) return '';
        if (!day) return '';
        if (st.quizSeenDay === day) return '';
        const list = Array.isArray(cards) ? cards.filter(function (c) { return c && c.id; }) : [];
        if (!list.length) return '';
        const t = String(list[0].title || 'Daily set').replace(/\s+/g, ' ').trim();
        return 'New quiz today: ' + t + (list.length > 1 ? ' (+' + (list.length - 1) + ' more)' : '');
    }
    // 3.24.0: travel mode: shift the note hour to your time zone.
    function travelHour(h, shift) {
        const s = Number(shift) || 0;
        return ((Math.floor(Number(h) || 0) + s) % 24 + 24) % 24;
    }
    // 3.18.0: one note in the evening when the day still has tasks left.
    function leftTodayNote(plan, st, day, now) {
        if (!plan || !(Number(plan.left) > 0)) return false;
        if (!st || !st.notify) return false;
        if (!day) return false;
        if (st.leftNoteDay === day) return false;
        const h0 = new Date(now == null ? Date.now() : now).getHours();
        return (typeof travelHour === 'function' ? travelHour(h0, st.travelShift) : h0) >= 20;
    }
    // 2.94.0: how many Daily set cards are still open today, from the live
    // numbers first and the flyout card list second. known is false when the
    // page gave no Daily set numbers at all.
    function dailySetLeft(st) {
        const s = st || {};
        if (s.dailySetDone != null && s.dailySetMax != null && Number(s.dailySetMax) > 0) {
            const max = Number(s.dailySetMax) || 0;
            const done = Number(s.dailySetDone) || 0;
            return { known: true, done: done, max: max, left: Math.max(0, max - done) };
        }
        if (Array.isArray(s.dailySetCards) && s.dailySetCards.length) {
            const max = s.dailySetCards.length;
            const done = s.dailySetCards.filter(function (c) { return c && c.done; }).length;
            return { known: true, done: done, max: max, left: Math.max(0, max - done) };
        }
        return { known: false, done: 0, max: 0, left: 0 };
    }
    // 2.94.0: one short line about the streak protection days: how many are
    // left this year, used up, or the toggle is off. Empty when unknown.
    function protectionNote(prot) {
        if (!prot) return '';
        const days = Number(prot.days) || 0;
        if (days > 0) return 'protection: ' + days + (days === 1 ? ' day' : ' days') + ' left';
        if (prot.usedUp === true) return 'protection used up';
        if (prot.on === false) return 'protection is off';
        return '';
    }
    // 2.94.0: the Simple streak guard: one clear warning when the streak is at
    // risk or the Daily set is not done and the Bing day is almost over. Null
    // when there is nothing to warn about.
    function streakGuard(st, now, doneToday, info) {
        const s = st || {};
        const t = now == null ? Date.now() : now;
        const resetIn = Math.max(0, dailyDayResetAt(t) - t);
        const inf = info !== undefined ? info : streakInfo(s, t, doneToday);
        const ds = dailySetLeft(s);
        const prot = protectionNote(s.streakProtection);
        const protWarn = !!(s.streakProtection && (s.streakProtection.on === false || s.streakProtection.usedUp === true));
        const risk = !!(inf && inf.atRisk);
        const dset = ds.known && ds.left > 0 && resetIn <= STREAK_RISK_MS;
        // 3.4.0: late in the day with 0 points today: say so and put the daily set first.
        const zero = s.today != null && Number(s.today) === 0;
        if (!risk && !dset) return null;
        const time = 'resets in ' + fmtResetIn(resetIn);
        const cards = ds.left > 0 ? ds.left + (ds.left === 1 ? ' card' : ' cards') + ' left' : '';
        if (risk) {
            return {
                level: 'risk',
                title: 'streak at risk',
                time: time,
                sub: zero ? 'today 0 pts — do the daily set first' : 'do 1 search or the daily set to keep it',
                zero: zero,
                cards: cards ? 'daily set: ' + cards : '',
                prot: prot,
                protWarn: protWarn,
                resetIn: resetIn,
                cardsLeft: ds.left
            };
        }
        return {
            level: 'dset',
            title: 'daily set not done',
            time: time,
            sub: zero ? 'today 0 pts — finish the daily set first' : 'finish the daily set for the points',
            zero: zero,
            cards: cards,
            prot: prot,
            protWarn: protWarn,
            resetIn: resetIn,
            cardsLeft: ds.left
        };
    }
    // 3.44.0: the streak alert: one short line for the popup and the panel.
    // level: 'risk' (today not done and the Bing day ends soon), 'today' (today
    // not done yet and it is late), 'off' (streak protection is off), or ''.
    function streakAlert(st, now, doneToday, info) {
        const s = st || {};
        const t = now == null ? Date.now() : now;
        const inf = info !== undefined ? info : streakInfo(s, t, doneToday);
        if (!inf) return { on: false, level: '', text: '', days: null, resetIn: 0, cards: 0, prot: '' };
        const resetIn = Math.max(0, dailyDayResetAt(t) - t);
        const ds = dailySetLeft(s);
        const prot = protectionNote(s.streakProtection);
        const protWarn = !!(s.streakProtection && (s.streakProtection.on === false || s.streakProtection.usedUp === true));
        const hour = new Date(t).getHours();
        let level = '';
        if (inf.atRisk) level = 'risk';
        else if (!inf.doneToday && (hour >= 18 || resetIn <= 6 * 3600000)) level = 'today';
        else if (protWarn) level = 'off';
        if (!level) return { on: false, level: '', text: '', days: inf.days, resetIn: resetIn, cards: ds.left, prot: prot };
        let text;
        // 3.46.0: "streak 1 day", not "streak 1 days".
        const dw = inf.days === 1 ? ' day' : ' days';
        if (level === 'risk') text = 'streak ' + inf.days + dw + ' at risk · resets in ' + fmtResetIn(resetIn) + (ds.left > 0 ? ' · daily set ' + ds.left + ' left' : '');
        else if (level === 'today') text = 'streak ' + inf.days + dw + ' · today not done yet' + (ds.left > 0 ? ' · daily set ' + ds.left + ' left' : '');
        else text = 'streak ' + inf.days + dw + ' · ' + prot;
        return { on: true, level: level, text: text, days: inf.days, resetIn: resetIn, cards: ds.left, prot: prot };
    }
    // 3.45.0: the streak restore helper. When the live streak drops to 0 or 1
    // after a stored streak of 2 or more days, Microsoft may restore it:
    // eligible users once every 60 days, 100+ day streaks once a month. One
    // short card with the support steps and a link; hidden after "got it" for
    // that Bing day.
    function streakRestore(st, stored, day, dismissed) {
        const s = st || {};
        const raw = s.streak != null ? Number(s.streak) : NaN;
        const cur = Number.isFinite(raw) && raw >= 0 ? Math.floor(raw) : null;
        const h = stored && typeof stored === 'object' ? stored : {};
        const best = Math.max(0, Math.floor(Number(h.best) || 0), Math.floor(Number(h.last) || 0));
        const broken = cur != null && best >= 2 && cur <= 1 && cur < best;
        const long = best >= 100;
        const d = String(day || '');
        const on = broken && (!dismissed || String(dismissed) !== d);
        const line = broken ? 'streak broken after ' + best + ' days · Microsoft may restore it ' + (long ? 'once a month' : 'once every 60 days') : '';
        // 3.46.0: the ready-to-copy message for the support form.
        const text = broken ? STREAK_RESTORE_TEXT.replace(/\[DAYS\]/g, String(best)) : '';
        return { on: on, broken: broken, best: best, cur: cur, long: long, line: line, url: STREAK_RESTORE_URL, steps: STREAK_RESTORE_STEPS, text: text };
    }
    // 3.15.0: one note a day when the streak is at risk and notes are on.
    function streakRiskNote(guard, st, day) {
        if (!guard || guard.level !== 'risk') return false;
        if (!st || !st.notify) return false;
        if (!day) return false;
        if (st.streakRiskDay === day) return false;
        return true;
    }
    // 3.4.0: late in the Bing day with 0 points today: the daily set goes first.
    function streakDailyDue(now) {
        const t = now == null ? Date.now() : now;
        if (typeof suspendedNow === 'function' && suspendedNow()) return false;
        if (!state.autoDaily || state.autoPaused || state.running || state.dailyOnly || state.workTab || state.paused) return false;
        if (dailyDoneToday()) return false;
        if (state.streakDailyAt && t - state.streakDailyAt < 10 * 60000) return false;
        const dsDone = stats.dailySetDone != null && stats.dailySetMax != null && Number(stats.dailySetDone) >= Number(stats.dailySetMax);
        const doneToday = dailyDoneToday() || searchesLeft(stats) === 0 || dsDone || !!(stats.streakProtection && stats.streakProtection.todayDone);
        const info = streakInfo(stats, t, doneToday);
        if (!info || !info.atRisk) return false;
        const g = streakGuard(stats, t, doneToday, info);
        return !!(g && g.zero);
    }
    // 2.52.0: one short label per Rewards streak partner.
    function streakLabel(partner) {
        const p = String(partner || '').toLowerCase();
        if (/visual/.test(p)) return 'visual';
        if (/daily.?set|set/.test(p)) return 'daily set';
        if (/edge|browse/.test(p)) return 'edge';
        if (/app|mobile|check.?in/.test(p)) return 'app';
        if (/search|^bing$/.test(p)) return 'search';
        return p.replace(/[^a-z0-9]+/g, ' ').trim().slice(0, 12) || 'streak';
    }
    // 2.56.0: short label for a daily check-in partner key.
    function checkInLabel(key, label) {
        const k = String(key || '').toLowerCase();
        if (k === 'bing') return 'search';
        if (k === 'dset') return 'daily set';
        if (k === 'sapphire' || k === 'app') return 'app';
        if (k === 'edge') return 'edge';
        if (k === 'ntp') return 'new tab';
        if (k === 'outlook') return 'outlook';
        if (/visual/.test(k)) return 'visual';
        const t = String(label || '').replace(/\([^)]*\)/g, '').trim();
        return t ? t.slice(0, 12).toLowerCase() : k.slice(0, 12);
    }
    // 2.52.0: compact streak chips from the RSC streaks: done today, day and
    // stamp progress. 2.56.0: when the payload has no streaks, the daily
    // check-in partners from the flyout fill the same chips. Null when there
    // is nothing.
    function streakSummary(streaks, checkIn) {
        const list = Array.isArray(streaks) ? streaks : [];
        const items = [];
        list.forEach(function (s) {
            if (!s || !s.partner) return;
            if (s.isEnabled === false) return;
            const total = Number(s.totalDays) || 0;
            const done = Number(s.completedDays) || 0;
            const day = Number(s.currentDay) || 0;
            const label = streakLabel(s.partner);
            const doneToday = s.isCurrentDayCompleted === true;
            const text = label + ' ' + (total > 0 ? done + '/' + total : (day > 0 ? 'day ' + day : (doneToday ? 'done' : 'open')));
            // 2.84.0: the streak prize from the RSC dailyPoints (the last step).
            const prize = Array.isArray(s.dailyPoints) && s.dailyPoints.length ? Number(s.dailyPoints[s.dailyPoints.length - 1]) || 0 : 0;
            items.push({ partner: String(s.partner), label: label, text: text, done: doneToday, days: done, total: total, day: day, prize: prize });
        });
        if (!items.length && Array.isArray(checkIn)) {
            checkIn.forEach(function (p) {
                if (!p || !p.key) return;
                // 2.73.0: a partner with the toggle off (Edge, Outlook, Visual
                // Search) is not an open streak. Skip it, like the RSC
                // streaks do on /earn.
                if (p.enabled === false) return;
                const label = checkInLabel(p.key, p.label);
                const total = Number(p.total) || 0;
                const step = Number(p.step) || 0;
                const done = p.done === true;
                // 2.65.0: the step is the day in progress (1-based). Show the
                // days done, like the RSC streaks: step 1 open is 0/7, not 1/7.
                const days = done ? step : Math.max(0, step - 1);
                const text = label + ' ' + (total > 0 ? days + '/' + total : (done ? 'done' : 'open'));
                items.push({ partner: String(p.key), label: label, text: text, done: done, days: days, total: total, day: step, prize: Number(p.prize) || 0 });
            });
        }
        if (!items.length) return null;
        const doneCount = items.filter(function (it) { return it.done; }).length;
        return { items: items, done: doneCount, total: items.length, text: items.map(function (it) { return (it.done ? '\u2713 ' : '\u25cb ') + it.text; }).join(' \u00b7 ') };
    }
    // 2.56.0: stamps, streak bonus and streak protection chips from the flyout.
    function streakExtras(st) {
        const s = st || {};
        const out = [];
        if (s.stamps && Number(s.stamps.max) > 0) {
            const done = Number(s.stamps.done) || 0;
            const max = Number(s.stamps.max) || 0;
            const pts = Number(s.stamps.points) || 0;
            out.push({ key: 'stamps', done: done >= max, text: 'stamps ' + done + '/' + max + (pts > 0 ? ' \u00b7 ' + fmtPts(pts) + ' pts' : ''), title: 'Stamp puzzle: ' + done + ' of ' + max + ' stamps' + (pts > 0 ? ' \u00b7 ' + fmtPts(pts) + ' pts when full' : '') });
        }
        if (s.streakBonus && Number(s.streakBonus.total) > 0) {
            const done = Number(s.streakBonus.done) || 0;
            const total = Number(s.streakBonus.total) || 0;
            const pts = Number(s.streakBonus.points) || 0;
            out.push({ key: 'bonus', done: done >= total, text: 'streak bonus ' + done + '/' + total + (pts > 0 ? ' \u00b7 ' + fmtPts(pts) + ' pts' : ''), title: s.streakBonus.text || ('Streak bonus: ' + done + ' of ' + total + ' days') });
        }
        if (s.starBonus && Number(s.starBonus.max) > 0) {
            const done = Number(s.starBonus.done) || 0;
            const max = Number(s.starBonus.max) || 0;
            // 2.68.0: the month's Star bonus is done when level_info says COMPLETE.
            const starDone = !!(s.monthlyBonuses && s.monthlyBonuses.star && s.monthlyBonuses.star.done === true);
            out.push({ key: 'star', done: done >= max || starDone, text: 'star ' + fmtPts(done) + '/' + fmtPts(max), title: s.starBonus.text || ('Star bonus: ' + fmtPts(done) + ' of ' + fmtPts(max) + ' points this month') });
        }
        if (s.streakProtection && Number(s.streakProtection.days) > 0) {
            const days = Number(s.streakProtection.days) || 0;
            const streak = Number(s.streakProtection.streak) || 0;
            out.push({ key: 'protection', done: false, text: 'protection ' + days + (days === 1 ? ' day' : ' days'), title: 'Streak protection: ' + days + (days === 1 ? ' day' : ' days') + ' left this year' + (streak > 0 ? ' \u00b7 streak ' + streak + ' days' : '') });
        } else if (s.streakProtection && s.streakProtection.usedUp === true) {
            // 2.62.0: all the protection days are used up this year, so the
            // "turn it on" warning would be wrong.
            out.push({ key: 'protection', done: false, text: 'protection used up', title: 'You used up all your streak protection days. It comes back on the first day of next year.' });
        } else if (s.streakProtection && s.streakProtection.on === false) {
            // 2.57.0: the toggle is off, so a missed day would break the streak.
            out.push({ key: 'protection', done: false, warn: true, text: 'protection off', title: 'Streak protection is off. Turn it on in the Rewards app to keep your streak.' });
        }
        // 2.81.0: the search promo doubles the daily search cap today.
        if (Number(s.multiplier) > 1) {
            const mult = Number(s.multiplier);
            const cap = Number(s.desktopMax) || 0;
            out.push({ key: 'multiplier', done: false, text: mult + 'x search cap', title: 'Today Bing counts ' + mult + 'x the search points' + (cap > 0 ? ': up to ' + fmtPts(cap) + ' pts instead of ' + fmtPts(Math.round(cap / mult)) + ' pts' : '') + '. ' + (Number(s.pointsPerSearch) || 5) + ' points per search.' });
        }
        return out;
    }
    // 2.52.0: did the live numbers move since the run started? true = points,
    // search counter or today's points went up; false = fresh numbers and no
    // move; null = not enough numbers to tell.
    function creditMoved(st, base) {
        if (!st || !base) return null;
        const pts = base.points != null && st.points != null && Number(st.points) > Number(base.points);
        const desk = base.desktop != null && st.desktop != null && Number(st.desktop) > Number(base.desktop);
        const today = base.today != null && st.today != null && Number(st.today) > Number(base.today);
        if (pts || desk || today) return true;
        if (st.points == null && st.desktop == null && st.today == null) return null;
        return false;
    }
    // 2.49.0: points still on the table today from live numbers only: search
    // points left, open More activities points and ready-to-claim points.
    function pointsLeftToday(st) {
        const s = st || {};
        let total = 0;
        let known = false;
        if (s.desktop != null && s.desktopMax != null) {
            total += Math.max(0, Number(s.desktopMax) - Number(s.desktop));
            known = true;
        }
        if (s.mobile != null && s.mobileMax != null) {
            total += Math.max(0, Number(s.mobileMax) - Number(s.mobile));
            known = true;
        }
        if (Array.isArray(s.bonusOffers)) {
            known = true;
            s.bonusOffers.forEach(function (o) {
                if (!o || o.complete) return;
                if (typeof bonusOfferBase === 'function' && !bonusOfferBase(o)) return;
                const pts = Number(o.points) || 0;
                if (pts > 0) total += pts;
            });
        }
        if (s.claimable != null) {
            known = true;
            const c = Number(s.claimable);
            if (Number.isFinite(c) && c > 0) total += c;
        }
        // 2.57.0: the Daily set cards still open today, from the flyout.
        if (s.dailySetPointsLeft != null) {
            known = true;
            const d = Number(s.dailySetPointsLeft);
            if (Number.isFinite(d) && d > 0) total += d;
        }
        // 2.59.0: Explore on Bing cards still open today, from the flyout.
        if (Array.isArray(s.exploreCards)) {
            known = true;
            s.exploreCards.forEach(function (c) {
                if (!c || c.complete || c.unlocked === false) return;
                const pts = Number(c.points) || 0;
                if (pts > 0) total += pts;
            });
        }
        // 2.62.0: Keep earning cards still open today, from the flyout.
        if (Array.isArray(s.moreOffers)) {
            known = true;
            s.moreOffers.forEach(function (o) {
                if (!o || o.complete) return;
                const pts = Number(o.points) || 0;
                if (pts > 0) total += pts;
            });
        }
        // 2.63.0: read-to-earn points left today, from the app channel.
        if (s.dapi && s.dapi.read && Number(s.dapi.read.max) > 0) {
            known = true;
            const left = Math.max(0, Number(s.dapi.read.max) - Number(s.dapi.read.done));
            if (left > 0) total += left;
        }
        return known ? Math.round(total) : null;
    }
    // Daily set items: the cards found on the page joined with today's done list.
    function dailySetItems(cards, doneIds) {
        const done = Array.isArray(doneIds) ? doneIds : [];
        const out = [];
        const seen = {};
        (Array.isArray(cards) ? cards : []).forEach(function (c) {
            if (!c || !c.id || seen[c.id] || out.length >= 6) return;
            seen[c.id] = true;
            out.push({ id: c.id, title: c.title || c.id, points: c.points != null ? c.points : null, done: done.indexOf(c.id) >= 0 });
        });
        return out;
    }
    // 2.81.0: which Daily set cards are done. The page cards often carry no
    // done mark (the dashboard puts "Completed" outside the link), so the live
    // flyout cards say which cards are done: match by title, then by order.
    function dailySetDoneIds(cards, live, base) {
        const out = Array.isArray(base) ? base.slice() : [];
        const list = Array.isArray(live) && live.length ? live : null;
        (Array.isArray(cards) ? cards : []).forEach(function (c, i) {
            if (!c || !c.id) return;
            let isDone = c.done === true;
            if (list) {
                const t = String(c.title || '').toLowerCase();
                const hit = list.find(function (x) { return x && x.title && String(x.title).toLowerCase() === t; }) || list[i];
                if (hit && hit.done === true) isDone = true;
            }
            if (isDone && out.indexOf(c.id) < 0) out.push(c.id);
        });
        return out;
    }
    // Saved settings are in force at open: the stored values are copied into the
    // live state (mode, counts, delays, autoDaily, tabTitle) without a Start
    // press; the UI mode and position were already restored from storage.
    function applySavedSettings(st) {
        if (!st) return null;
        const saved = loadState();
        st.mode = saved.mode; st.desktopCount = saved.desktopCount; st.mobileCount = saved.mobileCount;
        st.minMs = saved.minMs; st.maxMs = saved.maxMs; st.autoDaily = saved.autoDaily; st.tabTitle = saved.tabTitle; st.showGoals = saved.showGoals !== false; st.hideDone = saved.hideDone === true;
        st.notify = saved.notify === true; st.panelOpen = saved.panelOpen === true ? true : (saved.panelOpen === false ? false : null);
        return st;
    }
    // The saved auto setting starts the run by itself once a day: on a Bing tab,
    // when autoDaily is on and today has no run yet. Never on the work tab, never
    // after today's run finished, never when there is nothing planned.
    // 2.24.0: live plan from the real counters, so an auto start runs ONLY the
    // searches the account still misses (e.g. Bing search 90/300 -> only the
    // remaining pcSearch/mobileSearch points). null until the live numbers arrive:
    // the panel waits for real data instead of starting a hardcoded plan.
    function livePlanFromStats(st) {
        if (!st || !st.at) return null;
        const left = searchesLeft(st);
        const pps = pointsPerSearchOf(st);
        // 3.10.0: weekend off and the daily target cap the plan. Weekend off
        // means no searches today; the target only plans the searches it needs.
        const offNow = (typeof weekendOffNow === 'function' && typeof state !== 'undefined' && state) ? !!weekendOffNow(Date.now(), state) : false;
        const target = (typeof state !== 'undefined' && state) ? Math.floor(Number(state.dailyTarget) || 0) : 0;
        const targetNeed = (!offNow && target > 0 && st.today != null) ? Math.max(0, target - Number(st.today)) : null;
        let desktopLeft = null;
        let mobileLeft = null;
        // 2.51.0: the counters are points: convert to searches (5 pts/search).
        if (st.desktop != null && st.desktopMax != null) desktopLeft = Math.ceil(Math.max(0, Number(st.desktopMax) - Number(st.desktop)) / pps);
        if (st.mobile != null && st.mobileMax != null) mobileLeft = Math.ceil(Math.max(0, Number(st.mobileMax) - Number(st.mobile)) / pps);
        if (offNow) { desktopLeft = 0; mobileLeft = 0; }
        else if (targetNeed != null) {
            const capS = Math.ceil(targetNeed / pps);
            if (desktopLeft != null && mobileLeft != null) {
                const totalLeft = desktopLeft + mobileLeft;
                if (totalLeft > capS) {
                    const dShare = Math.min(desktopLeft, Math.ceil(capS * (desktopLeft / totalLeft)));
                    desktopLeft = dShare;
                    mobileLeft = Math.max(0, capS - dShare);
                }
            } else if (desktopLeft != null) desktopLeft = Math.min(desktopLeft, capS);
            else if (mobileLeft != null) mobileLeft = Math.min(mobileLeft, capS);
        }
        const dsLeft = (st.dailySetDone != null && st.dailySetMax != null) ? Math.max(0, Number(st.dailySetMax) - Number(st.dailySetDone)) : null;
        // 2.30.0: a search-based goal still pending below 100% ("Default search 93%")
        // is real work left even when the daily counters are full.
        // 2.50.0: any pending search goal counts, with or without a progress bar
        // ("Explore on Bing 0/40", "Default search 100/200"), capped at the daily
        // search ceiling so one push stays small.
        let goalSearches = 0;
        try {
            const gs = goalsForDisplay(st);
            const def = gs.find(function (g) { return g.id === 'default-search'; });
            const exp = gs.find(function (g) { return g.id === 'explore-bing'; });
            if (st.points != null && st.signedIn !== false) {
                const needOf = function (g, fallback) {
                    if (!g || g.status !== 'pending') return 0;
                    if (g.progress && g.progress.max > 0) {
                        const rem = Number(g.progress.max) - Number(g.progress.done);
                        return rem > 0 ? Math.min(SOFT_DAILY_CAP, rem) : 0;
                    }
                    return fallback;
                };
                goalSearches = Math.max(needOf(def, 15), needOf(exp, 10));
            }
        } catch (e) { goalSearches = 0; }
        // 3.10.0: no goal push past the daily target or on a weekend off.
        if (offNow || targetNeed === 0) goalSearches = 0;
        else if (targetNeed != null) goalSearches = Math.min(goalSearches, Math.ceil(targetNeed / pps));
        const work = dayWorkLeft(st);
        return { at: Number(st.at) || 0, left: left, desktopLeft: desktopLeft, mobileLeft: mobileLeft, dailyLeft: dsLeft, claimable: st.claimable != null ? Number(st.claimable) : null, goalSearches: goalSearches, workLeft: work.any, signedIn: st.signedIn !== false };
    }
    // Pure decision: may the saved auto setting start a search run right now?
    // Returns the plan to apply (only the missing searches) or null.
    function autoStartPlan(now, host, live, st) {
        st = st || state;
        if (!st.autoDaily || st.autoPaused || st.workTab || st.running || st.paused) return null;
        if (!/(^|\.)(bing\.com|rewards\.microsoft\.com)$/i.test(String(host || location.hostname))) return null;
        // 2.50.0: a finished run only stops auto when nothing is left. Pending
        // searches, Daily set cards, activities, punch cards, goals or claims
        // keep auto going, with a small cap of starts per Bing day.
        if (dailyDoneToday() && !(live && live.workLeft)) return null;
        if (!live || !live.at) return null;                       // wait for live numbers
        if (live.signedIn === false) return null;                 // 2.43.0: signed out, nothing to earn
        if (st.autoCooldownUntil && now < st.autoCooldownUntil) return null;
        // 2.54.0: the caps follow the Bing day (Pacific), not the local day.
        const day = dailyDayKey();
        const runs = st.autoRunsDay === day ? Number(st.autoRuns) || 0 : 0;
        if (runs >= 6) return null;                                // 2.50.0: at most 6 auto starts a day, so a stuck counter never loops
        const left = live.left;
        if (left == null) return null;
        if (Number(left) <= 0) {
            // 2.30.0: counters full but a search goal is still pending (Default
            // search 93%): one bounded push per day, never a loop.
            const need = Number(live.goalSearches) || 0;
            if (need <= 0 || st.goalSearchDay === dailyDayKey()) return null;
            return { searches: need, desktop: need, mobile: 0, goal: true };
        }
        // 2.41.1: the live counters are points, not searches (the Earn sidebar
        // shows "Bing search 0/200" = 0 of 200 points), so the plan is capped
        // at the practical daily search ceiling. Uncapped it planned 200 searches
        // on its own on the Earn page.
        // 2.53.0: plan every search the live counters still miss (65 of 200 pts
        // = 27 searches), not a flat 20. The live max is the real daily cap.
        let desktopLeft = live.desktopLeft != null ? Number(live.desktopLeft) : Number(left);
        let mobileLeft = live.mobileLeft != null ? Number(live.mobileLeft) : 0;
        if (!Number.isFinite(desktopLeft) || desktopLeft < 0) desktopLeft = 0;
        if (!Number.isFinite(mobileLeft) || mobileLeft < 0) mobileLeft = 0;
        let d = Math.min(Math.floor(desktopLeft), 100);
        let m = Math.min(Math.floor(mobileLeft), 100);
        // 3.0.5: the 2026 account shares one daily search cap between PC and
        // mobile (the mobile counter is 0/0). Split the plan so both passes
        // run every day: half desktop, half mobile.
        // 3.0.6: if mobile searches did not count today, plan all desktop.
        if (m <= 0 && d > 0 && st.mobileFallbackDay !== day) {
            m = Math.floor(d / 2);
            d = d - m;
        }
        if (d + m <= 0) return null;
        return { searches: d + m, desktop: d, mobile: m };
    }
    // 2.41.0: full auto without a click. When live counters are not there yet
    // (a non-dashboard Rewards tab, a slow API, a Bing page), after a short
    // grace period the run starts with the plain daily plan once per day.
    let bootAt = 0;
    function autoFallbackPlan(now, host, live, st, boot) {
        st = st || state;
        if (!st.autoDaily || st.autoPaused || st.workTab || st.running || st.paused) return null;
        if (!/(^|\.)(bing\.com|rewards\.microsoft\.com)$/i.test(String(host || location.hostname))) return null;
        if (st.autoCooldownUntil && now < st.autoCooldownUntil) return null;
        if (live && live.at) return null;                      // live numbers exist: autoStartPlan decides
        if (live && live.signedIn === false) return null;      // signed out: no searches
        if (dailyDoneToday()) return null;                     // today's run already finished
        if (!boot || now - boot < AUTO_FALLBACK_DELAY_MS) return null;
        if (st.fallbackDay === dailyDayKey()) return null;     // once per Bing day
        return { searches: AUTO_FALLBACK_SEARCHES, desktop: Math.ceil(AUTO_FALLBACK_SEARCHES / 2), mobile: Math.floor(AUTO_FALLBACK_SEARCHES / 2), fallback: true };
    }
    // 2.41.0: a verification pause never needs a manual click: after 10 minutes
    // the pause clears itself and the normal auto start retries once.
    function autoRetryPaused(now) {
        if (state.captchaStop) return false;
        // 3.10.0: pause until tomorrow: auto comes back by itself after the reset.
        if (state.autoPaused && state.pausedUntil && now >= state.pausedUntil) {
            state.autoPaused = false;
            state.pausedUntil = 0;
            state.pausedKind = '';
            state.autoDaily = true;
            state.paused = '';
            state.pausedAt = 0;
            state.autoCooldownUntil = 0;
            save();
            render();
            return true;
        }
        if (state.paused !== 'captcha' || !state.pausedAt) return false;
        if (now - state.pausedAt < AUTO_CAPTCHA_RETRY_MS) return false;
        state.paused = '';
        state.pausedAt = 0;
        state.running = false;
        state.workTab = false;
        state.dailyOnly = false;
        state.pending = null;
        state.autoCooldownUntil = now + 45000;
        save();
        render();
        return true;
    }
    function autoStartDue(now, host) {
        if (typeof suspendedNow === 'function' && suspendedNow()) return false;
        if (typeof daySearchesLeft === 'function' && daySearchesLeft() <= 0) return false;
        const live = livePlanFromStats(stats);
        let plan = autoStartPlan(now, host, live, state);
        let usedFallback = false;
        if (!plan) {
            plan = autoFallbackPlan(now, host, live, state, bootAt);
            usedFallback = !!plan;
        }
        if (!plan) return false;
        // 2.41.1: one worker for all tabs. The ping check runs BEFORE anything is
        // consumed: when another tab is working (fresh ping) this tab returns
        // without burning the fallback day, so the run still starts later.
        if (otherWorkerFresh(now)) return false;
        state.autoPlan = plan;
        if (plan.goal) state.goalSearchDay = dailyDayKey();
        if (usedFallback) state.fallbackDay = dailyDayKey();
        const day = dailyDayKey();
        state.autoRuns = (state.autoRunsDay === day ? Number(state.autoRuns) || 0 : 0) + 1;
        state.autoRunsDay = day;
        return true;
    }
    // 3.0.5: searches done (or none left) but the day still has work (Explore
    // on Bing cards, Visual Search, Daily set, More activities, claims): auto
    // opens the hidden daily worker by itself instead of waiting for a click.
    function autoDailyDue(now, host) {
        if (typeof suspendedNow === 'function' && suspendedNow()) return false;
        if (!state.autoDaily || state.autoPaused || state.workTab || state.running || state.paused) return false;
        if (!/(^|\.)(bing\.com|rewards\.microsoft\.com)$/i.test(String(host || location.hostname))) return false;
        if (dailyDoneToday()) return false;
        if (state.autoCooldownUntil && now < state.autoCooldownUntil) return false;
        const live = livePlanFromStats(stats);
        if (!live || !live.at) return false;
        if (live.signedIn === false) return false;
        if (!live.workLeft) return false;
        const dLeft = Number(live.desktopLeft) || 0;
        const mLeft = Number(live.mobileLeft) || 0;
        if (dLeft + mLeft > 0) return false;
        if (otherWorkerFresh(now)) return false;
        const day = dailyDayKey();
        const runs = state.autoRunsDay === day ? Number(state.autoRuns) || 0 : 0;
        if (runs >= 6) return false;
        return true;
    }
    function startDailyOnly() {
        if (typeof suspendedNow === 'function' && suspendedNow()) return false;
        if (state.workTab || state.running || state.dailyOnly) return false;
        if ((typeof EDGE_API !== 'undefined' && EDGE_API) && !onRewardsHost()) {
            // 3.0.8: on Edge the Bing tab runs the daily tasks with the API.
            rscTriedAt = 0; extrasTriedAt = 0; discoveryTriedAt = 0; appQuestNextAt = 0;
            try { writeAppQuestWait(0); } catch (e) { /* optional */ }
            claimTriedAt = 0; claimEdgeAt = 0;
            try { maybeCompleteDailySetRsc(Date.now()); } catch (e) { /* optional */ }
            try { maybeCompleteExtrasRsc(Date.now()); } catch (e) { /* optional */ }
            try { maybeDiscovery(Date.now()); } catch (e) { /* optional */ }
            try { maybeClaimEdge(Date.now()); } catch (e) { /* optional */ }
            try { maybeExploreQuiet(Date.now()); } catch (e) { /* optional */ }
            render();
            return true;
        }
        const day = dailyDayKey();
        state.autoRuns = (state.autoRunsDay === day ? Number(state.autoRuns) || 0 : 0) + 1;
        state.autoRunsDay = day;
        state.autoCooldownUntil = Date.now() + 120000;
        state.dailyOnly = true;
        state.dailyOnlyAt = Date.now();
        state.workTabPing = Date.now();
        try { if (typeof GM_setValue === 'function') GM_setValue(ROOT_KEY + '_ping', state.workTabPing); } catch (e) { /* storage blocked */ }
        save();
        const opened = openWorkTab(true, DAILY_URL);
        if (!opened) {
            state.dailyOnly = false;
            state.dailyOnlyAt = 0;
            state.workTabPing = 0;
            save();
            return false;
        }
        render();
        return true;
    }
    // Put the live plan in force: only the missing searches, from zero progress.
    function applyAutoPlan(plan, st) {
        st = st || state;
        if (!plan || !(Number(plan.searches) > 0)) return false;
        st.mode = 'both';
        st.desktopCount = Math.max(0, Math.min(100, Math.round(Number(plan.desktop) || 0)));
        st.mobileCount = Math.max(0, Math.min(100, Math.round(Number(plan.mobile) || 0)));
        if (st.desktopCount + st.mobileCount <= 0) { st.desktopCount = Number(plan.searches) || 0; st.mobileCount = 0; }
        st.progress = { desktop: 0, mobile: 0 };
        st.autoPlan = null;
        return true;
    }

    // 2.51.0: the 2026-11 /earn page is a Next.js RSC page. Its payload carries
    // the real counters as points:
    //   "pointsCounters":{"pc":{"max":30,"progress":20},"mobile":{"max":0,"progress":0},"dailyOffer":N,"totalPoints":N}
    //   "balance":N  "combinedSearch":{"progress":N,"max":N}
    // Read them when the DOM text has no counters (the page may still be
    // painting, or the labels changed).
    function parsePointsCounters(html) {
        const out = {};
        const raw = (typeof flightText === 'function' ? flightText(html) : '') || String(html == null ? '' : html);
        const text = raw.replace(/\\"/g, '"');
        if (!text) return out;
        const block = (function () {
            const at = text.indexOf('"pointsCounters"');
            if (at < 0) return null;
            const start = text.indexOf('{', at);
            if (start < 0) return null;
            let depth = 0; let inStr = false; let esc = false;
            for (let i = start; i < text.length && i < start + 20000; i += 1) {
                const ch = text[i];
                if (esc) { esc = false; continue; }
                if (inStr && ch === '\\') { esc = true; continue; }
                if (ch === '"') { inStr = !inStr; continue; }
                if (inStr) continue;
                if (ch === '{') depth += 1;
                else if (ch === '}') { depth -= 1; if (depth === 0) { try { return JSON.parse(text.slice(start, i + 1).replace(/"\$undefined"/g, 'null')); } catch (e) { return null; } } }
            }
            return null;
        })();
        if (block && typeof block === 'object') {
            const pc = block.pc && typeof block.pc === 'object' ? block.pc : null;
            const mob = block.mobile && typeof block.mobile === 'object' ? block.mobile : null;
            if (pc && pc.max != null && Number(pc.max) >= 0) { out.desktop = Number(pc.progress) || 0; out.desktopMax = Number(pc.max) || 0; }
            if (mob && mob.max != null && Number(mob.max) >= 0) { out.mobile = Number(mob.progress) || 0; out.mobileMax = Number(mob.max) || 0; }
            if (block.totalPoints != null) out.today = Number(block.totalPoints) || 0;
            if (block.dailyOffer != null) out.dailyOffer = Number(block.dailyOffer) || 0;
        }
        const bal = text.match(/"balance"\s*:\s*"?(\d+)"?(?=\s*[,}])/);
        if (bal) out.points = parseInt(bal[1], 10);
        else if (out.points == null && out.today != null) out.points = out.today;
        const cs = text.match(/"combinedSearch"\s*:\s*\{\s*"progress"\s*:\s*"?(\d+)"?\s*,\s*"max"\s*:\s*"?(\d+)"?/);
        if (cs) { out.searches = parseInt(cs[1], 10); out.searchesMax = parseInt(cs[2], 10); }
        const pps = text.match(/"pointsPerSearch"\s*:\s*"?(\d{1,2})"?/);
        if (pps) { const n = parseInt(pps[1], 10); if (n >= 1 && n <= 20) out.pointsPerSearch = n; }
        return out;
    }
    // 2.55.0: the 2026 Rewards level (Member, Silver, Gold). The payload carries
    // levelInfo.activeLevel (or userStatus.level); the page text says
    // "Silver benefits through ...". The daily search cap is a hint only: the
    // live counters on the page are the real cap.
    // 3.13.0: the 2026 status levels: Member 15, Silver 30, Gold 60 points a day
    // from searches (Microsoft Rewards status levels page).
    const TIER_CAPS = { 1: 15, 2: 30, 3: 60 };
    // 2.91.0: the 2026 redemption discount coupon: Silver 100, Gold 200 points
    // off one reward each month (Member has none).
    const TIER_COUPON = { 1: 0, 2: 100, 3: 200 };
    function tierOf(raw) {
        const s = String(raw == null ? '' : raw).trim();
        if (!s) return null;
        if (/gold|newlevel3|level\s*3|^3$/i.test(s)) return { level: 3, name: 'Gold', cap: TIER_CAPS[3] };
        if (/silver|newlevel2|level\s*2|^2$/i.test(s)) return { level: 2, name: 'Silver', cap: TIER_CAPS[2] };
        if (/member|bronze|newlevel1|level\s*1|^1$/i.test(s)) return { level: 1, name: 'Member', cap: TIER_CAPS[1] };
        return null;
    }
    // 3.13.0: the level card: the 2026 tier, the daily search cap and the monthly coupon.
    function tierInfo(tier, level) {
        const t = tierOf(tier != null && String(tier).trim() !== '' ? tier : level);
        if (!t) return { on: false, name: '', level: 0, cap: 0, coupon: 0, line: '' };
        const coupon = TIER_COUPON[t.level] || 0;
        const parts = [t.cap + ' pts/day from searches'];
        if (coupon > 0) parts.push('coupon ' + coupon + ' pts off one reward this month');
        return { on: true, name: t.name, level: t.level, cap: t.cap, coupon: coupon, line: parts.join(' · ') };
    }
    // 3.14.0: the monthly level requirements (Microsoft Rewards status levels
    // page): Silver at 500 points a month, Gold at 750 points a month.
    const TIER_NEED = { 1: 500, 2: 750, 3: 0 };
    const TIER_BONUS = { 1: 60, 2: 180, 3: 420 };
    function tierNext(tier, monthPoints, level) {
        const t = tierOf(tier != null && String(tier).trim() !== '' ? tier : level);
        if (!t) return { on: false, next: '', need: 0, have: 0, left: 0, pct: 0, bonus: 0, line: '' };
        const raw = Number(monthPoints);
        const have = Number.isFinite(raw) && raw > 0 ? Math.round(raw) : 0;
        const bonus = TIER_BONUS[t.level] || 0;
        if (t.level >= 3) return { on: true, next: '', need: 0, have: have, left: 0, pct: 100, bonus: bonus, line: 'Gold kept · 750 pts a month' };
        const need = TIER_NEED[t.level] || 500;
        const next = t.level === 1 ? 'Silver' : 'Gold';
        const left = Math.max(0, need - have);
        const pct = Math.min(100, Math.round(have / need * 100));
        const line = next + ' at ' + fmtPts(need) + ' pts this month · ' + (left > 0 ? fmtPts(left) + ' to go' : 'done');
        return { on: true, next: next, need: need, have: have, left: left, pct: pct, bonus: bonus, line: line };
    }
    // 3.15.0: the level perks line: the monthly level bonus and the level-up
    // activities done this month (Gold needs 2).
    function tierPerks(tier, level, mb) {
        const t = tierOf(tier != null && String(tier).trim() !== '' ? tier : level);
        if (!t) return { on: false, bonus: 0, acts: null, line: '' };
        const bonus = TIER_BONUS[t.level] || 0;
        const a = mb && mb.actions && Number(mb.actions.need) > 0 ? { done: Math.max(0, Number(mb.actions.done) || 0), need: Number(mb.actions.need) || 0 } : null;
        const parts = [];
        if (bonus > 0) parts.push('monthly bonus +' + fmtPts(bonus) + ' pts');
        if (a) parts.push('level-up activities ' + a.done + '/' + a.need);
        return { on: parts.length > 0, bonus: bonus, acts: a, line: parts.join(' · ') };
    }
    // 3.16.0: the stamp card: 7 days in a row gives a stamp, 12 stamps give the bonus.
    function stampLine(st) {
        const done = Math.max(0, Number(st && st.done) || 0);
        const max = Math.max(0, Number(st && st.max) || 0);
        if (!(max > 0)) return { on: false, done: 0, max: 0, points: 0, line: '' };
        const points = Number(st.points) || 0;
        const head = 'stamps ' + done + '/' + max;
        return { on: true, done: done, max: max, points: points, line: points > 0 ? head + ' · ' + fmtPts(points) + ' pts bonus' : head };
    }
    function parseLevelInfo(html) {
        const raw = (typeof flightText === 'function' ? flightText(html) : '') || String(html == null ? '' : html);
        const text = raw.replace(/\\"/g, '"');
        if (!text) return null;
        let m = text.match(/"levelInfo"\s*:\s*\{[^{}]{0,400}?"activeLevel"\s*:\s*"?([A-Za-z0-9_]+)"?/);
        if (!m) m = text.match(/"activeLevel"\s*:\s*"?([A-Za-z0-9_]+)"?/);
        if (!m) m = text.match(/"userStatus"\s*:\s*\{[^{}]{0,800}?"level"\s*:\s*"?(newLevel[123]|Level[123]|[123])"?/);
        if (!m) m = text.match(/"level"\s*:\s*"?(newLevel[123]|Level[123]|Member|Silver|Gold|Bronze)"?/i);
        return m ? tierOf(m[1]) : null;
    }
    // 2.19.0: pure text parser for the dashboard as it renders today (Ezur's
    // 2026-12 capture): Today's points 125, Daily streak 105, Bing search 100/100
    // (20 of 20), Daily set 3/3, This month 4,736, This year 42,530, Lifetime
    // 97,421, Available points, Ready to claim 10, Explore on Bing / Level up
    // activities pending. Reads live text only; returns only what is present.
    function parseRewardsText(text) {
        const raw = String(text == null ? '' : text).replace(/[\u00a0\u202f]/g, ' ').replace(/[\u2018\u2019]/g, "'");
        const lines = raw.split(/\r?\n/).map(function (l) { return l.replace(/\s+/g, ' ').trim(); }).filter(Boolean);
        const out = {};
        const firstNum = function (t) {
            const m = String(t == null ? '' : t).match(/-?\d[\d,.]*/);
            if (!m) return null;
            const n = toInt(m[0]);
            return n != null && Number.isFinite(n) ? n : null;
        };
        const labelNum = function (re) {
            for (let i = 0; i < lines.length && i < 600; i += 1) {
                const line = lines[i];
                const m = re.exec(line);
                if (!m) continue;
                const after = line.slice(m.index + m[0].length).replace(/^[\s:·-]+/, '');
                if (/^\d/.test(after)) { const n = firstNum(after); if (n != null) return n; }
                for (let k = 1; k <= 2 && i + k < lines.length; k += 1) {
                    const nx = lines[i + k];
                    if (/^[\d][\d,.]*\s*(?:days?|días?|pts?|points?|puntos?)?$/i.test(nx)) { const n = firstNum(nx); if (n != null) return n; }
                    if (labelReAny(nx)) break;
                }
            }
            return null;
        };
        const labelReAny = function (t) { return /(available points|today'?s points|daily streak|bing search|daily set|this month|this year|lifetime|ready to claim)/i.test(t); };
        const avail = labelNum(/available points|puntos disponibles|points disponibles|^available\b/i);
        if (avail != null) out.points = avail;
        const today = labelNum(/today'?s points|points earned today|puntos de hoy/i);
        if (today != null) out.today = today;
        const streak = labelNum(/daily streak|racha diaria|day streak/i);
        if (streak != null) out.streak = streak;
        const month = labelNum(/this month|este mes/i);
        if (month != null) out.month = month;
        const year = labelNum(/this year|este año/i);
        if (year != null) out.year = year;
        const life = labelNum(/^lifetime\b|lifetime points|total de por vida/i);
        if (life != null) out.lifetime = life;
        const ready = labelNum(/ready to claim|listo para reclamar/i);
        if (ready != null) out.claimable = ready;
        // Bing search: "Bing search 100/100" then "(20 of 20)" = searches done/max
        const sm = raw.match(/bing search[^\d]{0,20}(\d{1,4})\s*\/\s*(\d{1,4})(?:[\s\S]{0,30}?\(?\s*(\d{1,3})\s*(?:of|de|\/)\s*(\d{1,3})\s*\)?)?/i);
        if (sm) {
            out.desktop = parseInt(sm[1], 10);
            out.desktopMax = parseInt(sm[2], 10);
            out.desktopPoints = parseInt(sm[1], 10);
            out.desktopPointsMax = parseInt(sm[2], 10);
            if (sm[3] != null && sm[4] != null) { out.searches = parseInt(sm[3], 10); out.searchesMax = parseInt(sm[4], 10); }
        }
        const mm = raw.match(/mobile search[^\d]{0,20}(\d{1,4})\s*\/\s*(\d{1,4})(?:[\s\S]{0,30}?\(?\s*(\d{1,3})\s*(?:of|de|\/)\s*(\d{1,3})\s*\)?)?/i);
        if (mm) {
            out.mobile = parseInt(mm[1], 10);
            out.mobileMax = parseInt(mm[2], 10);
            if (mm[3] != null && mm[4] != null) { out.searches = (out.searches || 0) + parseInt(mm[3], 10); out.searchesMax = (out.searchesMax || 0) + parseInt(mm[4], 10); }
        }
        // 2.51.0: "5 points per search" / "5 pts a search" / "5 points/search".
        const pps = raw.match(/(\d{1,2})\s*(?:points?|pts?)\s*(?:per|a|each|\/)\s*search/i);
        if (pps) { const n = parseInt(pps[1], 10); if (n >= 1 && n <= 20) out.pointsPerSearch = n; }
        // 2.55.0: the 2026 tier from the page text ("Silver benefits through ...").
        const tm = raw.match(/\b(Member|Silver|Gold)\b\s+benefits/i) || raw.match(/(?:status|level|tier)\s*:?\s*(Member|Silver|Gold)\b/i);
        if (tm) { const t = tierOf(tm[1]); if (t) { out.tier = t.name; out.tierLevel = t.level; } }
        // Daily set x/y: the label and the ring value, or "Daily set 3/3".
        // 2.81.0: the dashboard "Your activity" card says "Daily Set Activity:
        // 0/3" (the streak card, not the set): skip it.
        const dsRe = /daily set[^\d]{0,30}(\d{1,2})\s*\/\s*(\d{1,2})/ig;
        let ds = null;
        let dm;
        while ((dm = dsRe.exec(raw)) && !ds) {
            if (!/streak|activity/i.test(dm[0])) ds = dm;
        }
        if (ds) { out.dailySet = parseInt(ds[1], 10); out.dailySetMax = parseInt(ds[2], 10); out.dailySetDone = parseInt(ds[1], 10); }
        // 2.50.0: 2026 dashboard shape: "Searches today 28 of 90", "Desktop 28/30", "Mobile 0/0".
        const stm = raw.match(/searches today[^\d]{0,20}(\d{1,4})\s*(?:of|\/|de)\s*(\d{1,4})/i);
        if (stm) { out.searches = parseInt(stm[1], 10); out.searchesMax = parseInt(stm[2], 10); }
        const dkm = raw.match(/\bdesktop\b[^\d]{0,12}(\d{1,4})\s*\/\s*(\d{1,4})/i);
        if (dkm) { out.desktop = parseInt(dkm[1], 10); out.desktopMax = parseInt(dkm[2], 10); }
        // 2.84.0: the dashboard "Your activity" card says "Mobile App
        // Check-in: 1/1" (the app streak, not mobile search): skip it.
        const mbRe = /\bmobile\b[^\d]{0,12}(\d{1,4})\s*\/\s*(\d{1,4})/ig;
        let mbm = null;
        let mbx;
        while ((mbx = mbRe.exec(raw)) && !mbm) {
            if (!/app|check-?in/i.test(mbx[0])) mbm = mbx;
        }
        if (mbm) { out.mobile = parseInt(mbm[1], 10); out.mobileMax = parseInt(mbm[2], 10); }
        // Pending special activities: label present with Pending / not started nearby
        const near = function (re) {
            const m = re.exec(raw);
            if (!m) return false;
            const around = raw.slice(Math.max(0, m.index - 80), m.index + m[0].length + 200);
            return /\bpending\b|\bnot (?:yet )?(?:done|completed|started)\b|\bto do\b|\bin progress\b|\bavailable\b/i.test(around);
        };
        out.explore = near(/explore on bing/i);
        out.levelUp = near(/level up activities|level up/i);
        // 2.19.0: keep the activity names as a list too (for the breakdown line)
        const acts = [];
        const pushAct = function (name, re) {
            for (let i = 0; i < lines.length && i < 600; i += 1) {
                if (!re.test(lines[i])) continue;
                const after = lines[i].slice(lines[i].search(re) + lines[i].match(re)[0].length).replace(/^[\s:\-]+/, '');
                const nx = lines[i + 1] || '';
                if (/^pending|^not started|^earn \d+|^to do|^available/i.test(after) || /^earn \d+|^pending/i.test(nx) || after === '') {
                    if (acts.indexOf(name) < 0) acts.push(name);
                }
                break;
            }
        };
        pushAct('Explore on Bing', /explore on bing/i);
        pushAct('Level up activities', /level up activities/i);
        out.activities = acts;
        return out;
    }
    function readRewardsFromPage() {
        const out = { points: null, today: null, desktop: null, desktopMax: null, mobile: null, mobileMax: null, offers: null, streak: null, claimable: null, goals: null, streaks: null };
        // 2.58.0: keys that come from the RSC data in the HTML. That data is a
        // copy from page load: a live read (flyout, API) always wins over it.
        const rscKeys = {};
        if (!onRewardsHost() && !/(^|\.)bing\.com$/i.test(location.hostname)) return out;
        try {
            const pageTxt = (document.body && document.body.innerText) ? document.body.innerText : '';
            const parsed = parseRewardsText(pageTxt);
            Object.keys(parsed).forEach(function (k) { if (parsed[k] != null && parsed[k] !== false) out[k] = parsed[k]; });
            // available points: the redeem card first, then labels, then the profile button
            const redeem = document.querySelector('a[href*="/redeem"] p.text-title1');
            if (redeem) out.points = toInt(redeem.textContent);
            if (out.points == null) out.points = readPointsByLabel(LBL_AVAILABLE);
            if (out.points == null && parsed.points != null) out.points = parsed.points;
            if (out.points == null) {
                const prof = document.querySelector('button[aria-label*="profile" i] p, button[aria-label*="profil" i] p, button[aria-label*="perfil" i] p');
                if (prof) out.points = toInt(prof.textContent);
            }
            // today's points: the label first, else the value parsed from the text (2.54.0)
            const todayLabel = readPointsByLabel(LBL_TODAY);
            if (todayLabel != null) out.today = todayLabel;
            // 2.58.0: the RSC counters are the real numbers (15/200). The page
            // text can say 'Bing Search Streak Day 1 of 7' and must never win.
            try {
                const rsc0 = parsePointsCounters(document.documentElement ? document.documentElement.innerHTML : '');
                if (rsc0.desktop != null && rsc0.desktopMax != null) { out.desktop = rsc0.desktop; out.desktopMax = rsc0.desktopMax; rscKeys.desktop = true; rscKeys.desktopMax = true; }
                if (rsc0.mobile != null && rsc0.mobileMax != null) { out.mobile = rsc0.mobile; out.mobileMax = rsc0.mobileMax; rscKeys.mobile = true; rscKeys.mobileMax = true; }
                if (rsc0.points != null) { out.points = rsc0.points; rscKeys.points = true; }
                if (rsc0.today != null) { out.today = rsc0.today; rscKeys.today = true; }
                if (rsc0.pointsPerSearch != null) { out.pointsPerSearch = rsc0.pointsPerSearch; rscKeys.pointsPerSearch = true; }
            } catch (e) { /* page mid-render */ }
            // search progress: 10/200, desktop and mobile
            if (out.desktop == null) {
                const ctr = readSearchCounter();
                if (ctr) { out.desktop = ctr.done; out.desktopMax = ctr.max; }
            }
            const txt = (document.body && document.body.innerText) ? document.body.innerText : '';
            // 2.84.0: the dashboard "Your activity" card says "Mobile App
            // Check-in: 1/1" (the app streak, not mobile search): skip it.
            const mobRe = /\bmobile(?:\s+search)?\b[^\d]{0,20}(\d{1,3})\D{1,10}(\d{1,4})/ig;
            let mob = null;
            let mb;
            while ((mb = mobRe.exec(txt)) && !mob) {
                if (!/app|check-?in/i.test(mb[0])) mob = mb;
            }
            if (mob) { out.mobile = parseInt(mob[1], 10); out.mobileMax = parseInt(mob[2], 10); }
            // 2.51.0: RSC counters from the page HTML when the DOM text has none.
            try {
                const html = document.documentElement ? document.documentElement.innerHTML : '';
                const rsc = parsePointsCounters(html);
                if (out.desktop == null && rsc.desktop != null && rsc.desktopMax != null) { out.desktop = rsc.desktop; out.desktopMax = rsc.desktopMax; rscKeys.desktop = true; rscKeys.desktopMax = true; }
                if (out.mobile == null && rsc.mobile != null && rsc.mobileMax != null) { out.mobile = rsc.mobile; out.mobileMax = rsc.mobileMax; rscKeys.mobile = true; rscKeys.mobileMax = true; }
                if (out.points == null && rsc.points != null) { out.points = rsc.points; rscKeys.points = true; }
                if (out.searches == null && rsc.searches != null) { out.searches = rsc.searches; out.searchesMax = rsc.searchesMax; rscKeys.searches = true; rscKeys.searchesMax = true; }
                if (rsc.pointsPerSearch != null) { out.pointsPerSearch = rsc.pointsPerSearch; rscKeys.pointsPerSearch = true; }
                // 2.85.0: lifetime from the page RSC when the page text has no
                // "Lifetime points" label and the flight XHR fails.
                if (out.lifetime == null && typeof lifetimeFromRsc === 'function') {
                    const life = lifetimeFromRsc(html);
                    if (life != null) { out.lifetime = life; rscKeys.lifetime = true; }
                }
                const streaks = parseStreaksRsc(html);
                if (streaks.length) out.streaks = streaks;
                // 2.81.0: the page RSC daily set cards say which cards are done
                // (the dashboard text says "Daily Set Activity: 0/3").
                if (typeof parseDailySetRsc === 'function') {
                    const dsRsc = parseDailySetRsc(html);
                    if (dsRsc.length >= 2) {
                        let dsd = 0;
                        dsRsc.forEach(function (it) { if (it && it.isCompleted) dsd += 1; });
                        out.dailySetDone = dsd; out.dailySetMax = dsRsc.length;
                        rscKeys.dailySetDone = true; rscKeys.dailySetMax = true;
                    }
                }
            } catch (e) { /* page mid-render */ }
            // streak
            // 2.82.0: a whole word only: "Xbox Series X 500 pts" on /redeem is
            // not a streak of 500 days.
            const st = txt.match(/(\d{1,4})\s*(?:day|days|día|días|jour|jours|tag|tage)\s*(?:streak|racha|série|serie)\b/i) || txt.match(/(?:streak|racha|série|serie)\b[^\d]{0,12}(\d{1,4})/i);
            if (st) out.streak = parseInt(st[1], 10);
            out.offers = readOffers();
            try { const gl = readGoalsFromPage(document); if (gl.length) out.goals = gl; } catch (e) { /* page mid-render */ }
            // 2.83.0: an activity name that is already a goal on the page
            // (Explore on Bing, Level up activities) is not pending work.
            if (Array.isArray(out.activities) && out.activities.length && Array.isArray(out.goals) && out.goals.length) {
                const names = [];
                out.goals.forEach(function (g) {
                    if (g && g.title) names.push(String(g.title).toLowerCase().trim());
                    if (g && g.group) names.push(String(g.group).toLowerCase().trim());
                });
                out.activities = out.activities.filter(function (n) {
                    const a = String(n).toLowerCase().trim();
                    return !names.some(function (name) { return name && (a === name || a.indexOf(name + ' ') === 0); });
                });
            }
            const cardClaim = readClaimableFromPage();
            if (cardClaim != null) out.claimable = cardClaim;
            if (out.explore === true || out.levelUp === true) { /* pending activities detected */ }
        } catch (e) { /* page mid-render */ }
        if (Object.keys(rscKeys).length) out.rscKeys = rscKeys;
        return out;
    }

    // 2.19.0: values read from the rendered page win over API/flight values for
    // 15 s, so a cached API answer can never overwrite the live numbers on screen.
    let pageStats = null;
    let pageStatsAt = 0;
    // 2.58.0: when a live read (flyout, API) last set each key. The RSC copy in
    // the HTML is from page load, so it never wins over a live read.
    const liveAt = {};
    function mergeStats(src, from) {
        if (!src) return;
        let changed = false;
        let fresh = false;
        const keys = ['points', 'today', 'lifetime', 'desktop', 'desktopMax', 'desktopPoints', 'desktopPointsMax', 'mobile', 'mobileMax', 'offers', 'streak', 'claimable', 'month', 'year', 'searches', 'searchesMax', 'pointsPerSearch', 'dailySet', 'dailySetMax', 'dailySetDone', 'dailySetPointsLeft', 'dailySetCards', 'bonusOffers', 'bonusDone', 'bonusMax', 'bonusOpen', 'punchCards', 'punchDone', 'punchMax', 'punchOpen', 'activities', 'explore', 'levelUp', 'goals', 'exploreReport', 'exploreCards', 'starBonus', 'streaks', 'exploreOffers', 'visualActivation', 'tier', 'tierLevel', 'stamps', 'streakProtection', 'streakBonus', 'checkIn', 'levelProgress', 'moreOffers', 'levelTasks', 'monthlyBonuses'];
        // 2.81.0: the 2x search cap and tomorrow's Daily set preview.
        if (src.multiplier != null) keys.push('multiplier');
        if (src.dailySetTomorrow != null) keys.push('dailySetTomorrow');
        // 2.91.0: the monthly redemption discount coupon from the flyout.
        if (src.coupon != null) keys.push('coupon');
        // 2.32.0: a Daily set counter of 1 item ("0/1") is a summary, not the
        // cards: it must never replace the real total in the panel.
        const skipDs = src.dailySetMax != null && Number(src.dailySetMax) < 2;
        if (skipDs) { src.dailySetDone = null; src.dailySetMax = null; src.dailySet = null; }
        const rsc = from === 'page' && src.rscKeys ? src.rscKeys : null;
        let liveCredit = false;
        for (const k of keys) {
            if (src[k] == null) continue;
            if (k === 'goals' && Array.isArray(src[k]) && !src[k].length) continue;
            // 2.58.0: an empty list (activities: [], goals: []) is not a live
            // value: it must never mark the stats fresh or hide a real read.
            if (Array.isArray(src[k]) && !src[k].length) continue;
            fresh = true;
            if (from !== 'page' && src[k] !== stats[k] && pageStats && pageStats[k] != null && Date.now() - pageStatsAt < 15000 && !(pageStats.rscKeys && pageStats.rscKeys[k]) && !((k === 'claimable' || k === 'points') && Date.now() - claimClickedAt < 30000)) continue;
            // 2.58.0: the RSC copy is from page load. A live read wins over it.
            if (rsc && rsc[k] && liveAt[k] && src[k] !== stats[k] && !((k === 'claimable' || k === 'points') && Date.now() - claimClickedAt < 30000)) continue;
            const live = from !== 'page' || !(rsc && rsc[k]);
            if (live) liveAt[k] = Date.now();
            if (live && (k === 'points' || k === 'today' || k === 'desktop')) liveCredit = true;
            if (src[k] !== stats[k]) { stats[k] = src[k]; changed = true; }
        }
        // 2.58.0: the last time the counters came from a live read, not from
        // the RSC copy in the HTML. The no-credit check waits for this.
        if (liveCredit) stats.liveAt = Date.now();
        if (stats.points != null) stats.signedIn = true;
        if (src.dailySetMax != null && Number(src.dailySetMax) >= 2) stats.dailySetLocal = false;
        // 2.54.0: a read with live values is fresh even when nothing changed.
        // The no-credit check and the live plan need the read time, not the
        // last time a value changed.
        if (changed || fresh || !stats.at) { stats.at = Date.now(); stats.source = from || stats.source; }
        if (Array.isArray(src.goals) && src.goals.length) { try { noteGoals(src.goals); } catch (e) { /* goal watch failed */ } }
        try { if (typeof checkCreditFresh === 'function') checkCreditFresh(); } catch (e) { /* optional */ }
    }

    // Ask the Rewards API (same origin as the dashboard, so cookies apply). The
    // dashboard itself uses this endpoint; the response carries the same
    // userStatus object the page renders. Only read, never submit.
    function fetchStatsApi(force) {
        if (typeof suspendedNow === 'function' && suspendedNow()) return;
        const now = Date.now();
        if (statsBusy || (!force && now - statsFetchedAt < 15000)) return;
        statsBusy = true;
        statsFetchedAt = now;
        const done = function (ok, data) {
            statsBusy = false;
            if (!ok || !data) { fetchFlightStats(); return; }
            try {
                const dash = data.dashboard || data;
                const us = dash.userStatus || {};
                const c = us.counters || {};
                const out = {};
                if (us.availablePoints != null) out.points = Number(us.availablePoints);
                if (us.lifetimePoints != null) out.lifetime = Number(us.lifetimePoints);
                if (us.isRewardsUser === false) stats.signedIn = false;
                if (out.points != null) stats.signedIn = true;
                // 2.55.0: the 2026 tier from the API userStatus.
                const lvlRaw = us.levelInfo && us.levelInfo.activeLevel != null ? us.levelInfo.activeLevel : (us.level != null ? us.level : null);
                if (lvlRaw != null) { const t = tierOf(lvlRaw); if (t) { out.tier = t.name; out.tierLevel = t.level; } }
                const sumPc = function (list) {
                    if (!Array.isArray(list) || !list.length) return null;
                    let a = 0; let b = 0;
                    list.forEach(function (x) { a += Number(x.pointProgress) || 0; b += Number(x.pointProgressMax || x.pointMax) || 0; });
                    return b > 0 ? { done: a, max: b } : null;
                };
                const pc = sumPc(c.pcSearch);
                const mob = sumPc(c.mobileSearch);
                if (pc) { out.desktop = pc.done; out.desktopMax = pc.max; }
                if (mob) { out.mobile = mob.done; out.mobileMax = mob.max; }
                // 2.10.0: today's points from the day counters when the page label is missing.
                let daySum = 0; let dayN = 0;
                ['pcSearch', 'mobileSearch', 'activityAndQuiz', 'dailyPoint'].forEach(function (k) {
                    (Array.isArray(c[k]) ? c[k] : []).forEach(function (x) {
                        if (x && x.pointProgress != null) { daySum += Number(x.pointProgress) || 0; dayN += 1; }
                    });
                });
                if (stats.today == null && dayN > 0) out.today = daySum;
                const numOf = function (v) { const n = Number(v); return Number.isFinite(n) && n >= 0 ? Math.round(n) : null; };
                const mth = numOf(us.pointsEarnedThisMonth != null ? us.pointsEarnedThisMonth : (us.monthlyPoints != null ? us.monthlyPoints : us.pointsEarnedMonth));
                if (mth != null) out.month = mth;
                const yr = numOf(us.pointsEarnedThisYear != null ? us.pointsEarnedThisYear : (us.yearlyPoints != null ? us.yearlyPoints : us.pointsEarnedYear));
                if (yr != null) out.year = yr;
                const sk = numOf(us.dailyStreak != null ? us.dailyStreak : us.streakCount);
                if (sk != null) out.streak = sk;
                const dsList = Array.isArray(c.dailySet) ? c.dailySet : null;
                if (dsList && dsList.length) {
                    let dsd = 0;
                    dsList.forEach(function (x) {
                        if (x && (x.completed === true || x.isCompleted === true || (x.pointProgress != null && Number(x.pointProgress) > 0 && Number(x.pointProgress) >= Number(x.pointProgressMax || x.pointMax || 1)))) dsd += 1;
                    });
                    out.dailySetDone = dsd;
                    out.dailySetMax = dsList.length;
                }
                // 2.10.0: claimable points from the dashboard's claim banner.
                const banner = dash.pointClaimBannerPromotion || dash.promotionalItem || null;
                const bAttrs = banner && banner.attributes ? banner.attributes : null;
                if (bAttrs && bAttrs.claimable_points != null) {
                    const cp = toInt(bAttrs.claimable_points);
                    if (cp != null && cp >= 0) out.claimable = cp;
                }
                // 2.46.0: More activities and punch cards from the same payload.
                // 2.54.0: an empty list is not stored, so the RSC fallback runs.
                const bonus = bonusOffersFromApi(dash);
                if (bonus.length) out.bonusOffers = bonus;
                let bmax = 0; let bdone = 0; let bopen = 0;
                bonus.forEach(function (o) {
                    if (!bonusOfferBase(o) || !(Number(o.points) > 0)) return;
                    bmax += 1;
                    if (o.complete) bdone += 1; else bopen += 1;
                });
                out.bonusMax = bmax; out.bonusDone = bdone; out.bonusOpen = bopen;
                const punch = punchCardsFromApi(dash);
                if (punch.length) out.punchCards = punch;
                let pmax = 0; let pdone = 0; let popen = 0;
                punch.forEach(function (c) {
                    if (!c || !(Number(c.points) > 0) || c.locked) return;
                    pmax += 1;
                    if (c.complete) pdone += 1; else popen += 1;
                });
                out.punchMax = pmax; out.punchDone = pdone; out.punchOpen = popen;
                // 2.10.0: the live redemption catalog from the same payload.
                const items = catalogItemsFrom(data);
                if (items.length) {
                    // 2.86.0: an auto goal picked from the poor redeem page
                    // list is picked again from the rich API list.
                    const fromRedeem = catalog.source === 'redeem';
                    noteCatalog(items);
                    catalog = items;
                    catalogAt = Date.now();
                    catalog.source = 'api';
                    writeJsonKey(CATALOG_KEY, { at: catalogAt, items: items, source: 'api' });
                    if (fromRedeem && typeof goalState !== 'undefined' && goalState && goalState.auto && typeof writeGoal === 'function') { goalState = null; writeGoal(null); }
                    autoPickGoal();
                }
                mergeStats(out, 'api');
                recordPointsSnapshot(stats.points, stats.lifetime, stats.today);
                try { verifyLastClaim(); } catch (e) { /* optional */ }
                maybeClaim();
                render();
                fetchSiteGoal(false);
                if (out.points == null) fetchFlightStats();
            } catch (e) { /* unexpected shape */ }
        };
        try {
            if (typeof GM_xmlhttpRequest === 'function') {
                GM_xmlhttpRequest({
                    method: 'GET', url: rewardsApiUrl(), timeout: 8000, headers: { 'Accept': 'application/json' },
                    onload: function (res) { try { done(res.status >= 200 && res.status < 300, JSON.parse(res.responseText)); } catch (e) { done(false, null); } },
                    onerror: function () { done(false, null); },
                    ontimeout: function () { done(false, null); }
                });
            } else if (typeof fetch === 'function') {
                fetch(rewardsApiUrl(), { credentials: 'include', cache: 'no-store' })
                    .then(function (r) { if (!r.ok) throw new Error('bad'); return r.json(); })
                    .then(function (d) { done(true, d); })
                    .catch(function () { done(false, null); });
            } else { statsBusy = false; }
        } catch (e) { statsBusy = false; }
    }

