    // ---- 2.69.0: the dashboard seasonal discovery ---------------------------
    // The dashboard carries a seasonal discovery card (for example the
    // Christmas wreath: "Light up the Christmas wreath's star", 5 points).
    // The RSC payload has the discovery object with the button label, the
    // points and the completed flag. The page's own button claims it.
    function discoveryFromRsc(html) {
        const raw = flightText(html);
        const text = raw || String(html == null ? '' : html).replace(/\\"/g, '"');
        const out = [];
        const seen = {};
        if (!text) return out;
        const limit = Math.min(text.length, 1500000);
        let cursor = 0;
        while (cursor < limit && out.length < 8) {
            const anchor = text.indexOf('"discovery"', cursor);
            if (anchor < 0 || anchor >= limit) break;
            cursor = anchor + 11;
            let obj = null;
            try {
                const block = jsonBlockAt(text.slice(anchor, Math.min(limit, anchor + 400000)), 'discovery');
                if (block) obj = JSON.parse(block.replace(/"\$undefined"/g, 'null'));
            } catch (e) { obj = null; }
            if (!obj || typeof obj !== 'object') continue;
            const offerId = typeof obj.offerId === 'string' ? obj.offerId : '';
            if (!/^Discovery_/i.test(offerId) || seen[offerId]) continue;
            seen[offerId] = true;
            out.push({
                offerId: offerId,
                hash: String(obj.hash || ''),
                points: Number(obj.points) || 0,
                isCompleted: obj.isCompleted === true,
                themeId: String(obj.themeId || ''),
                buttonAriaLabel: String(obj.buttonAriaLabel || ''),
                completedAriaLabel: String(obj.completedAriaLabel || ''),
                toastDescription: String(obj.toastDescription || '')
            });
        }
        return out;
    }
    function discoveryButton(doc, d) {
        const dd = doc || document;
        const label = String(d && d.buttonAriaLabel || '').trim();
        try {
            if (label) {
                const btns = dd.querySelectorAll('button[aria-label]');
                for (let i = 0; i < btns.length && i < 80; i += 1) {
                    const b = btns[i];
                    if (b.closest && b.closest('#ra-host')) continue;
                    if (String(b.getAttribute('aria-label') || '').trim() === label) return b;
                }
            }
            const med = dd.querySelectorAll('button[class*="seasonalMedallionDecoration"]');
            for (let i = 0; i < med.length && i < 8; i += 1) {
                const b = med[i];
                if (b.closest && b.closest('#ra-host')) continue;
                const ph = b.getAttribute ? b.getAttribute('data-phase') : '';
                if (ph && ph !== 'idle') continue;
                return b;
            }
        } catch (e) { /* page mid-render */ }
        return null;
    }
    function discoveryClaimed(doc, d) {
        const dd = doc || document;
        const label = String(d && d.completedAriaLabel || '').trim();
        try {
            if (label) {
                const btns = dd.querySelectorAll('button[aria-label]');
                for (let i = 0; i < btns.length && i < 80; i += 1) {
                    if (String(btns[i].getAttribute('aria-label') || '').trim() === label) return true;
                }
            }
            const med = dd.querySelectorAll('button[class*="seasonalMedallionDecoration"]');
            for (let i = 0; i < med.length && i < 8; i += 1) {
                const ph = med[i].getAttribute ? med[i].getAttribute('data-phase') : '';
                if (ph && ph !== 'idle') return true;
            }
        } catch (e) { /* page mid-render */ }
        return false;
    }
    async function completeDiscovery(win) {
        const rf = (typeof rewardsFetch === 'function') ? rewardsFetch : function (w, u, o) { return w.fetch(u, o); };
        const w = win || (typeof window !== 'undefined' ? window : null);
        if (!w || !w.document || !onDashboardPage(w.document)) return false;
        if (discoveryBusy) return false;
        discoveryBusy = true;
        try {
            let html = '';
            try { html = w.document.documentElement ? w.document.documentElement.innerHTML : ''; } catch (e) { html = ''; }
            let list = discoveryFromRsc(html);
            if (!list.length) {
                try {
                    const origin = (typeof rewardsBase === 'function') ? rewardsBase() : ((w.location && w.location.origin) || 'https://rewards.bing.com');
                    const r = await rf(w, origin + '/dashboard', { credentials: 'include', cache: 'no-store' });
                    if (r && r.ok) list = discoveryFromRsc(await r.text());
                } catch (e) { list = []; }
            }
            const open = list.filter(function (d) { return d && !d.isCompleted && d.points > 0; });
            if (!open.length) return false;
            const tried = readTriedIds(DISCOVERY_TRIED_KEY);
            const pick = open.filter(function (d) { return tried.indexOf(d.offerId) < 0; })[0];
            if (!pick) return false;
            const btn = discoveryButton(w.document, pick);
            if (!btn) return false;
            const before = stats && stats.points != null ? Number(stats.points) : null;
            pressNode(btn);
            await new Promise(function (res) { setTimeout(res, 4500); });
            const nextTried = tried.slice();
            if (nextTried.indexOf(pick.offerId) < 0) nextTried.push(pick.offerId);
            writeTriedIds(DISCOVERY_TRIED_KEY, nextTried);
            const up = before != null && stats && stats.points != null && Number(stats.points) > before;
            const claimed = discoveryClaimed(w.document, pick) || up;
            if (claimed) {
                try { flashStatus('Discovery +' + pick.points + ' pts'); } catch (e) { /* optional */ }
                try { noteAct('Discovery', pick.points); } catch (e) { /* optional */ }
                try { journalNote('discovery', true, pick.points, 'discovery', ''); } catch (e) { /* optional */ }
                try { if (typeof fetchFlyoutStats === 'function') fetchFlyoutStats(true); } catch (e) { /* optional */ }
            }
            if (!claimed) { try { journalNote('discovery', false, 0, 'discovery', 'not-claimed'); } catch (e) { /* optional */ } }
            return claimed;
        } catch (e) {
            return false;
        } finally {
            discoveryBusy = false;
        }
    }
    function maybeDiscovery(now) {
        const t = now == null ? Date.now() : now;
        if (discoveryBusy) return;
        if (typeof warmupBlocks === 'function' && warmupBlocks('extras')) return;
        if (t - discoveryTriedAt < 45000) return;
        discoveryTriedAt = t;
        try {
            completeDiscovery(typeof window !== 'undefined' ? window : null).catch(function () { /* retried in 45 s */ });
        } catch (e) { /* optional */ }
    }
    // 2.46.0: menu command. Run the Daily set, More activities, punch card
    // steps and claims now, without waiting for the 45 s pass.
    function runDailyNow() {
        // 3.0.9: a suspended account never runs again.
        if (typeof suspendedNow === 'function' && suspendedNow()) { flashStatus('Account suspended — automation stopped'); return false; }
        // 3.0.7: in the app window the button asks the app to run the daily tasks.
        if (APP_VIEWER) { appCommand('daily'); return true; }
        if ((typeof rewardsApiMode === 'function' ? rewardsApiMode() : onDashboardPage(document))) {
            rscTriedAt = 0;
            extrasTriedAt = 0;
            discoveryTriedAt = 0;
            appQuestNextAt = 0;
            writeAppQuestWait(0);
            claimTriedAt = 0;
            claimEdgeAt = 0;
            try { maybeCompleteDailySetRsc(Date.now()); } catch (e) { /* optional */ }
            try { maybeCompleteExtrasRsc(Date.now()); } catch (e) { /* optional */ }
            try { maybeDiscovery(Date.now()); } catch (e) { /* optional */ }
            try { maybeClaim(); } catch (e) { /* optional */ }
            try { maybeClaimEdge(Date.now()); } catch (e) { /* optional */ }
            if (!(typeof state !== 'undefined' && state.quickOnly)) { try { maybeExploreQuiet(Date.now()); } catch (e) { /* optional */ } }
            return true;
        }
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
            render();
            return false;
        }
        render();
        return true;
    }

    // 3.44.0: quick tasks only: the fast tasks (Daily set, claims, Read to earn,
    // check-in, More activities) and no searches, Explore cards or punch cards.
    function toggleQuickOnly() {
        if (typeof suspendedNow === 'function' && suspendedNow()) { flashStatus('Account suspended — automation stopped'); return false; }
        state.quickOnly = !state.quickOnly;
        save();
        if (state.quickOnly) {
            if (state.running) { try { stopRun(); } catch (e) { /* optional */ } }
            if (!state.dailyOnly) { try { runDailyNow(); } catch (e) { /* optional */ } }
        }
        render();
        return state.quickOnly;
    }

    // 3.45.0: hide the streak restore note for the rest of the Bing day.
    function dismissStreakRestore() {
        state.streakRestoreDay = typeof dailyDayKey === 'function' ? dailyDayKey() : todayKey();
        save();
        render();
        return state.streakRestoreDay;
    }

    // The Daily set disclosure starts collapsed in the 2026-09 layout; open it so
    // the card links mount. Returns true when it clicked a collapsed trigger.
    function dailySetExpand(doc) {
        const d = doc || document;
        try {
            const triggers = d.querySelectorAll('section#dailyset button[slot="trigger"], section#dailyset button[aria-expanded="false"], #dailyset button[aria-expanded="false"]');
            for (let i = 0; i < triggers.length && i < 4; i += 1) {
                const node = triggers[i];
                if (node.closest && node.closest('#ra-host')) continue;
                try { node.click(); return true; } catch (e) { /* ignore */ }
            }
        } catch (e) { /* page mid-render */ }
        return false;
    }
    // DOM: every clickable Daily set card on the page, deduplicated by title.
    function dailySetCollect(doc) {
        const out = [];
        const seen = {};
        const structured = dailySetCardsFromLinks(doc);
        for (let s = 0; s < structured.length; s += 1) { seen[structured[s].id] = true; out.push(structured[s]); }
        let nodes = [];
        try { nodes = doc.querySelectorAll('a, button, [role="button"], [role="link"], [role="menuitem"], li, article, [class*="card" i], [class*="Card"]'); } catch (e) { nodes = []; }
        for (let i = 0; i < nodes.length && out.length < 12; i += 1) {
            const node = nodes[i];
            if (node.closest && node.closest('#ra-host')) continue;
            // 2.58.0: Keep earning, Quests, Explore, Level up and Streaks cards
            // are not Daily set cards (on /earn they can share quiz names).
            if (node.closest && node.closest('#moreactivities, #quests, #exploreonbing, #levelup, #streaks, #microsoft')) continue;
            const text = (node.textContent || '').replace(/\s+/g, ' ').trim();
            if (!text || text.length > 140) continue;
            const info = dailySetTitleOf(text);
            if (!info || seen[info.id]) continue;
            const known = /(daily poll|warpspeed quiz|upcoming sporting events|wrapped quiz|test your smarts|holiday movie night|movie night|this or that|conjunto diario|set diario|encuesta diaria)/i.test(text);
            if (!known && !inDailySetBox(node)) continue;
            // Descend to the innermost element of the card: that leaf holds the
            // click, and its closest anchor holds the link.
            let leaf = node;
            try {
                for (let depth = 0; depth < 8; depth += 1) {
                    let next = null;
                    const kids = leaf.querySelectorAll ? leaf.querySelectorAll('*') : [];
                    for (let k = 0; k < kids.length && k < 40; k += 1) {
                        const kidInfo = dailySetTitleOf((kids[k].textContent || '').replace(/\s+/g, ' ').trim());
                        if (kidInfo && kidInfo.id === info.id) { next = kids[k]; break; }
                    }
                    if (!next) break;
                    leaf = next;
                }
            } catch (e) { leaf = node; }
            let href = '';
            try {
                const anchor = leaf.tagName === 'A' ? leaf : (leaf.closest ? leaf.closest('a[href]') : null);
                if (anchor && anchor.getAttribute) href = anchor.getAttribute('href') || '';
            } catch (e) { href = ''; }
            seen[info.id] = true;
            const clean = dailySetCardTitle(leaf, text);
            const title = clean || info.title;
            const id = clean ? dailySetSlug(clean) : info.id;
            if (!id || seen[id]) continue;
            seen[id] = true;
            const done = /(?:^|[^a-z])(?:completed|done)(?:[^a-z]|$)/i.test(text) || /[\u2713\u2714]/.test(text);
            out.push({ id: id, title: title, points: info.points, href: href, done: done, node: leaf });
        }
        return out;
    }
    // 2.28.0: a Daily set card is an activity (poll, quiz, link), not a page to
    // visit and leave. On the activity page pick the next answer control that
    // was not tried yet, press the Submit / Vote / Next button and watch for the
    // page's own success marker; when it shows, the card is done. Pure DOM
    // readers so the whole flow is testable without a browser.
    // 2.32.0: the Bing quiz widget lives on a bing.com/search page. Each option
    // is a link inside .btq_opt whose href carries WQCI / WQSCORE; the right
    // answer has WQSCORE:"1" (wrong ones "0"). After an answer the panel
    // .btq_card.btq_ansP holds the Next button (.btq_nxtQues button) or, on the
    // last question, the "View results" link (href with WQId / WQOskey).
    function bingQuizOptionScore(href) {
        const h = String(href == null ? '' : href);
        let d = h;
        try { d = decodeURIComponent(h); } catch (e) { d = h; }
        let m = /WQSCORE[:=]"?'?(\d+)/i.exec(d);
        if (m) return parseInt(m[1], 10) || 0;
        m = /WQSCORE%3A%22(\d+)%22/i.exec(h);
        return m ? (parseInt(m[1], 10) || 0) : 0;
    }
    function bingQuizOptions(doc) {
        const out = [];
        try {
            const nodes = doc.querySelectorAll('.btq_opt a[href*="WQCI"], .btq_opt a[href*="WQSCORE"], a[href*="WQCI"], a[href*="WQSCORE"]');
            for (let i = 0; i < nodes.length && out.length < 12; i += 1) {
                const n = nodes[i];
                if (n.closest && n.closest('#ra-host')) continue;
                const href = n.getAttribute ? (n.getAttribute('href') || '') : '';
                out.push({ node: n, href: href, score: bingQuizOptionScore(href), text: activityOptionText(n) });
            }
        } catch (e) { /* page mid-render */ }
        return out;
    }
    // The option whose link says WQSCORE:"1", or null when no option is marked.
    function bingQuizBest(doc) {
        const opts = bingQuizOptions(doc);
        let best = null;
        for (let i = 0; i < opts.length; i += 1) {
            if (opts[i].score > 0 && (!best || opts[i].score > best.score)) best = opts[i];
        }
        return best;
    }
    // Answer panel controls: Next question button first, then View results link.
    function bingQuizControl(doc) {
        try {
            const ans = doc.querySelector('.btq_card.btq_ansP') || doc;
            const nb = ans.querySelector ? ans.querySelector('.btq_nxtQues button, .btq_nxtQues a') : null;
            if (nb && !nb.disabled) return { kind: 'next', node: nb };
            const links = ans.querySelectorAll ? ans.querySelectorAll('a[href*="WQId"], a[href*="WQOskey"]') : [];
            for (let i = 0; i < links.length && i < 8; i += 1) {
                const t = String(links[i].textContent || '').replace(/\s+/g, ' ').trim();
                if (/view results|see results|see my (?:score|results)|results|ver resultados/i.test(t)) return { kind: 'results', node: links[i] };
            }
        } catch (e) { /* page mid-render */ }
        return null;
    }
    // Older rq quiz: Start button, then #rqAnswerOptionN[iscorrectoption="true"].
    function rqQuizStart(doc) {
        try { return doc.querySelector('#rqStartQuiz'); } catch (e) { return null; }
    }
    function rqQuizCorrect(doc) {
        try {
            const nodes = doc.querySelectorAll('[id^="rqAnswerOption"]');
            for (let i = 0; i < nodes.length && i < 12; i += 1) {
                const n = nodes[i];
                const ic = n.getAttribute ? String(n.getAttribute('iscorrectoption') || n.getAttribute('data-correct') || '') : '';
                if (/^(true|1)$/i.test(ic)) return n;
            }
        } catch (e) { /* page mid-render */ }
        return null;
    }
    // 2.33.0: "Puzzle it" daily card is an image puzzle at spotlight/imagepuzzle;
    // research (dwgx/bing-rewards-auto) shows it credits when you click "Skip puzzle".
    function puzzleSkip(doc) {
        try {
            const nodes = doc.querySelectorAll('button, a, [role="button"]');
            for (let i = 0; i < nodes.length && i < 80; i += 1) {
                const n = nodes[i];
                if (n.closest && n.closest('#ra-host')) continue;
                const t = String((n.textContent || '') + ' ' + (n.getAttribute ? (n.getAttribute('aria-label') || '') : '')).replace(/\s+/g, ' ').trim();
                if (/\b(skip(?: this)? puzzle|saltar(?: este)? puzle)\b/i.test(t) || /^skip$/i.test(t)) return n;
            }
        } catch (e) { /* page mid-render */ }
        return null;
    }
    function isPuzzlePage(doc) {
        try { if (/imagepuzzle|\/puzzle\b/i.test(String(location.href || ''))) return true; } catch (e) { /* no location */ }
        try { if (doc.querySelector('[id*="imagepuzzle" i], [class*="imagepuzzle" i], [data-testid*="puzzle" i]')) return true; } catch (e) { /* no doc */ }
        return false;
    }
    function activityOptions(doc) {
        const out = [];
        try {
            const sels = 'input[type="radio"]:not([disabled]), [role="radio"]:not([aria-disabled="true"]), [role="option"]:not([aria-disabled="true"]), .btoption:not([disabled]), a.btoption:not([disabled]), [data-option]:not([disabled]), [id^="btoption"]:not([disabled]), [id^="rqAnswerOption"]:not([disabled]), button[class*="option" i]:not([disabled]), label[class*="option" i]:not([disabled]), label[class*="answer" i]:not([disabled]), label[class*="choice" i]:not([disabled]), [class*="answer" i][role="button"]:not([aria-disabled="true"]), [class*="choice" i][role="button"]:not([aria-disabled="true"]), [class*="quiz" i] button:not([disabled])';
            const nodes = doc.querySelectorAll(sels);
            for (let i = 0; i < nodes.length && out.length < 16; i += 1) {
                const node = nodes[i];
                if (node.closest && node.closest('#ra-host')) continue;
                if (node.disabled) continue;
                out.push(node);
            }
        } catch (e) { /* page mid-render */ }
        return out;
    }
    function activitySubmit(doc) {
        const re = /^(submit|vote|next|next question|check|check answer|answer|send|continue|finish|done|see results|see my score|view results|play again|siguiente|siguiente pregunta|enviar|votar|comprobar|responder|finalizar|ver resultados)$/i;
        try {
            const nodes = doc.querySelectorAll('button, [role="button"], input[type="submit"], input[type="button"]');
            for (let i = 0; i < nodes.length && i < 300; i += 1) {
                const node = nodes[i];
                if (node.closest && node.closest('#ra-host')) continue;
                if (node.disabled || (node.getAttribute && node.getAttribute('aria-disabled') === 'true')) continue;
                const txt = String((node.value || node.textContent || '')).replace(/\s+/g, ' ').trim();
                if (txt && txt.length <= 30 && re.test(txt)) return node;
            }
        } catch (e) { /* page mid-render */ }
        return null;
    }
    function activitySolved(doc) {
        try {
            const txt = String((doc.body && (doc.body.innerText || doc.body.textContent)) || '');
            return /(you earned|you'?ve earned|points earned|points added|reward earned|thanks for (voting|sharing|answering|playing)|correct answer|you got it right|that'?s right|well done|great job|nice work|ya ganaste|has ganado|gracias por votar|respuesta correcta)/i.test(txt);
        } catch (e) { return false; }
    }
    // 2.31.0: quiz answers are looked up, not guessed randomly. The option
    // texts are scored against Bing result snippets for the question; page
    // hints (a marked correct option) win first, then the ranked search order,
    // and only when nothing is found does it fall back to the plain order.
    function activityOptionText(node) {
        try {
            if (!node) return '';
            let txt = '';
            if (node.tagName === 'INPUT') {
                const lab = node.labels && node.labels[0];
                txt = (lab && (lab.innerText || lab.textContent)) || node.value || (node.getAttribute ? node.getAttribute('aria-label') || '' : '');
            } else {
                txt = node.innerText || node.textContent || node.value || (node.getAttribute ? node.getAttribute('aria-label') || '' : '');
            }
            return String(txt).replace(/\s+/g, ' ').trim().slice(0, 200);
        } catch (e) { return ''; }
    }
    function activityWrong(doc) {
        try {
            const txt = String((doc.body && (doc.body.innerText || doc.body.textContent)) || '');
            return /(not quite|that'?s not (right|correct)|incorrect|wrong answer|sorry,? (that'?s|but)|try again|not correct|no es correcto|respuesta incorrecta|int[eé]ntalo de nuevo)/i.test(txt) && !activitySolved(doc);
        } catch (e) { return false; }
    }
    const QUIZ_STOP = { the: 1, and: 1, for: 1, are: 1, was: 1, were: 1, with: 1, from: 1, that: 1, this: 1, which: 1, what: 1, who: 1, when: 1, where: 1, why: 1, how: 1, does: 1, did: 1, has: 1, have: 1, you: 1, your: 1, its: 1, into: 1, about: 1, than: 1, then: 1, they: 1, them: 1, their: 1, there: 1, here: 1, one: 1, two: 1, not: 1, but: 1, can: 1, could: 1, would: 1, should: 1, will: 1, shall: 1, most: 1, more: 1, some: 1, any: 1, all: 1, also: 1, such: 1, only: 1, very: 1, over: 1, under: 1, between: 1, during: 1, before: 1, after: 1, while: 1, each: 1, both: 1, other: 1, another: 1, these: 1, those: 1, been: 1, being: 1, out: 1, off: 1, own: 1, too: 1, use: 1, used: 1, using: 1, true: 1, false: 1, answer: 1, question: 1, quiz: 1, bing: 1, homepage: 1, today: 1 };
    function quizTokens(text) {
        const out = [];
        const m = String(text == null ? '' : text).toLowerCase().match(/[a-z0-9\u00c0-\u024f]{3,}/g) || [];
        for (let i = 0; i < m.length && out.length < 40; i += 1) {
            const w = m[i];
            if (!QUIZ_STOP[w] && out.indexOf(w) < 0) out.push(w);
        }
        return out;
    }
    function rankQuizOptions(question, optionTexts, resultsText) {
        const opts = (optionTexts || []).map(function (x) { return String(x == null ? '' : x); });
        const lower = String(resultsText == null ? '' : resultsText).toLowerCase();
        const scores = opts.map(function (x, i) {
            const toks = quizTokens(x);
            let s = 0;
            if (toks.length) {
                let hits = 0;
                for (let k = 0; k < toks.length; k += 1) if (lower.indexOf(toks[k]) >= 0) hits += 1;
                s = hits / Math.sqrt(toks.length);
            } else {
                s = -1;
            }
            const phrase = x.replace(/\s+/g, ' ').trim().toLowerCase();
            if (phrase.length >= 4 && lower.indexOf(phrase) >= 0) s += 3;
            return { i: i, s: s };
        });
        scores.sort(function (a, b) { return b.s - a.s || a.i - b.i; });
        const any = scores.some(function (x) { return x.s > 0; });
        return { order: any ? scores.map(function (x) { return x.i; }) : opts.map(function (_, i) { return i; }), scores: scores.map(function (x) { return x.s; }), found: any };
    }
    function quizHintIndex(doc, options) {
        try {
            for (let i = 0; i < options.length; i += 1) {
                const n = options[i];
                const cls = n.className && typeof n.className === 'string' ? n.className : '';
                const attrs = n.getAttribute ? (n.getAttribute('data-correct') || '') + ' ' + (n.getAttribute('aria-label') || '') : '';
                const mark = (cls + ' ' + attrs).toLowerCase();
                if (/correct|right-answer|answer-correct|right choice/.test(mark) && !/incorrect/.test(mark)) return i;
                const par = n.closest ? n.closest('[data-correct="true"], [class*="correct" i], [class*="right-answer" i]') : null;
                if (par) return i;
            }
        } catch (e) { /* optional */ }
        return -1;
    }
    function quizSearchText(question, optionTexts) {
        const q = String(question || '').replace(/\s+/g, ' ').trim().slice(0, 120);
        const opts = (optionTexts || []).map(function (x) { return String(x || '').replace(/\s+/g, ' ').trim(); }).filter(Boolean).slice(0, 6).join(' | ');
        const full = (q + ' ' + opts).trim().slice(0, 240);
        return { q: full, url: 'https://www.bing.com/search?q=' + encodeURIComponent((full + ' answer').slice(0, 200)) };
    }
    function quizSnippetText(html) {
        try {
            return String(html || '').replace(/<script[\s\S]*?<\/script>/gi, ' ').replace(/<style[\s\S]*?<\/style>/gi, ' ').replace(/<[^>]+>/g, ' ').replace(/&[a-z#0-9]+;/gi, ' ').replace(/\s+/g, ' ').trim().slice(0, 6000);
        } catch (e) { return ''; }
    }
    // Looks up the answer with a same-origin Bing search (cookies included).
    // Calls cb(order | null) once; never throws, never blocks longer than 6 s.
    function askQuizAnswer(question, optionTexts, cb) {
        let done = false;
        const finish = function (order) { if (!done) { done = true; try { cb(order); } catch (e) { /* optional */ } } };
        try {
            if (typeof fetch !== 'function' || typeof window === 'undefined' || !window.location) { finish(null); return; }
            const s = quizSearchText(question, optionTexts);
            setTimeout(function () { finish(null); }, 6000);
            fetch(s.url, { credentials: 'include' }).then(function (r) { return r.text(); }).then(function (html) {
                const ranked = rankQuizOptions(question, optionTexts, quizSnippetText(html));
                finish(ranked.found ? ranked.order : null);
            }).catch(function () { finish(null); });
        } catch (e) { finish(null); }
    }
    function activityQuestion(doc) {
        try {
            const node = doc.querySelector('h1, h2, [class*="question" i], [class*="title" i]');
            return node ? String(node.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 120) : '';
        } catch (e) { return ''; }
    }
    function isActivityPage(doc) {
        let path = '';
        try { path = String(location.pathname || ''); } catch (e) { path = ''; }
        if (/\/(quiz|poll|events|challenge|earn|activities)\b/i.test(path)) return true;
        try { if (activityOptions(doc).length) return true; } catch (e) { /* no doc */ }
        // 2.32.0: the Daily set quiz and poll are widgets on a bing.com/search page.
        try {
            if (doc.querySelector('.btq_card, .btq_opt, #rqStartQuiz, [id^="rqAnswerOption"], [id^="btoption"]')) return true;
        } catch (e) { /* no doc */ }
        try { if (isPuzzlePage(doc) && puzzleSkip(doc)) return true; } catch (e) { /* no doc */ }
        return false;
    }
    // Works one activity step. Returns true while the page still needs work,
    // false when the page says it was credited or the time budget ran out.
    function solveDailyActivity(doc, cur, now) {
        if (!cur || !doc) return false;
        const q = activityQuestion(doc);
        if (cur.q !== q) { cur.q = q; cur.tried = 0; cur.phase = 'pick'; cur.waitAt = 0; cur.submits = 0; cur.order = null; cur.asked = 0; cur.pending = false; cur.hint = -1; }
        // 2.32.0: Bing quiz widget (bing.com/search with .btq_card): the correct
        // answer is the option whose link carries WQSCORE:"1". Clicking it loads
        // the answer panel; Next question and View results move it on. This runs
        // before the generic solver so a "that's right" line cannot end the quiz.
        // 2.33.0: Puzzle it card — click Skip puzzle once, then let the page credit it.
        try {
            if (isPuzzlePage(doc)) {
                const skip = puzzleSkip(doc);
                if (skip) {
                    if (!cur.pzAt || now - cur.pzAt > 6000) {
                        cur.pzAt = now;
                        cur.pzN = (cur.pzN || 0) + 1;
                        if (cur.pzN <= 6) { try { skip.click(); } catch (e) { /* next tick */ } }
                    }
                    if (cur.pzN <= 6) return true;
                }
            }
        } catch (e) { /* optional */ }
        let bq = [];
        try { bq = bingQuizOptions(doc); } catch (e) { bq = []; }
        if (bq.length) {
            if (cur.bqAt && now - cur.bqAt < 3200) return true; // wait for the answer page
            const best = bingQuizBest(doc) || bq[0];
            cur.bqAt = now;
            cur.bqN = (cur.bqN || 0) + 1;
            if (cur.bqN > 20) return false;
            try { best.node.click(); } catch (e) { try { location.assign(best.href); } catch (e2) { /* next tick */ } }
            return true;
        }
        let bqCtl = null;
        try { bqCtl = bingQuizControl(doc); } catch (e) { bqCtl = null; }
        if (bqCtl && bqCtl.node) {
            if (cur.bqCtlAt && now - cur.bqCtlAt < 2600) return true; // wait for the next page
            cur.bqCtlAt = now;
            cur.bqCtlN = (cur.bqCtlN || 0) + 1;
            if (cur.bqCtlN > 24) return false;
            const href = bqCtl.node.getAttribute ? (bqCtl.node.getAttribute('href') || '') : '';
            try { bqCtl.node.click(); } catch (e) { try { if (href) location.assign(href); } catch (e2) { /* next tick */ } }
            return true;
        }
        // Older rq quiz: Start, then the option marked iscorrectoption="true".
        try {
            const start = rqQuizStart(doc);
            if (start && !cur.rqStart) { cur.rqStart = 1; try { start.click(); } catch (e) { /* next tick */ } return true; }
            const right = rqQuizCorrect(doc);
            if (right) {
                if (cur.rqAt && now - cur.rqAt < 2600) return true;
                cur.rqAt = now;
                cur.rqN = (cur.rqN || 0) + 1;
                if (cur.rqN > 20) return false;
                try { right.click(); } catch (e) { /* next tick */ }
                return true;
            }
        } catch (e) { /* optional */ }
        if (activitySolved(doc)) return false;
        const options = activityOptions(doc);
        const submit = activitySubmit(doc);
        const startedAt = cur.at != null ? Number(cur.at) : now;
        // 2.30.0: a quiz with several questions needs more room than a poll.
        let maxMs = Math.max(48000, (Number(cur.dwellMs) || 3500) * 10);
        try { if (bq.length || cur.bqN || cur.bqCtlN || cur.rqN) maxMs = Math.max(maxMs, 120000); } catch (e) { /* optional */ }
        if (now - startedAt > maxMs) return false;
        const order = cur.order && cur.order.length === options.length ? cur.order : options.map(function (_, i) { return i; });
        if (cur.phase === 'submit' || cur.phase === 'wait') {
            if (cur.phase === 'submit') {
                if (submit && (cur.submits || 0) < 4) {
                    try { submit.click(); } catch (e) { /* optional */ }
                    cur.submits = (cur.submits || 0) + 1;
                }
                cur.phase = 'wait';
                cur.waitAt = now;
                return true;
            }
            // 2.31.0: a wrong answer gets the next ranked option right away
            // instead of retrying the same one or waiting the full pause.
            const wrong = activityWrong(doc);
            if (cur.waitAt && (now - cur.waitAt > 1800 || (wrong && now - cur.waitAt > 700))) {
                if (options.length && (cur.tried || 0) + 1 < options.length && now - startedAt < maxMs - 3000) {
                    cur.tried = (cur.tried || 0) + 1;
                    cur.phase = 'pick';
                } else if (submit && (cur.submits || 0) < 4 && now - cur.waitAt > 2600) {
                    cur.phase = 'submit';
                }
            }
            return true;
        }
        // 2.31.0: before guessing, look the answer up (page hint first, then a
        // Bing search of the question + options). Waiting is bounded to 4 s.
        if (options.length && !cur.order && !cur.asked) {
            const hint = quizHintIndex(doc, options);
            if (hint >= 0) {
                cur.order = [hint].concat(options.map(function (_, i) { return i; }).filter(function (i) { return i !== hint; }));
                cur.hint = hint;
            } else {
                cur.asked = 1;
                cur.pending = true;
                cur.pendingAt = now;
                const texts = options.map(activityOptionText);
                askQuizAnswer(q, texts, function (found) {
                    cur.pending = false;
                    if (found && found.length === options.length) {
                        cur.order = found;
                        cur.tried = 0;
                        cur.phase = 'pick';
                        cur.submits = 0;
                    }
                });
            }
        }
        if (!cur.order && cur.pending && now - (cur.pendingAt || now) < 4000) return true;
        if (options.length) {
            const list = cur.order && cur.order.length === options.length ? cur.order : options.map(function (_, i) { return i; });
            const attempt = Math.max(0, Math.min(Number(cur.tried) || 0, list.length - 1));
            try { options[list[attempt]].click(); } catch (e) { /* optional */ }
            cur.picked = list[attempt];
        }
        cur.phase = 'submit';
        cur.waitAt = now;
        return true;
    }
    function dailySetToday() {
        // 2.54.0: the Daily set belongs to the Bing day (Pacific), not the local day.
        if (!state.dailySet || state.dailySet.date !== dailyDayKey()) {
            state.dailySet = { date: dailyDayKey(), done: [], finished: false, current: null, nextClickAt: 0 };
            state.dailySet.tries = {};
            state.dailySet.startedAt = 0;
            state.dailySet.giveUpAt = 0;
        }
        if (!state.dailySet.tries || typeof state.dailySet.tries !== 'object') state.dailySet.tries = {};
        return state.dailySet;
    }
    // Returns true while the daily set owns this tick (the run works on cards).
    // 2.30.0: a card is done only when the dashboard itself shows the Daily set
    // count went up after the visit. Each card is opened in the worker tab,
    // answered for real, verified on the dashboard; a card that does not credit
    // is retried (max 3 visits) and the set finishes only when the live count
    // reaches the total. A card that opens in a new tab never blocks the worker:
    // the worker navigates itself, and the dashboard reopens a worker that went
    // silent.
    function tickDailySet(now) {
        const ds = dailySetToday();
        // 2.35.0: the payload check runs even when the set is marked finished:
        // a stale finished (one verified card from an older run) must sync to
        // the server truth (3/3 done) instead of hiding it.
        if ((typeof rewardsApiMode === 'function' ? rewardsApiMode() : onDashboardPage(document)) && typeof maybeCompleteDailySetRsc === 'function') maybeCompleteDailySetRsc(now);
        if ((typeof rewardsApiMode === 'function' ? rewardsApiMode() : onDashboardPage(document)) && typeof maybeCompleteExtrasRsc === 'function') maybeCompleteExtrasRsc(now);
        if ((typeof rewardsApiMode === 'function' ? rewardsApiMode() : onDashboardPage(document)) && typeof maybeDiscovery === 'function') maybeDiscovery(now);
        if (ds.finished) return false;
        // 3.0.8: on Edge the rewards page cannot run the script. The API pass
        // above is the only path: never move a Bing tab to the rewards page.
        if ((typeof EDGE_API !== 'undefined' && EDGE_API) && !onRewardsHost()) return false;
        if (ds.giveUpAt && now < ds.giveUpAt) return false;
        if (ds.giveUpAt && now >= ds.giveUpAt) { ds.giveUpAt = 0; ds.tries = {}; try { noteRetry('Daily set: trying again now'); } catch (e) { /* optional */ } } // rest over: fresh round of tries
        const tries = ds.tries && typeof ds.tries === 'object' ? ds.tries : (ds.tries = {});
        if (ds.current) {
            const cur = ds.current;
            const dwell = Number(cur.dwellMs) || 3500;
            const onActivity = isActivityPage(document);
            if (cur.stage === 'verify') {
                if (!onDashboardPage(document)) {
                    try { location.assign(rewardsBase() + '/?ra=work'); } catch (e) { /* next tick retries */ }
                    return true;
                }
                // On the dashboard: give the page a moment, then read the live count.
                if (!cur.verifyAt) { cur.verifyAt = now; try { fetchStatsApi(true); } catch (e) { /* api optional */ } save(); render(); return true; }
                if (now - cur.verifyAt < 6500) { render(); return true; }
                const cnt = dailySetCount(document);
                const before = cur.before != null ? Number(cur.before) : null;
                const id = cur.id;
                const cardsNow = dailySetCollect(document);
                if (cnt && cnt.done >= cnt.max) {
                    if (id && ds.done.indexOf(id) < 0) ds.done.push(id);
                    ds.finished = true;
                    ds.current = null;
                    ds.giveUpAt = 0;
                    try { noteAct('Daily set: ' + (cur.title || 'card'), cur.points); } catch (e) { /* optional */ }
                    try { journalNote('daily', true, cur.points, 'dom', ''); } catch (e) { /* optional */ }
                    try { stats.dailySetDone = ds.done.length; stats.dailySetMax = cnt.max; stats.dailySetLocal = true; } catch (e) { /* optional */ }
                    save();
                    render();
                    return false;
                }
                // 2.32.0: points are the second truth. A credited card adds its
                // points to today / available balance even when the dashboard
                // shows no usable "Daily set x/y" counter.
                const stNow = (typeof stats === 'object' && stats) ? stats : {};
                const ptsUp = (cur.beforePoints != null && stNow.points != null && Number(stNow.points) > Number(cur.beforePoints))
                    || (cur.beforeToday != null && stNow.today != null && Number(stNow.today) > Number(cur.beforeToday));
                let credited = false;
                if (cnt && before != null) credited = cnt.done > before;
                else credited = ptsUp || !!cur.proof || (cnt ? cnt.done > ds.done.length : false);
                if (credited) {
                    if (id && ds.done.indexOf(id) < 0) ds.done.push(id);
                } else {
                    const key = cur.id || '';
                    tries[key] = (tries[key] || 0) + 1;
                    try { noteRetry('Daily set: ' + (cur.title || 'card') + ' did not count, retry #' + tries[key]); } catch (e) { /* optional */ }
                }
                if (credited) { try { noteAct('Daily set: ' + (cur.title || 'card'), cur.points); } catch (e) { /* optional */ } try { journalNote('daily', true, cur.points, 'dom', ''); } catch (e) { /* optional */ } }
                // Every card of today's page is verified done: the set is done
                // even without a dashboard counter.
                try {
                    if (cardsNow.length && cardsNow.every(function (c) { return ds.done.indexOf(c.id) >= 0; })) {
                        ds.finished = true;
                        try { stats.dailySetDone = cardsNow.length; stats.dailySetMax = cardsNow.length; stats.dailySetLocal = true; } catch (e) { /* optional */ }
                    }
                } catch (e) { /* optional */ }
                ds.current = null;
                ds.nextClickAt = 0;
                save();
                render();
                return true;
            }
            if (onActivity) {
                // 2.28.0: answer the poll / quiz instead of only visiting it.
                if (solveDailyActivity(document, cur, now)) { save(); render(); return true; }
                cur.proof = activitySolved(document) === true;
            } else if (now - (Number(cur.at) || now) < dwell) return true;
            cur.stage = 'verify';
            cur.verifyAt = 0;
            cur.at = now;
            save();
            render();
            // Back to the dashboard in the SAME reused tab, even when the activity
            // did not credit anything. An activity that lives on the rewards host
            // (quiz / poll path) returns to the dashboard too.
            if (onActivity || !onRewardsHost()) { try { location.assign(rewardsBase() + '/?ra=work'); } catch (e) { /* next tick retries */ } }
            return true;
        }
        if (!onDashboardPage(document)) {
            // The work tab landed on a Bing start page or a card page: open the dashboard for the cards.
            try { location.assign(rewardsBase() + '/?ra=work'); } catch (e) { /* next tick retries */ }
            return true;
        }
        const cntNow = dailySetCount(document);
        if (cntNow && cntNow.done >= cntNow.max) {
            ds.finished = true;
            ds.nextClickAt = 0;
            ds.current = null;
            ds.done = dailySetCollect(document).map(function (c) { return c.id; });
            save();
            render();
            return false;
        }
        let cards = dailySetCollect(document);
        // 2.51.0: the 2026-11 /earn page has no section#dailyset: fall back to
        // the RSC payload cards that have a matching link on the page.
        if (!cards.length && typeof rscDailyCards === 'function') cards = rscDailyCards(document).filter(function (c) { return !!c.href; });
        if (!cards.length && dailySetExpand(document)) { save(); return true; }
        if (!cards.length) {
            // The dashboard is still painting: wait a little, then rest a few minutes.
            if (!ds.startedAt) ds.startedAt = now;
            if (now - ds.startedAt > 20000) {
                ds.startedAt = 0;
                ds.giveUpAt = now + 5 * 60 * 1000;
                try { noteRetry('Daily set: cards not found, retry in 5 min'); } catch (e) { /* optional */ }
                save();
                render();
                return false;
            }
            render();
            return true;
        }
        // 2.30.0: the first card is only opened once the live count is known
        // (text, ring or the API counters), so the "before" number is real.
        // The wait is bounded: a dashboard without any readable count still runs.
        // 2.32.0: with cards on the page and no readable counter, wait 5 s for
        // one to appear, then go ahead: the points are the verification truth.
        if (!cntNow) {
            if (!ds.startedAt) { ds.startedAt = now; save(); render(); return true; }
            if (now - ds.startedAt < 5000) { render(); return true; }
        }
        const left = cards.filter(function (c) { return ds.done.indexOf(c.id) < 0; });
        const left2 = left.filter(function (c) { return (tries[c.id] || 0) < 3; });
        if (!left2.length) {
            // Nothing left to visit and the live count is short of the total: rest
            // a few minutes instead of claiming a set that is not done.
            ds.startedAt = 0;
            ds.giveUpAt = now + 5 * 60 * 1000;
            ds.nextClickAt = 0;
            try { noteRetry('Daily set: resting 5 min, retry at ' + formatTime(ds.giveUpAt)); } catch (e) { /* optional */ }
            save();
            render();
            return false;
        }
        if (typeof rscDailyBusy === 'number' && rscDailyBusy && now < rscDailyBusy) { render(); return true; }
        if (!ds.nextClickAt) {
            ds.nextClickAt = now + randInt(900, 2200);
            save();
            render();
            return true;
        }
        if (now < ds.nextClickAt) { render(); return true; }
        const card = left2[0];
        ds.nextClickAt = 0;
        ds.current = { id: card.id, title: card.title, at: now, dwellMs: randInt(2400, 4400), stage: 'visit', before: cntNow ? cntNow.done : null, proof: false, beforePoints: (typeof stats === 'object' && stats && stats.points != null) ? Number(stats.points) : null, beforeToday: (typeof stats === 'object' && stats && stats.today != null) ? Number(stats.today) : null };
        save();
        try { if (card.node && card.node.scrollIntoView) card.node.scrollIntoView({ block: 'center' }); } catch (e) { /* optional */ }
        try {
            if (card.href) location.assign(withWorkMarker(card.href));
            else card.node.click();
        } catch (e) { /* the visit is verified on the dashboard anyway */ }
        render();
        return true;
    }

    // 2.43.0: on a tab that is not the dashboard (a Bing page or another
    // Rewards page), open the hidden dashboard worker when there are points
    // to claim. The worker runs maybeClaim() on the dashboard and closes itself.
    function maybeClaimWorker(now) {
        if ((typeof EDGE_API !== 'undefined' && EDGE_API) && !onRewardsHost()) return false;
        if (state.workTab || state.running || state.paused) return false;
        if (!state.autoDaily || state.autoPaused) return false;
        if (state.dailyOnly && state.workTabPing && now - state.workTabPing < 90000) return false;
        const claimable = stats.claimable != null ? Number(stats.claimable) : null;
        const needClaim = claimable != null && claimable > 0 && now - (state.claimWorkerAt || 0) > 10 * 60 * 1000;
        const needCheck = claimable == null && !!stats.at && state.claimCheckDay !== todayKey();
        if (!needClaim && !needCheck) return false;
        state.dailyOnlyAt = now;
        state.dailyOnly = true;
        state.workTabPing = now;
        try { if (typeof GM_setValue === 'function') GM_setValue(ROOT_KEY + '_ping', now); } catch (e) { /* storage blocked */ }
        save();
        const opened = openWorkTab(true, DAILY_URL);
        if (!opened) {
            state.dailyOnly = false;
            state.dailyOnlyAt = 0;
            state.workTabPing = 0;
            save();
            render();
            return false;
        }
        if (needClaim) state.claimWorkerAt = now;
        if (needCheck) state.claimCheckDay = todayKey();
        save();
        render();
        return true;
    }

    // 2.15.0: the Daily set is completed silently even without pressing Start.
    // The dashboard tab opens the SAME hidden work tab in daily-only mode (no
    // focus, no window); the work tab opens each pending card, waits the dwell,
    // returns to the dashboard and closes itself when the cards are done.
    // 2.43.0: a plain Bing tab also opens the hidden dashboard worker.
    // So the Daily set and claims run without visiting the dashboard.
    let dailyCheckAt = 0;
    function maybeDailySet() {
        if (typeof suspendedNow === 'function' && suspendedNow()) return;
        if ((!onRewardsHost() && !isBingHost()) || state.workTab || state.running || state.paused) return;
        if (!state.autoDaily || state.autoPaused) return;
        const now = Date.now();
        const ds = dailySetToday();
        // 2.58.0: the live numbers say the Daily set is done (3/3) or there is
        // nothing left to claim: mark it finished. A daily-only worker opened
        // before the numbers arrived is closed, so auto is not blocked.
        const liveDsDone = stats.dailySetDone != null && stats.dailySetMax != null && Number(stats.dailySetMax) >= 2 && Number(stats.dailySetDone) >= Number(stats.dailySetMax);
        const liveDsNone = stats.dailySetPointsLeft != null && Number(stats.dailySetPointsLeft) === 0 && stats.dailySetDone != null;
        if ((liveDsDone || liveDsNone) && !ds.finished) {
            ds.finished = true;
            if (Array.isArray(stats.dailySetCards)) ds.done = stats.dailySetCards.filter(function (c) { return c && c.done; }).map(function (c) { return c.id; });
            save();
        }
        if (ds.finished && state.dailyOnly && !state.running) {
            // 2.61.0: keep the worker open while an Explore card or a Visual
            // Search step runs. Only a worker with nothing left closes.
            let keep = false;
            try {
                const exNow = typeof readExplore === 'function' ? readExplore() : null;
                if (exNow && exNow.current) keep = true;
                if (!keep && typeof readVisual === 'function') {
                    const vNow = readVisual();
                    if (vNow && vNow.stage && !vNow.done && !vNow.tried) keep = true;
                }
                if (!keep && typeof exploreTodo === 'function' && onDashboardPage(document) && exploreTodo(document, now).todo.length) keep = true;
            } catch (e) { keep = false; }
            if (!keep) {
                state.dailyOnly = false;
                state.dailyOnlyAt = 0;
                state.workTabPing = 0;
                closeWorkTab();
                try { if (typeof GM_setValue === 'function') GM_setValue(ROOT_KEY + '_ping', 0); } catch (e) { /* storage blocked */ }
                save();
                render();
            }
        }
        if (now - dailyCheckAt < 5000) return;
        if (state.dailyOnly && state.workTabPing && now - state.workTabPing < 90000) return;
        if (state.dailyOnly && !state.workTabPing) state.dailyOnly = false;
        // 2.58.0: on a Bing page wait for the live numbers before opening a
        // worker. The flyout says the Daily set is done (3/3) and there is
        // nothing to claim: no worker tab, no blocked auto run. The wait does
        // not burn the 5 s check slot: the next tick looks again.
        if (!onDashboardPage(document) && !stats.at && bootAt && now - bootAt < 8000) return;
        dailyCheckAt = now;
        // 2.35.0: sync with the RSC payload before the finished gate (see
        // tickDailySet).
        if ((typeof rewardsApiMode === 'function' ? rewardsApiMode() : onDashboardPage(document)) && typeof maybeCompleteDailySetRsc === 'function') maybeCompleteDailySetRsc(now);
        if ((typeof rewardsApiMode === 'function' ? rewardsApiMode() : onDashboardPage(document)) && typeof maybeCompleteExtrasRsc === 'function') maybeCompleteExtrasRsc(now);
        if ((typeof rewardsApiMode === 'function' ? rewardsApiMode() : onDashboardPage(document)) && typeof maybeDiscovery === 'function') maybeDiscovery(now);
        if (ds.finished) {
            if (typeof maybeExploreCards === 'function') maybeExploreCards(now);
            if (typeof maybeVisualSearch === 'function') maybeVisualSearch(now);
            if ((typeof EDGE_API !== 'undefined' && EDGE_API) && !onRewardsHost()) {
                if (typeof maybeExploreQuiet === 'function') maybeExploreQuiet(now);
                if (typeof maybeClaimEdge === 'function') maybeClaimEdge(now);
            } else if (!onRewardsHost()) maybeClaimWorker(now);
            return;
        }
        if ((typeof EDGE_API !== 'undefined' && EDGE_API) && !onRewardsHost()) {
            // 3.0.8: Edge cannot run the script on the rewards page. The API
            // pass above does the Daily set, More activities, Explore and the
            // claim from this Bing tab; never open a rewards work tab.
            if (typeof maybeExploreQuiet === 'function') maybeExploreQuiet(now);
            if (typeof maybeClaimEdge === 'function') maybeClaimEdge(now);
            return;
        }
        if (ds.giveUpAt && now < ds.giveUpAt) {
            if (typeof maybeExploreCards === 'function') maybeExploreCards(now);
            if (typeof maybeVisualSearch === 'function') maybeVisualSearch(now);
            if (!onRewardsHost()) maybeClaimWorker(now);
            return;
        }
        if (ds.giveUpAt && now >= ds.giveUpAt) { ds.giveUpAt = 0; ds.tries = {}; ds.startedAt = 0; try { noteRetry('Daily set: trying again now'); } catch (e) { /* optional */ } }
        const prog = dailySetCount(document);
        if (prog && prog.done >= prog.max) {
            ds.finished = true;
            ds.done = dailySetCollect(document).map(function (c) { return c.id; });
            save();
            render();
            return;
        }
        let cards = dailySetCollect(document);
        if (!cards.length && dailySetExpand(document)) return;
        // 2.41.0: on a Rewards tab without the cards mounted (Earn, Redeem,
        // About, Refer and Earn, Sweepstakes) open the hidden worker on the
        // dashboard. The Daily set then runs on its own from every Rewards tab.
        // 2.43.0: the same worker opens from any Bing tab.
        const offCardsPage = !onDashboardPage(document);
        if (!cards.length && !offCardsPage) return;
        const tries = ds.tries && typeof ds.tries === 'object' ? ds.tries : (ds.tries = {});
        cards = cards.filter(function (c) { return ds.done.indexOf(c.id) < 0 && (tries[c.id] || 0) < 3; });
        if (!cards.length && !offCardsPage) {
            // Every card was visited and the live count is still short: rest five
            // minutes and try again. Never say finished without the real count.
            ds.giveUpAt = now + 5 * 60 * 1000;
            ds.startedAt = 0;
            try { noteRetry('Daily set: resting 5 min, retry at ' + formatTime(ds.giveUpAt)); } catch (e) { /* optional */ }
            save();
            render();
            return;
        }
        ds.startedAt = now;
        ds.giveUpAt = 0;
        state.dailyOnlyAt = now;
        state.dailyOnly = true;
        state.workTabPing = now;
        try { if (typeof GM_setValue === 'function') GM_setValue(ROOT_KEY + '_ping', now); } catch (e) { /* storage blocked */ }
        save();
        const opened = openWorkTab();
        if (!opened) {
            state.dailyOnly = false;
            state.dailyOnlyAt = 0;
            state.workTabPing = 0;
            save();
        }
        render();
    }

    // Navigate the work tab to the next search page. The pending search is saved
    // BEFORE the navigation with its own deadline (deadlineAt), so the page that
    // loads after the navigation knows exactly what it is looking at and can
    // credit it, retry it or give up on it without ever depending on a timer
    // that the navigation destroyed.
    function startNextSearch() {
        if (!runningHere()) return;
        pull();
        if (!runningHere()) return;
        const now = Date.now();
        if (state.breakUntil && now < state.breakUntil) {
            state.nextAt = state.breakUntil;
            save();
            return;
        }
        // 3.10.0: weekend off: no searches on Saturday and Sunday; the next
        // search waits for Monday. The daily set and the claims still run.
        if (typeof weekendOffNow === 'function') {
            const weekendUntil = weekendOffNow(now, state);
            if (weekendUntil) {
                state.nextAt = weekendUntil;
                save();
                render();
                return;
            }
        }
        // 3.10.0: daily target: no more searches once today's points reach it.
        if (typeof dailyTargetHit === 'function' && dailyTargetHit(stats.today, state.dailyTarget)) {
            state.nextAt = dailyDayResetAt(now);
            save();
            render();
            return;
        }
        // 3.11.0: weekly target: no more searches once this week's points reach it.
        if (typeof weeklyTargetHit === 'function' && weeklyTargetHit(weekPts(readPtsHistory(), todayKey()), state.weeklyTarget)) {
            state.nextAt = weekResetAt(now);
            save();
            render();
            return;
        }
        // 3.9.0: quiet hours: no searches at night; the next search waits for
        // the window to end. The daily set and the claims still run.
        if (typeof quietNow === 'function') {
            const quietUntil = quietNow(now, state);
            if (quietUntil) {
                state.nextAt = quietUntil;
                save();
                render();
                return;
            }
        }
        const phase = nextPhase();
        if (!phase) { finishRun(); return; }
        // A pending search that is still fresh: do not stack another one.
        if (state.pending && state.pending.deadlineAt && now < state.pending.deadlineAt) {
            state.nextAt = state.pending.deadlineAt;
            save();
            return;
        }
        state.nextAt = 0;
        // Query first (synchronous fallback), so a stalled suggestion request can
        // never keep the run from starting its next search.
        let query = null;
        try { query = pickQueryNow(); } catch (e) { query = null; }
        if (!query) query = 'weather today';
        state.pending = { query: query, phase: phase, at: now, deadlineAt: now + STEP_TIMEOUT_MS, credited: false, tries: 0 };
        state.pendingSince = now;
        state.nextAt = 0;
        save();
        try {
            if (httpRun) {
                const p = state.pending;
                const pAt = p.at;
                const pQ = p.query;
                httpStep = { at: now, query: query, phase: phase };
                httpSearchStep(query, phase, function (ok) {
                    httpStep = null;
                    if (!httpRun || !state.running || state.paused) return;
                    pull();
                    if (!state.pending || state.pending.credited || state.pending.query !== pQ || state.pending.at !== pAt) return;
                    if (ok) {
                        creditPending(state.pending, 'http');
                    } else {
                        state.failStreak = (state.failStreak || 0) + 1;
                        state.pending = null;
                        state.pendingSince = 0;
                        state.lastRecovered = 'http retry #' + state.failStreak + ' at ' + formatTime(Date.now());
                        try { journalNote('search', false, 0, 'http', 'http-fail'); } catch (e) { /* optional */ }
                        const backoff = Math.min(20000, 1000 * Math.pow(2, Math.min(5, state.failStreak - 1)));
                        state.nextAt = Date.now() + backoff;
                        if (state.failStreak === 1 || state.failStreak % 10 === 0) { try { noteRetry('Searches: search did not finish, retry #' + state.failStreak + ' in ' + Math.max(1, Math.round(backoff / 1000)) + 's'); } catch (e) { /* optional */ } }
                        save();
                        render();
                        if (state.failStreak >= 2) fallbackFromHttp();
                    }
                });
            } else if (iframeRun) {
                const f = ensureSearchFrame();
                f.src = buildFrameSearchUrl(query);
            } else if (state.workTab) location.assign(buildSearchUrl(query));
            else { window.location.href = buildSearchUrl(query); }
        } catch (e) { /* navigation blocked: the watchdog will retry */ }
    }

    // Is this tab the one that drives the run right now?
    function runningHere() {
        return !!(state.running && state.workTab && !state.paused);
    }

    function creditPending(p, why) {
        if (!p) return;
        const limit = phaseTotal(p.phase);
        if (!p.credited) {
            state.progress[p.phase] = Math.min(limit, state.progress[p.phase] + 1);
            p.credited = true;
            if (typeof bumpDaySearches === 'function') bumpDaySearches();
            try { journalNote('search', true, (typeof pointsPerSearchOf === 'function' ? pointsPerSearchOf(stats) : 5), why || 'page', '', { dur: Date.now() - (Number(p.at) || Date.now()) }); } catch (e) { /* optional */ }
        }
        state.pending = null;
        state.pendingSince = 0;
        // 2.42.0: a step the watchdog retried and that now credited is a
        // successful retry; reset the consecutive-failure streak.
        if (state.failStreak > 0) {
            state.recovered = (state.recovered || 0) + 1;
            state.failStreak = 0;
            try { noteRetry('Searches: retry worked'); } catch (e) { /* optional */ }
        }
        state.nextAt = 0;
        // 2.52.0: stop the run when Bing stops counting. Three credited
        // searches in a row with fresh numbers and no move: pause auto for
        // 30 minutes instead of spending the rest of the plan.
        // 2.54.0: only a stats read taken AFTER this search started can tell
        // if it counted. A stale read waits for the next fresh one.
        if (state.running) {
            const base = { points: state.runStartPoints || null, desktop: state.runStartDesktop, today: state.runStartToday };
            const pAt = Number(p.at) || 0;
            // 2.58.0: only a live read (flyout, API, live page text) taken
            // after the search started can tell if the search counted. The
            // RSC copy in the HTML is from page load and never counts.
            const liveAt = Number(stats.liveAt) || 0;
            if (liveAt && liveAt > pAt) {
                const moved = creditMoved(stats, base);
                if (moved === true) {
                    if (stats.points != null) state.runStartPoints = Number(stats.points);
                    if (stats.desktop != null) state.runStartDesktop = Number(stats.desktop);
                    if (stats.today != null) state.runStartToday = Number(stats.today);
                    state.stagnant = 0;
                    state.creditCheck = null;
                } else if (moved === false) {
                    state.stagnant = (Number(state.stagnant) || 0) + 1;
                    state.creditCheck = null;
                }
            } else {
                // 2.58.0: the credit can take a few seconds to show up. The
                // check waits for a live read taken after the grace window.
                state.creditCheck = { at: pAt || Date.now(), base: base, dueAt: (pAt || Date.now()) + CREDIT_GRACE_MS };
                try { if (typeof refreshStats === 'function') refreshStats(true); } catch (e) { /* optional */ }
            }
            if (Number(state.stagnant) >= NO_CREDIT_STOP) { stopNoCredit(); return; }
        }
        planAfterCredit(p.phase);
        save();
        render();
        if (state.running && state.nextAt) simulateActivity(state.nextAt);
    }
    // 2.54.0: evaluate the no-credit check once a stats read newer than the
    // credited search arrives (mergeStats calls this on every fresh read).
    function checkCreditFresh() {
        const cc = state.creditCheck;
        if (!cc || !state.running) return;
        // 2.58.0: only a live read counts (not the RSC copy from page load).
        const liveAt = Number(stats.liveAt) || 0;
        if (!liveAt || liveAt <= (Number(cc.at) || 0)) return;
        // 2.58.0: a read taken too soon after the search is not proof that the
        // search did not count: wait for a later read instead.
        if (liveAt < (Number(cc.dueAt) || 0)) {
            if (!cc.again) {
                cc.again = true;
                try { setTimeout(function () { if (state.creditCheck === cc) refreshStats(true); }, 3500); } catch (e) { /* optional */ }
            }
            return;
        }
        state.creditCheck = null;
        const moved = creditMoved(stats, cc.base);
        if (moved === true) {
            if (stats.points != null) state.runStartPoints = Number(stats.points);
            if (stats.desktop != null) state.runStartDesktop = Number(stats.desktop);
            if (stats.today != null) state.runStartToday = Number(stats.today);
            state.stagnant = 0;
        } else if (moved === false) {
            state.stagnant = (Number(state.stagnant) || 0) + 1;
            if (Number(state.stagnant) >= NO_CREDIT_STOP) { stopNoCredit(); return; }
        }
        save();
        render();
    }
    // 3.0.6: when the mobile pass does not count (three credited mobile
    // searches in a row with no points move), run the rest of the plan as
    // desktop searches instead of stopping the run. Pure: changes st only.
    function fallbackMobilePlan(st) {
        st = st || state;
        if (st.mode !== 'both') return false;
        const dTotal = Number(st.desktopCount) || 0;
        const mTotal = Number(st.mobileCount) || 0;
        const dDone = Number(st.progress && st.progress.desktop) || 0;
        const mDone = Number(st.progress && st.progress.mobile) || 0;
        if (mTotal <= 0 || mDone <= 0) return false;
        if (dDone < dTotal) return false;
        const left = mTotal - mDone;
        if (left <= 0) return false;
        st.desktopCount = dTotal + left;
        st.mobileCount = mDone;
        return true;
    }
    // 2.52.0: Bing stopped counting searches (cap reached, a cooldown or a
    // bot check). Stop the run, keep the day open and let auto try again
    // after 30 minutes instead of spending the rest of the plan.
    function stopNoCredit() {
        // 3.0.6: mobile searches did not count: finish the plan as desktop.
        if (fallbackMobilePlan(state)) {
            state.mobileFallbackDay = dailyDayKey();
            state.stagnant = 0;
            state.creditCheck = null;
            state.pending = null;
            state.pendingSince = 0;
            state.nextAt = Date.now() + 4000;
            state.breakUntil = 0;
            save();
            render();
            try { noteRetry('Mobile searches did not count. Running the rest as desktop searches.'); } catch (e) { /* optional */ }
            return;
        }
        const workerHere = !!state.workTab;
        state.running = false;
        state.workTab = false;
        state.dailyOnly = false;
        state.pending = null;
        state.pendingSince = 0;
        state.nextAt = 0;
        state.breakUntil = 0;
        state.stagnant = 0;
        state.creditCheck = null;
        const noCreditNow = Date.now();
        try { journalNote('search', false, 0, 'page', 'no-credit'); } catch (e) { /* optional */ }
        state.lastNoCreditAt = noCreditNow;
        state.autoCooldownUntil = noCreditNow + NO_CREDIT_COOLDOWN_MS;
        recordRun(totalDone(), totalPlanned(), runExtra());
        closeWorkTab();
        if (workerHere) shutdownWorker(); else save();
        render();
    }

    // 2.51.0: the 2026-11 Bing search page credits a search only when the page
    // reports it: the results page carries IG:"<id>" and the Rewards header
    // script posts it to /rewardsapp/ncheader and /rewardsapp/reportActivity.
    // A real page load usually does this by itself; sending the same two
    // requests with the page's own IG makes the credit reliable in a hidden
    // tab or frame where the header script may not run.
    function searchIgFrom(doc) {
        const d = doc || (typeof document !== 'undefined' ? document : null);
        if (!d) return '';
        try {
            const html = d.documentElement ? d.documentElement.innerHTML : '';
            const m = String(html || '').match(/\bIG\s*:\s*"([^"]{8,64})"/);
            if (m) return m[1];
        } catch (e) { /* no html */ }
        return '';
    }
    let searchCreditAt = 0;
    let searchCreditQ = '';
    function creditSearchReport(doc, query) {
        try {
            if (typeof reportSearchCredit === 'function' && typeof window !== 'undefined') reportSearchCredit(window, doc, query);
        } catch (e) { /* optional */ }
    }
    function reportSearchCredit(win, doc, query) {
        const w = win || (typeof window !== 'undefined' ? window : null);
        if (!w || !w.fetch) return;
        const q = String(query || '');
        const now = Date.now();
        if (!q || (q === searchCreditQ && now - searchCreditAt < 15000)) return;
        const ig = searchIgFrom(doc || (w.document || null));
        if (!ig) return;
        searchCreditQ = q;
        searchCreditAt = now;
        const base = 'https://www.bing.com';
        const headers = { 'Content-Type': 'application/x-www-form-urlencoded', 'Accept': '*/*' };
        // 2.52.0: same request shape as the real Bing results page (seen on a
        // live search page): ncheader ver=78994489 IID=SERP.5050 body wb=1,
        // then reportActivity IID=SERP.5060 with ra=work and the search URL.
        try {
            w.fetch(base + '/rewardsapp/ncheader?ver=78994489&IID=SERP.5050&IG=' + encodeURIComponent(ig) + '&ajaxreq=1', {
                method: 'POST', credentials: 'include', headers: headers, body: 'wb=1'
            }).catch(function () { /* optional */ });
            const searchUrl = base + '/search?q=' + encodeURIComponent(q) + '&form=QBLH&ra=work';
            w.fetch(base + '/rewardsapp/reportActivity?IG=' + encodeURIComponent(ig) + '&IID=SERP.5060&q=' + encodeURIComponent(q) + '&form=QBLH&ra=work&ajaxreq=', {
                method: 'POST', credentials: 'include', headers: headers, body: 'url=' + encodeURIComponent(searchUrl)
            }).catch(function () { /* optional */ });
        } catch (e) { /* optional */ }
    }

    // 3.6.0: the hidden frame reads the results like a person: it scrolls down
    // in small steps (2 or 3, with a short pause between them) before the
    // search is credited, and after the credit it sometimes opens the first
    // organic result. frameScroll returns true while the steps are running.
    // 3.7.0: the scroll plan sometimes goes back up a little, and the click
    // moves the mouse over the link first.
    let frameScrollQ = '';
    let frameScrollDone = false;
    function frameScroll(doc, query) {
        if (frameScrollQ === query) return !frameScrollDone;
        frameScrollQ = query;
        frameScrollDone = false;
        const w = searchFrame && searchFrame.contentWindow;
        if (!w || !doc) { frameScrollDone = true; return false; }
        const steps = scrollPlan();
        let i = 0;
        const next = function () {
            if (!iframeRun || !searchFrame) { frameScrollDone = true; return; }
            if (i >= steps.length) { frameScrollDone = true; return; }
            try {
                const h = (doc.documentElement && doc.documentElement.scrollHeight) || 900;
                w.scrollTo(0, Math.round(h * steps[i] / 100));
            } catch (e) { /* optional */ }
            i += 1;
            setTimeout(next, HUMAN_SCROLL_MS);
        };
        next();
        return true;
    }
    function frameOpenResult(doc) {
        if (!doc || !shouldOpenResult()) return false;
        try {
            const a = doc.querySelector('li.b_algo h2 a');
            if (!a) return false;
            const w = searchFrame && searchFrame.contentWindow;
            if (w && typeof w.MouseEvent === 'function' && typeof a.getBoundingClientRect === 'function') {
                const path = mousePath(a.getBoundingClientRect());
                for (let i = 0; i < path.length; i += 1) {
                    try { a.dispatchEvent(new w.MouseEvent('mousemove', { bubbles: true, clientX: path[i].x, clientY: path[i].y })); } catch (e) { /* optional */ }
                }
                const last = path[path.length - 1];
                if (last) { try { a.dispatchEvent(new w.MouseEvent('mouseover', { bubbles: true, clientX: last.x, clientY: last.y })); } catch (e) { /* optional */ } }
            }
            if (typeof a.click === 'function') { a.click(); return true; }
        } catch (e) { /* optional */ }
        return false;
    }

    // 2.43.0: search loop for the hidden frame. The pending search is
    // credited from the frame document (results or accept timeout). A
    // challenge pauses the run. The next search loads in the same frame.
    function tickFrame(now) {
        pull();
        if (!iframeRun || !state.running || state.paused) {
            if (iframeRun) endFrameRun();
            render();
            return;
        }
        const doc = frameDoc();
        if (doc && isChallenge(doc)) { pauseRun('captcha'); return; }
        if (doc && typeof bingSignInState === 'function' && bingSignInState(doc) === 'out') {
            if (typeof pauseForSignIn === 'function') { pauseForSignIn(); return; }
        }
        const p = state.pending;
        const info = frameInfo();
        if (p && !p.credited && info && frameLoadedAt >= (p.at || 0)) {
            if (info.q === p.query) {
                const ready = hasResults(doc) || now - p.at > SEARCH_ACCEPT_MS;
                if (ready) {
                    if (hasResults(doc)) {
                        if (typeof frameScroll === 'function' && frameScroll(doc, p.query)) return;
                        if (typeof noteRelated === 'function' && doc.documentElement && typeof doc.documentElement.innerHTML === 'string') noteRelated(doc.documentElement.innerHTML);
                        creditPending(p, 'results');
                        if (typeof creditSearchReport === 'function') creditSearchReport(doc, p.query);
                        if (typeof frameOpenResult === 'function') frameOpenResult(doc);
                    } else {
                        creditPending(p, 'timeout');
                        if (typeof creditSearchReport === 'function') creditSearchReport(doc, p.query);
                    }
                    return;
                }
            } else if (hasResults(doc)) {
                creditPending(p, 'redirect');
                if (typeof creditSearchReport === 'function') creditSearchReport(doc, p.query);
                return;
            }
        }
        if (state.breakUntil && now < state.breakUntil) {
            if (state.nextAt !== state.breakUntil) { state.nextAt = state.breakUntil; save(); }
        } else if (state.nextAt && now >= state.nextAt && (!state.pending || now >= (state.pending.deadlineAt || 0))) {
            startNextSearch();
        } else if (!state.nextAt && !state.pending) {
            state.nextAt = now + 300;
            save();
        }
        render();
    }

    function tick() {
        const now = Date.now();
        // 3.0.7: in the app window the panel only shows the numbers of the
        // hidden run: pull the shared state and paint, never start a task.
        if (typeof APP_VIEWER !== 'undefined' && APP_VIEWER) { pull(); render(); return; }
        if (typeof edgeBlockedNow === 'function' && edgeBlockedNow()) { render(); return; }
        // 3.0.8: a do-now command from the app window (claim now, check in, read now).
        if (typeof runAppCommand === 'function') runAppCommand();
        // 2.36.0: drop yesterday's daily set as soon as the Bing day changes.
        if (typeof maybeDailyRollover === 'function') maybeDailyRollover(now);
        // 3.0.9: a suspended account stops every task at once. A page that
        // says the account is suspended stops it too.
        if (typeof suspendedNow === 'function' && suspendedNow()) {
            if (state.running || state.dailyOnly || state.workTab) stopForSuspended();
            return;
        }
        if (typeof suspendTextHit === 'function' && typeof onRewardsHost === 'function' && onRewardsHost() && suspendTextHit(document.body ? document.body.innerText : '')) { markSuspended('page'); return; }
        if (state.running || (state.workTab && state.dailyOnly)) tickPing();
        if (state.running && !state.workTab) pull();
        // 2.58.0: the HTTP runner searches with no tab and no frame.
        if (httpRun) { tickHttp(now); return; }
        // 2.43.0: the frame runner lives in a normal Bing tab.
        // Its search loop never touches the page you are reading.
        if (iframeRun) { tickFrame(now); return; }
        // 2.46.0: a normal Bing tab watches the header sign-in state: shows the
        // warning when Bing is signed out and clears a sign-in pause after login.
        if (!state.workTab && !onRewardsHost() && isBingHost() && typeof noteBingSignIn === 'function') noteBingSignIn(document);
        if (state.workTab && !state.paused && (state.running || state.dailyOnly)) {
            pull();
            // 2.51.0: Explore on Bing cards and Visual Search run in the hidden
            // worker after the Daily set is done or resting.
            if (state.workTab && !state.running && typeof tickExplore === 'function' && tickExplore(now)) { render(); return; }
            if (state.workTab && !state.running && typeof tickVisual === 'function' && tickVisual(now)) { render(); return; }
            if (state.workTab && tickDailySet(now)) { render(); return; }
            if (state.workTab && state.dailyOnly) {
                // 2.43.0: keep the hidden dashboard worker alive while a claim
                // runs. Give the first claim check a short grace window.
                if (claimBusy || claimTimer) { render(); return; }
                // 2.46.0: stay open while the More activities and punch card pass
                // runs, and until the live API list arrives (15 s cap).
                if (typeof extrasBusy !== 'undefined' && extrasBusy) { render(); return; }
                const apiReady = Array.isArray(stats.bonusOffers) || Array.isArray(stats.punchCards);
                const extrasOpen = (Number(stats.bonusOpen) || 0) > 0 || (Number(stats.punchOpen) || 0) > 0;
                if (!apiReady && Date.now() - (state.dailyOnlyAt || 0) < 15000) { render(); return; }
                if (extrasOpen && typeof dailyDayKey === 'function' && state.bonusDay !== dailyDayKey() && Date.now() - (state.dailyOnlyAt || 0) < 90000) { render(); return; }
                // 2.51.0: stay open while an Explore card or a Visual Search step runs.
                const exNow = typeof readExplore === 'function' ? readExplore() : null;
                const exOpen = !(typeof state !== 'undefined' && state.quickOnly) && !!(exNow && (exNow.current || (dailySetResting(now) && onDashboardPage(document) && exploreTodo(document).todo.length)));
                const vNow = typeof readVisual === 'function' ? readVisual() : null;
                const vOpen = !(typeof state !== 'undefined' && state.quickOnly) && !!(vNow && vNow.stage && !vNow.done && !vNow.tried);
                if (exOpen || vOpen) { render(); return; }
                if (Date.now() - (state.dailyOnlyAt || 0) < 8000) { render(); return; }
                // 2.15.0: daily-only worker finished the cards: close the hidden window.
                // 2.17.0: shutdownWorker clears every timer and closes it for real.
                shutdownWorker();
                render();
                return;
            }
        }
        const info = searchInfo();

        // 2.17.0: a verification page does not always carry the results block
        // (info is null), so check the challenge before anything else: pause and
        // close the hidden worker on any challenge page it lands on.
        if (state.running && state.workTab && isChallenge()) {
            if (state.paused !== 'captcha') pauseRun('captcha');
            render();
            return;
        }
        if (info) {
            // A search page of the work tab: credit it once it has results (or
            // once the accept deadline passed), then wait for the next slot.
            if (state.running && state.workTab) {
                pull();
                if (!runningHere()) { render(); return; }
                if (typeof bingSignInState === 'function' && bingSignInState(document) === 'out') {
                    if (typeof pauseForSignIn === 'function') { pauseForSignIn(); return; }
                }
                const p = state.pending;
                if (p && p.query === info.q && !p.credited) {
                    const ready = hasResults() || now - p.at > SEARCH_ACCEPT_MS;
                    // Not ready yet: the page is still loading. Credit as soon as
                    // results show up; a watchdog (see watchdog()) keeps this
                    // page from waiting forever.
                    if (ready) {
                        if (hasResults()) {
                            creditPending(p, 'results');
                            if (typeof creditSearchReport === 'function') creditSearchReport(document, p.query);
                        } else {
                            // Loaded but no recognised results: count it, the
                            // navigation did happen and Bing served the page.
                            creditPending(p, 'timeout');
                            if (typeof creditSearchReport === 'function') creditSearchReport(document, p.query);
                        }
                        return;
                    }
                }
                // Results for a query that is not the pending one (user typed in
                // the tab, or an old page came back): treat a fresh search page
                // of the work tab as the pending step, so the run never stalls.
                if (p && p.credited && p.query !== info.q) {
                    // stale page after a credit: ignore, keep the schedule.
                }
                if (p && !p.credited && p.query !== info.q) {
                    // The work tab shows a search that is not the pending one:
                    // the page loaded a different query (Bing redirect). Credit
                    // the pending step when the page has results.
                    if (hasResults()) { creditPending(p, 'redirect'); if (typeof creditSearchReport === 'function') creditSearchReport(document, p.query); }
                }
                // 2.5.0: the search page that just got credited stays open until
                // the next slot: the schedule has to keep running HERE, or the
                // run would sit on the results page forever at 1/5.
                // - a break in progress? wait for it.
                // - nextAt reached and no pending search (or its deadline passed)?
                //   navigate to the next search in the SAME tab.
                // - a pending search still in flight and not overdue? wait for it
                //   (the page that loads will be its results page).
                if (state.breakUntil && now < state.breakUntil) {
                    if (state.nextAt !== state.breakUntil) { state.nextAt = state.breakUntil; save(); }
                } else if (state.nextAt && now >= state.nextAt && (!state.pending || now >= (state.pending.deadlineAt || 0))) {
                    startNextSearch();
                } else if (!state.nextAt) {
                    // No schedule (state edited by hand, or a credit happened in
                    // the other tab): give the next search a slot now.
                    state.nextAt = now + 300;
                    save();
                }
            }
            render();
            return;
        }

        if (state.running && !state.paused && state.workTab) {
            // Not on a search page (start page, interstitial...): the next
            // search starts at nextAt, or at once when a pending step is overdue.
            if (state.breakUntil && now < state.breakUntil) {
                if (state.nextAt !== state.breakUntil) { state.nextAt = state.breakUntil; save(); }
            } else {
                if (state.pending && state.pending.deadlineAt && now >= state.pending.deadlineAt) {
                    state.pending = null;
                    state.nextAt = now + 400;
                    save();
                }
                if (!state.nextAt) {
                    state.nextAt = now + 300;
                    save();
                }
                if (state.nextAt && now >= state.nextAt && (!state.pending || now >= (state.pending.deadlineAt || 0))) {
                    startNextSearch();
                }
            }
        }
        render();
    }

    // Watchdog: a step that makes no progress for STEP_TIMEOUT_MS is recovered.
    // This is the piece the run was missing: a navigation that never happens, a
    // page that never loads or a timer destroyed by an earlier navigation used
    // to leave the panel on "Searching 0/5 done" forever. Now, one second after
    // the deadline, the work tab resets the step and tries again, with a short
    // growing backoff and a visible status line.
    function watchdog() {
        if (!state.running || state.paused || !state.workTab) return;
        if (httpRun) { watchdogHttp(); return; }
        if (iframeRun) { watchdogFrame(); return; }
        // 2.9.0: while the Daily set cards are being worked the step clock is
        // owned by tickDailySet (its own dwell and back-off); never let the
        // search watchdog navigate away in the middle of a card.
        if (state.dailySet && state.dailySet.date === dailyDayKey() && !state.dailySet.finished) return;
        const now = Date.now();
        // A break in progress: nothing to watch, only the break clock.
        if (state.breakUntil && now < state.breakUntil) {
            if (!state.nextAt || state.nextAt !== state.breakUntil) { state.nextAt = state.breakUntil; save(); }
            return;
        }
        // An overdue pending search: the navigation or the load did not finish.
        const p = state.pending;
        if (p && !p.credited) {
            const since = p.at || now;
            if (now - since > (p.deadlineAt ? Math.max(STEP_TIMEOUT_MS, p.deadlineAt - since) : STEP_TIMEOUT_MS) + 1500) {
                state.failStreak = (state.failStreak || 0) + 1;
                state.pending = null;
                state.pendingSince = 0;
                state.lastRecovered = 'step retry #' + state.failStreak + ' at ' + formatTime(now);
                try { journalNote('search', false, 0, 'page', 'timeout'); } catch (e) { /* optional */ }
                // growing backoff 1s, 2s, 4s ... capped at 20s, so a dead network
                // is retried politely and the run never spins.
                const backoff = Math.min(20000, 1000 * Math.pow(2, Math.min(5, state.failStreak - 1)));
                state.nextAt = now + backoff;
                if (state.failStreak === 1 || state.failStreak % 10 === 0) { try { noteRetry('Searches: search did not finish, retry #' + state.failStreak + ' in ' + Math.max(1, Math.round(backoff / 1000)) + 's'); } catch (e) { /* optional */ } }
                save();
                render();
                return;
            }
        }
        // The schedule is due (or missing) and there is no search in flight:
        // move on from whatever page the work tab is on. The tick does this too;
        // the watchdog makes sure it happens even when the tick was skipped
        // during a navigation.
        const info = searchInfo();
        if (!state.pending) {
            if (!state.nextAt) { state.nextAt = now + 250; save(); }
            else if (now >= state.nextAt) startNextSearch();
        } else if (!info && state.pending.deadlineAt && now >= state.pending.deadlineAt) {
            // overdue pending on a non-search page: clear it and let the next
            // line schedule the retry (the tick does the same).
            state.pending = null;
            state.nextAt = now + 400;
            save();
        }
    }

    // 2.43.0: watchdog for the frame runner. A frame that never loads
    // (blocked, offline, slow) is retried with the same growing backoff.
    // After two failed steps it falls back to the background work tab, so
    // the run still finishes.
    function watchdogFrame() {
        const now = Date.now();
        if (state.breakUntil && now < state.breakUntil) {
            if (!state.nextAt || state.nextAt !== state.breakUntil) { state.nextAt = state.breakUntil; save(); }
            return;
        }
        const p = state.pending;
        if (p && !p.credited) {
            const since = p.at || now;
            if (now - since > (p.deadlineAt ? Math.max(STEP_TIMEOUT_MS, p.deadlineAt - since) : STEP_TIMEOUT_MS) + 1500) {
                state.failStreak = (state.failStreak || 0) + 1;
                state.pending = null;
                state.pendingSince = 0;
                state.lastRecovered = 'step retry #' + state.failStreak + ' at ' + formatTime(now);
                try { journalNote('search', false, 0, 'frame', 'timeout'); } catch (e) { /* optional */ }
                const backoff = Math.min(20000, 1000 * Math.pow(2, Math.min(5, state.failStreak - 1)));
                state.nextAt = now + backoff;
                if (state.failStreak === 1 || state.failStreak % 10 === 0) { try { noteRetry('Searches: search did not finish, retry #' + state.failStreak + ' in ' + Math.max(1, Math.round(backoff / 1000)) + 's'); } catch (e) { /* optional */ } }
                save();
                render();
                if (state.failStreak >= 2 && typeof GM_openInTab === 'function') fallbackToWorkTab();
                return;
            }
        }
        if (!state.pending) {
            if (!state.nextAt) { state.nextAt = now + 250; save(); }
            else if (now >= state.nextAt) startNextSearch();
        }
    }

    function startRun() {
        // 3.0.9: a suspended account never runs again. A verification stop
        // clears only when the user presses Start again.
        if (typeof suspendedNow === 'function' && suspendedNow()) { flashStatus('Account suspended — automation stopped'); return; }
        // 3.44.0: quick tasks only: no searches, just the fast tasks.
        if (typeof state !== 'undefined' && state.quickOnly) { runDailyNow(); return; }
        if (typeof daySearchesLeft === 'function' && daySearchesLeft() <= 0) { flashStatus('Safe mode: daily search limit reached. More tomorrow.'); return; }
        // 3.10.0: no search run on a weekend off or after the daily target.
        if (typeof weekendOffNow === 'function' && weekendOffNow(Date.now(), state)) { flashStatus('Weekend off · resumes Monday'); return; }
        if (typeof dailyTargetHit === 'function' && dailyTargetHit(stats.today, state.dailyTarget)) { flashStatus('Daily target reached · resumes after reset'); return; }
        if (typeof weeklyTargetHit === 'function' && weeklyTargetHit(weekPts(readPtsHistory(), todayKey()), state.weeklyTarget)) { flashStatus('Weekly target reached · resumes Monday'); return; }
        state.captchaStop = false;
        if (state.autoPlan) applyAutoPlan(state.autoPlan);
        if (typeof capPlanToDay === 'function') capPlanToDay(state);
        if (totalPlanned() <= 0) {
            flashStatus('Set at least one search first');
            return;
        }
        if (totalDone() >= totalPlanned()) {
            state.progress = { desktop: 0, mobile: 0 };
        }
        state.autoCooldownUntil = Date.now() + 120000;
        state.running = true;
        state.dailyOnly = false;
        state.dailyOnlyAt = 0;
        state.paused = '';
        state.pausedAt = 0;
        state.pending = null;
        state.pendingSince = 0;
        state.breakUntil = 0;
        state.failStreak = 0;
        state.recovered = 0;
        state.nextAt = Date.now() + 600;
        state.runStartedAt = Date.now();
        state.runStartPoints = stats.points != null ? Number(stats.points) : 0;
        state.runStartDesktop = stats.desktop != null ? Number(stats.desktop) : null;
        state.runStartToday = stats.today != null ? Number(stats.today) : null;
        state.stagnant = 0;
        state.creditCheck = null;
        state.autoDailyStarted = dailyDayKey();
        try { if (typeof GM_setValue === 'function') GM_setValue('ra_autostart_v1', dailyDayKey()); } catch (e) { /* ignore */ }
        save();
        // The dashboard tab stays untouched. On a Bing page the loop runs in
        // this tab in the hidden frame (2.43.0: no tab, no window, no page
        // change). Rewards tabs use the background work tab.
        if (!state.workTab) {
            const wantRunner = (typeof agentVia === 'function' ? agentVia('search') : '');
            if (wantRunner === 'frame' && canFrameSearch()) {
                startFrameRun();
                startNextSearch();
                render();
                return;
            }
            if (wantRunner === 'http' && canHttpSearch()) {
                startHttpRun();
                startNextSearch();
                render();
                return;
            }
            if (canHttpSearch()) {
                startHttpRun();
                startNextSearch();
                render();
                return;
            }
            if (canFrameSearch()) {
                startFrameRun();
                startNextSearch();
                render();
                return;
            }
            state.runner = 'tab';
            const opened = openWorkTab();
            if (!opened) flashStatus('Allow background tabs for Bing to open the hidden search tab.');
            render();
            return;
        }
        startNextSearch();
        render();
    }

    function stopRun() {
        const workerHere = !!state.workTab;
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
        recordRun(totalDone(), totalPlanned(), runExtra());
        // 2.17.0: stopping from the dashboard closes the handle; stopping from
        // inside the worker (menu command) shuts the worker itself down.
        closeWorkTab();
        if (workerHere) shutdownWorker(); else save();
        render();
    }

    // 2.41.0: the main button pauses or resumes the automatic mode. There is no
    // manual Start step: auto is on by default and starts on any tab by itself.
    function pauseAuto() {
        if (state.running || state.dailyOnly || state.workTab) stopRun();
        state.autoPaused = true;
        state.pausedUntil = 0;
        state.pausedKind = '';
        state.paused = '';
        state.pausedAt = 0;
        save();
        render();
    }
    // 3.11.0: pause auto until a timestamp. `kind` is 'tomorrow' or 'snooze';
    // the auto timer turns auto back on by itself after that time.
    function pauseUntil(until, kind, now) {
        if (typeof suspendedNow === 'function' && suspendedNow()) return 0;
        if (!state.autoDaily) { try { flashStatus('Auto is off'); } catch (e) { /* optional */ } return 0; }
        const t = now == null ? Date.now() : now;
        if (state.running || state.dailyOnly || state.workTab) stopRun();
        state.autoPaused = true;
        state.pausedUntil = Math.max(t + 1000, Number(until) || 0);
        state.pausedKind = kind === 'snooze' ? 'snooze' : 'tomorrow';
        state.paused = '';
        state.pausedAt = 0;
        save();
        render();
        return state.pausedUntil;
    }
    // 3.10.0: pause until tomorrow. One click stops auto for the rest of the
    // Bing day; the auto timer turns it back on by itself after the reset.
    function pauseUntilTomorrow(now) {
        const t = now == null ? Date.now() : now;
        return pauseUntil(dailyDayResetAt(t), 'tomorrow', t);
    }
    // 3.11.0: snooze: pause auto for a while, then it comes back by itself.
    // 3.12.0: the length comes from the snooze presets (default 1 hour).
    const SNOOZE_MS = 3600000;
    function snoozeAuto(now) {
        const t = now == null ? Date.now() : now;
        return pauseUntil(t + snoozeMs(state.snoozeMin), 'snooze', t);
    }
    // 2.54.0: another tab is working right now (fresh worker ping in storage).
    function otherWorkerFresh(now) {
        try {
            if (typeof GM_getValue === 'function') {
                const ping = Number(GM_getValue(ROOT_KEY + '_ping', 0)) || 0;
                if (ping && now - ping < 30000) return true;
            }
        } catch (e) { /* storage blocked */ }
        return false;
    }
    function resumeAuto() {
        state.autoPaused = false;
        state.pausedUntil = 0;
        state.pausedKind = '';
        state.autoDaily = true;
        state.paused = '';
        state.pausedAt = 0;
        state.autoCooldownUntil = 0;
        save();
        const now = Date.now();
        if (typeof streakDailyDue === 'function' && streakDailyDue(now)) { state.streakDailyAt = now; save(); runDailyNow(); return; }
        if (autoStartDue(now)) { startRun(); return; }
        // 2.54.0: another tab is already working: never start a second worker.
        if (otherWorkerFresh(now)) { render(); return; }
        // 3.10.0: a daily target or weekend off: no searches now; run the daily
        // tasks if any are left.
        if (typeof dailyTargetHit === 'function' && dailyTargetHit(stats.today, state.dailyTarget)) {
            if (typeof dayWorkLeft === 'function' && dayWorkLeft(stats).any && typeof runDailyNow === 'function') { runDailyNow(); return; }
            render(); return;
        }
        if (typeof weeklyTargetHit === 'function' && weeklyTargetHit(weekPts(readPtsHistory(), todayKey()), state.weeklyTarget)) {
            if (typeof dayWorkLeft === 'function' && dayWorkLeft(stats).any && typeof runDailyNow === 'function') { runDailyNow(); return; }
            render(); return;
        }
        if (typeof weekendOffNow === 'function' && weekendOffNow(now, state)) {
            if (typeof dayWorkLeft === 'function' && dayWorkLeft(stats).any && typeof runDailyNow === 'function') { runDailyNow(); return; }
            render(); return;
        }
        // No live plan yet: run the planned searches right away; the auto timer
        // refines the plan as soon as the live counters arrive.
        // 2.49.0: a finished day never starts again from Resume auto.
        // 2.50.0: a finished run with real work left still resumes.
        if (dayDoneToday(stats)) { render(); return; }
        if (totalPlanned() > 0 && totalDone() < totalPlanned()) startRun(); else render();
    }

