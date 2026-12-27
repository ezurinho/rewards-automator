    // ---- 2.51.0: Explore on Bing cards -------------------------------------
    // Each Explore on Bing card is a topic ("Find your next read", "Get
    // creative", ...). The card must be opened once to activate it, then the
    // right search term earns the 10 points; a random query does not. The
    // keyword map comes from the community list of 41 cards and the open-source
    // scripts that solve them (amit/Bing_Rewards, PointsHarvest).
    const EXPLORE_KEY = 'ra_explore_v1';
    const EXPLORE_RULES = [
        // 2.59.0: the live /earn Explore cards (beauty, bank, concerts, lyrics,
        // rental cars, cruises, internet, cell phone plans).
        { key: 'beauty', words: ['beauty', 'haircare', 'hair care', 'fragrance', 'perfume', 'makeup', 'skin care', 'skincare'], query: function () { return 'best beauty products'; } },
        { key: 'concert', words: ['concert', 'concerts', 'tickets for concerts', 'live music'], query: function () { return 'concert tickets near me'; } },
        // 2.71.0: the community term for "Take off soon" is "Affordable
        // flights to [city]". The term still carries "flights to new york"
        // for "Plan a quick getaway". "cheap flights to new york" is the
        // second term (EXPLORE_ALTS).
        { key: 'flight', words: ['affordable flight', 'flights to', 'take off soon', 'flight', 'getaway', 'vacation', 'travel', 'trip'], query: function () { return 'affordable flights to new york'; } },
        { key: 'weather', words: ['weather', 'temperature', 'climate', 'forecast'], query: function () { return 'weather in new york'; } },
        { key: 'book', words: ['book', 'read', 'reading', 'reviews'], query: function () { return 'book stores near me'; } },
        { key: 'craft', words: ['creative', 'diy', 'craft', 'supplies', 'kits'], query: function () { return 'fun art supplies'; } },
        { key: 'news', words: ['news', "what's new", 'latest', 'breaking'], query: function () { return 'latest news'; } },
        { key: 'job', words: ['job', 'roles', 'career', 'hiring', 'employment'], query: function () { return 'open roles at microsoft'; } },
        { key: 'shopping', words: ['deals', 'shopping', 'items', 'buy', 'purchase', 'tools'], query: function () { return 'tools kits'; } },
        { key: 'insurance', words: ['insurance', 'protect', 'coverage'], query: function () { return 'best insurance plans'; } },
        // 2.70.0: the rental cars card ("Drive your way") takes its own term
        // from the community list: "rental cars near me" (live: +10 points).
        // "deals on cars" stays for the old "Hit the road" card.
        { key: 'rental', words: ['rental', 'rental car', 'rental cars', 'rent a car', 'book rental', 'drive your way'], query: function () { return 'rental cars near me'; } },
        { key: 'car', words: ['hit the road', 'deals on cars', 'car', 'vehicle', 'auto', 'road', 'automotive', 'drive', 'rental'], query: function () { return 'deals on cars'; } },
        { key: 'credit-card', words: ['credit card', 'swipe', 'credit cards'], query: function () { return 'credit cards with top rewards and rates'; } },
        { key: 'internet', words: ['internet', 'broadband', 'wifi'], query: function () { return 'internet plans near me'; } },
        { key: 'home', words: ['home', 'upgrade', 'space', 'improvement', 'renovation'], query: function () { return 'home improvements'; } },
        { key: 'flower', words: ['flower', 'smile', 'bouquet'], query: function () { return 'flower delivery options'; } },
        // 2.70.0: "Catch the show" is the "Shows near me" card (community
        // list, live: +10 points). The extra words give this rule the lead
        // over the old concert rule.
        { key: 'show', words: ['concert', 'show', 'tickets', 'events', 'happening', 'tickets for concerts', 'catch the show'], query: function () { return 'shows near me'; } },
        { key: 'cruise', words: ['cruise', 'sail', 'destinations'], query: function () { return 'cruise deals and locations'; } },
        { key: 'word', words: ['meaning', 'definition', 'explain', 'vocabulary'], query: function () { return 'meaning of serendipity'; } },
        { key: 'pet', words: ['pet', 'furry', 'dog', 'cat'], query: function () { return 'pet food'; } },
        { key: 'food', words: ['restaurant', 'food', 'dining', 'eat', 'cook', 'recipe', 'bake'], query: function () { return 'restaurants near me'; } },
        { key: 'loan', words: ['loan', 'mortgage', 'financing', 'future', 'student loan'], query: function () { return 'student loan options'; } },
        { key: 'movie', words: ['movie', 'film', 'cinema', 'cast'], query: function () { return 'movie cast'; } },
        { key: 'sports', words: ['sports', 'scores', 'match', 'team', 'won', 'league', 'standings'], query: function () { return 'lakers vs celtics'; } },
        // 2.70.0: "Learn song lyrics" needs a song name with the word lyrics
        // ("Bing Lyrics <song>"); "lyrics of Shape of You" paid +10 live.
        { key: 'lyrics', words: ['lyrics', 'song', 'music'], query: function () { return 'lyrics of Shape of You'; } },
        { key: 'person', words: ['person', 'biography', 'who is', 'facts'], query: function () { return 'who is albert einstein'; } },
        { key: 'quote', words: ['quote', 'saying', 'wisdom', 'inspiration'], query: function () { return 'famous quotes'; } },
        { key: 'stock', words: ['stock', 'share', 'market', 'economy'], query: function () { return 'latest stock price for microsoft'; } },
        { key: 'hotel', words: ['hotel', 'stay', 'accommodation', 'resort'], query: function () { return 'hotels near me'; } },
        // 2.70.0: "Feeling symptoms?" is the health card ("Symptoms of [x]");
        // the plural word matched no rule before.
        { key: 'health', words: ['health', 'symptom', 'symptoms', 'medical', 'treatment'], query: function () { return 'symptoms of a cold'; } },
        { key: 'realestate', words: ['real estate', 'house', 'apartment', 'property'], query: function () { return 'real estate near me'; } },
        { key: 'currency', words: ['currency', 'conversion', 'exchange'], query: function () { return 'usd to eur exchange rate'; } },
        { key: 'gaming', words: ['gaming', 'game', 'video game', 'console', 'controller', 'xbox', 'playstation'], query: function () { return 'video game info'; } },
        { key: 'streaming', words: ['streaming', 'stream', 'platforms', 'bundles', 'tv show', 'series'], query: function () { return 'latest streaming platforms'; } },
        { key: 'phone', words: ['cell phone', 'phone plan', 'mobile', 'talk', 'text', 'carrier', 'cell plan'], query: function () { return 'cell phone plans'; } },
        { key: 'bank', words: ['bank', 'banking', 'checking', 'savings account', 'savings', 'account', 'financial'], query: function () { return 'checking account options'; } },
        { key: 'spot', words: ['spot', 'adventure', 'explore', 'new place', 'landmarks'], query: function () { return 'historical landmarks in new york'; } },
        { key: 'translate', words: ['translate', 'translation', 'language'], query: function () { return 'translate hello from english to spanish'; } },
        { key: 'credit-score', words: ['credit score', 'credit report', 'raise my credit', 'score'], query: function () { return 'raise my credit score'; } },
        { key: 'coupon', words: ['coupon', 'discount', 'save more', 'save'], query: function () { return 'coupons for laptops'; } },
        { key: 'sleep', words: ['sleep', 'mattress', 'mattresses', 'bed', 'bedding'], query: function () { return 'top rated mattresses'; } },
        { key: 'parking', words: ['parking', 'airport'], query: function () { return 'airport parking'; } },
        { key: 'jewelry', words: ['jewelry', 'jewellery', 'shine', 'necklace', 'ring', 'earrings', 'bracelet'], query: function () { return 'jewelry stores near me'; } },
        { key: 'tracking', words: ['track your delivery', 'tracking', 'ups'], query: function () { return 'ups tracking'; } },
        { key: 'time', words: ['what time is it', 'time in'], query: function () { return 'time in new york'; } }
    ];
    function exploreQueryFor(title, desc) {
        const text = String((title || '') + ' ' + (desc || '')).toLowerCase();
        let best = null;
        let bestN = 0;
        for (let i = 0; i < EXPLORE_RULES.length; i += 1) {
            const rule = EXPLORE_RULES[i];
            let n = 0;
            for (let k = 0; k < rule.words.length; k += 1) {
                const w = rule.words[k];
                const hit = w.indexOf(' ') >= 0 ? text.indexOf(w) >= 0 : new RegExp('\\b' + w + '\\b').test(text);
                if (hit) n += 1;
            }
            if (n > bestN) { bestN = n; best = rule; }
        }
        if (best) return { query: best.query(), key: best.key };
        const m = String(desc || '').match(/search\b.*?\b(?:for|to)\s+(.+?)(?:\.|$)/i);
        if (m && m[1].trim()) return { query: m[1].trim().slice(0, 80), key: 'desc' };
        const t = String(title || '').replace(/\s+/g, ' ').trim();
        return { query: t ? t.slice(0, 80) : 'bing rewards', key: 'title' };
    }
    // 2.70.0: a second search term per key. When the first search does not
    // credit the card (it stays open), the worker reports the card again and
    // tries this term once before it marks the card tried for the day.
    const EXPLORE_ALTS = {
        rental: 'rent a car',
        lyrics: 'Bing Lyrics Shape of You',
        show: 'concert tickets near me',
        flight: 'cheap flights to new york'
    };
    function exploreAltFor(key) {
        const k = String(key || '');
        return Object.prototype.hasOwnProperty.call(EXPLORE_ALTS, k) ? String(EXPLORE_ALTS[k]) : '';
    }
    function exploreCardInfo(node) {
        if (!node) return null;
        const text = String(node.textContent || '').replace(/[\u200b-\u200d\ufeff]/g, '').replace(/\s+/g, ' ').trim();
        const label = String(node.getAttribute ? (node.getAttribute('aria-label') || '') : '').replace(/\s+/g, ' ').trim();
        const all = (text || label).trim();
        if (!all) return null;
        // 2.59.0: 'Unlocks tomorrow' cards are not work today (live /earn has 4).
        if (/(completed|locked|available tomorrow|unlocks tomorrow|coming soon)/i.test(all)) return null;
        let title = '';
        try {
            const kids = node.querySelectorAll ? node.querySelectorAll('h1, h2, h3, h4, strong, b, p, span, div') : [];
            for (let i = 0; i < kids.length && i < 30; i += 1) {
                const t = String(kids[i].textContent || '').replace(/[\u200b-\u200d\ufeff]/g, '').replace(/\s+/g, ' ').trim();
                if (!t || t.length > 60 || /\d/.test(t)) continue;
                if (/^(pending|completed|done|locked|earn|claim|active|available|new|try it)$/i.test(t)) continue;
                if (t === all) continue;
                title = t;
                break;
            }
        } catch (e) { title = ''; }
        if (!title) {
            const m = all.match(/^([^.!?]{3,60}?)(?:\s+(?:earn|pending|completed|\+?\d))/i);
            title = m ? m[1].trim() : all.slice(0, 60).trim();
        }
        const ptsM = all.match(/(?:\+\s*)?(\d+)\s*(?:pts?|points?)\b/i) || all.match(/\+\s*(\d+)\b/);
        const points = ptsM ? Number(ptsM[1]) : null;
        const id = title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40);
        if (!id) return null;
        return { id: id, title: title, desc: all, points: points, href: String(node.getAttribute ? (node.getAttribute('href') || '') : '') };
    }
    function exploreCardsFrom(doc) {
        const d = doc || document;
        const out = [];
        const seen = {};
        let nodes = [];
        try { nodes = d.querySelectorAll('section#exploreonbing a[href], a[href*="rwAutoFlyout=exb"], a[href*="exploreonbing"]'); } catch (e) { nodes = []; }
        for (let i = 0; i < nodes.length && out.length < 12; i += 1) {
            const node = nodes[i];
            if (node.closest && node.closest('#ra-host')) continue;
            if (node.getAttribute && node.getAttribute('aria-disabled') === 'true') continue;
            const info = exploreCardInfo(node);
            if (!info || seen[info.id]) continue;
            seen[info.id] = true;
            out.push(info);
        }
        return out;
    }
    function readExplore() {
        let raw = null;
        try { raw = JSON.parse(String(GM_getValue(EXPLORE_KEY, '') || 'null')); } catch (e) { raw = null; }
        const day = dailyDayKey();
        if (!raw || typeof raw !== 'object' || raw.day !== day) return { day: day, done: [], tried: [], retry: {}, current: null };
        return {
            day: day,
            done: Array.isArray(raw.done) ? raw.done.filter(function (x) { return typeof x === 'string'; }).slice(0, 20) : [],
            tried: Array.isArray(raw.tried) ? raw.tried.filter(function (x) { return typeof x === 'string'; }).slice(0, 20) : [],
            retry: raw.retry && typeof raw.retry === 'object' && !Array.isArray(raw.retry) ? raw.retry : {},
            current: raw.current && typeof raw.current === 'object' && raw.current.id ? raw.current : null
        };
    }
    function writeExplore(ex) {
        try { GM_setValue(EXPLORE_KEY, JSON.stringify(ex)); } catch (e) { /* storage blocked */ }
    }
    // 2.92.0: a failed Explore card is noted in today's log and tried again by
    // itself after a short wait (1 min, 2 min, 5 min). After 3 misses it rests
    // for the day.
    function exploreRetry(ex, id, title, now) {
        if (!ex || !id) return;
        if (ex.tried.indexOf(id) < 0) ex.tried.push(id);
        if (!ex.retry || typeof ex.retry !== 'object') ex.retry = {};
        const prev = ex.retry[id] && typeof ex.retry[id] === 'object' ? ex.retry[id] : null;
        const tries = (prev ? Number(prev.tries) || 0 : 0) + 1;
        const wait = [60000, 120000, 300000][Math.min(2, tries - 1)];
        if (tries < 3) {
            ex.retry[id] = { tries: tries, at: now + wait };
            try { noteRetry('Explore: ' + (title || 'card') + ' failed, retry in ' + Math.round(wait / 60000) + ' min'); } catch (e) { /* optional */ }
        } else {
            ex.retry[id] = { tries: tries, at: 0 };
            try { noteRetry('Explore: ' + (title || 'card') + ' failed ' + tries + ' times, skipped today'); } catch (e) { /* optional */ }
        }
    }
    function exploreTodo(doc, now) {
        const ex = readExplore();
        const t = now == null ? Date.now() : Number(now);
        let cards = exploreCardsFrom(doc);
        // 2.59.0: the flyout knows which Explore cards are open today. A card
        // that is locked until tomorrow or already done is never work.
        // 2.61.0: the flyout report cards carry the same lock state.
        const fly = typeof stats !== 'undefined' && stats && Array.isArray(stats.exploreCards) ? stats.exploreCards : [];
        const repCards = typeof stats !== 'undefined' && stats && stats.exploreReport && Array.isArray(stats.exploreReport.cards) ? stats.exploreReport.cards : [];
        // 3.0.5: the dashboard page has no Explore cards in the DOM. The flyout
        // report has the same cards with their title, offer id and hash, so the
        // quiet path can run from the dashboard tab too.
        if (!cards.length) {
            const seenFly = {};
            repCards.concat(fly).forEach(function (f) {
                if (!f || !f.title) return;
                const id = String(f.title).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40);
                if (!id || seenFly[id]) return;
                seenFly[id] = true;
                cards.push({ id: id, title: String(f.title), desc: String(f.description || f.title), points: f.points != null ? Number(f.points) : null, href: String(f.destination || '') });
            });
        }
        const byTitle = {};
        fly.concat(repCards).forEach(function (f) {
            const k = String(f && f.title || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
            if (k && !byTitle[k]) byTitle[k] = f;
        });
        const todo = cards.filter(function (c) {
            if (ex.done.indexOf(c.id) >= 0) return false;
            if (ex.tried.indexOf(c.id) >= 0) {
                // 2.92.0: a failed card comes back after its retry wait (max 3 tries).
                const r = ex.retry && ex.retry[c.id];
                if (!r || (Number(r.tries) || 0) >= 3 || t < (Number(r.at) || 0)) return false;
            }
            const k = String(c.title || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
            const f = byTitle[k];
            if (f && (f.complete || f.unlocked === false)) return false;
            return true;
        });
        return { ex: ex, cards: cards, todo: todo };
    }
    function dailySetResting(now) {
        const ds = dailySetToday();
        if (ds.finished) return true;
        if (ds.giveUpAt && now < ds.giveUpAt) return true;
        if (ds.current) return false;
        let cards = [];
        try { cards = dailySetCollect(document); } catch (e) { cards = []; }
        return !cards.length;
    }
    // 2.52.0: match an Explore on Bing card to its RSC offer by title, else the
    // first open Explore offer.
    function exploreOfferFor(title, offers) {
        const list = Array.isArray(offers) ? offers : [];
        if (!list.length) return null;
        const t = String(title || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
        let first = null;
        for (let i = 0; i < list.length; i += 1) {
            const o = list[i];
            if (!o || !o.hash) continue;
            if (!first) first = o;
            const ot = String(o.title || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
            if (t && ot && (ot === t || ot.indexOf(t) >= 0 || t.indexOf(ot) >= 0)) return o;
        }
        return first;
    }
    // 2.61.0: match an Explore on Bing card to its flyout report entry by
    // title, else the first open card with a hash.
    function exploreReportFor(title, cards) {
        const list = Array.isArray(cards) ? cards : [];
        if (!list.length) return null;
        const t = String(title || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
        let first = null;
        for (let i = 0; i < list.length; i += 1) {
            const c = list[i];
            if (!c || !c.hash || c.complete || c.unlocked === false) continue;
            if (!first) first = c;
            const ct = String(c.title || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
            if (t && ct && (ct === t || ct.indexOf(t) >= 0 || t.indexOf(ct) >= 0)) return c;
        }
        return first;
    }
    // 2.61.0: report an Explore on Bing card through the flyout's own report
    // endpoint. The flyout page sends the card hash to
    // /msrewards/api/v1/reportactivity with the channel and partner id from
    // the flyout JSON. This is the call that starts the card (isInProgress),
    // so the Bing homepage and the search page can finish it.
    function reportFlyoutActivity(win, entry, report) {
        return new Promise(function (resolve) {
            if (!entry || !entry.hash || !entry.offerId) { resolve(false); return; }
            const rep = report && typeof report === 'object' ? report : {};
            const body = JSON.stringify({
                ActivityType: entry.activityType || 'bingredirect',
                ActivitySubType: '',
                OfferId: entry.offerId,
                Channel: rep.channel || 'BingFlyout',
                PartnerId: rep.partnerId || 'BingRewards',
                UserId: rep.userId || '',
                AuthKey: entry.hash,
                ActivityCount: 1
            });
            const url = 'https://www.bing.com/msrewards/api/v1/reportactivity';
            const headers = { 'Content-Type': 'application/json', 'Accept': 'application/json, text/plain, */*' };
            const okText = function (text) {
                try {
                    const j = JSON.parse(String(text || ''));
                    if (j && j.ErrorDetail && Number(j.ErrorDetail.ErrorCode) === 0) return true;
                } catch (e) { /* not json */ }
                return /"ErrorCode"\s*:\s*0\b/.test(String(text || ''));
            };
            if (typeof GM_xmlhttpRequest === 'function') {
                try {
                    GM_xmlhttpRequest({
                        method: 'POST', url: url, timeout: 12000, headers: headers, data: body,
                        onload: function (res) { resolve(!!res && res.status >= 200 && res.status < 300 && okText(res.responseText)); },
                        onerror: function () { resolve(false); },
                        ontimeout: function () { resolve(false); }
                    });
                    return;
                } catch (e) { /* fall through to fetch */ }
            }
            const w = win || (typeof window !== 'undefined' ? window : null);
            if (!w || typeof w.fetch !== 'function') { resolve(false); return; }
            try {
                w.fetch(url, { method: 'POST', credentials: 'include', headers: headers, body: body })
                    .then(function (r) { return r && r.ok ? r.text() : ''; })
                    .then(function (t) { resolve(okText(t)); })
                    .catch(function () { resolve(false); });
            } catch (e) { resolve(false); }
        });
    }
    // 2.76.0: quiet Explore. The card runs with background calls first: the
    // flyout report starts it, then the same report calls the Bing search
    // page sends (ncheader + reportActivity with the page IG, then the rdr=1
    // round with the second IG and the page category list). No tab and no
    // page refresh. Only when the card stays open does the hidden worker tab
    // open the search page once.
    function exploreSearchUrl(query, ig, work) {
        let url = 'https://www.bing.com/search?q=' + encodeURIComponent(query || 'bing rewards') + '&form=QBLH';
        if (ig) url += '&rdr=1&rdrig=' + encodeURIComponent(ig);
        if (work) url += '&ra=work';
        return url;
    }
    function explorePageInfo(html) {
        const h = String(html || '');
        const ig = (h.match(/\bIG\s*:\s*"([0-9A-Fa-f]{16,64})"/) || [])[1] || '';
        const iid = (h.match(/window\.data_iid\s*=\s*"([^"]+)"/) || [])[1] || '';
        const cg = (h.match(/window\["rw_mqs_cg"\]\s*=\s*"([^"]*)"/) || [])[1] || '';
        return { ig: ig, iid: iid, cg: cg };
    }
    function exploreGet(url) {
        return new Promise(function (resolve) {
            if (typeof GM_xmlhttpRequest !== 'function') { resolve(''); return; }
            let done = false;
            const fin = function (v) { if (done) return; done = true; resolve(v); };
            try {
                GM_xmlhttpRequest({
                    method: 'GET', url: url, timeout: 20000,
                    headers: { 'Accept': 'text/html,application/xhtml+xml', 'Accept-Language': 'en-US,en;q=0.9' },
                    onload: function (res) { fin(res && res.status >= 200 && res.status < 300 ? String(res.responseText || '') : ''); },
                    onerror: function () { fin(''); },
                    ontimeout: function () { fin(''); }
                });
            } catch (e) { fin(''); }
        });
    }
    function explorePost(url, body) {
        return new Promise(function (resolve) {
            if (typeof GM_xmlhttpRequest !== 'function') { resolve(false); return; }
            let done = false;
            const fin = function (ok) { if (done) return; done = true; resolve(ok); };
            try {
                GM_xmlhttpRequest({
                    method: 'POST', url: url, timeout: 15000,
                    headers: { 'Content-Type': 'application/x-www-form-urlencoded', 'Accept': '*/*' },
                    data: body,
                    onload: function (res) { fin(!!res && res.status >= 200 && res.status < 300); },
                    onerror: function () { fin(false); },
                    ontimeout: function () { fin(false); }
                });
            } catch (e) { fin(false); }
        });
    }
    function exploreWait(ms) {
        return new Promise(function (resolve) { setTimeout(resolve, ms); });
    }
    async function exploreBgSearch(query) {
        const q = String(query || 'bing rewards');
        const base = 'https://www.bing.com';
        const url1 = base + '/search?q=' + encodeURIComponent(q) + '&form=QBLH';
        const a = explorePageInfo(await exploreGet(url1));
        if (!a.ig) return { ok: false, ig: '' };
        await explorePost(base + '/rewardsapp/ncheader?ver=78994489&IID=SERP.5054&IG=' + encodeURIComponent(a.ig) + '&ajaxreq=1', 'wb=1;i=1;v=1');
        const ok1 = await explorePost(base + '/rewardsapp/reportActivity?IG=' + encodeURIComponent(a.ig) + '&IID=' + encodeURIComponent(a.iid || 'SERP.5064') + '&q=' + encodeURIComponent(q) + '&form=QBLH&cg=' + encodeURIComponent(a.cg) + '&ajaxreq=1', 'url=' + encodeURIComponent(url1) + '&V=web');
        const url2 = url1 + '&rdr=1&rdrig=' + encodeURIComponent(a.ig);
        const b = explorePageInfo(await exploreGet(url2));
        let ok2 = false;
        if (b.ig) {
            await explorePost(base + '/rewardsapp/ncheader?ver=78994489&IID=SERP.5054&IG=' + encodeURIComponent(b.ig) + '&ajaxreq=1', 'wb=1;i=1;v=1');
            ok2 = await explorePost(base + '/rewardsapp/reportActivity?IG=' + encodeURIComponent(b.ig) + '&IID=' + encodeURIComponent(b.iid || 'SERP.5060') + '&q=' + encodeURIComponent(q) + '&form=QBLH&rdr=1&rdrig=' + encodeURIComponent(a.ig) + '&cg=' + encodeURIComponent(b.cg || a.cg) + '&ajaxreq=1', 'url=' + encodeURIComponent(url2) + '&V=web');
        }
        return { ok: ok1 || ok2, ig: a.ig };
    }
    function fetchFlyoutJson() {
        return new Promise(function (resolve) {
            const url = 'https://www.bing.com/rewards/panelflyout/getuserinfo?channel=BingFlyout&partnerId=BingRewards';
            const parse = function (text) { try { return JSON.parse(String(text || '')); } catch (e) { return null; } };
            if (typeof GM_xmlhttpRequest === 'function') {
                try {
                    GM_xmlhttpRequest({
                        method: 'GET', url: url, timeout: 15000,
                        headers: { Accept: 'application/json' },
                        onload: function (res) { try { if (typeof noteSuspendedText === 'function') noteSuspendedText(res && res.responseText, 'flyout'); } catch (e) { /* optional */ } resolve(res && res.status >= 200 && res.status < 300 ? parse(res.responseText) : null); },
                        onerror: function () { resolve(null); },
                        ontimeout: function () { resolve(null); }
                    });
                    return;
                } catch (e) { /* fall through */ }
            }
            if (typeof fetch !== 'function') { resolve(null); return; }
            try {
                fetch(url, { credentials: 'include', headers: { Accept: 'application/json' }, cache: 'no-store' })
                    .then(function (r) { return r && r.ok ? r.text().then(function (t) { try { if (typeof noteSuspendedText === 'function') noteSuspendedText(t, 'flyout'); } catch (e) { /* optional */ } return parse(t); }) : null; })
                    .then(function (d) { resolve(d || null); })
                    .catch(function () { resolve(null); });
            } catch (e) { resolve(null); }
        });
    }
    function exploreFlyoutState(data, cur) {
        const rep = data && typeof flyoutExploreReport === 'function' ? flyoutExploreReport(data) : null;
        const cards = rep && Array.isArray(rep.cards) ? rep.cards : [];
        const info = data && data.userInfo && typeof data.userInfo === 'object' ? data.userInfo : {};
        const points = info.balance != null && Number.isFinite(Number(info.balance)) ? Number(info.balance) : null;
        const t = String(cur && cur.title || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
        let hit = null;
        for (let i = 0; i < cards.length; i += 1) {
            const c = cards[i];
            if (!c) continue;
            const ct = String(c.title || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
            if (cur && cur.offerId && c.offerId === cur.offerId) { hit = c; break; }
            if (t && ct && (ct === t || ct.indexOf(t) >= 0 || t.indexOf(ct) >= 0)) { hit = c; break; }
        }
        return { card: hit, points: points };
    }
    function exploreCardCredited(st, beforePoints) {
        if (!st) return false;
        if (st.card && st.card.complete === true) return true;
        if (beforePoints != null && st.points != null && Number(st.points) > Number(beforePoints)) return true;
        return false;
    }
    let exploreQuietBusy = false;
    let explorePageCheck = null;
    async function exploreQuietCard(cur, entry, rep) {
        const before = cur.beforePoints != null ? Number(cur.beforePoints) : null;
        const activate = async function () {
            if (entry && entry.hash && typeof reportFlyoutActivity === 'function') {
                try { await reportFlyoutActivity(window, entry, rep); } catch (e) { /* optional */ }
            } else if (typeof reportBonusOfferAction === 'function' && typeof discoverReportAction === 'function' && typeof window !== 'undefined') {
                const offer = typeof exploreOfferFor === 'function' ? exploreOfferFor(cur.title, stats.exploreOffers) : null;
                if (offer && offer.hash) {
                    try {
                        const actionId = await discoverReportAction(window);
                        if (actionId) await reportBonusOfferAction(window, { offerId: offer.offerId, hash: offer.hash, activityType: offer.activityType || 11, isPromotional: false }, actionId);
                    } catch (e) { /* optional */ }
                }
            }
        };
        await activate();
        await exploreWait(1200);
        const sent = await exploreBgSearch(cur.query);
        await exploreWait(2500);
        if (exploreCardCredited(exploreFlyoutState(await fetchFlyoutJson(), cur), before)) return { ok: true, ig: sent.ig };
        await exploreWait(2000);
        if (exploreCardCredited(exploreFlyoutState(await fetchFlyoutJson(), cur), before)) return { ok: true, ig: sent.ig };
        // 3.0.6: the card is still open: report it again and try the second
        // term (the flyout search hint) once before the worker tab opens.
        if (cur.alt && !cur.retried) {
            cur.retried = true;
            cur.query = cur.alt;
            const ex = readExplore();
            if (ex.current && ex.current.id === cur.id) { ex.current.retried = true; ex.current.query = cur.alt; writeExplore(ex); }
            await activate();
            await exploreWait(1200);
            const sent2 = await exploreBgSearch(cur.query);
            await exploreWait(2500);
            if (exploreCardCredited(exploreFlyoutState(await fetchFlyoutJson(), cur), before)) return { ok: true, ig: sent2.ig || sent.ig };
            await exploreWait(2000);
            return { ok: exploreCardCredited(exploreFlyoutState(await fetchFlyoutJson(), cur), before), ig: sent2.ig || sent.ig };
        }
        return { ok: false, ig: sent.ig };
    }
    function maybeExploreQuiet(now) {
        if (typeof state !== 'undefined' && state.quickOnly) return false;
        if (typeof GM_xmlhttpRequest !== 'function') return false;
        if (typeof warmupBlocks === 'function' && warmupBlocks('extras')) return true;
        if (exploreQuietBusy) return true;
        // 3.0.5: the Explore cards live on /earn; the quiet path works there too.
        if (!(typeof rewardsApiMode === 'function' ? rewardsApiMode() : onDashboardPage(document)) && !/^\/earn\/?$/i.test(String(location.pathname || ''))) return true;
        if (!dailySetResting(now)) return true;
        // Wait for the live flyout numbers before picking a card, so a done or
        // locked card is never picked from the page alone.
        if (!stats.exploreReport && !stats.exploreCards) return true;
        const t = exploreTodo(document, now);
        if (!t.todo.length) return true;
        const card = t.todo[0];
        const q = exploreQueryFor(card.title, card.desc);
        const rep = stats.exploreReport && Array.isArray(stats.exploreReport.cards) ? stats.exploreReport : null;
        const entry = rep && typeof exploreReportFor === 'function' ? exploreReportFor(card.title, rep.cards) : null;
        const ex = t.ex;
        ex.current = { id: card.id, title: card.title, offerId: entry && entry.offerId ? entry.offerId : '', query: q.query, key: q.key, alt: (entry && entry.hint ? entry.hint : '') || (typeof exploreAltFor === 'function' ? exploreAltFor(q.key) : ''), retried: false, ig: '', at: now, stage: 'bg', beforePoints: stats.points != null ? Number(stats.points) : null };
        writeExplore(ex);
        save();
        render();
        exploreQuietBusy = true;
        const viaPage = typeof agentVia === 'function' && agentVia('explore') === 'page';
        Promise.resolve().then(function () { return viaPage ? { ok: false, ig: '' } : exploreQuietCard(ex.current, entry, rep); }).catch(function () { return { ok: false, ig: '' }; }).then(function (res) {
            exploreQuietBusy = false;
            const cur = readExplore();
            const c = cur.current;
            if (!c || c.id !== card.id) return;
            if (res && res.ok) {
                if (cur.done.indexOf(card.id) < 0) cur.done.push(card.id);
                try { noteAct('Explore: ' + card.title, card.points || 10); } catch (e) { /* optional */ }
                try { journalNote('explore', true, card.points || 10, 'flyout', ''); } catch (e) { /* optional */ }
                cur.current = null;
                writeExplore(cur);
                save();
                render();
                try { if (typeof fetchFlyoutStats === 'function') fetchFlyoutStats(true); } catch (e) { /* optional */ }
                return;
            }
            // The background calls did not credit the card: open the search
            // page once in the hidden worker tab (1 navigation, no /earn trip).
            c.stage = 'page';
            c.ig = res && res.ig ? res.ig : '';
            c.at = Date.now();
            writeExplore(cur);
            state.dailyOnly = true;
            state.dailyOnlyAt = Date.now();
            state.workTabPing = Date.now();
            try { if (typeof GM_setValue === 'function') GM_setValue(ROOT_KEY + '_ping', state.workTabPing); } catch (e) { /* storage blocked */ }
            save();
            const opened = openWorkTab(true, exploreSearchUrl(c.query, c.ig, true));
            if (!opened) {
                state.dailyOnly = false;
                state.dailyOnlyAt = 0;
                state.workTabPing = 0;
                const cur2 = readExplore();
                if (cur2.current && cur2.current.id === card.id) {
                    try { exploreRetry(cur2, card.id, card.title, Date.now()); } catch (e) { if (cur2.tried.indexOf(card.id) < 0) cur2.tried.push(card.id); }
                    cur2.current = null;
                    writeExplore(cur2);
                }
                save();
            }
            render();
        });
        return true;
    }
    let exploreActivate = null;
    // 2.61.0: the 2026-11 /dashboard page has no Explore cards; the cards live
    // on /earn. The Explore worker goes to /earn and checks the cards there.
    function exploreHome() {
        return rewardsBase() + '/earn?ra=work';
    }
    // Worker tab: report the card through the flyout report endpoint, open
    // the card (the homepage sends its own report), search the mapped term,
    // come back to /earn and check that the card or the points moved.
    // 2.76.0: the quiet path uses only the 'page' stage: the worker tab opens
    // the search page once, waits for the page's own reports, checks the
    // flyout JSON in the background and closes itself. The old stages stay
    // for a manager without GM_xmlhttpRequest.
    function tickExplore(now) {
        if (typeof state !== 'undefined' && state.quickOnly) return false;
        if (!state.workTab || state.running) return false;
        const ex = readExplore();
        const cur = ex.current;
        // 3.0.5: the quiet path runs in the background (stage 'bg'); never
        // navigate the worker away while it is working, or its calls die.
        if (cur && cur.stage === 'bg') {
            if (exploreQuietBusy) return true;
            if (cur.at && now - cur.at < 60000) return true;
            ex.current = null;
            writeExplore(ex);
            return false;
        }
        if (cur && cur.stage === 'page') {
            const info = searchInfo();
            const waited = now - (Number(cur.at) || now);
            if (!(info && info.q)) {
                // The worker tab is not on the search page yet: wait while the
                // page loads, then go to the search page once. A page that
                // never loads gives up after 30 s, so nothing loops.
                let loading = false;
                try { loading = !!(document && document.readyState && document.readyState !== 'complete'); } catch (e) { loading = false; }
                if (loading && waited < 30000) return true;
                if (waited > 30000) {
                    try { exploreRetry(ex, cur.id, cur.title, now); } catch (e) { if (ex.tried.indexOf(cur.id) < 0) ex.tried.push(cur.id); }
                    ex.current = null;
                    writeExplore(ex);
                    save();
                    render();
                    if (typeof shutdownWorker === 'function') shutdownWorker();
                    return true;
                }
                if (waited < 2500) return true;
                cur.at = now;
                writeExplore(ex);
                try { location.assign(exploreSearchUrl(cur.query, cur.ig, true)); } catch (e) { /* next tick */ }
                return true;
            }
            const ready = (hasResults() && waited >= 6000) || waited > 12000;
            if (!ready) return true;
            const mine = explorePageCheck && explorePageCheck.id === cur.id && explorePageCheck.at === cur.at;
            if (mine) {
                if (!explorePageCheck.done) return true;
                const res = explorePageCheck.res || {};
                explorePageCheck = null;
                if (res.ok) {
                    if (ex.done.indexOf(cur.id) < 0) ex.done.push(cur.id);
                    try { noteAct('Explore: ' + cur.title, cur.points || 10); } catch (e) { /* optional */ }
                    try { journalNote('explore', true, cur.points || 10, 'page', ''); } catch (e) { /* optional */ }
                } else if (cur.alt && !cur.retried) {
                    // 2.70.0: the card is still open: try the second term once.
                    cur.query = cur.alt;
                    cur.retried = true;
                    cur.ig = '';
                    cur.stage = 'page';
                    cur.at = now;
                    writeExplore(ex);
                    save();
                    render();
                    try { location.assign(exploreSearchUrl(cur.query, '', true)); } catch (e) { /* next tick */ }
                    return true;
                } else { try { journalNote('explore', false, 0, 'page', 'not-credited'); } catch (e) { /* optional */ } try { exploreRetry(ex, cur.id, cur.title, now); } catch (e) { if (ex.tried.indexOf(cur.id) < 0) ex.tried.push(cur.id); } }
                ex.current = null;
                writeExplore(ex);
                save();
                render();
                if (typeof shutdownWorker === 'function') shutdownWorker();
                return true;
            }
            const before = cur.beforePoints != null ? Number(cur.beforePoints) : null;
            explorePageCheck = { id: cur.id, at: cur.at, done: false, res: null };
            Promise.resolve().then(function () { return fetchFlyoutJson(); }).then(function (data) {
                if (exploreCardCredited(exploreFlyoutState(data, cur), before)) return { ok: true };
                return exploreWait(2500).then(function () { return fetchFlyoutJson(); }).then(function (d2) {
                    return { ok: exploreCardCredited(exploreFlyoutState(d2, cur), before) };
                });
            }).catch(function () { return { ok: false }; }).then(function (res) {
                if (explorePageCheck && explorePageCheck.id === cur.id && explorePageCheck.at === cur.at) { explorePageCheck.res = res; explorePageCheck.done = true; }
            });
            return true;
        }
        if (cur) {
            if (cur.stage === 'activate') {
                if (exploreActivate && exploreActivate.id === cur.id && !exploreActivate.done && now - (Number(cur.at) || now) < 4000) return true;
                cur.stage = 'open';
                cur.at = now;
                writeExplore(ex);
                try { location.assign(cur.href); } catch (e) { /* next tick */ }
                return true;
            }
            if (cur.stage === 'open') {
                // 2.61.0: the Bing homepage needs a few seconds to send its own
                // reportActivity call before the search page can finish the card.
                if (now - (Number(cur.at) || now) < 4000) return true;
                cur.stage = 'search';
                cur.at = now;
                writeExplore(ex);
                try { location.assign('https://www.bing.com/search?q=' + encodeURIComponent(cur.query || 'bing rewards') + '&form=QBLH'); } catch (e) { /* next tick */ }
                return true;
            }
            if (cur.stage === 'search') {
                const info = searchInfo();
                const waited = now - (Number(cur.at) || now);
                // 2.61.0: the search page sends its own reportActivity call
                // (rdr=1) about 2.4 s after load. Wait 3.5 s so the card gets
                // credited before the worker goes back to the dashboard.
                const ready = (info && hasResults() && waited >= 3500) || waited > 9000;
                if (!ready) return true;
                // 3.0.8: on Edge the rewards page cannot run the script: check
                // the card with the live flyout numbers on the search page.
                if ((typeof EDGE_API !== 'undefined' && EDGE_API) && !onRewardsHost()) {
                    cur.stage = 'page';
                    cur.at = now;
                    writeExplore(ex);
                    return true;
                }
                cur.stage = 'verify';
                cur.at = now;
                writeExplore(ex);
                try { location.assign(exploreHome()); } catch (e) { /* next tick */ }
                return true;
            }
            if (cur.stage === 'verify') {
                if (!onDashboardPage(document)) {
                    try { location.assign(exploreHome()); } catch (e) { /* next tick */ }
                    return true;
                }
                // 2.61.0: the /dashboard page has no Explore cards: verify on /earn.
                if (/^\/dashboard\/?$/i.test(String(location.pathname || '')) && !exploreCardsFrom(document).length) {
                    try { location.assign(exploreHome()); } catch (e) { /* next tick */ }
                    return true;
                }
                if (now - (Number(cur.at) || now) < 5000) return true;
                const cards = exploreCardsFrom(document);
                const still = cards.filter(function (c) { return c.id === cur.id; })[0];
                const ptsUp = cur.beforePoints != null && stats.points != null && Number(stats.points) > Number(cur.beforePoints);
                // 2.54.0: never mark a card done when the page has not painted
                // the Explore cards yet. Wait up to 15 s, then mark it tried.
                let painted = false;
                try { painted = !!(document.querySelectorAll && document.querySelectorAll('section#exploreonbing a[href], a[href*="rwAutoFlyout=exb"], a[href*="exploreonbing"]').length); } catch (e) { painted = false; }
                const gone = painted && !still;
                if (gone || ptsUp) { if (ex.done.indexOf(cur.id) < 0) ex.done.push(cur.id); try { noteAct('Explore: ' + cur.title, cur.points || 10); } catch (e) { /* optional */ } try { journalNote('explore', true, cur.points || 10, 'page', ''); } catch (e) { /* optional */ } }
                else if (painted && cur.alt && !cur.retried && typeof reportFlyoutActivity === 'function') {
                    // 2.70.0: the card is still open after the first search:
                    // report it again and try the second term once.
                    const rep = stats.exploreReport && Array.isArray(stats.exploreReport.cards) ? stats.exploreReport : null;
                    const entry = rep && typeof exploreReportFor === 'function' ? exploreReportFor(cur.title, rep.cards) : null;
                    cur.query = cur.alt;
                    cur.retried = true;
                    cur.stage = 'activate';
                    cur.at = now;
                    writeExplore(ex);
                    save();
                    render();
                    if (entry && entry.hash) {
                        exploreActivate = { id: cur.id, at: now, done: false };
                        Promise.resolve().then(function () { return reportFlyoutActivity(window, entry, rep); }).catch(function () { return false; }).then(function () {
                            if (exploreActivate && exploreActivate.id === cur.id) exploreActivate.done = true;
                        });
                    }
                    return true;
                }
                else if (painted) { try { journalNote('explore', false, 0, 'page', 'not-credited'); } catch (e) { /* optional */ } try { exploreRetry(ex, cur.id, cur.title, now); } catch (e) { if (ex.tried.indexOf(cur.id) < 0) ex.tried.push(cur.id); } }
                else if (now - (Number(cur.at) || now) < 15000) return true;
                else { try { exploreRetry(ex, cur.id, cur.title, now); } catch (e) { if (ex.tried.indexOf(cur.id) < 0) ex.tried.push(cur.id); } }
                ex.current = null;
                writeExplore(ex);
                save();
                render();
                return true;
            }
        }
        // 2.76.0: the quiet path closes the worker on the search page: never
        // send it back to /earn when there is no card left.
        if (searchInfo()) return false;
        if (!onDashboardPage(document)) {
            try { location.assign(exploreHome()); } catch (e) { /* next tick */ }
            return true;
        }
        // 2.61.0: the /dashboard page has no Explore cards; go to /earn.
        if (/^\/dashboard\/?$/i.test(String(location.pathname || '')) && !exploreCardsFrom(document).length) {
            try { location.assign(exploreHome()); } catch (e) { /* next tick */ }
            return true;
        }
        if (!dailySetResting(now)) return false;
        // 3.0.5: wait for the flyout Explore data before picking a card. The
        // page numbers arrive first and have no hash; picking a card then
        // skips the flyout report and the card stays open.
        if (!stats.exploreReport && !stats.exploreCards) {
            if (!stats.at || (bootAt && now - bootAt < 12000)) return false;
        }
        // 2.61.0: wait for the live flyout numbers before picking a card, so a
        // done or locked card is never picked from the page alone.
        if (typeof stats.at === 'number' && !stats.at && !stats.exploreReport && !stats.exploreCards) return false;
        const t = exploreTodo(document, now);
        if (!t.todo.length) return false;
        const card = t.todo[0];
        const q = exploreQueryFor(card.title, card.desc);
        // 2.61.0: report the card through the flyout's own report endpoint
        // with the fresh hash from the flyout JSON, then open the card and
        // search the mapped term. The old RSC server action stays as fallback.
        const rep = stats.exploreReport && Array.isArray(stats.exploreReport.cards) ? stats.exploreReport : null;
        const entry = rep && typeof exploreReportFor === 'function' ? exploreReportFor(card.title, rep.cards) : null;
        const canFly = !!(entry && entry.hash && typeof reportFlyoutActivity === 'function');
        const offer = canFly ? null : (typeof exploreOfferFor === 'function' ? exploreOfferFor(card.title, stats.exploreOffers) : null);
        const canReport = canFly || !!(offer && offer.hash && typeof reportBonusOfferAction === 'function' && typeof discoverReportAction === 'function' && typeof window !== 'undefined');
        const dest = card.href || (entry && entry.destination) || 'https://www.bing.com/?rwAutoFlyout=exb';
        ex.current = { id: card.id, title: card.title, query: q.query, key: q.key, alt: (entry && entry.hint ? entry.hint : '') || (typeof exploreAltFor === 'function' ? exploreAltFor(q.key) : ''), retried: false, href: dest, at: now, stage: canReport ? 'activate' : 'open', beforePoints: stats.points != null ? Number(stats.points) : null };
        writeExplore(ex);
        save();
        render();
        if (canFly) {
            exploreActivate = { id: card.id, at: now, done: false };
            Promise.resolve().then(function () { return reportFlyoutActivity(window, entry, rep); }).catch(function () { return false; }).then(function () {
                if (exploreActivate && exploreActivate.id === card.id) exploreActivate.done = true;
            });
            return true;
        }
        if (canReport) {
            exploreActivate = { id: card.id, at: now, done: false };
            Promise.resolve().then(function () { return discoverReportAction(window); }).then(function (actionId) {
                if (!actionId) return false;
                return reportBonusOfferAction(window, { offerId: offer.offerId, hash: offer.hash, activityType: offer.activityType || 11, isPromotional: false }, actionId);
            }).catch(function () { return false; }).then(function () {
                if (exploreActivate && exploreActivate.id === card.id) exploreActivate.done = true;
            });
            return true;
        }
        try { location.assign(dest); } catch (e) { /* next tick */ }
        return true;
    }
    // Dashboard: open the hidden worker when Explore on Bing cards are pending.
    // 2.76.0: the quiet path runs the card with background calls first and
    // only opens the worker tab on the search page when the card stays open.
    function maybeExploreCards(now) {
        if (!state.autoDaily || state.autoPaused || state.running || state.workTab || state.paused) return false;
        if (!(typeof rewardsApiMode === 'function' ? rewardsApiMode() : onDashboardPage(document))) return false;
        const t = exploreTodo(document, now);
        if (t.ex.current) {
            const curAt = Number(t.ex.current.at) || 0;
            // 2.76.0: a background attempt is short: drop it after 1 minute.
            if (t.ex.current.stage === 'bg' && curAt && now - curAt > 60000) {
                t.ex.current = null;
                writeExplore(t.ex);
            } else if (curAt && now - curAt > 5 * 60000) {
                // 2.54.0: a worker that died mid-card leaves current behind: after
                // 5 minutes drop it and try again instead of staying stuck all day.
                t.ex.current = null;
                writeExplore(t.ex);
            } else return false;
        }
        if (!t.todo.length) return false;
        if (state.dailyOnly && state.workTabPing && now - state.workTabPing < 90000) return false;
        if (typeof maybeExploreQuiet === 'function' && maybeExploreQuiet(now)) return true;
        // 3.0.8: on Edge the rewards page cannot run the script: no rewards work tab.
        if ((typeof EDGE_API !== 'undefined' && EDGE_API) && !onRewardsHost()) return false;
        state.dailyOnly = true;
        state.dailyOnlyAt = now;
        state.workTabPing = now;
        try { if (typeof GM_setValue === 'function') GM_setValue(ROOT_KEY + '_ping', now); } catch (e) { /* storage blocked */ }
        save();
        const opened = openWorkTab(true, exploreHome());
        if (!opened) { state.dailyOnly = false; state.dailyOnlyAt = 0; state.workTabPing = 0; save(); return false; }
        render();
        return true;
    }

    // ---- 2.51.0: Visual Search daily card ----------------------------------
    // The card credits 5 points when a visual search runs on Bing. The camera
    // page (bing.com/camera) has sample images; opening one of them is a real
    // visual search. The worker tab opens the camera page, builds the sample
    // link from the page's own template, opens it, then checks the card.
    const VISUAL_KEY = 'ra_visual_v1';
    const VISUAL_SAMPLE = 'https://r.bing.com/rp/hx-eea1zqtCz4K0bW2uH_oN7Fs4.jpg';
    let visualActivate = null;
    function visualSearchPending(st) {
        // 2.52.0: the Visual Search streak is the source of truth when the
        // payload carries it: done today = nothing to do, open = pending.
        const streaks = st && Array.isArray(st.streaks) ? st.streaks : [];
        for (let i = 0; i < streaks.length; i += 1) {
            const s = streaks[i];
            if (!s || !/visual.?search/i.test(String(s.partner || ''))) continue;
            if (s.isEnabled === false) break;
            if (s.isCurrentDayCompleted === true) return false;
            return true;
        }
        const goals = st && Array.isArray(st.goals) ? st.goals : [];
        for (let i = 0; i < goals.length; i += 1) {
            const g = goals[i];
            if (!g || g.id !== 'visual-search') continue;
            if (g.status === 'done') return false;
            if (g.progress && g.progress.max > 0 && g.progress.done >= g.progress.max) return false;
            return true;
        }
        return false;
    }
    function visualSearchUrlFrom(doc) {
        const d = doc || document;
        let link = null;
        try { link = d.querySelector('.vs_sample_img_link[data-baseurl], a.vs_sample_img_link'); } catch (e) { link = null; }
        let tpl = '';
        let img = '';
        if (link) {
            tpl = String(link.getAttribute('data-baseurl') || '');
            try {
                const im = link.querySelector('img');
                img = im ? String(im.getAttribute('sbi-hi-src') || im.getAttribute('src') || '') : '';
            } catch (e) { img = ''; }
        }
        if (!tpl) tpl = '/images/search?&view=detailv2&iss=%SBIPAGENAME%&FORM=%FORMCODE%&rtpu=%REDIRECTURL%&sbisrc=%SOURCE%&q=%IMAGEURL%&idpbck=1';
        if (!img) img = VISUAL_SAMPLE;
        let url = tpl.replace(/&amp;/g, '&')
            .replace(/%SBIPAGENAME%/g, 'SBI')
            .replace(/%FORMCODE%/g, 'SBICAM')
            .replace(/%REDIRECTURL%/g, '')
            .replace(/%SOURCE%/g, 'ImgDropper')
            .replace(/%IMAGEURL%/g, encodeURIComponent(img));
        if (!/^https?:/i.test(url)) url = 'https://www.bing.com' + (url.charAt(0) === '/' ? '' : '/') + url;
        return url;
    }
    // 2.55.0: real Visual Search through Bing's kblob endpoint (the same call
    // the camera page makes). It answers with a redirect URL that carries a
    // bcid; the visual search page credits the daily card. Returns the URL or
    // null when Bing does not answer with one.
    function visualSearchKblobUrl(imageUrl) {
        const img = String(imageUrl || VISUAL_SAMPLE);
        return 'https://www.bing.com/images/kblob?iss=sbi&form=SBIHMP&sbisrc=UrlPaste&vsimg=' + encodeURIComponent(img) + '&imgurl=' + encodeURIComponent(img);
    }
    function visualSearchKblobBody(boundary) {
        return '--' + boundary + '\r\nContent-Disposition: form-data; name="cbir"\r\n\r\nsbi\r\n--' + boundary + '\r\nContent-Disposition: form-data; name="imageBin"\r\n\r\n\r\n--' + boundary + '\r\nContent-Disposition: form-data; name="imgurl"\r\n\r\n\r\n--' + boundary + '--\r\n';
    }
    function parseVisualSearchRedirect(data) {
        const text = String(data == null ? '' : data);
        if (!text) return null;
        let raw = '';
        try { const j = JSON.parse(text); if (j && typeof j.redirectUrl === 'string') raw = j.redirectUrl; } catch (e) { raw = ''; }
        if (!raw) { const m = text.match(/"redirectUrl"\s*:\s*"([^"]+)"/); if (m) raw = m[1]; }
        if (!raw || raw.indexOf('bcid=') < 0) return null;
        raw = raw.replace(/\\u002f/gi, '/').replace(/\\u0026/gi, '&').replace(/\\\//g, '/');
        let url = raw;
        if (!/^https?:/i.test(url)) url = 'https://www.bing.com' + (url.charAt(0) === '/' ? '' : '/') + url;
        let bcid = '';
        let query = '';
        try { const u = new URL(url); bcid = u.searchParams.get('bcid') || ''; query = u.searchParams.get('q') || ''; } catch (e) { bcid = ''; }
        if (!bcid) return null;
        return { url: url, bcid: bcid, query: query };
    }
    function visualSearchFromKblob(imageUrl) {
        return new Promise(function (resolve) {
            const url = visualSearchKblobUrl(imageUrl);
            const boundary = '----WebKitFormBoundary' + Math.random().toString(16).slice(2, 18);
            const body = visualSearchKblobBody(boundary);
            const headers = { Accept: 'application/json', 'Content-Type': 'multipart/form-data; boundary=' + boundary, Referer: 'https://www.bing.com/visualsearch', Origin: 'https://www.bing.com' };
            const done = function (ok, text) { resolve(ok ? parseVisualSearchRedirect(text) : null); };
            let sameOrigin = false;
            try { sameOrigin = /^(www\.)?bing\.com$/i.test(location.hostname); } catch (e) { sameOrigin = false; }
            const viaFetch = function () {
                fetch(url, { method: 'POST', credentials: 'include', headers: headers, body: body })
                    .then(function (r) { return r.text().then(function (t) { done(r.ok, t); }); })
                    .catch(function () { done(false, null); });
            };
            try {
                if (sameOrigin && typeof fetch === 'function') viaFetch();
                else if (typeof GM_xmlhttpRequest === 'function') {
                    GM_xmlhttpRequest({ method: 'POST', url: url, headers: headers, data: body, timeout: 20000, onload: function (res) { done(res.status >= 200 && res.status < 300, res.responseText); }, onerror: function () { done(false, null); }, ontimeout: function () { done(false, null); } });
                } else if (typeof fetch === 'function') viaFetch();
                else done(false, null);
            } catch (e) { done(false, null); }
        });
    }
    function readVisual() {
        let raw = null;
        try { raw = JSON.parse(String(GM_getValue(VISUAL_KEY, '') || 'null')); } catch (e) { raw = null; }
        const day = dailyDayKey();
        if (!raw || typeof raw !== 'object' || raw.day !== day) return { day: day, stage: '', at: 0, tried: false, done: false, beforePoints: null, activation: '', kblobTried: false };
        return { day: day, stage: typeof raw.stage === 'string' ? raw.stage : '', at: Number(raw.at) || 0, tried: raw.tried === true, done: raw.done === true, beforePoints: raw.beforePoints != null ? Number(raw.beforePoints) : null, activation: typeof raw.activation === 'string' ? raw.activation : '', kblobTried: raw.kblobTried === true };
    }
    function writeVisual(v) {
        try { GM_setValue(VISUAL_KEY, JSON.stringify(v)); } catch (e) { /* storage blocked */ }
    }
    function tickVisual(now) {
        if (typeof state !== 'undefined' && state.quickOnly) return false;
        if (!state.workTab || state.running) return false;
        const v = readVisual();
        if (v.done || v.tried) return false;
        if (v.stage === 'activate') {
            if (visualActivate && visualActivate.day === v.day && !visualActivate.done && now - (Number(v.at) || now) < 4000) return true;
            v.stage = 'camera';
            v.at = now;
            writeVisual(v);
            try { location.assign('https://www.bing.com/camera'); } catch (e) { /* next tick */ }
            return true;
        }
        if (v.stage === 'camera') {
            let path = '';
            try { path = String(location.pathname || ''); } catch (e) { path = ''; }
            if (!/\/camera\b/i.test(path)) {
                if (now - (v.at || now) < 2500) return true;
                v.at = now;
                writeVisual(v);
                try { location.assign('https://www.bing.com/camera'); } catch (e) { /* next tick */ }
                return true;
            }
            let ready = false;
            try { ready = !!document.querySelector('.vs_sample_img_link'); } catch (e) { ready = false; }
            if (!ready && now - (v.at || now) < 9000) return true;
            // 2.55.0: no sample link on the camera page: ask Bing's kblob
            // endpoint for a real visual search URL, then fall back to the
            // sample template when it does not answer.
            if (!ready && !v.kblobTried && typeof visualSearchFromKblob === 'function') {
                v.kblobTried = true;
                v.at = now;
                writeVisual(v);
                visualSearchFromKblob(VISUAL_SAMPLE).then(function (hit) {
                    const cur = readVisual();
                    if (cur.done || cur.tried || cur.stage !== 'camera') return;
                    cur.stage = 'result';
                    cur.at = Date.now();
                    writeVisual(cur);
                    try { location.assign(hit && hit.url ? hit.url : visualSearchUrlFrom(document)); } catch (e) { /* next tick */ }
                });
                return true;
            }
            const url = visualSearchUrlFrom(document);
            v.stage = 'result';
            v.at = now;
            writeVisual(v);
            try { location.assign(url); } catch (e) { /* next tick */ }
            return true;
        }
        if (v.stage === 'result') {
            if (now - (v.at || now) < 6500) return true;
            v.stage = 'verify';
            v.at = now;
            writeVisual(v);
            // 3.0.8: on Edge the rewards page cannot run the script: verify
            // with the live flyout numbers on the Bing tab instead.
            if ((typeof EDGE_API !== 'undefined' && EDGE_API) && !onRewardsHost()) {
                try { fetchFlyoutStats(true); } catch (e) { /* optional */ }
            } else {
                try { location.assign(rewardsBase() + '/?ra=work'); } catch (e) { /* next tick */ }
            }
            return true;
        }
        if (v.stage === 'verify') {
            if (!onDashboardPage(document) && !((typeof EDGE_API !== 'undefined' && EDGE_API) && !onRewardsHost())) {
                try { location.assign(rewardsBase() + '/?ra=work'); } catch (e) { /* next tick */ }
                return true;
            }
            if (now - (v.at || now) < 5000) return true;
            const ptsUp = v.beforePoints != null && stats.points != null && Number(stats.points) > Number(v.beforePoints);
            // 2.54.0: only fresh numbers (read after this verify stage started)
            // can say the visual search is done. No fresh read: wait, then try
            // again later instead of marking it done without proof.
            const fresh = !!(stats.at && stats.at > (Number(v.at) || 0));
            if (ptsUp) v.done = true;
            else if (!fresh) {
                if (now - (v.at || now) < 20000) return true;
                v.tried = true;
            } else {
                const still = visualSearchPending(stats);
                if (!still) v.done = true; else v.tried = true;
            }
            v.stage = '';
            v.at = 0;
            writeVisual(v);
            save();
            render();
            return true;
        }
        if (!(typeof rewardsApiMode === 'function' ? rewardsApiMode() : onDashboardPage(document))) return false;
        if (!visualSearchPending(stats)) return false;
        if (!dailySetResting(now)) return false;
        // 2.52.0: report the Visual Search activation offer first (the same
        // server action the Rewards page uses), then open the camera page.
        const act = stats.visualActivation && !v.activation ? stats.visualActivation : null;
        const canReport = !!(act && act.hash && typeof reportBonusOfferAction === 'function' && typeof discoverReportAction === 'function' && typeof window !== 'undefined');
        v.stage = canReport ? 'activate' : 'camera';
        v.at = now;
        v.beforePoints = stats.points != null ? Number(stats.points) : null;
        v.kblobTried = false;
        writeVisual(v);
        save();
        render();
        if (canReport) {
            visualActivate = { day: v.day, at: now, done: false };
            Promise.resolve().then(function () { return discoverReportAction(window); }).then(function (actionId) {
                if (!actionId) return false;
                return reportBonusOfferAction(window, { offerId: act.offerId, hash: act.hash, activityType: act.activityType || 11, isPromotional: act.isPromotional === true }, actionId);
            }).catch(function () { return false; }).then(function (ok) {
                const cur = readVisual();
                cur.activation = ok ? 'sent' : 'failed';
                writeVisual(cur);
                if (visualActivate && visualActivate.day === v.day) visualActivate.done = true;
            });
            return true;
        }
        try { location.assign('https://www.bing.com/camera'); } catch (e) { /* next tick */ }
        return true;
    }
    function maybeVisualSearch(now) {
        if (!state.autoDaily || state.autoPaused || state.running || state.workTab || state.paused) return false;
        if (!(typeof rewardsApiMode === 'function' ? rewardsApiMode() : onDashboardPage(document))) return false;
        const v = readVisual();
        if (v.done || v.tried) return false;
        if (v.stage) {
            // 2.54.0: a worker that died mid-flow leaves stage behind: after
            // 5 minutes drop it and try again.
            if (v.at && now - v.at > 5 * 60000) { v.stage = ''; v.at = 0; writeVisual(v); }
            else return false;
        }
        if (!visualSearchPending(stats)) return false;
        if (state.dailyOnly && state.workTabPing && now - state.workTabPing < 90000) return false;
        state.dailyOnly = true;
        state.dailyOnlyAt = now;
        state.workTabPing = now;
        try { if (typeof GM_setValue === 'function') GM_setValue(ROOT_KEY + '_ping', now); } catch (e) { /* storage blocked */ }
        save();
        const opened = openWorkTab();
        if (!opened) { state.dailyOnly = false; state.dailyOnlyAt = 0; state.workTabPing = 0; save(); return false; }
        render();
        return true;
    }

    function maybeCompleteExtrasRsc(now) {
        const t = now == null ? Date.now() : now;
        if (extrasBusy) return;
        if (typeof warmupBlocks === 'function' && warmupBlocks('extras')) return;
        if (t - extrasTriedAt < 45000) return;
        extrasTriedAt = t;
        // 2.51.0: the 2026-11 API is gone (401): do not wait for its lists.
        // Only wait a few seconds for the first stats read, then use the RSC
        // offers directly.
        if (!Array.isArray(stats.bonusOffers) && !Array.isArray(stats.punchCards) && (!bootAt || t - bootAt < 12000)) {
            extrasTriedAt = t - 40000; // retry in 5 s
            return;
        }
        extrasBusy = true;
        const finish = function () {
            extrasBusy = false;
            state.bonusDay = dailyDayKey();
            save();
            render();
        };
        try {
            const moreVia = (typeof agentVia === 'function' ? agentVia('more') : '');
            const morePass = moreVia === 'flyout' && typeof completeFlyoutMoreOffers === 'function'
                ? completeFlyoutMoreOffers(true).catch(function () { /* optional */ })
                : completeBonusOffersRsc(window).catch(function () { /* optional */ });
            morePass
                .then(function () { return ((typeof state !== 'undefined' && state.quickOnly) || (typeof warmupBlocks === 'function' && warmupBlocks('punch'))) ? false : completePunchCardsRsc(window); })
                .then(function () { return ((typeof state !== 'undefined' && state.quickOnly) || (typeof warmupBlocks === 'function' && warmupBlocks('quest'))) ? false : completeAppQuest(window); })
                .then(function () { return (typeof agentEarn === 'function' && agentEarn('keep') && typeof completeFlyoutMoreOffers === 'function') ? completeFlyoutMoreOffers(false).catch(function () { /* optional */ }) : false; })
                .then(finish, finish);
        } catch (e) { finish(); }
    }
