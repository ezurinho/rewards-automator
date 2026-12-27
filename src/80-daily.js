    // ---- Daily set ----------------------------------------------------------
    // The dashboard lists a few small cards (Daily poll, Warpspeed quiz, Upcoming
    // sporting events and whatever else is present that day), each worth points.
    // 2.9.0: the work tab opens the dashboard, clicks one card, waits a human
    // dwell, goes back to the dashboard in the SAME tab and repeats. A card is
    // marked done after its click and dwell even when it credits nothing, so a
    // broken or already claimed activity never stalls the run.
    // Pure: one card text -> { id, title, points } or null.
    function dailySetTitleOf(text) {
        let t = String(text == null ? '' : text).replace(/\s+/g, ' ').trim();
        if (!t || t.length > 140) return null;
        // 2.89.1: the dashboard card text glues the points badge and the
        // status word ("...legendary.10Completed"): split them.
        t = t.replace(/(\d)\s*(?:completed|done|pending)$/i, '$1');
        // 2.51.0: the 2026-11 cards and goal rows end with a status word
        // ("Wrapped quiz 30 pts pending", "Warpspeed quiz 3 answers 30 pts
        // done"). Drop it before reading the title and the points.
        const bare = t.replace(/\s+(?:pending|done|completed|complete|to do|available|in progress|not started|locked)$/i, '').replace(/\s+\d{1,2}\s+answers?\b/i, '').trim();
        if (bare) t = bare;
        const m = t.match(/^(.*?)(?:\s*[·•|]\s*)?\+?\s*(\d{1,4})\s*(?:pts?|points?|puntos?)?$/i);
        let title = (m ? m[1] : '').trim();
        const points = m ? parseInt(m[2], 10) : null;
        const known = /(daily poll|warpspeed quiz|upcoming sporting events|wrapped quiz|test your smarts|this or that|conjunto diario|set diario|encuesta diaria)/i.test(t);
        if (!known && !(m && points)) return null;
        if (!title) title = t.replace(/\+?\s*\d{1,4}\s*(?:pts?|points?|puntos?)/i, '').trim() || t;
        if (!known) {
            if (title.length < 4 || !/[a-z]{3,}/i.test(title)) return null;
        }
        title = title.replace(/^[\s\-–—:]+|[\s\-–—:]+$/g, '').slice(0, 60);
        const id = title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
        if (!id) return null;
        return { id: id, title: title, points: points };
    }
    function inDailySetBox(node) {
        let cur = node;
        for (let depth = 0; cur && cur !== document.body && depth < 8; depth += 1) {
            const cls = typeof cur.className === 'string' ? cur.className : '';
            const idc = ((cur.id || '') + ' ' + cls + ' ' + (cur.getAttribute ? cur.getAttribute('aria-label') || '' : '')).toLowerCase();
            if (/dailyset|daily-set|daily_set|daily-set-container/.test(idc)) return true;
            let head = null;
            try { head = cur.querySelector ? cur.querySelector('h1, h2, h3, h4, [role="heading"]') : null; } catch (e) { head = null; }
            if (head && /(daily set|conjunto diario|set diario)/i.test(head.textContent || '')) return true;
            cur = cur.parentElement;
        }
        return false;
    }
    function dailySetSlug(text) {
        return String(text == null ? '' : text).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
    }
    // 2.30.0: the 2026-12 card text is "Title Description +10" glued together
    // ("Whisunday Islands AzureSail between pristine beaches +10"). The title is
    // the first short text block of the card; when there is none the full text
    // is used as before.
    function dailySetCardTitle(node, fullText) {
        const full = String(fullText || '').replace(/\s+/g, ' ').trim();
        try {
            const kids = node && node.querySelectorAll ? node.querySelectorAll('p, h3, h4, strong, [class*="title" i], [class*="Title"]') : [];
            for (let i = 0; i < kids.length && i < 24; i += 1) {
                const t = String(kids[i].textContent || '').replace(/\s+/g, ' ').trim();
                if (t.length < 4 || t.length > 60 || !/[a-z]{2,}/i.test(t)) continue;
                if (/^[+·•|]?\s*\d{1,4}\s*(?:pts?|points?|puntos?)$/i.test(t)) continue;
                if (!full || t === full || t.length >= full.length) continue;
                if (full.indexOf(t) < 0) continue;
                return t.replace(/^[\s\-–—:]+|[\s\-–—:]+$/g, '').slice(0, 60);
            }
        } catch (e) { /* page mid-render */ }
        return '';
    }
    // 2026-09 layout: section#dailyset > div.react-aria-Disclosure holds one link
    // per card (a[data-rac][href]); the section starts collapsed.
    function dailySetCardsFromLinks(doc) {
        const out = [];
        const seen = {};
        let links = [];
        // 2.32.0: real containers seen in the wild: section#dailyset (2026-09 layout),
        // #daily_set_card (newer dashboard), any id with daily_set / dailySet.
        try { links = doc.querySelectorAll('section#dailyset a[href], #dailyset a[href], #daily_set_card a[href], [id*="daily_set" i] a[href], [id*="dailySet" i] a[href]'); } catch (e) { links = []; }
        for (let i = 0; i < links.length && out.length < 12; i += 1) {
            const a = links[i];
            if (a.closest && a.closest('#ra-host')) continue;
            let title = '';
            try {
                const t = a.querySelector('p[class*="line-clamp"], p[class*="text-body1Strong"], p[class*="text-body2"]') || a.querySelector('p');
                title = String((t && t.textContent) || '').replace(/\s+/g, ' ').trim();
            } catch (e) { title = ''; }
            if (!title) {
                const info = dailySetTitleOf(String(a.textContent || '').replace(/\s+/g, ' ').trim());
                title = info ? info.title : '';
            }
            if (!title || title.length > 90) continue;
            const id = dailySetSlug(title);
            if (!id || seen[id]) continue;
            let points = null;
            try {
                // 2.82.0: the 2026 dashboard badge is "text-metadata" ("10").
                const badge = a.querySelector('[class*="text-caption1Stronger"], [class*="caption1"], [class*="text-metadata"]');
                const badgeTxt = String((badge && badge.textContent) || '').replace(/\s+/g, ' ').trim();
                const allTxt = String(a.textContent || '').replace(/\s+/g, ' ').trim();
                // 2.54.0: only a real points number. "3 answers" or "2 min" is not points.
                const pm = allTxt.match(/(\d{1,4})\s*(?:pts?|points?|puntos?)\b/i) || badgeTxt.match(/(\d{1,4})\s*(?:pts?|points?|puntos?)\b/i);
                const bm = badgeTxt.match(/^\+?\s*(\d{1,4})$/);
                if (pm) points = parseInt(pm[1], 10);
                else if (bm) points = parseInt(bm[1], 10);
            } catch (e) { points = null; }
            let href = '';
            try { href = a.getAttribute('href') || ''; } catch (e) { href = ''; }
            if (!href) continue;
            // 2.81.0: the dashboard card says "Completed" when the card is done.
            let done = false;
            try { done = /(?:^|[^a-z])(?:completed|done)(?:[^a-z]|$)/i.test(String(a.textContent || '')) || /[\u2713\u2714]/.test(String(a.textContent || '')); } catch (e) { done = false; }
            seen[id] = true;
            out.push({ id: id, title: title.slice(0, 60), points: points, href: href, done: done, node: a });
        }
        // 2.51.0: the 2026-11 /earn page has no section#dailyset. Its Daily set
        // cards are plain links with an offerid or /earn/ href; accept only the
        // ones inside a Daily set box or with a known Daily set title.
        let extra = [];
        try { extra = doc.querySelectorAll('a[href*="offerid="], a[href*="/earn/"], a[href*="rnoreward=1"], a[href*="promotional"]'); } catch (e) { extra = []; }
        for (let i = 0; i < extra.length && out.length < 12; i += 1) {
            const a = extra[i];
            if (a.closest && a.closest('#ra-host')) continue;
            // 2.58.0: Keep earning, Quests, Explore, Level up and Streaks cards
            // are not Daily set cards (on /earn they can share quiz names).
            if (a.closest && a.closest('#moreactivities, #quests, #exploreonbing, #levelup, #streaks, #microsoft')) continue;
            const text = String(a.textContent || '').replace(/\s+/g, ' ').trim();
            const info = dailySetTitleOf(text);
            if (!info) continue;
            const known = /(daily poll|warpspeed quiz|upcoming sporting events|wrapped quiz|test your smarts|holiday movie night|movie night|this or that|conjunto diario|set diario|encuesta diaria)/i.test(text);
            if (!known && !inDailySetBox(a)) continue;
            if (seen[info.id]) continue;
            let href = '';
            try { href = a.getAttribute('href') || ''; } catch (e) { href = ''; }
            if (!href) continue;
            // 2.89.1: the same card link can match twice: the dashboard card
            // href has rnoreward=1 and its text glues "10Completed" with no
            // space, so the title id differs. One link is one card.
            if (out.some(function (c) { return c && c.href === href; })) continue;
            const done = /(?:^|[^a-z])(?:completed|done)(?:[^a-z]|$)/i.test(text) || /[\u2713\u2714]/.test(text);
            seen[info.id] = true;
            out.push({ id: info.id, title: info.title.slice(0, 60), points: info.points, href: href, done: done, node: a });
        }
        return out;
    }
    // Progress ring of the Daily set section (aria-valuenow / aria-valuemax), null
    // when the page has no such progress bar.
    function dailySetProgress(doc) {
        const d = doc || document;
        try {
            const bars = d.querySelectorAll('section#dailyset [role="progressbar"], #dailyset [role="progressbar"]');
            for (let i = 0; i < bars.length && i < 6; i += 1) {
                const now = toInt(bars[i].getAttribute('aria-valuenow'));
                const max = toInt(bars[i].getAttribute('aria-valuemax'));
                if (now != null && max != null && max > 0) return { done: now, max: max };
            }
        } catch (e) { /* page mid-render */ }
        return null;
    }
    // 2.30.0: live progress straight from the dashboard text ("Daily set 0/3")
    // or its progress ring. null when the page does not show it.
    // 2.32.0: a Daily set is always several cards (2-9). A source that says
    // "0/1" is a summary counter (the 2026-12 API counter or a one-item ring),
    // not the number of cards: it is ignored, and the cards on the page widen
    // the total. The panel no longer shows "Daily set 0/1".
    function dailySetCount(doc) {
        const d = doc || document;
        // 2.34.0: completed flags straight from the dashboard payload win.
        const fromRsc = (typeof rscDailyCount === 'function') ? rscDailyCount(Date.now()) : null;
        if (fromRsc) return fromRsc;
        let out = null;
        const prog = dailySetProgress(d);
        if (prog && prog.max >= 2 && prog.done >= 0 && prog.done <= prog.max && prog.max <= 9) out = { done: prog.done, max: prog.max };
        if (!out) {
            try {
                const txt = String((d.body && (d.body.innerText || d.body.textContent)) || '').replace(/\u00a0/g, ' ');
                const m = txt.match(/daily set[^\d\n]{0,24}(\d{1,2})\s*\/\s*(\d{1,2})/i) || txt.match(/conjunto diario[^\d\n]{0,24}(\d{1,2})\s*\/\s*(\d{1,2})/i);
                if (m) {
                    const done = parseInt(m[1], 10);
                    const max = parseInt(m[2], 10);
                    if (max >= 2 && max <= 9 && done >= 0 && done <= max) out = { done: done, max: max };
                }
            } catch (e) { /* page mid-render */ }
        }
        if (!out) {
            // 2.30.0: same-origin API counters (getuserinfo -> counters.dailySet),
            // accepted when fresh (under 30 s) and only when they describe a real
            // multi-card set (max 2..9).
            try {
                if (typeof stats === 'object' && stats && stats.at && Date.now() - stats.at < 30000 && stats.dailySetDone != null && stats.dailySetMax != null && stats.dailySetLocal !== true) {
                    const dn = Number(stats.dailySetDone);
                    const mx = Number(stats.dailySetMax);
                    if (mx >= 2 && mx <= 9 && dn >= 0 && dn <= mx) out = { done: dn, max: mx };
                }
            } catch (e) { /* stats not ready */ }
        }
        // The cards on the page are the truth for the total.
        try {
            if (out) {
                const cards = dailySetCollect(d);
                if (cards.length > out.max) { out.max = cards.length; if (out.done > out.max) out.done = out.max; }
            }
        } catch (e) { /* page mid-render */ }
        return out;
    }
    // 2.34.0: the 2026-12 dashboard credits a Daily set card inside its own card
    // component: the click handler calls the Next.js server action
    // `reportActivity(card.hash, 11, { offerid, timezoneOffset })` and only then
    // opens the card. Opening the card URL alone credits nothing (verified live:
    // quiz, poll and explore stayed 0/3 until the action ran). The dashboard RSC
    // payload carries every card's real state and hash:
    //   "offerId":"Gamification_DailySet_...","hash":"<64 hex>","isCompleted":false
    // So the script reads that payload, calls the same action for every
    // incomplete card (same origin, same session, one fetch each) and re-reads
    // the payload to verify the completion.
    let rscDaily = null;   // { at, day, items: [{ offerId, hash, isCompleted }] }
    let rscTriedAt = 0;
    // 3.14.0: while the payload pass is posting the Daily set cards, the visit
    // path waits: a visit would navigate away and lose the answer.
    let rscDailyBusy = 0;
    // 2.47.0: Next.js server action ids change on every build. Keep the id with
    // the build id and get a new id when the build changes or the server says
    // the action is gone. Old stored values (a plain id string) still load.
    const REPORT_ACTION_KEY = 'ra_reportAction_v1';
    let reportActionMem = null;   // { id, build, at }
    let reportActionStale = false;
    // 2.60.0: true when the server answered the action with a real false (not
    // a stale action id, not a network error): the step is a visit task.
    let reportActionAnswered = false;
    // 2.51.0: the 2026-11 dashboard lists the day's cards in "dailySetItems"
    // (the API shape uses "dailySetPromotions"). Read those arrays first: they
    // carry every card (quizzes, polls, Explore, Wrapped quiz, Test your
    // smarts, ...) with its real offerId, hash, title, points and state. The
    // old "Gamification_DailySet_*" regex stays as the fallback.
    function parseDailySetRsc(html) {
        const out = [];
        const seen = {};
        const raw = (typeof flightText === 'function' ? flightText(html) : '') || String(html == null ? '' : html);
        const text = raw.replace(/\\"/g, '"');
        const add = function (obj) {
            if (!obj || typeof obj !== 'object') return;
            const offerId = String(obj.offerId || obj.offerid || '').trim();
            const hash = String(obj.hash || '').trim();
            if (!offerId || !hash || seen[offerId]) return;
            seen[offerId] = true;
            out.push({
                offerId: offerId,
                hash: hash,
                isCompleted: obj.isCompleted === true || obj.complete === true,
                title: String(obj.title || obj.name || '').slice(0, 80),
                points: Number(obj.points != null ? obj.points : (obj.pointProgressMax != null ? obj.pointProgressMax : 0)) || 0
            });
        };
        const grab = function (marker) {
            const idx = text.indexOf(marker);
            if (idx < 0) return null;
            let start = idx + marker.length;
            while (start < text.length && /\s/.test(text[start])) start += 1;
            const open = text[start];
            if (open !== '[' && open !== '{') return null;
            const close = open === '[' ? ']' : '}';
            let depth = 0; let inStr = false; let esc = false;
            for (let i = start; i < text.length && i < start + 300000; i += 1) {
                const ch = text[i];
                if (esc) { esc = false; continue; }
                if (inStr && ch === '\\') { esc = true; continue; }
                if (ch === '"') { inStr = !inStr; continue; }
                if (inStr) continue;
                if (ch === open) depth += 1;
                else if (ch === close) { depth -= 1; if (depth === 0) { try { return JSON.parse(text.slice(start, i + 1).replace(/"\$undefined"/g, 'null')); } catch (e) { return null; } } }
            }
            return null;
        };
        const walk = function (v, depth) {
            if (!v || depth > 4) return;
            if (Array.isArray(v)) { v.forEach(function (x) { walk(x, depth + 1); }); return; }
            if (typeof v === 'object') {
                if (v.offerId || v.offerid) add(v);
                Object.keys(v).forEach(function (k) { if (v[k] && typeof v[k] === 'object') walk(v[k], depth + 1); });
            }
        };
        walk(grab('"dailySetItems":'), 0);
        walk(grab('"dailySetPromotions":'), 0);
        const re = /"offerId":"(Gamification_DailySet_[^"]+)","hash":"([0-9a-f]{16,64})","isCompleted":(true|false)/g;
        let m;
        while ((m = re.exec(text)) && out.length < 12) {
            if (seen[m[1]]) continue;
            seen[m[1]] = true;
            out.push({ offerId: m[1], hash: m[2], isCompleted: m[3] === 'true' });
        }
        return out;
    }
    // 2.51.0: read the Next.js server action answer. The action returns a
    // boolean (true = credited). RSC answers are lines "id:value"; the root
    // record 0 points at the action result with "$@id" or "$id".
    function serverActionResult(text) {
        const raw = String(text == null ? '' : text);
        const inspect = function (v) {
            if (typeof v === 'boolean') return v;
            if (!v || typeof v !== 'object' || Array.isArray(v)) return null;
            if (v.error || v.success === false || v.ok === false) return false;
            return v.success === true || v.ok === true ? true : null;
        };
        try {
            const direct = inspect(JSON.parse(raw));
            if (direct !== null) return direct;
        } catch (e) { /* RSC lines */ }
        const records = {};
        raw.split(/\r?\n/).forEach(function (line) {
            const m = line.match(/^([a-f0-9]+):(.*)$/i);
            if (!m) return;
            try { records[m[1]] = m[2].charAt(0) === 'E' ? { error: true } : JSON.parse(m[2]); } catch (e) { /* skip */ }
        });
        let value = records['0'] && typeof records['0'] === 'object' ? records['0'].a : records['0'];
        if (value === undefined) {
            // Simple answers ("1:true") with no root record.
            const keys = Object.keys(records);
            for (let i = 0; i < keys.length; i += 1) {
                const v = inspect(records[keys[i]]);
                if (v !== null) return v;
            }
            return null;
        }
        for (let depth = 0; depth < 6; depth += 1) {
            const ref = typeof value === 'string' && value.match(/^\$@?([a-f0-9]+)$/i);
            if (!ref) return inspect(value);
            value = records[ref[1]];
        }
        return null;
    }
    function reportActionFromChunks(texts) {
        const list = Array.isArray(texts) ? texts : [];
        const HEX = '[a-f0-9]{40,64}';
        const callRe = new RegExp('(?:create|register)ServerReference\\s*\\)?\\s*\\(\\s*(?:"(' + HEX + ')"|[^,]{1,80},\\s*"(' + HEX + ')")([\\s\\S]{0,800}?)\\)', 'g');
        const nearRe = new RegExp('(' + HEX + ')[^\\n]{0,300}reportActivity|reportActivity[^\\n]{0,300}?(' + HEX + ')');
        for (let i = 0; i < list.length; i += 1) {
            const text = String(list[i] || '');
            callRe.lastIndex = 0;
            let m;
            while ((m = callRe.exec(text))) {
                const id = m[1] || m[2];
                if (id && /\breportActivity\b/.test(m[3] || '')) return id;
            }
            const m2 = text.match(nearRe);
            if (m2) return m2[1] || m2[2] || '';
        }
        return '';
    }
    function actionStaleResponse(status, text) {
        const t = String(text || '');
        return status === 404 || /failed to find server action|server reference id did not match/i.test(t);
    }
    function rscDailyCount(now) {
        if (!rscDaily || !Array.isArray(rscDaily.items) || rscDaily.items.length < 2) return null;
        const t = now == null ? Date.now() : now;
        if (t - rscDaily.at > 90000) return null;
        if (rscDaily.day && rscDaily.day !== dailyDayKey(t)) return null;
        let done = 0;
        rscDaily.items.forEach(function (it) { if (it && it.isCompleted) done += 1; });
        return { done: done, max: rscDaily.items.length };
    }
    // 2.38.0: after the Bing day moves, a dashboard tab that stayed open still
    // has yesterday's cards mounted, and the server (or a cached edge copy) can
    // still answer with yesterday's offers. Crediting or marking those would
    // put yesterday's 3/3 on the new day (seen in the 2.36.0 rollover check:
    // the payload re-marked the old cards done). rolloverDailySet keeps the
    // offerIds of the last payload; while a payload carries exactly that set,
    // the pass ignores it, and the dashboard tab reloads once per Bing day so
    // the new cards mount. A payload with at least one new offerId is accepted
    // and becomes the remembered set.
    const OFFER_IDS_KEY = 'ra_offerIds_v1';
    const ROLLOVER_RELOAD_KEY = 'ra_rollover_reload_v1';
    let staleOfferIds = [];
    let staleOfferDay = '';
    function readOfferIds() {
        try {
            if (typeof GM_getValue !== 'function') return null;
            const raw = GM_getValue(OFFER_IDS_KEY, '');
            const v = JSON.parse(String(raw || 'null'));
            if (v && typeof v.day === 'string' && Array.isArray(v.ids) && v.ids.length >= 2) return v;
        } catch (e) { /* optional */ }
        return null;
    }
    // On a freshly reloaded page the in-memory list is empty: seed it from the
    // stored set when that set belongs to an older Bing day.
    function syncStaleOffers(now) {
        const day = dailyDayKey(now);
        const prev = readOfferIds();
        if (prev && prev.day !== day) {
            staleOfferIds = prev.ids.map(String);
            staleOfferDay = day;
            return true;
        }
        return false;
    }
    function rscPayloadStale(items, now) {
        if (!Array.isArray(items) || items.length < 2 || !staleOfferIds.length) return false;
        const day = dailyDayKey(now);
        if (staleOfferDay && staleOfferDay !== day) { staleOfferIds = []; return false; }
        const ids = items.map(function (it) { return String((it && it.offerId) || ''); });
        if (ids.some(function (id) { return !id; })) return false;
        return ids.every(function (id) { return staleOfferIds.indexOf(id) >= 0; });
    }
    function rememberOfferIds(items, now) {
        if (!Array.isArray(items) || items.length < 2) return;
        const ids = items.map(function (it) { return String((it && it.offerId) || ''); }).filter(Boolean);
        if (ids.length < 2) return;
        const day = dailyDayKey(now);
        staleOfferIds = [];
        staleOfferDay = '';
        try { if (typeof GM_setValue === 'function') GM_setValue(OFFER_IDS_KEY, JSON.stringify({ day: day, ids: ids })); } catch (e) { /* optional */ }
    }
    // Reload the dashboard tab once per Bing day after a rollover, so the new
    // cards mount. The day is stored so a reload loop is impossible even when
    // the tab keeps running the same script copy.
    function rolloverReload(win, now) {
        const w = win || (typeof window !== 'undefined' ? window : null);
        if (!w || !w.document || !onDashboardPage(w.document)) return false;
        const day = dailyDayKey(now);
        let done = '';
        try { if (typeof GM_getValue === 'function') done = String(GM_getValue(ROLLOVER_RELOAD_KEY, '') || ''); } catch (e) { done = ''; }
        if (!done) { try { if (w.sessionStorage) done = String(w.sessionStorage.getItem(ROLLOVER_RELOAD_KEY) || ''); } catch (e) { /* ignore */ } }
        if (done === day) return false;
        try { if (typeof GM_setValue === 'function') GM_setValue(ROLLOVER_RELOAD_KEY, day); } catch (e) { /* optional */ }
        try { if (w.sessionStorage) w.sessionStorage.setItem(ROLLOVER_RELOAD_KEY, day); } catch (e) { /* ignore */ }
        try {
            if (w.location && typeof w.location.reload === 'function') { w.location.reload(); return true; }
        } catch (e2) { /* ignore */ }
        return false;
    }
    function readReportActionCache() {
        try {
            if (typeof GM_getValue !== 'function') return null;
            const raw = String(GM_getValue(REPORT_ACTION_KEY, '') || '');
            if (!raw) return null;
            try {
                const v = JSON.parse(raw);
                if (v && typeof v === 'object' && v.id) return { id: String(v.id), build: String(v.build || ''), at: Number(v.at) || 0 };
                if (typeof v === 'string' && v) return { id: v, build: '', at: 0 };
            } catch (e) { /* old plain id string */ }
            if (/^[0-9a-f]{40,64}$/.test(raw)) return { id: raw, build: '', at: 0 };
        } catch (e) { /* storage off */ }
        return null;
    }
    function writeReportActionCache(entry) {
        try { if (typeof GM_setValue === 'function') GM_setValue(REPORT_ACTION_KEY, JSON.stringify(entry)); } catch (e) { /* optional */ }
    }
    function forgetReportAction() {
        reportActionMem = null;
        try { if (typeof GM_setValue === 'function') GM_setValue(REPORT_ACTION_KEY, ''); } catch (e) { /* optional */ }
    }
    async function discoverReportAction(win, force) {
        const rf = (typeof rewardsFetch === 'function') ? rewardsFetch : function (w, u, o) { return w.fetch(u, o); };
        const w = win || (typeof window !== 'undefined' ? window : null);
        if (!w || typeof w.fetch !== 'function') return '';
        if (force) forgetReportAction();
        let cached = reportActionMem;
        if (!cached && !force) cached = readReportActionCache();
        let html = '';
        try {
            const origin = (typeof rewardsBase === 'function') ? rewardsBase() : ((w.location && w.location.origin) || 'https://rewards.bing.com');
            const r = await rf(w, origin + '/dashboard', { credentials: 'include', cache: 'no-store' });
            if (r && r.ok) html = await r.text();
        } catch (e) { /* use the page chunks */ }
        const build = parseBuildId(html);
        if (cached && cached.id) {
            if (!build || (cached.build && cached.build === build)) {
                reportActionMem = cached;
                return cached.id;
            }
        }
        const srcs = [];
        const add = function (url) { if (url && srcs.indexOf(url) < 0) srcs.push(url); };
        try {
            const re = /(?:\/_next\/)?(static\/(?:chunks|immutable|media)\/[\w\-./()]+?\.js)/g;
            let m;
            while ((m = re.exec(html)) && srcs.length < 90) add('/_next/' + m[1]);
        } catch (e) { /* ignore */ }
        try {
            const scripts = (w.document && w.document.scripts) || [];
            for (let i = 0; i < scripts.length; i += 1) {
                if (scripts[i].src && /\/_next\/static\/chunks\/.*\.js/.test(scripts[i].src)) add(scripts[i].src);
            }
        } catch (e) { /* ignore */ }
        try {
            const entries = (w.performance && w.performance.getEntriesByType) ? w.performance.getEntriesByType('resource') : [];
            for (let i = 0; i < entries.length; i += 1) {
                if (/\/_next\/static\/chunks\/.*\.js/.test(entries[i].name)) add(entries[i].name);
            }
        } catch (e) { /* ignore */ }
        for (let i = 0; i < srcs.length && i < 90; i += 1) {
            try {
                const t = await (await rf(w, srcs[i], { credentials: 'same-origin', cache: 'force-cache' })).text();
                const id = reportActionFromChunks([t]);
                if (id) {
                    reportActionMem = { id: id, build: build, at: Date.now() };
                    writeReportActionCache(reportActionMem);
                    return id;
                }
            } catch (e) { /* try the next chunk */ }
        }
        return '';
    }
    async function fetchDailySetRsc(win) {
        const rf = (typeof rewardsFetch === 'function') ? rewardsFetch : function (w, u, o) { return w.fetch(u, o); };
        const origin = (typeof rewardsBase === 'function') ? rewardsBase() : ((win.location && win.location.origin) || 'https://rewards.bing.com');
        const urls = [origin + '/dashboard', origin + '/earn'];
        let items = [];
        for (let i = 0; i < urls.length; i += 1) {
            try {
                const r = await rf(win, urls[i], { credentials: 'include', cache: 'no-store' });
                if (!r.ok) continue;
                items = parseDailySetRsc(await r.text());
                if (items.length >= 2) break;
            } catch (e) { /* try the next page */ }
        }
        if (items.length < 2) return null;
        // 2.38.0: yesterday's payload after the rollover is not the new day.
        if (rscPayloadStale(items)) return null;
        rememberOfferIds(items);
        rscDaily = { at: Date.now(), day: dailyDayKey(), items: items };
        return items;
    }
    async function reportDailyCardAction(win, item, actionId) {
        const rf = (typeof rewardsFetch === 'function') ? rewardsFetch : function (w, u, o) { return w.fetch(u, o); };
        const origin = (typeof rewardsBase === 'function') ? rewardsBase() : ((win.location && win.location.origin) || 'https://rewards.bing.com');
        // 2.51.0: the 2026-11 action body carries isPromotional: "$undefined"
        // (the page sends it for every card). Try /dashboard, then /earn.
        const body = JSON.stringify([item.hash, 11, { offerid: item.offerId, isPromotional: '$undefined', timezoneOffset: String(new Date().getTimezoneOffset()) }]);
        const urls = [origin + '/dashboard', origin + '/earn'];
        for (let i = 0; i < urls.length; i += 1) {
            try {
                const r = await rf(win, urls[i], {
                    method: 'POST', credentials: 'include',
                    headers: { 'Next-Action': actionId, 'Content-Type': 'text/plain;charset=UTF-8', 'Accept': 'text/x-component' },
                    body: body,
                });
                const t = await r.text();
                const res = serverActionResult(t);
                if (r.ok && res === true) return true;
                if (actionStaleResponse(r.status, t)) { reportActionStale = true; return false; }
            } catch (e) { /* try the next page */ }
        }
        return false;
    }
    // 2.35.0: card ids for the RSC items: ChildN maps to the N-th card on the
    // page (same order as the payload) so the tick marks match the chips; the
    // offerId slug is the fallback when the page has no cards yet.
    function rscCardIds(items, cards) {
        const list = Array.isArray(cards) ? cards : [];
        return (Array.isArray(items) ? items : []).map(function (it) {
            const m = /Child(\d+)$/i.exec(String((it && it.offerId) || ''));
            const c = m ? list[Number(m[1]) - 1] : null;
            return (c && c.id) ? c.id : dailySetSlug(it && it.offerId);
        });
    }
    // 2.51.0: cards from the RSC payload ("dailySetItems" on the 2026-11
    // dashboard). The new /earn page has no section#dailyset, so the payload is
    // the reliable list: offerId, hash, title, points, done. When the page has
    // an anchor with the same title, its link is used for the worker fallback.
    function rscDailyCards(doc) {
        if (!rscDaily || !Array.isArray(rscDaily.items) || !rscDaily.items.length) return [];
        if (rscDaily.day && rscDaily.day !== dailyDayKey()) return [];
        const d = doc || (typeof document !== 'undefined' ? document : null);
        let anchors = [];
        try { if (d && d.querySelectorAll) anchors = d.querySelectorAll('a[href]'); } catch (e) { anchors = []; }
        const out = [];
        rscDaily.items.forEach(function (it) {
            const id = dailySetSlug((it && it.offerId) || '');
            if (!id) return;
            const title = String((it && it.title) || '').trim();
            let href = '';
            if (title) {
                const low = title.toLowerCase();
                for (let i = 0; i < anchors.length && i < 400; i += 1) {
                    const a = anchors[i];
                    if (a.closest && a.closest('#ra-host')) continue;
                    const t = String(a.textContent || '').replace(/\s+/g, ' ').trim().toLowerCase();
                    if (t && t.indexOf(low) >= 0) { try { href = a.getAttribute('href') || ''; } catch (e) { href = ''; } if (href) break; }
                }
            }
            out.push({ id: id, title: title || id, points: it.points != null ? it.points : null, href: href, node: null });
        });
        return out;
    }
    // Dashboard side: read the payload, credit every incomplete card through the
    // dashboard's own server action, re-read and mark the set done for real.
    async function completeDailySetRsc(win) {
        const w = win || (typeof window !== 'undefined' ? window : null);
        if (!w || !w.document || !(typeof rewardsApiMode === 'function' ? rewardsApiMode() : onDashboardPage(w.document))) return false;
        let items = null;
        try { items = await fetchDailySetRsc(w); } catch (e) { items = null; }
        if (!items) { try { journalNote('daily', false, 0, 'rsc', 'no-rsc'); } catch (e) { /* optional */ } return false; }
        let open = items.filter(function (it) { return !it.isCompleted; });
        const firstOpen = open.slice();
        if (open.length) {
            let id = await discoverReportAction(w);
            if (!id) { try { journalNote('daily', false, 0, 'reportActivity', 'no-action-id'); } catch (e) { /* optional */ } }
            if (id) {
                for (let i = 0; i < open.length && i < 6; i += 1) {
                    reportActionStale = false;
                    let ok = await reportDailyCardAction(w, open[i], id);
                    if (!ok && reportActionStale) {
                        const fresh = await discoverReportAction(w, true);
                        if (fresh && fresh !== id) {
                            id = fresh;
                            reportActionStale = false;
                            ok = await reportDailyCardAction(w, open[i], id);
                        }
                    }
                    if (!ok) { try { journalNote('daily', false, 0, 'reportActivity', (reportActionStale ? 'stale-action' : (reportActionAnswered ? 'server-false' : 'network'))); } catch (e) { /* optional */ } }
                    if (!ok && reportActionStale) break;
                    await new Promise(function (res) { setTimeout(res, (typeof agentGap === 'function' ? agentGap() : 1200)); });
                }
                try { items = await fetchDailySetRsc(w); } catch (e) { items = null; }
            }
        }
        if (!items) return false;
        open = items.filter(function (it) { return !it.isCompleted; });
        // 2.77.0: log the cards the server action just credited.
        if (firstOpen.length) {
            const wasOpen = {};
            firstOpen.forEach(function (it) { wasOpen[it.offerId] = it; });
            items.forEach(function (it) {
                if (it && it.isCompleted && wasOpen[it.offerId]) {
                    try { noteAct('Daily set: ' + (it.title || 'card'), it.points); } catch (e) { /* optional */ }
                    try { journalNote('daily', true, it.points, 'reportActivity', ''); } catch (e) { /* optional */ }
                }
            });
        }
        const doneCount = items.length - open.length;
        const domCards = (function () { try { return dailySetCollect(document); } catch (e) { return []; } })();
        const ids = rscCardIds(items, domCards.length ? domCards : rscDailyCards(document));
        // 2.47.0: a tick may have pulled a fresh state while the network calls
        // ran. Read today's set again so the finish lands on the live state.
        const ds = dailySetToday();
        if (!open.length) {
            // 2.35.0: every card is done on the server: this is the whole done
            // list, even when an earlier run of an older version verified only
            // one card.
            ds.done = ids;
            ds.finished = true;
            ds.bingDay = dailyDayKey();
            ds.current = null;
            ds.giveUpAt = 0;
        } else if (ds.finished) {
            // 2.35.0: the payload is the truth. When it still lists open cards,
            // a stale "finished" must not block the flow: un-finish and keep
            // only the cards the server says are done.
            ds.finished = false;
            ds.done = [];
            items.forEach(function (it, i) { if (it.isCompleted && ids[i]) ds.done.push(ids[i]); });
            ds.tries = {};
            ds.giveUpAt = 0;
        }
        try { stats.dailySetDone = doneCount; stats.dailySetMax = items.length; stats.dailySetLocal = true; } catch (e) { /* optional */ }
        save();
        render();
        return !open.length;
    }
    function maybeCompleteDailySetRsc(now) {
        const t = now == null ? Date.now() : now;
        if (typeof agentVia === 'function' && agentVia('daily') === 'dom') return;
        if (t - rscTriedAt < 45000) return;
        rscTriedAt = t;
        rscDailyBusy = t + 15000;
        try {
            completeDailySetRsc(window).then(function () { rscDailyBusy = 0; }, function () { rscDailyBusy = 0; });
        } catch (e) { rscDailyBusy = 0; }
    }
    // 2.36.0: Bing-day rollover watcher. The first look only records the day;
    // when the Pacific date moves, yesterday's daily set is dropped: done list,
    // finished flag, current card, tries, chips (derived from done), the RSC
    // cache and the 45 s throttle. 2.54.0: state.dailySet.date is keyed by the
    // Bing day (dailyDayKey), the same day the rollover uses. On the dashboard
    // the next tick re-reads the payload and credits the new cards without a
    // reload.
    let dailyDaySeen = '';
    let dailyRolloverAt = 0;
    try { syncStaleOffers(); } catch (e) { /* optional */ }
    function rolloverDailySet(now) {
        const t = now == null ? Date.now() : now;
        const day = dailyDayKey(t);
        if (!dailyDaySeen) {
            dailyDaySeen = day;
            if (!dailyRolloverAt) dailyRolloverAt = dailyDayResetAt(t) + 50;
            return false;
        }
        if (day === dailyDaySeen) return false;
        dailyDaySeen = day;
        dailyRolloverAt = dailyDayResetAt(t) + 50;
        // 2.38.0: keep the offers of the day that just ended so its payload
        // cannot be credited again today.
        const prevOffers = readOfferIds();
        staleOfferIds = (prevOffers && prevOffers.day !== day) ? prevOffers.ids.map(String) : [];
        staleOfferDay = staleOfferIds.length ? day : '';
        state.dailySet = { date: day, done: [], finished: false, current: null, nextClickAt: 0, bingDay: day };
        state.dailySet.tries = {};
        state.dailySet.startedAt = 0;
        state.dailySet.giveUpAt = 0;
        state.pending = null;
        state.failStreak = 0;
        state.autoCooldownUntil = 0;
        rscDaily = null;
        rscTriedAt = 0;
        // 2.54.0: clear every day-scoped stat so yesterday's offers, goals and
        // claimable points never leak into the new Bing day.
        try {
            stats.dailySetDone = 0; stats.dailySetMax = null; stats.dailySetLocal = false;
            stats.dailySetPointsLeft = null; stats.dailySetCards = null;
            stats.dailySetTomorrow = null; stats.multiplier = null;
            stats.today = 0;
            stats.bonusOffers = null; stats.bonusDone = null; stats.bonusMax = null; stats.bonusOpen = null;
            stats.punchCards = null; stats.punchDone = null; stats.punchMax = null; stats.punchOpen = null;
            stats.exploreOffers = null; stats.visualActivation = null; stats.streaks = null;
            stats.checkIn = null;
            stats.goals = []; stats.activities = []; stats.claimable = null;
            // 2.90.0: the app numbers are day scoped too (read to earn 30 a day).
            stats.dapi = null;
        } catch (e) { /* optional */ }
        save();
        if (typeof render === 'function') render();
        if (typeof window !== 'undefined' && window.document && onDashboardPage(window.document)) {
            // 2.38.0: reload once so the new day's cards mount; when the
            // reload cannot run, still try the payload pass (stale offers are
            // refused by rscPayloadStale).
            let reloaded = false;
            try { reloaded = rolloverReload(window, t); } catch (e4) { reloaded = false; }
            if (!reloaded) { try { maybeCompleteDailySetRsc(t); } catch (e3) { /* retried in 45 s */ } }
        }
        return true;
    }
    function maybeDailyRollover(now) {
        const t = now == null ? Date.now() : now;
        if (!dailyDaySeen) { rolloverDailySet(t); return false; }
        // 2.90.0: the day key itself also triggers the rollover, so a clock jump
        // or a late timer never keeps yesterday's day alive.
        if (t < dailyRolloverAt && dailyDayKey(t) === dailyDaySeen) return false;
        const rolled = rolloverDailySet(t);
        // 2.40.0: the new Bing day also opens a clean claim gate. Yesterday's
        // 10-minute "nothing to claim" backoff or a half-finished extra pass
        // must not delay the new day's Ready to claim card.
        if (rolled) { try { if (typeof resetClaimForNewDay === 'function') resetClaimForNewDay(); } catch (e) { /* optional */ } }
        return rolled;
    }

