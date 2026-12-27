    // ---- 2.46.0: More activities and punch card steps ------------------------
    // The 2026 dashboard has "More activities" cards next to the Daily set and
    // multi-day punch cards. Both are credited by the same reportActivity
    // server action the page itself calls. The live API lists the offers under
    // dashboard.morePromotions and dashboard.punchCards; the page payload
    // carries each offer's hash. Only simple urlreward cards are reported:
    // no search tasks, no claim cards, no locked cards.
    function bonusOffersFromApi(dashboard) {
        const d = dashboard || {};
        const lists = [];
        if (Array.isArray(d.morePromotions)) lists.push(d.morePromotions);
        if (Array.isArray(d.morePromotionsWithoutPromotionalItems)) lists.push(d.morePromotionsWithoutPromotionalItems);
        const out = [];
        const seen = {};
        lists.forEach(function (list) {
            list.forEach(function (p) {
                if (!p || typeof p !== 'object') return;
                const attrs = p.attributes && typeof p.attributes === 'object' ? p.attributes : {};
                const offerId = String(p.offerId || attrs.offerid || '').trim();
                if (!offerId || seen[offerId]) return;
                seen[offerId] = true;
                const max = Number(p.pointProgressMax != null ? p.pointProgressMax : (p.points != null ? p.points : 0)) || 0;
                const prog = Number(p.pointProgress != null ? p.pointProgress : 0) || 0;
                const lockedStatus = String(p.exclusiveLockedFeatureStatus || '').toLowerCase();
                const promoVal = attrs.promotional != null ? attrs.promotional : (p.isPromotional != null ? p.isPromotional : '');
                out.push({
                    offerId: offerId,
                    title: String(p.title || p.name || attrs.title || offerId).slice(0, 120),
                    name: String(p.name || ''),
                    points: max,
                    progress: prog,
                    promotionType: String(p.promotionType || attrs.type || '').toLowerCase(),
                    priority: Number(p.priority != null ? p.priority : 0) || 0,
                    locked: lockedStatus === 'locked' || p.isLocked === true,
                    unlocked: lockedStatus === 'unlocked',
                    complete: p.complete === true || p.isCompleted === true || (max > 0 && prog >= max),
                    promotional: String(promoVal).toLowerCase() === 'true',
                    destination: String(p.destinationUrl || p.destination || attrs.destination || '')
                });
            });
        });
        return out;
    }
    function bonusOfferBase(o) {
        if (!o || !o.offerId) return false;
        const id = String(o.offerId);
        if (/^Gamification_DailySet_/i.test(id)) return false;
        if (/pcparent|pcchild|punchcard/i.test(id)) return false;
        if (/Install_RewardsApp/i.test(id)) return false;
        if (/exploreonbing|visualsearch/i.test(id + ' ' + (o.name || ''))) return false;
        if (o.promotionType !== 'urlreward') return false;
        if (o.promotional) return false;
        if (o.locked) return false;
        if (o.priority < 0 && !o.unlocked) return false;
        if (/\/redeem\//i.test(o.destination || '')) return false;
        if (/(redeem|claim)/i.test(id)) return false;
        if (/search/i.test(id) && /(day|streak|\dx)/i.test(id)) return false;
        return true;
    }
    function bonusOfferEligible(o) {
        return bonusOfferBase(o) && !o.complete && Number(o.points) > 0;
    }
    // 2.51.0: More activities from the RSC payload when the old API list is
    // gone (the 2026-11 /api/getuserinfo answers 401). Every offer with a hash
    // and a urlreward type is a candidate; bonusOfferBase filters the rest.
    function bonusOffersFromRsc(offers) {
        const list = Array.isArray(offers) ? offers : [];
        const out = [];
        const seen = {};
        list.forEach(function (o) {
            if (!o || !o.offerId || !o.hash || o.hash.length < 16) return;
            if (seen[o.offerId]) return;
            seen[o.offerId] = true;
            out.push({
                offerId: o.offerId,
                title: String(o.title || o.offerId).slice(0, 120),
                name: String(o.name || ''),
                points: Number(o.points) || 0,
                progress: Number(o.progress) || 0,
                promotionType: String(o.promotionType || '').toLowerCase(),
                priority: 0,
                locked: o.isLocked === true || o.levelLocked === true,
                unlocked: false,
                complete: o.isCompleted === true,
                promotional: o.isPromotional === true,
                destination: String(o.destination || '')
            });
        });
        return out;
    }
    // 2.51.0: punch cards from the RSC payload when the old API list is gone.
    // A punch card is a parent offer (pcparent / punchcard in the offerId or
    // type) with pcchild steps; the parent carries the points, the children
    // carry the hashes.
    // 2.54.0: the shared stem of a punch card id: "ENUS_pcparent_holiday_movie"
    // and "ENUS_pcchild_holiday_movie_1" both give "enus_holiday_movie".
    function punchStem(offerId) {
        return String(offerId || '').toLowerCase().replace(/pcparent|pcchild/g, '').replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '');
    }
    function punchCardsFromOffers(offers) {
        const list = Array.isArray(offers) ? offers : [];
        const out = [];
        const seen = {};
        list.forEach(function (o) {
            if (!o || !o.offerId) return;
            const id = String(o.offerId);
            const kind = String(o.promotionType || '') + ' ' + String(o.promotionSubtype || '');
            if (!/(pcparent|punchcard|punch_card|punch-card)/i.test(id + ' ' + kind)) return;
            if (/pcchild/i.test(id)) return;
            if (o.isLocked === true || o.levelLocked === true) return;
            if (seen[id]) return;
            seen[id] = true;
            // 2.54.0: match children by the payload link or the shared stem.
            // Never give every parent every child of the page.
            const ps = punchStem(id);
            const declared = Array.isArray(o.childOfferIds) && o.childOfferIds.length ? o.childOfferIds.map(String) : null;
            const kids = list.filter(function (k) {
                if (!k || !k.offerId || !/pcchild/i.test(String(k.offerId))) return false;
                if (k.isLocked === true || k.levelLocked === true) return false;
                if (declared) return declared.indexOf(String(k.offerId)) >= 0;
                if (k.parentOfferId && String(k.parentOfferId) === id) return true;
                return !!ps && punchStem(k.offerId).indexOf(ps) === 0;
            });
            out.push({
                offerId: id,
                title: String(o.title || id).slice(0, 120),
                points: Number(o.points) || 0,
                progress: Number(o.progress) || 0,
                complete: o.isCompleted === true,
                locked: o.isLocked === true || o.levelLocked === true,
                children: kids.map(function (k) { return { offerId: k.offerId, title: k.title || k.offerId, points: Number(k.points) || 0, complete: k.isCompleted === true, locked: k.isLocked === true || k.levelLocked === true }; })
            });
        });
        return out;
    }
    function normalizeOfferDate(raw) {
        const m = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(String(raw || ''));
        return m ? (m[3] + '-' + m[1] + '-' + m[2]) : '';
    }
    // Read every offer object (offerId + hash) from the dashboard or earn page.
    // flightText rebuilds the real JSON from the escaped RSC chunks; plain
    // JSON input (tests, saved payloads) is read as is.
    function parseOffersRsc(html) {
        const raw = flightText(html);
        const text = raw || String(html == null ? '' : html).replace(/\\"/g, '"');
        const out = [];
        const seen = {};
        if (!text) return out;
        const limit = Math.min(text.length, 1500000);
        let cursor = 0;
        while (cursor < limit && out.length < 120) {
            const anchor = text.indexOf('"offerId"', cursor);
            if (anchor < 0 || anchor >= limit) break;
            cursor = anchor + 10;
            let start = text.lastIndexOf('{', anchor);
            while (start >= 0) {
                let depth = 0; let end = -1; let inStr = false; let esc = false;
                for (let i = start; i < limit; i += 1) {
                    const ch = text[i];
                    if (esc) { esc = false; continue; }
                    if (inStr && ch === '\\') { esc = true; continue; }
                    if (ch === '"') { inStr = !inStr; continue; }
                    if (inStr) continue;
                    if (ch === '{') depth += 1;
                    else if (ch === '}') { depth -= 1; if (depth === 0) { end = i; break; } }
                }
                if (end < anchor) { start = text.lastIndexOf('{', start - 1); continue; }
                try {
                    const obj = JSON.parse(text.slice(start, end + 1).replace(/"\$undefined"/g, 'null'));
                    const offerId = obj && typeof obj.offerId === 'string' ? obj.offerId : '';
                    if (offerId) {
                        const attrs = obj.attributes && typeof obj.attributes === 'object' ? obj.attributes : {};
                        const hash = typeof obj.hash === 'string' ? obj.hash : '';
                        const max = Number(obj.points != null ? obj.points : (obj.pointProgressMax != null ? obj.pointProgressMax : 0)) || 0;
                        const prog = Number(obj.pointProgress != null ? obj.pointProgress : 0) || 0;
                        const actNum = Number(obj.activityType != null ? obj.activityType : (obj.activity_type != null ? obj.activity_type : attrs.activity_type));
                        const promoVal = obj.isPromotional != null ? obj.isPromotional : attrs.promotional;
                        // 2.55.0: level-locked cards (2026 tiers). A card locked by
                        // level or contentaccess is never work for this account.
                        const lockedStatus = String(obj.exclusiveLockedFeatureStatus || attrs.exclusiveLockedFeatureStatus || '').toLowerCase();
                        const unlockCrit = String(obj.unlockCriteria || attrs.unlockCriteria || '');
                        const promoType = String(obj.promotionType || attrs.type || '').toLowerCase();
                        // 2.59.0: the 2026-12 /earn offers carry isLocked / isUnlocked.
                        // "WW_Rewards_locked_level2_..." with isLocked false and
                        // isUnlocked true is open for this account, not locked.
                        const lockedFlag = obj.isLocked === true || obj.isUnlocked === false;
                        const unlockedFlag = obj.isLocked === false && obj.isUnlocked === true;
                        const levelLocked = lockedStatus === 'locked' || lockedFlag || (!unlockedFlag && (/locked_level\d+/i.test(offerId) || /^newlevel/i.test(unlockCrit))) || promoType === 'contentaccess';
                        const item = {
                            offerId: offerId,
                            hash: hash,
                            title: String(obj.title || obj.name || obj.ariaLabel || '').slice(0, 120),
                            description: String(obj.description || '').slice(0, 240),
                            points: max,
                            progress: prog,
                            promotionSubtype: String(obj.promotionSubtype || ''),
                            destination: String(obj.destination || obj.destinationUrl || ''),
                            isCompleted: (obj.isCompleted != null ? obj.isCompleted : obj.complete) === true || (max > 0 && prog >= max),
                            isPromotional: promoVal === true || String(promoVal || '').toLowerCase() === 'true',
                            isLocked: obj.isLocked === true,
                            levelLocked: levelLocked,
                            isDisabled: obj.isDisabled === true,
                            date: normalizeOfferDate(obj.date || attrs.date),
                            activityType: Number.isInteger(actNum) && actNum > 0 ? actNum : null,
                            promotionType: promoType,
                            parentOfferId: String(obj.parentOfferId || attrs.parentOfferId || attrs.parentOfferid || ''),
                            childOfferIds: Array.isArray(obj.childOfferIds) ? obj.childOfferIds.map(String) : (Array.isArray(attrs.childOfferIds) ? attrs.childOfferIds.map(String) : []),
                            name: String(obj.name || '')
                        };
                        const old = seen[offerId];
                        if (!old) { seen[offerId] = item; out.push(item); }
                        else {
                            if (!old.hash && item.hash) old.hash = item.hash;
                            if (!old.title && item.title) old.title = item.title;
                            if (!old.points && item.points) old.points = item.points;
                            if (!old.destination && item.destination) old.destination = item.destination;
                            if (!old.activityType && item.activityType) old.activityType = item.activityType;
                            if (item.isCompleted) old.isCompleted = true;
                            if (item.isLocked) old.isLocked = true;
                            if (item.levelLocked) old.levelLocked = true;
                            if (item.isPromotional) old.isPromotional = true;
                        }
                        cursor = Math.max(cursor, end + 1);
                        break;
                    }
                } catch (e) { /* not JSON: keep looking */ }
                start = text.lastIndexOf('{', start - 1);
            }
        }
        return out;
    }
    // 2.52.0: streaks from the RSC payload. Each streak object has a partner
    // name ("BingSearch", "DailySet", "VisualSearch", ...) and a dailyPoints
    // list; completedDays / totalDays show the stamp progress and
    // isCurrentDayCompleted says if today is already kept.
    function parseStreaksRsc(html) {
        const raw = (typeof flightText === 'function' ? flightText(html) : '') || String(html == null ? '' : html).replace(/\\"/g, '"');
        const text = raw.replace(/\\"/g, '"');
        const out = [];
        const seen = {};
        if (!text) return out;
        const limit = Math.min(text.length, 1500000);
        let cursor = 0;
        while (cursor < limit && out.length < 12) {
            const anchor = text.indexOf('"dailyPoints"', cursor);
            if (anchor < 0 || anchor >= limit) break;
            cursor = anchor + 13;
            let start = text.lastIndexOf('{', anchor);
            while (start >= 0) {
                let depth = 0; let end = -1; let inStr = false; let esc = false;
                for (let i = start; i < limit; i += 1) {
                    const ch = text[i];
                    if (esc) { esc = false; continue; }
                    if (inStr && ch === '\\') { esc = true; continue; }
                    if (ch === '"') { inStr = !inStr; continue; }
                    if (inStr) continue;
                    if (ch === '{') depth += 1;
                    else if (ch === '}') { depth -= 1; if (depth === 0) { end = i; break; } }
                }
                if (end < anchor) { start = text.lastIndexOf('{', start - 1); continue; }
                try {
                    const obj = JSON.parse(text.slice(start, end + 1).replace(/"\$undefined"/g, 'null'));
                    if (obj && typeof obj.partner === 'string' && Array.isArray(obj.dailyPoints)) {
                        if (!seen[obj.partner]) {
                            seen[obj.partner] = true;
                            out.push({
                                partner: obj.partner,
                                activitiesCompleted: Number(obj.activitiesCompleted) || 0,
                                activitiesTotal: Number(obj.activitiesTotal) || 0,
                                completedDays: Number(obj.completedDays) || 0,
                                currentDay: Number(obj.currentDay) || 0,
                                totalDays: Number(obj.totalDays) || 0,
                                isCurrentDayCompleted: obj.isCurrentDayCompleted === true,
                                isEnabled: obj.isEnabled !== false,
                                dailyPoints: obj.dailyPoints.map(function (v) { return Number(v) || 0; }).slice(0, 31)
                            });
                        }
                        cursor = Math.max(cursor, end + 1);
                        break;
                    }
                } catch (e) { /* not JSON: keep looking */ }
                start = text.lastIndexOf('{', start - 1);
            }
        }
        return out;
    }
    // 2.52.0: Explore on Bing offers from the RSC payload. bonusOfferBase
    // skips them, so they get their own list for the server action report.
    function exploreOffersFromRsc(offers) {
        const list = Array.isArray(offers) ? offers : [];
        const out = [];
        list.forEach(function (o) {
            if (!o || !o.offerId || !o.hash || o.hash.length < 16) return;
            if (!/exploreonbing/i.test(String(o.offerId) + ' ' + String(o.name || '') + ' ' + String(o.title || ''))) return;
            if (o.isCompleted || o.isLocked || o.levelLocked || o.isDisabled) return;
            out.push({ offerId: o.offerId, hash: o.hash, title: String(o.title || o.offerId).slice(0, 120), points: Number(o.points) || 0, activityType: o.activityType || 11 });
        });
        return out;
    }
    // 2.52.0: the Visual Search activation offer ("visualsearch_streak_activation_v2")
    // must be reported once before the camera search counts.
    function visualActivationFromOffers(offers) {
        const list = Array.isArray(offers) ? offers : [];
        let hit = null;
        for (let i = 0; i < list.length; i += 1) {
            const o = list[i];
            if (!o || !o.offerId || !o.hash || o.hash.length < 16) continue;
            const id = String(o.offerId).toLowerCase();
            if (id === 'visualsearch_streak_activation_v2') { hit = o; break; }
            if (id.indexOf('visualsearch') >= 0 && id.indexOf('activation') >= 0) { hit = o; break; }
        }
        if (!hit || hit.isCompleted || hit.isLocked || hit.levelLocked || hit.isDisabled) return null;
        return { offerId: hit.offerId, hash: hit.hash, activityType: hit.activityType || 11, isPromotional: hit.isPromotional === true };
    }
    // 2.52.0: quest (punch card) parents from the page links and payload ids:
    // "/earn/quest/<id>", "id":"quest_<id>" and any pcparent/punchcard id. The
    // title, points and done state come from the text next to the link.
    function questsFromHtml(html) {
        const raw = (typeof flightText === 'function' ? flightText(html) : '') || String(html == null ? '' : html).replace(/\\"/g, '"');
        const text = raw.replace(/\\"/g, '"');
        const out = [];
        const seen = {};
        if (!text) return out;
        const anchors = [];
        // 2.54.0: only real pcparent ids (ENUS_pcparent_...), never JSON keys
        // like pcparentId, pcparentType or pcparentTitle.
        const patterns = [/\/earn\/quest\/([A-Za-z0-9_]+)/g, /"id":"quest_([A-Za-z0-9_]+)"/g, /\b([A-Za-z0-9]{2,10}_pcparent_[A-Za-z0-9_]+)/g];
        patterns.forEach(function (re) {
            let m;
            while ((m = re.exec(text)) && anchors.length < 80) {
                let id = m[1] || m[0];
                if (/^quest_/i.test(id)) id = id.slice(6);
                if (id) anchors.push({ id: id, index: m.index || 0 });
            }
        });
        anchors.sort(function (a, b) { return a.index - b.index; });
        const uniq = [];
        const firstAt = {};
        anchors.forEach(function (a) {
            if (firstAt[a.id] != null) return;
            firstAt[a.id] = a.index;
            uniq.push(a);
        });
        for (let i = 0; i < uniq.length && out.length < 12; i += 1) {
            const a = uniq[i];
            const low = a.id.toLowerCase();
            if (low.indexOf('pcchild') >= 0) continue;
            if (low.indexOf('pcparent') < 0 && low.indexOf('punchcard') < 0) continue;
            if (/(?:id|type|title|name|key|url|href)$/i.test(a.id)) continue;
            if (seen[a.id]) continue;
            seen[a.id] = true;
            const next = i + 1 < uniq.length ? uniq[i + 1].index : text.length;
            const region = text.slice(a.index, Math.min(next, a.index + 3000));
            const tm = region.match(/"alt":"((?:[^"\\]|\\.)*)"/) || region.match(/"title":"((?:[^"\\]|\\.)*)"/);
            let title = tm ? tm[1] : '';
            try { title = JSON.parse('"' + title + '"'); } catch (e) { /* raw */ }
            const pm = region.match(/\["\+","([\d,]+)"\]/);
            const task = region.match(/(\d+)\s*\/\s*(\d+)\s*tasks/i);
            out.push({
                offerId: a.id,
                title: String(title || a.id).slice(0, 120),
                points: pm ? Number(String(pm[1]).replace(/,/g, '')) || 0 : 0,
                progress: 0,
                complete: !!(task && Number(task[2]) > 0 && Number(task[1]) >= Number(task[2])),
                locked: false,
                children: []
            });
        }
        return out;
    }
    // 2.52.0: join two punch card lists by offerId. The first list wins; the
    // second fills a missing title, points or done state.
    function mergePunchCards(list, extra) {
        const out = [];
        const byId = {};
        (Array.isArray(list) ? list : []).forEach(function (c) {
            if (!c || !c.offerId || byId[c.offerId]) return;
            byId[c.offerId] = c;
            out.push(c);
        });
        (Array.isArray(extra) ? extra : []).forEach(function (c) {
            if (!c || !c.offerId) return;
            const old = byId[c.offerId];
            if (!old) { byId[c.offerId] = c; out.push(c); return; }
            if (!old.title || old.title === old.offerId) old.title = c.title || old.title;
            if (!Number(old.points) && Number(c.points)) old.points = c.points;
            if (c.complete) old.complete = true;
        });
        return out;
    }
    function pickBonusOffers(offers, apiOffers, triedIds, today) {
        const tried = {};
        (Array.isArray(triedIds) ? triedIds : []).forEach(function (id) { tried[String(id)] = true; });
        const byId = {};
        (Array.isArray(offers) ? offers : []).forEach(function (o) { if (o && o.offerId) byId[o.offerId] = o; });
        const out = [];
        (Array.isArray(apiOffers) ? apiOffers : []).forEach(function (api) {
            if (out.length >= BONUS_MAX_PER_PASS) return;
            if (!bonusOfferEligible(api)) return;
            if (tried[api.offerId]) return;
            const live = byId[api.offerId];
            if (!live || !live.hash || live.hash.length < 16) return;
            if (live.isCompleted || live.isLocked || live.levelLocked || live.isDisabled) return;
            if (live.date && today && live.date > today) return;
            if (live.isPromotional) return;
            out.push({
                offerId: api.offerId,
                hash: live.hash,
                title: api.title || live.title || api.offerId,
                points: api.points || live.points || 0,
                activityType: live.activityType || 11,
                isPromotional: false
            });
        });
        return out;
    }
    function bonusOfferPayload(item, tzOffset) {
        const opts = { offerid: item.offerId, timezoneOffset: String(tzOffset) };
        if (item.isPromotional) opts.isPromotional = true;
        return [item.hash, Number(item.activityType) || 11, opts];
    }
    function readTriedIds(key, day) {
        try {
            if (typeof GM_getValue !== 'function') return [];
            const v = JSON.parse(String(GM_getValue(key, '') || 'null'));
            const d = day || dailyDayKey();
            if (v && v.day === d && Array.isArray(v.ids)) return v.ids.map(String);
        } catch (e) { /* optional */ }
        return [];
    }
    function writeTriedIds(key, ids, day) {
        try {
            if (typeof GM_setValue === 'function') GM_setValue(key, JSON.stringify({ day: day || dailyDayKey(), ids: (Array.isArray(ids) ? ids : []).slice(-120) }));
        } catch (e) { /* optional */ }
    }
    // 2.74.0: a punch card or quest with no open step is looked at again
    // later (the steps unlock 24 hours after the step before), not skipped
    // for the whole day.
    function readPunchWait(day) {
        try {
            if (typeof GM_getValue !== 'function') return {};
            const v = JSON.parse(String(GM_getValue(PUNCH_WAIT_KEY, '') || 'null'));
            const d = day || dailyDayKey();
            if (v && v.day === d && v.at && typeof v.at === 'object') return v.at;
        } catch (e) { /* optional */ }
        return {};
    }
    function writePunchWait(at, day) {
        try {
            if (typeof GM_setValue === 'function') GM_setValue(PUNCH_WAIT_KEY, JSON.stringify({ day: day || dailyDayKey(), at: at && typeof at === 'object' ? at : {} }));
        } catch (e) { /* optional */ }
    }
    // 2.75.0: the waits that are still in the future, for the goals list. A
    // quest card with no open step shows as waiting with the next look time.
    // 2.76.0: the desktop app quest wait joins the same map, so the weekly
    // quest shows waiting too; the earlier of the two waits wins.
    function punchWaitNow(now) {
        const t = now == null ? Date.now() : now;
        const at = readPunchWait();
        const out = {};
        Object.keys(at).forEach(function (k) { if (Number(at[k]) > t) out[k] = Number(at[k]); });
        try {
            if (typeof readAppQuestWait === 'function' && typeof readAppQuestWaitId === 'function') {
                const aw = readAppQuestWait();
                const aid = readAppQuestWaitId();
                if (aw > t && aid && (!out[aid] || aw < out[aid])) out[aid] = aw;
            }
        } catch (e) { /* optional */ }
        return out;
    }
    // 2.76.0: the steps of a quest page, kept per Bing day so the goals list
    // can show the next step under the quest row. The punch pass and the app
    // quest pass write them; the panel reads them.
    function readQuestSteps(day) {
        try {
            if (typeof GM_getValue !== 'function') return {};
            const v = JSON.parse(String(GM_getValue(QUEST_STEPS_KEY, '') || 'null'));
            const d = day || dailyDayKey();
            if (v && v.day === d && v.byId && typeof v.byId === 'object') return v.byId;
        } catch (e) { /* optional */ }
        return {};
    }
    function writeQuestSteps(byId, day) {
        try {
            if (typeof GM_setValue === 'function') GM_setValue(QUEST_STEPS_KEY, JSON.stringify({ day: day || dailyDayKey(), byId: byId && typeof byId === 'object' ? byId : {} }));
        } catch (e) { /* optional */ }
    }
    function noteQuestSteps(parentId, steps) {
        const id = String(parentId || '');
        if (!id || !Array.isArray(steps) || !steps.length) return;
        const byId = readQuestSteps();
        byId[id] = { at: Date.now(), steps: steps.slice(0, 20) };
        const keys = Object.keys(byId);
        if (keys.length > 16) {
            keys.sort(function (a, b) { return (Number(byId[a] && byId[a].at) || 0) - (Number(byId[b] && byId[b].at) || 0); });
            keys.slice(0, keys.length - 16).forEach(function (k) { delete byId[k]; });
        }
        writeQuestSteps(byId);
    }
    function questStepsNow() {
        const byId = readQuestSteps();
        const out = {};
        Object.keys(byId).forEach(function (k) {
            const v = byId[k];
            if (!v || !Array.isArray(v.steps) || !v.steps.length) return;
            let done = 0; let open = 0; let locked = 0;
            let openTitle = ''; let lockedTitle = '';
            v.steps.forEach(function (s) {
                if (!s) return;
                if (s.status === 'done') done += 1;
                else if (s.status === 'locked') { locked += 1; if (!lockedTitle) lockedTitle = String(s.title || ''); }
                else { open += 1; if (!openTitle) openTitle = String(s.title || ''); }
            });
            out[k] = { done: done, open: open, locked: locked, next: openTitle || lockedTitle };
        });
        return out;
    }
    async function reportBonusOfferAction(win, item, actionId) {
        const rf = (typeof rewardsFetch === 'function') ? rewardsFetch : function (w, u, o) { return w.fetch(u, o); };
        if (!win || !win.fetch || !item || !item.hash || !actionId) return false;
        const origin = (typeof rewardsBase === 'function') ? rewardsBase() : ((win.location && win.location.origin) || 'https://rewards.bing.com');
        const body = JSON.stringify(bonusOfferPayload(item, new Date().getTimezoneOffset()));
        const tries = [
            { url: origin + '/dashboard', tree: '' },
            { url: origin + '/earn', tree: nextRouterStateTree('earn') }
        ];
        for (let i = 0; i < tries.length; i += 1) {
            try {
                const headers = { Accept: 'text/x-component', 'Content-Type': 'text/plain;charset=UTF-8', 'Next-Action': actionId };
                if (tries[i].tree) headers['Next-Router-State-Tree'] = tries[i].tree;
                const r = await rf(win, tries[i].url, { method: 'POST', credentials: 'include', headers: headers, body: body });
                const t = await r.text();
                if (r.ok && /(^|\n)1:true/.test(t)) return true;
                if (actionStaleResponse(r.status, t)) { reportActionStale = true; return false; }
                if (r.ok) reportActionAnswered = true;
            } catch (e) { /* try the next route */ }
        }
        return false;
    }
    async function fetchBonusOffersRsc(win, apiOffers) {
        const rf = (typeof rewardsFetch === 'function') ? rewardsFetch : function (w, u, o) { return w.fetch(u, o); };
        if (!win || !win.fetch) return [];
        const origin = (typeof rewardsBase === 'function') ? rewardsBase() : ((win.location && win.location.origin) || 'https://rewards.bing.com');
        const want = {};
        (Array.isArray(apiOffers) ? apiOffers : []).forEach(function (o) { if (o && o.offerId) want[o.offerId] = true; });
        const urls = [origin + '/dashboard', origin + '/earn'];
        let last = [];
        for (let i = 0; i < urls.length; i += 1) {
            try {
                const r = await rf(win, urls[i], { credentials: 'include', cache: 'no-store' });
                if (!r || !r.ok) continue;
                const offers = parseOffersRsc(await r.text());
                last = offers;
                if (offers.some(function (o) { return o && o.hash && o.hash.length >= 16 && want[o.offerId]; })) return offers;
            } catch (e) { /* try the next page */ }
        }
        return last;
    }
    let bonusBusy = false;
    async function completeBonusOffersRsc(win) {
        const rf = (typeof rewardsFetch === 'function') ? rewardsFetch : function (w, u, o) { return w.fetch(u, o); };
        const w = win || (typeof window !== 'undefined' ? window : null);
        if (!w || !w.document || !(typeof rewardsApiMode === 'function' ? rewardsApiMode() : onDashboardPage(w.document))) return false;
        if (typeof warmupBlocks === 'function' && warmupBlocks('extras')) return false;
        if (bonusBusy) return false;
        // 2.54.0: an empty API list is "no data": use the RSC fallback.
        let apiList = Array.isArray(stats.bonusOffers) && stats.bonusOffers.length ? stats.bonusOffers : null;
        if (!apiList) {
            // 2.51.0: no API list (the 2026-11 /api/getuserinfo answers 401):
            // read the offers from the RSC payload of /dashboard and /earn.
            try {
                const origin = (typeof rewardsBase === 'function') ? rewardsBase() : ((w.location && w.location.origin) || 'https://rewards.bing.com');
                let offers = [];
                for (const u of [origin + '/dashboard', origin + '/earn']) {
                    try {
                        const r = await rf(w, u, { credentials: 'include', cache: 'no-store' });
                        if (!r || !r.ok) continue;
                        offers = offers.concat(parseOffersRsc(await r.text()));
                    } catch (e) { /* next page */ }
                }
                apiList = bonusOffersFromRsc(offers);
            } catch (e) { apiList = []; }
        }
        if (!apiList || !apiList.length) return false;
        const eligible = apiList.filter(bonusOfferEligible);
        if (!eligible.length) return false;
        const tried = readTriedIds(BONUS_TRIED_KEY);
        const open = eligible.filter(function (o) { return tried.indexOf(o.offerId) < 0; });
        if (!open.length) return false;
        bonusBusy = true;
        try {
            const offers = await fetchBonusOffersRsc(w, open);
            const picked = pickBonusOffers(offers, open, tried, todayKey());
            if (!picked.length) return false;
            let actionId = await discoverReportAction(w);
            if (!actionId) { try { journalNote('more', false, 0, 'reportActivity', 'no-action-id'); } catch (e) { /* optional */ } try { noteRetry('More activity: page changed, retry in 45s'); } catch (e) { /* optional */ } return false; }
            const nowTried = tried.slice();
            let done = 0;
            for (let i = 0; i < picked.length; i += 1) {
                const item = picked[i];
                reportActionStale = false;
                reportActionAnswered = false;
                let ok = await reportBonusOfferAction(w, item, actionId);
                if (!ok && reportActionStale) {
                    const fresh = await discoverReportAction(w, true);
                    if (fresh && fresh !== actionId) {
                        actionId = fresh;
                        reportActionStale = false;
                        ok = await reportBonusOfferAction(w, item, actionId);
                    }
                }
                if (!ok) { try { journalNote('more', false, 0, 'reportActivity', (reportActionStale ? 'stale-action' : (reportActionAnswered ? 'server-false' : 'network'))); } catch (e) { /* optional */ } }
                if (!ok && reportActionStale) { try { noteRetry('More activity: page changed, retry in 45s'); } catch (e) { /* optional */ } break; }
                // 2.60.0: the server answered false (a visit task, not a server
                // action): mark it tried for the day, do not ask every 45 s.
                if (!ok && reportActionAnswered) {
                    if (nowTried.indexOf(item.offerId) < 0) nowTried.push(item.offerId);
                    writeTriedIds(BONUS_TRIED_KEY, nowTried);
                }
                if (!ok && !reportActionAnswered) { try { noteRetry('More activity: ' + item.title + ' failed, retry in 45s'); } catch (e) { /* optional */ } }
                // 2.54.0: only a credited card is marked tried. A network or
                // server error keeps the card for the next pass.
                if (ok) {
                    if (nowTried.indexOf(item.offerId) < 0) nowTried.push(item.offerId);
                    writeTriedIds(BONUS_TRIED_KEY, nowTried);
                    done += 1;
                    try { flashStatus('More activity done: ' + item.title); } catch (e) { /* optional */ }
                    try { noteAct('More activity: ' + item.title, item.points); } catch (e) { /* optional */ }
                    try { journalNote('more', true, item.points, 'reportActivity', ''); } catch (e) { /* optional */ }
                }
                if (i < picked.length - 1) await new Promise(function (res) { setTimeout(res, (typeof agentGap === 'function' ? agentGap() : 1200)); });
            }
            try {
                const after = await fetchBonusOffersRsc(w, eligible);
                const doneIds = {};
                after.forEach(function (o) { if (o && o.isCompleted) doneIds[o.offerId] = true; });
                if (Object.keys(doneIds).length) {
                    stats.bonusOffers = apiList.map(function (o) { return doneIds[o.offerId] ? Object.assign({}, o, { complete: true, progress: o.points }) : o; });
                    let bdone = 0;
                    stats.bonusOffers.forEach(function (o) { if (bonusOfferBase(o) && Number(o.points) > 0 && o.complete) bdone += 1; });
                    stats.bonusDone = bdone;
                    stats.bonusOpen = Math.max(0, (Number(stats.bonusMax) || 0) - bdone);
                }
            } catch (e) { /* the next API refresh fixes the count */ }
            save();
            render();
            return done > 0;
        } finally {
            bonusBusy = false;
        }
    }
    function punchCardsFromApi(dashboard) {
        const d = dashboard || {};
        const cards = Array.isArray(d.punchCards) ? d.punchCards : [];
        const out = [];
        const seen = {};
        cards.forEach(function (c) {
            if (!c || typeof c !== 'object') return;
            const p = c.parentPromotion && typeof c.parentPromotion === 'object' ? c.parentPromotion : null;
            if (!p) return;
            const attrs = p.attributes && typeof p.attributes === 'object' ? p.attributes : {};
            const offerId = String(p.offerId || attrs.offerid || '').trim();
            if (!offerId || seen[offerId]) return;
            seen[offerId] = true;
            const kids = (Array.isArray(c.childPromotions) ? c.childPromotions : []).map(function (k) {
                if (!k || typeof k !== 'object') return null;
                const ka = k.attributes && typeof k.attributes === 'object' ? k.attributes : {};
                const kid = String(k.offerId || ka.offerid || '').trim();
                if (!kid) return null;
                return {
                    offerId: kid,
                    title: String(k.title || k.name || kid).slice(0, 120),
                    promotionType: String(k.promotionType || ka.type || '').toLowerCase(),
                    destination: String(k.destinationUrl || k.destination || ''),
                    attributes: ka,
                    points: Number(k.pointProgressMax != null ? k.pointProgressMax : 0) || 0,
                    complete: k.complete === true || k.isCompleted === true,
                    locked: String(k.exclusiveLockedFeatureStatus || '').toLowerCase() === 'locked' || k.isLocked === true
                };
            }).filter(Boolean);
            const max = Number(p.pointProgressMax != null ? p.pointProgressMax : 0) || 0;
            const prog = Number(p.pointProgress != null ? p.pointProgress : 0) || 0;
            out.push({
                offerId: offerId,
                title: String(p.title || p.name || attrs.title || offerId).slice(0, 120),
                points: max,
                progress: prog,
                complete: p.complete === true || p.isCompleted === true || (max > 0 && prog >= max),
                locked: String(p.exclusiveLockedFeatureStatus || '').toLowerCase() === 'locked' || p.isLocked === true,
                children: kids
            });
        });
        return out;
    }
    function punchChildBlocked(child, apiChild) {
        const id = String((child && child.offerId) || '');
        const type = String((apiChild && apiChild.promotionType) || (child && child.promotionType) || '').toLowerCase();
        const attrType = String((apiChild && apiChild.attributes && apiChild.attributes.type) || '').toLowerCase();
        if (type === 'search' || attrType === 'search') return true;
        if (/search/i.test(id) && /(day|streak|\dx)/i.test(id)) return true;
        // 2.52.0: a search step worth more than 1 point is a search quota
        // ("do 30 searches"), not a one-click step.
        if (/search/i.test(id) && Number((child && child.points) || 0) > 1) return true;
        const dest = String((apiChild && apiChild.destination) || (child && child.destination) || '').toLowerCase();
        if (/\/redeem\//.test(dest)) return true;
        if (/(redeem|claim)/i.test(id)) return true;
        if (/reward/i.test(id.replace(/urlreward/ig, ''))) return true;
        if (/Install_RewardsApp/i.test(id)) return true;
        return false;
    }
    // 2.75.0: a quest step title is the ariaLabel "Search on Bing, Love it
    // live? Get tickets in time...": keep the part after the first comma.
    function stepTitle(t) {
        const s = String(t || '').replace(/\s+/g, ' ').trim();
        const i = s.indexOf(',');
        return (i >= 0 ? s.slice(i + 1) : s).trim().slice(0, 80);
    }
    // 2.76.0: the steps of a quest page as a short list for the goals list:
    // done, open or locked, with the clean step name.
    function questStepsFromOffers(offers) {
        const list = Array.isArray(offers) ? offers : [];
        const out = [];
        const seen = {};
        list.forEach(function (o) {
            if (!o || !o.offerId || !/pcchild/i.test(String(o.offerId))) return;
            if (seen[o.offerId]) return;
            seen[o.offerId] = true;
            const title = stepTitle(o.title) || String(o.offerId);
            const status = o.isCompleted ? 'done' : (o.isLocked ? 'locked' : 'open');
            out.push({ id: String(o.offerId), title: title.slice(0, 80), status: status });
        });
        return out;
    }
    function pickPunchChildren(offers, card, triedIds) {
        const tried = {};
        (Array.isArray(triedIds) ? triedIds : []).forEach(function (id) { tried[String(id)] = true; });
        const apiKids = {};
        ((card && Array.isArray(card.children)) ? card.children : []).forEach(function (k) { if (k && k.offerId) apiKids[k.offerId] = k; });
        const out = [];
        (Array.isArray(offers) ? offers : []).forEach(function (o) {
            if (out.length >= PUNCH_MAX_CHILDREN) return;
            if (!o || !o.offerId || !/pcchild/i.test(o.offerId)) return;
            if (!o.hash || o.hash.length < 16) return;
            if (o.isCompleted || o.isLocked || o.isDisabled) return;
            if (tried[o.offerId]) return;
            const api = apiKids[o.offerId] || null;
            if (api && (api.complete || api.locked)) return;
            if (punchChildBlocked(o, api)) return;
            out.push({ offerId: o.offerId, hash: o.hash, title: (api && api.title) || stepTitle(o.title) || o.offerId, points: (api && api.points) || o.points || 0, activityType: 11 });
        });
        return out;
    }
    function questRouterStateTree(questId) {
        const tree = ['', { children: ['(nav)', { children: ['earn', { children: ['quest', { children: [['questId', String(questId), 'd', null], { children: ['__PAGE__', {}, null, null, 0] }, null, null, 0] }, null, null, 0] }, null, null, 0] }, null, null, 0] }, null, null, 16];
        return encodeURIComponent(JSON.stringify(tree));
    }
    async function reportPunchChildAction(win, parentId, child, actionId) {
        const rf = (typeof rewardsFetch === 'function') ? rewardsFetch : function (w, u, o) { return w.fetch(u, o); };
        if (!win || !win.fetch || !parentId || !child || !child.hash || !actionId) return false;
        const origin = (typeof rewardsBase === 'function') ? rewardsBase() : ((win.location && win.location.origin) || 'https://rewards.bing.com');
        const url = origin + '/earn/quest/' + encodeURIComponent(parentId);
        try {
            const r = await rf(win, url, {
                method: 'POST', credentials: 'include',
                headers: { Accept: 'text/x-component', 'Content-Type': 'text/plain;charset=UTF-8', 'Next-Action': actionId, 'Next-Router-State-Tree': questRouterStateTree(parentId) },
                body: JSON.stringify([child.hash, 11, { offerid: child.offerId, timezoneOffset: String(new Date().getTimezoneOffset()) }])
            });
            const t = await r.text();
            if (r.ok && /(^|\n)1:true/.test(t)) return true;
            if (actionStaleResponse(r.status, t)) reportActionStale = true;
            else if (r.ok) reportActionAnswered = true;
            return false;
        } catch (e) { return false; }
    }
    async function fetchQuestOffers(win, parentId) {
        const rf = (typeof rewardsFetch === 'function') ? rewardsFetch : function (w, u, o) { return w.fetch(u, o); };
        if (!win || !win.fetch || !parentId) return [];
        const origin = (typeof rewardsBase === 'function') ? rewardsBase() : ((win.location && win.location.origin) || 'https://rewards.bing.com');
        try {
            const r = await rf(win, origin + '/earn/quest/' + encodeURIComponent(parentId), { credentials: 'include', cache: 'no-store' });
            if (!r || !r.ok) return [];
            return parseOffersRsc(await r.text());
        } catch (e) { return []; }
    }
    let punchBusy = false;
    async function completePunchCardsRsc(win) {
        if (typeof state !== 'undefined' && state.quickOnly) return false;
        const rf = (typeof rewardsFetch === 'function') ? rewardsFetch : function (w, u, o) { return w.fetch(u, o); };
        const w = win || (typeof window !== 'undefined' ? window : null);
        if (!w || !w.document || !(typeof rewardsApiMode === 'function' ? rewardsApiMode() : onDashboardPage(w.document))) return false;
        if (typeof warmupBlocks === 'function' && warmupBlocks('punch')) return false;
        if (punchBusy) return false;
        // 2.54.0: an empty API list is "no data": use the RSC fallback.
        let cardList = Array.isArray(stats.punchCards) && stats.punchCards.length ? stats.punchCards : null;
        if (!cardList) {
            // 2.51.0: no API list (the 2026-11 /api/getuserinfo answers 401):
            // read the punch card offers from the RSC payload.
            try {
                const origin = (typeof rewardsBase === 'function') ? rewardsBase() : ((w.location && w.location.origin) || 'https://rewards.bing.com');
                let offers = [];
                let quests = [];
                for (const u of [origin + '/dashboard', origin + '/earn']) {
                    try {
                        const r = await rf(w, u, { credentials: 'include', cache: 'no-store' });
                        if (!r || !r.ok) continue;
                        const html = await r.text();
                        offers = offers.concat(parseOffersRsc(html));
                        quests = quests.concat(questsFromHtml(html));
                    } catch (e) { /* next page */ }
                }
                cardList = mergePunchCards(punchCardsFromOffers(offers), quests);
            } catch (e) { cardList = []; }
        }
        if (!cardList || !cardList.length) return false;
        // 2.67.0: zero-point quests (free trials, movies, bonus entries) are
        // punch cards too. Point cards go first, then the quests.
        const isQuest = function (c) { return /(pcparent|punchcard|punch_card|punch-card)/i.test(String((c && c.offerId) || '')); };
        const cards = cardList.filter(function (c) { return c && !c.complete && !c.locked && (Number(c.points) > 0 || isQuest(c)); });
        cards.sort(function (a, b) { return (Number(b.points) > 0 ? 1 : 0) - (Number(a.points) > 0 ? 1 : 0); });
        if (!cards.length) return false;
        punchBusy = true;
        try {
            let actionId = await discoverReportAction(w);
            if (!actionId) { try { journalNote('punch', false, 0, 'reportActivity', 'no-action-id'); } catch (e) { /* optional */ } try { noteRetry('Punch card: page changed, retry in 45s'); } catch (e) { /* optional */ } return false; }
            const tried = readTriedIds(PUNCH_TRIED_KEY);
            const nowTried = tried.slice();
            const waitAt = readPunchWait();
            let waitDirty = false;
            let done = 0;
            let staleStop = false;
            let looked = 0;
            for (let i = 0; i < cards.length && looked < PUNCH_MAX_PARENTS; i += 1) {
                if (staleStop) break;
                const card = cards[i];
                const parentKey = 'parent:' + card.offerId;
                if (nowTried.indexOf(parentKey) >= 0) continue;
                if (Number(waitAt[card.offerId]) > Date.now()) continue;
                if (card.children.length && card.children.every(function (k) { return nowTried.indexOf(k.offerId) >= 0; })) continue;
                // 2.74.0: the cap counts the cards that need a look, not the
                // list index. A tried or waiting card no longer uses a slot,
                // so the quests after the first four are reached too.
                looked += 1;
                const offers = await fetchQuestOffers(w, card.offerId);
                if (!offers.length) continue;
                try { if (typeof noteQuestSteps === 'function' && typeof questStepsFromOffers === 'function') noteQuestSteps(card.offerId, questStepsFromOffers(offers)); } catch (e) { /* optional */ }
                const picked = pickPunchChildren(offers, card, nowTried);
                // 2.74.0: nothing open on this card now (the steps unlock 24
                // hours after the step before): look again in 30 minutes, do
                // not skip it for the rest of the day.
                if (!picked.length) {
                    waitAt[card.offerId] = Date.now() + PUNCH_WAIT_MS;
                    waitDirty = true;
                    continue;
                }
                if (waitAt[card.offerId]) { delete waitAt[card.offerId]; waitDirty = true; }
                // 2.67.0: a zero-point quest step can answer true and still
                // need real work (search on 5 days). Check the quest page
                // again: a step counts only when it is gone or completed.
                const quest = !(Number(card.points) > 0);
                const posted = [];
                let doneThisCard = 0;
                for (let k = 0; k < picked.length; k += 1) {
                    const child = picked[k];
                    reportActionStale = false;
                    reportActionAnswered = false;
                    let ok = await reportPunchChildAction(w, card.offerId, child, actionId);
                    if (!ok && reportActionStale) {
                        const fresh = await discoverReportAction(w, true);
                        if (fresh && fresh !== actionId) {
                            actionId = fresh;
                            reportActionStale = false;
                            ok = await reportPunchChildAction(w, card.offerId, child, actionId);
                        }
                    }
                    if (!ok) { try { journalNote((quest ? 'quest' : 'punch'), false, 0, 'reportActivity', (reportActionStale ? 'stale-action' : (reportActionAnswered ? 'server-false' : 'network'))); } catch (e) { /* optional */ } }
                    if (!ok && reportActionStale) { staleStop = true; break; }
                    // 2.60.0: the server answered false (a visit task, not a
                    // server action): mark it tried for the day, do not ask
                    // again every 45 s.
                    if (!ok && reportActionAnswered) {
                        if (nowTried.indexOf(child.offerId) < 0) nowTried.push(child.offerId);
                        writeTriedIds(PUNCH_TRIED_KEY, nowTried);
                    }
                    if (!ok && !reportActionAnswered) { try { noteRetry('Punch card: ' + (child.title || card.title || 'step') + ' failed, retry in 45s'); } catch (e) { /* optional */ } }
                    // 2.54.0: only a credited step is marked tried.
                    if (ok) {
                        if (nowTried.indexOf(child.offerId) < 0) nowTried.push(child.offerId);
                        writeTriedIds(PUNCH_TRIED_KEY, nowTried);
                        if (quest) {
                            posted.push(child);
                        } else {
                            done += 1;
                            doneThisCard += 1;
                            const stepName = child.title && child.title !== child.offerId ? child.title : card.title;
                            try { flashStatus('Punch card step done: ' + stepName); } catch (e) { /* optional */ }
                            try { noteAct('Punch card: ' + stepName, child.points); } catch (e) { /* optional */ }
                            try { journalNote('punch', true, child.points, 'reportActivity', ''); } catch (e) { /* optional */ }
                        }
                    }
                    if (k < picked.length - 1) await new Promise(function (res) { setTimeout(res, (typeof agentGap === 'function' ? agentGap() : 1200)); });
                }
                if (staleStop) break;
                if (posted.length) {
                    const after = await fetchQuestOffers(w, card.offerId);
                    try { if (after.length && typeof noteQuestSteps === 'function' && typeof questStepsFromOffers === 'function') noteQuestSteps(card.offerId, questStepsFromOffers(after)); } catch (e) { /* optional */ }
                    const open = {};
                    after.forEach(function (o) { if (o && o.offerId && !o.isCompleted) open[o.offerId] = true; });
                    posted.forEach(function (child) {
                        if (nowTried.indexOf(child.offerId) < 0) nowTried.push(child.offerId);
                        if (after.length && !open[child.offerId]) {
                            done += 1;
                            doneThisCard += 1;
                            const name = child.title && child.title !== child.offerId ? child.title : card.title;
                            try { flashStatus('Quest step done: ' + name); } catch (e) { /* optional */ }
                            try { noteAct('Quest: ' + name, child.points); } catch (e) { /* optional */ }
                            try { journalNote('quest', true, child.points, 'reportActivity', ''); } catch (e) { /* optional */ }
                        }
                    });
                    writeTriedIds(PUNCH_TRIED_KEY, nowTried);
                    if (nowTried.indexOf(parentKey) < 0) nowTried.push(parentKey);
                    writeTriedIds(PUNCH_TRIED_KEY, nowTried);
                }
                // 2.54.0: mark the parent only when a step credited or every
                // child is already done. A failed pass retries next time.
                const allKidsDone = card.children.length > 0 && card.children.every(function (k) { return nowTried.indexOf(k.offerId) >= 0; });
                if (doneThisCard > 0 || allKidsDone) {
                    if (nowTried.indexOf(parentKey) < 0) nowTried.push(parentKey);
                    writeTriedIds(PUNCH_TRIED_KEY, nowTried);
                }
            }
            if (waitDirty) writePunchWait(waitAt);
            if (done > 0) { save(); render(); }
            return done > 0;
        } finally {
            punchBusy = false;
        }
    }
    let extrasTriedAt = 0;
    let extrasBusy = false;
    // ---- 2.72.0: the desktop app weekly quest ------------------------------
    // The "Rewards App weekly Exclusive Quest" is a desktop app quest: with
    // the normal browser UA every step shows locked and the quest is skipped.
    // The desktop app UA (MSRewards/Desktop) shows the real step of the day
    // (one step opens each day, 10 points each). A search step pays through
    // the app search report (bing.com/rewardsapp) and the quest server
    // action with the desktop app headers. Live: "The magic of samba" +10
    // (balance 11,441 -> 11,451).
    const APP_QUEST_UA = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) MSRewards/Desktop/1.4.56';
    const APP_QUEST_TRIED_KEY = 'ra_appquest_tried_v1';
    const APP_QUEST_WAIT_KEY = 'ra_appquest_wait_v1'; // 2.75.0: { day, at } next look when no step is open
    const APP_QUEST_WAIT_MS = 15 * 60000;         // look again in 15 min when no step is open
    let appQuestBusy = false;
    let appQuestNextAt = 0;
    // 2.75.0: the 15 minute wait is saved per Bing day too, so a page reload
    // does not read the app quest page again right away.
    function readAppQuestWait(day) {
        try {
            if (typeof GM_getValue !== 'function') return 0;
            const v = JSON.parse(String(GM_getValue(APP_QUEST_WAIT_KEY, '') || 'null'));
            const d = day || dailyDayKey();
            if (v && v.day === d && Number(v.at) > 0) return Number(v.at);
        } catch (e) { /* optional */ }
        return 0;
    }
    function writeAppQuestWait(at, day) {
        try {
            if (typeof GM_setValue !== 'function') return;
            const d = day || dailyDayKey();
            let keep = '';
            try {
                const cur = JSON.parse(String(GM_getValue(APP_QUEST_WAIT_KEY, '') || 'null'));
                if (cur && cur.day === d && cur.id) keep = String(cur.id);
            } catch (e) { /* optional */ }
            const rec = { day: d, at: Number(at) || 0 };
            if (keep) rec.id = keep;
            GM_setValue(APP_QUEST_WAIT_KEY, JSON.stringify(rec));
        } catch (e) { /* optional */ }
    }
    // 2.76.0: the quest id of the app quest wait, so the goals list can show
    // the weekly quest as waiting with the next look time.
    function readAppQuestWaitId(day) {
        try {
            if (typeof GM_getValue !== 'function') return '';
            const v = JSON.parse(String(GM_getValue(APP_QUEST_WAIT_KEY, '') || 'null'));
            const d = day || dailyDayKey();
            if (v && v.day === d && v.id) return String(v.id);
        } catch (e) { /* optional */ }
        return '';
    }
    function writeAppQuestWaitId(id, day) {
        try {
            if (typeof GM_setValue !== 'function') return;
            const d = day || dailyDayKey();
            let cur = null;
            try { cur = JSON.parse(String(GM_getValue(APP_QUEST_WAIT_KEY, '') || 'null')); } catch (e) { cur = null; }
            const rec = cur && cur.day === d ? cur : { day: d, at: 0 };
            if (id) rec.id = String(id);
            GM_setValue(APP_QUEST_WAIT_KEY, JSON.stringify(rec));
        } catch (e) { /* optional */ }
    }
    function appQuestHeaders(extra) {
        const out = { 'user-agent': APP_QUEST_UA, 'X-MSRewards-App': '1', 'X-Rewards-Source': 'msrewards-desktop' };
        if (extra) { for (const k in extra) { if (Object.prototype.hasOwnProperty.call(extra, k)) out[k] = extra[k]; } }
        return out;
    }
    function gmRequestText(url, opts) {
        const o = opts || {};
        return new Promise(function (resolve) {
            if (typeof suspendedNow === 'function' && suspendedNow()) { resolve(null); return; }
            if (typeof GM_xmlhttpRequest !== 'function') { resolve(null); return; }
            let done = false;
            const fin = function (v) { if (done) return; done = true; resolve(v); };
            try {
                GM_xmlhttpRequest({
                    method: o.method || 'GET', url: url, timeout: o.timeout || 20000,
                    headers: o.headers || {}, data: o.body,
                    onload: function (res) { fin(res && res.status >= 200 && res.status < 300 ? String(res.responseText || '') : ''); },
                    onerror: function () { fin(null); },
                    ontimeout: function () { fin(null); }
                });
            } catch (e) { fin(null); }
        });
    }
    function appQuestParentIds(html) {
        const out = [];
        const re = /\/earn\/quest\/([A-Za-z0-9_%.-]*RewardsApp_weekly[A-Za-z0-9_%.-]*)/gi;
        let m;
        while ((m = re.exec(String(html || ''))) !== null) {
            let id = m[1];
            try { id = decodeURIComponent(id); } catch (e) { /* keep as is */ }
            if (id && out.indexOf(id) < 0) out.push(id);
        }
        return out;
    }
    function appQuestDeployId(html) {
        const t = String(html || '');
        const dpl = t.match(/[?&](?:amp;)?dpl=([A-Za-z0-9._-]+)/);
        if (dpl) return dpl[1];
        const build = t.match(/"buildId"\s*:\s*"([^"]{4,80})"/);
        if (build) return build[1];
        const mf = t.match(/\/_next\/static\/([^\/"']+)\/_buildManifest\.js/);
        return mf ? mf[1] : '';
    }
    function appQuestEarnTree() {
        const tree = ['', { children: ['(nav)', { children: ['earn', { children: ['PAGE', {}, null, null, 4096] }, null, null, 4096] }, null, null, 4096] }, null, null, 4112];
        return encodeURIComponent(JSON.stringify(tree));
    }
    // Read the step objects of a quest page fetched with the desktop app UA.
    // Each step is a flat object: ariaLabel ("10 points, The magic of samba"),
    // hash, href (the search link), isCompleted, isLocked, linkText, offerId.
    function appQuestKids(html) {
        const text = String(html || '').replace(/\\u([0-9a-f]{4})/gi, function (_, h) { return String.fromCharCode(parseInt(h, 16)); }).replace(/\\"/g, '"');
        const out = [];
        const seen = {};
        const re = /\{[^{}]*?"offerId"\s*:\s*"([A-Za-z0-9_]*_pcchild[^"]+)"[^{}]*?\}/g;
        let m;
        while ((m = re.exec(text)) !== null) {
            if (out.length >= 20) break;
            let o = null;
            try { o = JSON.parse(m[0].replace(/:\$undefined/g, ':null')); } catch (e) { o = null; }
            if (!o || !o.offerId || seen[o.offerId]) continue;
            seen[o.offerId] = true;
            const aria = String(o.ariaLabel || '').replace(/\s+/g, ' ').trim();
            const parts = aria.split(',');
            const title = (parts.length > 1 ? parts.slice(1).join(',') : aria).trim() || String(o.linkText || '').trim() || String(o.offerId);
            const pm = (String(o.linkText || '') + ' ' + aria).match(/(\d{1,4})\s*points?/i);
            out.push({
                offerId: String(o.offerId),
                hash: String(o.hash || ''),
                href: String(o.href || ''),
                title: title.slice(0, 80),
                points: pm ? parseInt(pm[1], 10) : 0,
                complete: o.isCompleted === true,
                locked: o.isLocked === true
            });
        }
        return out;
    }
    // 2.76.0: the app quest steps as a short list for the goals list.
    function questStepsFromKids(kids) {
        const list = Array.isArray(kids) ? kids : [];
        return list.map(function (k) {
            return { id: String(k.offerId), title: String(k.title || k.offerId).slice(0, 80), status: k.complete ? 'done' : (k.locked ? 'locked' : 'open') };
        });
    }
    async function completeAppQuest(win) {
        if (typeof state !== 'undefined' && state.quickOnly) return false;
        const w = win || (typeof window !== 'undefined' ? window : null);
        if (!w || !w.document || !(typeof rewardsApiMode === 'function' ? rewardsApiMode() : onDashboardPage(w.document))) return false;
        if (typeof warmupBlocks === 'function' && warmupBlocks('quest')) return false;
        if (appQuestBusy) return false;
        if (typeof GM_xmlhttpRequest !== 'function') return false;
        const now = Date.now();
        if (appQuestNextAt && now < appQuestNextAt) return false;
        // 2.75.0: the wait is saved too, so a page reload keeps it.
        const waitAt = readAppQuestWait();
        if (waitAt > now) { appQuestNextAt = waitAt; return false; }
        const tried = readTriedIds(APP_QUEST_TRIED_KEY);
        if (tried.some(function (x) { return /^parent:/.test(x); })) return false;
        appQuestBusy = true;
        try {
            const origin = (typeof rewardsBase === 'function') ? rewardsBase() : 'https://rewards.bing.com';
            const earnHtml = await gmRequestText(origin + '/earn', { headers: appQuestHeaders({ referer: origin + '/earn', Accept: 'text/html' }) });
            if (!earnHtml) return false;
            const parents = appQuestParentIds(earnHtml);
            if (!parents.length) { try { journalNote('quest', false, 0, 'reportActivity', 'no-kids'); } catch (e) { /* optional */ } appQuestNextAt = now + APP_QUEST_WAIT_MS; writeAppQuestWait(appQuestNextAt); return false; }
            const actionId = await discoverReportAction(w);
            if (!actionId) { try { journalNote('quest', false, 0, 'reportActivity', 'no-action-id'); } catch (e) { /* optional */ } try { if (typeof writeAppQuestWaitId === 'function') writeAppQuestWaitId(parents[0]); } catch (e) { /* optional */ } appQuestNextAt = now + APP_QUEST_WAIT_MS; writeAppQuestWait(appQuestNextAt); return false; }
            const deployId = appQuestDeployId(earnHtml);
            const nowTried = tried.slice();
            let done = 0;
            let open = false;
            for (let i = 0; i < parents.length && i < 2; i += 1) {
                const parentId = parents[i];
                if (nowTried.indexOf('parent:' + parentId) >= 0) continue;
                const pageUrl = origin + '/earn/quest/' + encodeURIComponent(parentId);
                const questHtml = await gmRequestText(pageUrl, { headers: appQuestHeaders({ referer: origin + '/earn', Accept: 'text/html' }) });
                if (!questHtml) continue;
                const kids = appQuestKids(questHtml);
                try { if (kids.length && typeof noteQuestSteps === 'function' && typeof questStepsFromKids === 'function') noteQuestSteps(parentId, questStepsFromKids(kids)); } catch (e) { /* optional */ }
                if (!kids.length) {
                    nowTried.push('parent:' + parentId);
                    writeTriedIds(APP_QUEST_TRIED_KEY, nowTried);
                    continue;
                }
                const kid = kids.find(function (k) { return k.hash && !k.complete && !k.locked && nowTried.indexOf(k.offerId) < 0; });
                if (!kid) continue;
                open = true;
                if (/bing\.com\/search/i.test(kid.href)) {
                    await gmRequestText('https://www.bing.com/rewardsapp/ncheader', { headers: { 'x-rewards-source': 'msrewards-desktop', referer: 'https://www.bing.com/' } });
                    await gmRequestText('https://www.bing.com/rewardsapp/reportActivity', { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded', 'x-rewards-source': 'msrewards-desktop', referer: 'https://www.bing.com/' }, body: 'url=' + encodeURIComponent(kid.href) + '&V=web' });
                    await new Promise(function (res) { setTimeout(res, 2500); });
                } else if (kid.href) {
                    const link = /^https?:/i.test(kid.href) ? kid.href : origin + (kid.href.charAt(0) === '/' ? kid.href : '/' + kid.href);
                    await gmRequestText(link, { headers: appQuestHeaders({ referer: origin + '/earn' }) });
                    await new Promise(function (res) { setTimeout(res, 2000); });
                }
                const saHeaders = appQuestHeaders({
                    accept: 'text/x-component', 'content-type': 'text/plain;charset=UTF-8',
                    'next-action': actionId, 'next-router-state-tree': appQuestEarnTree(),
                    referer: pageUrl, origin: origin
                });
                if (deployId) saHeaders['x-deployment-id'] = deployId;
                const body = JSON.stringify([kid.hash, 11, { offerid: kid.offerId, isPromotional: '$undefined', timezoneOffset: String(new Date().getTimezoneOffset()) }]);
                const saText = await gmRequestText(origin + '/earn', { method: 'POST', headers: saHeaders, body: body });
                const accepted = !!(saText && /(^|\n)1:true/.test(saText));
                if (!accepted) { try { journalNote('quest', false, 0, 'reportActivity', 'server-false'); } catch (e) { /* optional */ } try { if (typeof writeAppQuestWaitId === 'function') writeAppQuestWaitId(parentId); } catch (e) { /* optional */ } appQuestNextAt = now + 5 * 60000; writeAppQuestWait(appQuestNextAt); continue; }
                await new Promise(function (res) { setTimeout(res, 2500); });
                const afterHtml = await gmRequestText(pageUrl, { headers: appQuestHeaders({ referer: origin + '/earn', Accept: 'text/html' }) });
                const after = afterHtml ? appQuestKids(afterHtml) : [];
                try { if (after.length && typeof noteQuestSteps === 'function' && typeof questStepsFromKids === 'function') noteQuestSteps(parentId, questStepsFromKids(after)); } catch (e) { /* optional */ }
                const still = after.some(function (k) { return k.offerId === kid.offerId; });
                const complete = !!afterHtml && (!still || after.some(function (k) { return k.offerId === kid.offerId && k.complete; }));
                nowTried.push(kid.offerId);
                nowTried.push('parent:' + parentId);
                writeTriedIds(APP_QUEST_TRIED_KEY, nowTried);
                if (complete) {
                    done += 1;
                    try { flashStatus('App quest step done: ' + kid.title + (kid.points > 0 ? ' (+' + kid.points + ' pts)' : '')); } catch (e) { /* optional */ }
                    try { noteAct('App quest: ' + kid.title, kid.points); } catch (e) { /* optional */ }
                    try { journalNote('quest', true, kid.points, 'reportActivity', ''); } catch (e) { /* optional */ }
                }
            }
            if (!open && !nowTried.some(function (x) { return /^parent:/.test(x); })) { try { if (typeof writeAppQuestWaitId === 'function') writeAppQuestWaitId(parents[0]); } catch (e) { /* optional */ } appQuestNextAt = now + APP_QUEST_WAIT_MS; writeAppQuestWait(appQuestNextAt); }
            if (done > 0) { appQuestNextAt = 0; writeAppQuestWait(0); save(); render(); }
            return done > 0;
        } finally {
            appQuestBusy = false;
        }
    }
    // 2.69.0: the dashboard seasonal discovery (the winter wreath and other
    // seasonal cards) is a one-time click worth a few points.
    const DISCOVERY_TRIED_KEY = 'ra_discovery_tried_v1';
    let discoveryTriedAt = 0;
    let discoveryBusy = false;
