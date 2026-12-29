    // ---- 2.56.0: the Bing flyout endpoint -----------------------------------
    // www.bing.com/rewards/panelflyout/getuserinfo is the same-origin endpoint
    // that feeds the Rewards flyout in the Bing header. It returns the live
    // balance, the search progress, the Daily set, today's points, claimable
    // points, the tier, the stamp puzzle, streak protection, the streak bonus,
    // the daily check-in partners and the redemption catalog in one request.
    // Every promotion attribute is a string ("60", "True").
    const FLYOUT_API = '/rewards/panelflyout/getuserinfo?channel=BingFlyout&partnerId=BingRewards';
    let flyoutBusy = false;
    let flyoutTriedAt = 0;
    function flyoutHostOk() {
        try {
            const h = String(location.hostname || '');
            // 2.58.0: the flyout endpoint answers on rewards.bing.com too
            // (same origin), and the old API is 401: it is the live source.
            return /(^|\.)bing\.com$/i.test(h);
        } catch (e) { return false; }
    }
    // 2.62.0: the flyout Daily set dates follow the Bing day (Pacific), not
    // the local date. In a timezone ahead of Pacific the local date is one
    // day early between midnight and the rollover (2 AM Central).
    function flyoutTodaySlash(now) {
        const t = now == null ? Date.now() : now;
        try {
            const key = dailyDayKey(t);
            const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(key || ''));
            if (m) return m[2] + '/' + m[3] + '/' + m[1];
        } catch (e) { /* fall back to the local date */ }
        const d = new Date(t);
        const pad = function (n) { return String(n).padStart(2, '0'); };
        return pad(d.getMonth() + 1) + '/' + pad(d.getDate()) + '/' + d.getFullYear();
    }
    function flyoutNum(v) {
        const n = parseFloat(v);
        return Number.isFinite(n) ? n : 0;
    }
    function flyoutTrue(v) {
        return String(v).toLowerCase() === 'true';
    }
    function flyoutPromotions(data) {
        const info = data && data.userInfo && typeof data.userInfo === 'object' ? data.userInfo : {};
        return Array.isArray(info.promotions) ? info.promotions : [];
    }
    function flyoutSearchProgress(promos) {
        const list = Array.isArray(promos) ? promos : [];
        const found = list.filter(function (p) { return p && p.attributes && p.attributes.type === 'search'; });
        if (!found.length) return null;
        const a = found[0].attributes || {};
        const progress = flyoutNum(a.progress);
        const max = flyoutNum(a.max) || flyoutNum(a.originalmax);
        if (!(max > 0)) return null;
        const out = { progress: progress, max: max, complete: flyoutTrue(a.complete) || progress >= max };
        // 2.57.0: a limited-time promo can double the points per search
        // (SearchMultiplier "2"); the plan must use the boosted value.
        const mult = flyoutNum(a.SearchMultiplier || a.searchMultiplier);
        if (mult > 1) out.multiplier = mult;
        return out;
    }
    // 2.84.0: the flyout explore cards say when the next cards open
    // (locked_category_criteria: "tomorrow").
    function exploreUnlockNote(a) {
        const lc = String((a && a.locked_category_criteria) || '').trim().toLowerCase();
        if (!lc) return '';
        if (lc === 'tomorrow') return 'unlocks tomorrow';
        const m = lc.match(/^(?:in\s+)?(\d+)\s+days?$/);
        if (m) return 'unlocks in ' + m[1] + (m[1] === '1' ? ' day' : ' days');
        return '';
    }
    // 2.59.0: the Explore on Bing cards from the flyout: clean title, the real
    // description, the search hint and whether the card is open today
    // (is_unlocked) or already done. The /earn DOM cards carry no lock state.
    function flyoutExploreOffers(promos) {
        const list = Array.isArray(promos) ? promos : [];
        const out = [];
        list.forEach(function (p) {
            if (!p || !p.name || !/exploreonbing_activation/i.test(String(p.name))) return;
            const a = p.attributes || {};
            const id = String(a.offerid || p.name);
            if (!id) return;
            out.push({
                offerId: id,
                title: String(a.title || '').replace(/[\u200b-\u200d\ufeff]/g, '').replace(/\s+/g, ' ').trim().slice(0, 80),
                description: String(a.description || '').replace(/\s+/g, ' ').trim().slice(0, 200),
                hint: String(a.searchHintCategory || '').replace(/\s+/g, ' ').trim().slice(0, 60),
                points: flyoutNum(a.max),
                unlocked: flyoutTrue(a.is_unlocked),
                inProgress: flyoutTrue(a.isInProgress),
                complete: flyoutTrue(a.complete),
                unlockNote: flyoutTrue(a.is_unlocked) ? '' : exploreUnlockNote(a),
                destination: String(a.destination || '')
            });
        });
        return out;
    }
    // 2.61.0: the Explore on Bing cards with their report data from the flyout
    // JSON (flyoutResult.exploreOnBingPromotions). Each card has the fresh hash
    // and the activity type the flyout sends to /msrewards/api/v1/reportactivity
    // when the card is clicked. That call starts the card (isInProgress).
    function flyoutExploreReport(data) {
        const fr = data && data.flyoutResult && typeof data.flyoutResult === 'object' ? data.flyoutResult : null;
        const list = fr && Array.isArray(fr.exploreOnBingPromotions) ? fr.exploreOnBingPromotions : [];
        if (!list.length) return null;
        const cards = [];
        list.forEach(function (p) {
            if (!p || !p.name) return;
            const a = p.attributes && typeof p.attributes === 'object' ? p.attributes : {};
            const title = String(a.title || p.title || '').replace(/[\u200b-\u200d\ufeff]/g, '').replace(/\s+/g, ' ').trim().slice(0, 80);
            cards.push({
                offerId: String(p.name),
                title: title,
                description: String(a.description || p.description || '').replace(/\s+/g, ' ').trim().slice(0, 200),
                hint: String(a.searchHintCategory || '').replace(/\s+/g, ' ').trim().slice(0, 60),
                activityType: String(p.activityType || 'bingredirect'),
                hash: String(p.hash || ''),
                isRewardable: p.isRewardable !== false,
                unlocked: flyoutTrue(a.is_unlocked),
                complete: flyoutTrue(a.complete) || p.complete === true,
                inProgress: flyoutTrue(a.isInProgress),
                points: flyoutNum(a.max),
                unlockNote: flyoutTrue(a.is_unlocked) ? '' : exploreUnlockNote(a),
                destination: String(a.destination || '')
            });
        });
        if (!cards.length) return null;
        return {
            channel: String(data.channel || 'BingFlyout'),
            partnerId: String(data.partnerId || 'BingRewards'),
            userId: String(data.userId || ''),
            cards: cards
        };
    }
    // 2.62.0: the Keep earning cards from the flyout: every open urlreward
    // card with points (the same cards the /earn page shows in Keep earning).
    // The Daily set, Explore, Star bonus, punch cards and redeem cards have
    // their own lists and are skipped here.
    function flyoutMoreOffers(promos, morePromos) {
        const list = Array.isArray(promos) ? promos : [];
        // 2.64.0: the flyoutResult.morePromotions list carries the hash of each
        // card; the report endpoint credits the card with it.
        const hashes = {};
        (Array.isArray(morePromos) ? morePromos : []).forEach(function (p) {
            if (!p) return;
            const a = p.attributes && typeof p.attributes === 'object' ? p.attributes : {};
            const id = String(a.offerid || p.name || '');
            const h = String(p.hash || a.hash || '');
            if (id && h) hashes[id] = h;
        });
        const out = [];
        const seen = {};
        list.forEach(function (p) {
            if (!p || !p.attributes) return;
            const a = p.attributes;
            if (String(a.type || '').toLowerCase() !== 'urlreward') return;
            if (flyoutTrue(a.hidden)) return;
            if (a.daily_set_date) return;
            const id = String(a.offerid || p.name || '');
            if (!id || seen[id]) return;
            const pts = flyoutNum(a.max);
            if (!(pts > 0)) return;
            if (/^Gamification_DailySet_/i.test(id)) return;
            if (/exploreonbing|visualsearch/i.test(id)) return;
            // 2.65.0: HVA cards (the wallpaper card, the Star bonus card) are
            // one-time action cards, not daily Keep earning cards: the report
            // and the app list do not credit them, so they never show as
            // pending work or count in the points left today.
            if (/HVA/i.test(id)) return;
            if (/Weekly_Bonus_Flyout|Star.?Bonus/i.test(id)) return;
            if (/pcparent|pcchild|punchcard/i.test(id)) return;
            if (/Install_RewardsApp/i.test(id)) return;
            if (/\/redeem\//i.test(String(a.destination || ''))) return;
            if (/(redeem|claim)/i.test(id)) return;
            if (/search/i.test(id) && /(day|streak|\dx)/i.test(id)) return;
            seen[id] = true;
            out.push({
                offerId: id,
                title: String(a.title || '').replace(/[\u200b-\u200d\ufeff]/g, '').replace(/\s+/g, ' ').trim().slice(0, 80) || id,
                points: pts,
                complete: flyoutTrue(a.complete),
                destination: String(a.destination || ''),
                hash: String(p.hash || a.hash || hashes[id] || '')
            });
        });
        return out;
    }
    // 2.62.0: the Level up tasks from level_info (the hva_* fields): the same
    // six tasks the /earn page shows in the Level up section, with the real
    // progress (days done of the streak, or the one-time action).
    function flyoutLevelTasks(promos) {
        const list = Array.isArray(promos) ? promos : [];
        const p = list.find(function (x) { return x && x.name === 'level_info'; });
        if (!p) return null;
        const a = p.attributes || {};
        const defs = [
            { key: 'dailyset', title: 'Complete the Daily Set for 7 days in a row' },
            { key: 'dailystreaks_bing', title: 'Search with Bing for 7 days in a row' },
            { key: 'dailystreaks_mobile', title: 'Check in to Bing app for 7 days in a row' },
            { key: 'dse', title: 'Set Bing as your default search engine for 14 days' },
            { key: 'gamepass', title: 'Get XBOX Game Pass Ultimate' },
            { key: 'mastercard', title: 'Get Gold with Xbox Mastercard' }
        ];
        const out = [];
        defs.forEach(function (d) {
            const pre = 'hva_' + d.key + '_';
            if (a[pre + 'display'] != null && !flyoutTrue(a[pre + 'display'])) return;
            const daysMax = flyoutNum(a[pre + 'days_max']);
            const days = flyoutNum(a[pre + 'days']);
            const doneMax = flyoutNum(a[pre + 'completed_max']);
            const doneAmt = flyoutNum(a[pre + 'completed_amount']);
            const complete = flyoutTrue(a[pre + 'completed']) || (doneMax > 0 && doneAmt >= doneMax);
            let max = 0;
            let done = 0;
            if (daysMax > 0) { max = daysMax; done = Math.max(0, Math.min(daysMax, days)); }
            else if (doneMax > 0) { max = doneMax; done = Math.max(0, Math.min(doneMax, doneAmt)); }
            if (!(max > 0)) return;
            out.push({ key: d.key, title: d.title, done: done, max: max, complete: complete || done >= max });
        });
        return out.length ? out : null;
    }
    // 2.66.0: the monthly bonuses from level_info: the level bonus (700 pts
    // for Gold), the default search engine bonus (350 pts) and the Star bonus
    // (up to 3500 pts), plus the level-up actions done this month.
    function flyoutMonthlyBonuses(promos) {
        const list = Array.isArray(promos) ? promos : [];
        const p = list.find(function (x) { return x && x.name === 'level_info'; });
        if (!p) return null;
        const a = p.attributes || {};
        const stateOf = function (v) { return String(v || '').trim().toUpperCase(); };
        const doneOf = function (s) { return /^(COMPLETE|COMPLETED|CLAIMED)$/.test(s); };
        const out = {};
        const lvlMax = flyoutNum(a.program_restructure_monthly_level_bonus_max) || flyoutNum(a.pointclaim_progress_levelbonus);
        if (lvlMax > 0) {
            const state = stateOf(a.program_restructure_monthly_level_bonus_state);
            out.level = { points: lvlMax, done: doneOf(state), state: state };
        }
        const dseMax = flyoutNum(a.program_restructure_monthly_dse_bonus_max);
        if (dseMax > 0) {
            const state = stateOf(a.program_restructure_monthly_dse_bonus_state);
            out.dse = { points: dseMax, done: doneOf(state), state: state };
        }
        const starMax = flyoutNum(a.program_restructure_good_user_bonus_max);
        if (starMax > 0) {
            const state = stateOf(a.program_restructure_good_user_bonus_state);
            out.star = { points: starMax, progress: flyoutNum(a.program_restructure_good_user_bonus_progress), done: doneOf(state), state: state };
        }
        if (a.level_up_actions_progress != null && String(a.level_up_actions_progress).trim() !== '') {
            const m = /complete\s+(\d+)\s+level-up activities/i.exec(String(a.level_tasks || ''));
            out.actions = { done: flyoutNum(a.level_up_actions_progress), need: m ? Number(m[1]) : 0 };
        }
        return Object.keys(out).length ? out : null;
    }
    // 2.91.0: the 2026 redemption discount coupon from the flyout. The coupon
    // is based on the level on the last day of the previous month
    // (last_month_level_estimate) and the amounts live in level_benefits
    // (RedemptionDiscountCoupons: Silver 100, Gold 200). Falls back to the
    // tier table when the benefits list is missing.
    function flyoutCoupon(promos) {
        const list = Array.isArray(promos) ? promos : [];
        const li = list.find(function (x) { return x && x.name === 'level_info'; });
        const la = li && li.attributes ? li.attributes : {};
        const levelKey = String(la.last_month_level_estimate || la.level || '').trim();
        const lb = list.find(function (x) { return x && x.name === 'level_benefits'; });
        let points = 0;
        let tier = '';
        if (lb && lb.attributes && lb.attributes.benefits) {
            try {
                const arr = typeof lb.attributes.benefits === 'string' ? JSON.parse(lb.attributes.benefits) : lb.attributes.benefits;
                const row = Array.isArray(arr) ? arr.find(function (b) { return b && b.key === 'RedemptionDiscountCoupons'; }) : null;
                const map = row && row.supportedLevels && typeof row.supportedLevels === 'object' ? row.supportedLevels : null;
                if (map) {
                    const key = levelKey || String(la.level || '').trim();
                    if (key && map[key] != null) {
                        points = flyoutNum(map[key]);
                        const t = tierOf(key);
                        tier = t ? t.name : '';
                    }
                }
            } catch (e) { points = 0; }
        }
        if (!(points > 0)) {
            const t = tierOf(levelKey || la.level);
            if (t && TIER_COUPON[t.level] > 0) { points = TIER_COUPON[t.level]; tier = t.name; }
        }
        if (!(points > 0)) return null;
        return { points: Math.round(points), level: tier || '' };
    }
    function flyoutDailySet(promos, todaySlash) {
        const list = Array.isArray(promos) ? promos : [];
        const all = list.filter(function (p) { const a = p && p.attributes; return a && a.daily_set_date && !flyoutTrue(a.hidden); });
        if (!all.length) return null;
        const key = function (d) { return String(d).replace(/^(\d+)\/(\d+)\/(\d+)$/, '$3$1$2'); };
        let items = all.filter(function (p) { return p.attributes.daily_set_date === todaySlash; });
        if (!items.length) {
            const first = all.map(function (p) { return key(p.attributes.daily_set_date); }).sort()[0];
            items = all.filter(function (p) { return key(p.attributes.daily_set_date) === first; });
        }
        if (!items.length) return null;
        const done = items.filter(function (p) { return flyoutTrue(p.attributes.complete); }).length;
        // 2.57.0: the points still open today and the card list, so the panel
        // can show the Daily set chips on Bing pages and count the points left.
        let pointsLeft = 0;
        const cards = [];
        items.forEach(function (p, i) {
            const a = p.attributes || {};
            const isDone = flyoutTrue(a.complete);
            if (!isDone) pointsLeft += flyoutNum(a.max);
            const title = String(a.title || '').replace(/\s+/g, ' ').trim().slice(0, 60);
            if (title) cards.push({ id: 'flyout-' + i, title: title, points: flyoutNum(a.max), done: isDone });
        });
        return { done: done, max: items.length, pointsLeft: pointsLeft, cards: cards };
    }
    // 2.81.0: tomorrow's Daily set cards from the flyout (the list carries the
    // next day when the rollover is close): how many cards and how many points.
    function flyoutDailySetNext(promos, todaySlash) {
        const list = Array.isArray(promos) ? promos : [];
        const all = list.filter(function (p) { const a = p && p.attributes; return a && a.daily_set_date && !flyoutTrue(a.hidden); });
        if (!all.length) return null;
        const key = function (d) { return String(d).replace(/^(\d+)\/(\d+)\/(\d+)$/, '$3$1$2'); };
        const cmp = function (a, b) { const ka = key(a); const kb = key(b); return ka < kb ? -1 : (ka > kb ? 1 : 0); };
        let day = todaySlash;
        if (!all.some(function (p) { return p.attributes.daily_set_date === todaySlash; })) {
            day = all.map(function (p) { return p.attributes.daily_set_date; }).sort(cmp)[0];
        }
        const nextDays = all.filter(function (p) { return key(p.attributes.daily_set_date) > key(day); }).map(function (p) { return p.attributes.daily_set_date; }).sort(cmp);
        if (!nextDays.length) return null;
        const nextDay = nextDays[0];
        const cards = all.filter(function (p) { return p.attributes.daily_set_date === nextDay; });
        if (!cards.length) return null;
        let points = 0;
        cards.forEach(function (p) { points += flyoutNum(p.attributes.max); });
        return { date: nextDay, cards: cards.length, points: points };
    }
    function flyoutLevel(promos) {
        const list = Array.isArray(promos) ? promos : [];
        const p = list.find(function (x) { return x && x.name === 'level_info'; });
        if (!p) return null;
        const a = p.attributes || {};
        const out = {};
        if (a.todays_points != null) out.today = flyoutNum(a.todays_points);
        const pps = flyoutNum(a.points_per_pc_search || a.points_per_pc_search_new_levels);
        if (pps >= 1 && pps <= 20) out.pointsPerSearch = Math.round(pps);
        const raw = String(a.claimable_points_breakdown || '').trim();
        if (raw.charAt(0) === '{') {
            try { const j = JSON.parse(raw); const n = flyoutNum(j.TotalClaimablePoints); if (n >= 0) out.claimable = n; } catch (e) { /* not json */ }
        }
        const keys = String(a.level_keys || '').split(';');
        const values = String(a.level_values || '').split(';');
        const idx = keys.indexOf(String(a.level || ''));
        const name = idx >= 0 && values[idx] ? values[idx].trim() : '';
        let t = tierOf(a.level);
        if (!t && idx >= 0) t = tierOf(String(idx + 1));
        if (!t && name) t = tierOf(name);
        if (t) { out.tier = t.name; out.tierLevel = t.level; }
        const max = flyoutNum(a.max);
        if (max > 0) out.levelProgress = { progress: flyoutNum(a.progress), max: max, name: name || (t ? t.name : '') };
        // 2.66.0: progress is the points earned this month and
        // current_year_progress the points earned this year: real numbers for
        // the panel on Bing pages (the page itself has no month/year there).
        if (a.progress != null && String(a.progress).trim() !== '' && Number.isFinite(Number(a.progress))) out.month = flyoutNum(a.progress);
        if (a.current_year_progress != null && String(a.current_year_progress).trim() !== '' && Number.isFinite(Number(a.current_year_progress))) out.year = flyoutNum(a.current_year_progress);
        return out;
    }
    function flyoutStamps(promos) {
        const list = Array.isArray(promos) ? promos : [];
        const p = list.find(function (x) { return x && x.attributes && x.attributes.type === 'daily_checkin'; });
        if (!p) return null;
        const a = p.attributes || {};
        const max = flyoutNum(a.activity_max);
        if (!(max > 0)) return null;
        return { done: flyoutNum(a.activityProgress), max: max, points: flyoutNum(a.point_max) };
    }
    function flyoutProtection(promos) {
        const list = Array.isArray(promos) ? promos : [];
        const p = list.find(function (x) { return x && x.attributes && x.attributes.type === 'StreakProtection'; });
        if (!p) return null;
        const streak = flyoutNum(p.attributes.streakCount);
        const todayDone = flyoutTrue(p.attributes.isTodayStreakComplete);
        // 2.57.0: the promo also says when the protection toggle is off, so the
        // panel can warn about it instead of hiding the card.
        if (!flyoutTrue(p.attributes.streakProtectionStatus)) {
            const out = { days: 0, streak: streak, todayDone: todayDone, on: false };
            // 2.62.0: the flyout adds the used-up card when all the protection
            // days are gone this year: the toggle cannot be turned on.
            const usedUp = list.some(function (x) { return x && /StreakProtectionUsedUp/i.test(String(x.name || '')); });
            if (usedUp) out.usedUp = true;
            // 2.76.0: the account can turn the toggle on (not used up yet):
            // keep the flyout promo hash so the script can turn it on by itself.
            if (!usedUp && flyoutTrue(p.attributes.isStreakProtectionOnEligible) && p.hash) {
                out.eligible = true;
                out.offerId = String(p.name || '');
                out.hash = String(p.hash || '');
                out.activityType = String(p.activityType || 'streakprotection');
            }
            return out;
        }
        const days = flyoutNum(p.attributes.remainingDays);
        if (!(days > 0)) return null;
        return { days: days, streak: streak, todayDone: todayDone };
    }
    // 2.76.0: turn streak protection on by itself when the account can (the
    // flyout says isStreakProtectionOnEligible and the toggle is off). The
    // flyout promo hash goes to the same report endpoint the flyout uses for
    // its cards. Once per Bing day; used-up accounts and accounts with the
    // toggle already on are skipped.
    const PROTECT_TRIED_KEY = 'ra_protect_tried_v1';
    let protectBusy = false;
    function protectEligible(st) {
        const p = st && st.streakProtection;
        return !!(p && p.on === false && p.eligible === true && p.usedUp !== true && p.hash && p.offerId);
    }
    async function maybeEnableStreakProtection() {
        if (protectBusy) return false;
        if (!protectEligible(stats)) return false;
        if (typeof reportFlyoutActivity !== 'function') return false;
        const tried = readTriedIds(PROTECT_TRIED_KEY);
        if (tried.indexOf('protect') >= 0) return false;
        const p = stats.streakProtection;
        protectBusy = true;
        try {
            const ok = await reportFlyoutActivity(window, { offerId: p.offerId, hash: p.hash, activityType: p.activityType || 'streakprotection' }, flyoutCtx);
            if (ok) {
                writeTriedIds(PROTECT_TRIED_KEY, tried.concat(['protect']));
                try { flashStatus('Streak protection is on'); } catch (e) { /* optional */ }
                try { noteAct('Streak protection on', 0); } catch (e) { /* optional */ }
                try { if (typeof fetchFlyoutStats === 'function') fetchFlyoutStats(true); } catch (e) { /* optional */ }
            }
            return ok;
        } finally { protectBusy = false; }
    }
    function flyoutStreakBonus(promos) {
        const list = Array.isArray(promos) ? promos : [];
        const live = list.find(function (p) {
            const a = p && p.attributes;
            if (!a || a.type !== 'streakbonus') return false;
            const total = flyoutNum(a.activity_max);
            return total > 0 && flyoutNum(a.activity_progress) <= total;
        });
        if (!live) return null;
        const a = live.attributes || {};
        const total = flyoutNum(a.activity_max);
        const text = String(a.description || '').replace(/<[^>]*>/g, '').replace(/\s+/g, ' ').trim();
        const nums = (text.match(/\d+/g) || []).map(Number);
        const prize = nums.reduce(function (m, n) { return n > m ? n : m; }, 0);
        return { done: flyoutNum(a.activity_progress), total: total, points: prize > total ? prize : 0, text: text };
    }
    // 2.60.0: the 2026 Star bonus card from the flyout: "You're on track for
    // Star bonus points", progress 50 of 3500 this month for Gold.
    function flyoutStarBonus(promos) {
        const list = Array.isArray(promos) ? promos : [];
        const p = list.find(function (x) {
            const a = x && x.attributes;
            if (!a) return false;
            const id = String(x.name || a.offerid || '');
            if (!/Weekly_Bonus_Flyout|Star.?Bonus/i.test(id)) return false;
            const max = flyoutNum(a.max);
            return max > 0 && flyoutNum(a.progress) <= max;
        });
        if (!p) return null;
        const a = p.attributes || {};
        const text = String(a.description || '').replace(/<[^>]*>/g, '').replace(/\s+/g, ' ').trim();
        return { done: flyoutNum(a.progress), max: flyoutNum(a.max), text: text };
    }
    function flyoutCheckIn(promos, strings) {
        const list = Array.isArray(promos) ? promos : [];
        const promo = list.find(function (p) { return p && p.attributes && p.attributes.type === 'daily_checkin'; });
        if (!promo) return null;
        const a = promo.attributes || {};
        const dict = strings && typeof strings === 'object' ? strings : {};
        const partners = Object.keys(a).map(function (k) { return /^partner_(.+)_totalSteps$/.exec(k); }).filter(Boolean).map(function (m) {
            const k = m[1];
            const tpl = dict[a['partner_' + k + '_title']] || '';
            const label = tpl.replace('{0}', a['partner_' + k + '_titleArg0'] || '0').replace('{1}', a['partner_' + k + '_titleArg1'] || '0') || (k.charAt(0).toUpperCase() + k.slice(1));
            const pts = String(a['partner_' + k + '_points'] || '').match(/\d+/g) || [];
            return {
                key: k,
                label: label,
                done: flyoutTrue(a['partner_' + k + '_completed']),
                step: flyoutNum(a['partner_' + k + '_currentStep']),
                total: flyoutNum(a['partner_' + k + '_totalSteps']),
                prize: pts.length ? flyoutNum(pts[pts.length - 1]) : 0,
                // 2.68.0: a partner whose toggle is deactivated (the Edge
                // streak) is off, like the RSC streak isEnabled false on /earn.
                enabled: String(a['partner_' + k + '_streakEnabled'] || '').toLowerCase() !== 'false' && !/deactivated/i.test(String(a['partner_' + k + '_toggleDescription'] || '')),
                // 2.85.0: streakEnabled false means the partner is not offered
                // for this account (Outlook, Visual Search): not a streak.
                offered: String(a['partner_' + k + '_streakEnabled'] || '').toLowerCase() !== 'false',
                priority: flyoutNum(a['partner_' + k + '_cardPriority']),
                url: String(a['partner_' + k + '_destinationUrl'] || '')
            };
        });
        // 2.57.0: enabled ladders first, then the ones done on Bing itself
        // (search, daily set, app, Edge), then the rest in Bing's order.
        const order = ['bing', 'dset', 'sapphire', 'edge'];
        const rank = function (k) { const i = order.indexOf(k); return i < 0 ? order.length : i; };
        partners.sort(function (x, y) {
            return (Number(y.enabled) - Number(x.enabled)) || (rank(x.key) - rank(y.key)) || (x.priority - y.priority);
        });
        return partners.length ? partners : null;
    }
    function flyoutStatsFrom(data, todaySlash) {
        const out = {};
        if (!data || typeof data !== 'object') return out;
        const info = data.userInfo && typeof data.userInfo === 'object' ? data.userInfo : {};
        if (data.isRewardsUser === false || info.errorCode) { out.signedIn = false; return out; }
        const promos = flyoutPromotions(data);
        if (info.balance != null && Number.isFinite(Number(info.balance))) { out.points = flyoutNum(info.balance); out.signedIn = true; }
        const search = flyoutSearchProgress(promos);
        if (search) { out.desktop = search.progress; out.desktopMax = search.max; }
        // 2.81.0: the search promo doubles the daily cap today (2x searches).
        if (search && search.multiplier > 1) out.multiplier = search.multiplier;
        const ds = flyoutDailySet(promos, todaySlash);
        if (ds) {
            out.dailySetDone = ds.done;
            out.dailySetMax = ds.max;
            if (ds.pointsLeft != null) out.dailySetPointsLeft = ds.pointsLeft;
            if (ds.cards && ds.cards.length) out.dailySetCards = ds.cards;
        }
        // 2.81.0: tomorrow's Daily set cards (the flyout list carries the next
        // day when the rollover is close): count and points for the tooltip.
        if (typeof flyoutDailySetNext === 'function') {
            const next = flyoutDailySetNext(promos, todaySlash);
            if (next) out.dailySetTomorrow = next;
        }
        const lvl = flyoutLevel(promos);
        if (lvl) Object.keys(lvl).forEach(function (k) { out[k] = lvl[k]; });
        // 2.58.0: SearchMultiplier doubles the daily search CAP (max 200 vs
        // originalmax 100), not the points each search pays: the live promo
        // says "5 points per search" and each search adds 5 points.
        if (lvl && lvl.claimable == null) {
            const li = promos.find(function (x) { return x && x.name === 'level_info'; });
            const raw = li && li.attributes ? String(li.attributes.claimable_points_breakdown || '') : '';
            if (/no points claim/i.test(raw)) out.claimable = 0;
        }
        const stamps = flyoutStamps(promos);
        if (stamps) out.stamps = stamps;
        const prot = flyoutProtection(promos);
        if (prot) {
            out.streakProtection = prot;
            // 2.57.0: the protection card carries the real streak in days.
            if (prot.streak > 0) out.streak = prot.streak;
        }
        const bonus = flyoutStreakBonus(promos);
        if (bonus) out.streakBonus = bonus;
        const star = flyoutStarBonus(promos);
        if (star) out.starBonus = star;
        const checkIn = flyoutCheckIn(promos, data.localizedStrings);
        if (checkIn) out.checkIn = checkIn;
        const explore = flyoutExploreOffers(promos);
        if (explore.length) out.exploreCards = explore;
        const rep = flyoutExploreReport(data);
        if (rep) out.exploreReport = rep;
        // 2.62.0: the Keep earning cards and the Level up tasks from the flyout.
        // 2.64.0: the hashes come from flyoutResult.morePromotions.
        const moreList = data.flyoutResult && Array.isArray(data.flyoutResult.morePromotions) ? data.flyoutResult.morePromotions : null;
        const more = flyoutMoreOffers(promos, moreList);
        if (more.length) out.moreOffers = more;
        const tasks = flyoutLevelTasks(promos);
        if (tasks) out.levelTasks = tasks;
        // 2.66.0: the monthly bonuses (level bonus, default search engine
        // bonus, Star bonus) and the level-up actions done this month.
        const monthly = flyoutMonthlyBonuses(promos);
        if (monthly) out.monthlyBonuses = monthly;
        // 2.91.0: the 2026 monthly redemption discount coupon (Silver 100, Gold 200).
        if (typeof flyoutCoupon === 'function') {
            const coupon = flyoutCoupon(promos);
            if (coupon) out.coupon = coupon;
        }
        const items = catalogItemsFrom({ catalog: { catalogItems: info.catalogItems } });
        if (items.length) out.catalogItems = items;
        return out;
    }
    function fetchFlyoutStats(force) {
        if (typeof suspendedNow === 'function' && suspendedNow()) return;
        const now = Date.now();
        if (flyoutBusy || (!force && now - flyoutTriedAt < 15000)) return;
        if (!flyoutHostOk() || typeof fetch !== 'function') return;
        flyoutBusy = true;
        flyoutTriedAt = now;
        const done = function (ok, data) {
            flyoutBusy = false;
            if (!ok || !data) return;
            try {
                // 2.64.0: the report context (channel, partner, user) for the
                // Keep earning cards the app list does not have.
                if (typeof flyoutReportCtx === 'function') flyoutCtx = flyoutReportCtx(data);
                const out = flyoutStatsFrom(data, flyoutTodaySlash());
                // 2.64.0: the cards credited today stay done even when the
                // flyout list still shows them open.
                try {
                    if (Array.isArray(out.moreOffers) && typeof flyoutDoneToday === 'function') {
                        const doneIds = flyoutDoneToday();
                        if (doneIds.length) out.moreOffers.forEach(function (o) { if (o && doneIds.indexOf(o.offerId) >= 0) o.complete = true; });
                    }
                } catch (e) { /* optional */ }
                if (out.signedIn === false) { stats.signedIn = false; delete out.signedIn; }
                if (out.catalogItems) {
                    const items = out.catalogItems;
                    delete out.catalogItems;
                    // 2.80.0: the flyout list is the rich one (dollar titles and
                    // ratios); it replaces a redeem page list right away.
                    if (items.length && (!catalog.length || catalog.source !== 'flyout' || (catalogAt && Date.now() - catalogAt > CATALOG_TTL_MS))) {
                        // 2.86.0: an auto goal picked from the poor redeem page
                        // list is picked again from the rich flyout list.
                        const fromRedeem = catalog.source === 'redeem';
                        noteCatalog(items);
                        catalog = items;
                        catalogAt = Date.now();
                        catalog.source = 'flyout';
                        writeJsonKey(CATALOG_KEY, { at: catalogAt, items: items, source: 'flyout' });
                        if (fromRedeem && typeof goalState !== 'undefined' && goalState && goalState.auto && typeof writeGoal === 'function') { goalState = null; writeGoal(null); }
                        autoPickGoal();
                    }
                }
                if (Object.keys(out).length) {
                    mergeStats(out, 'flyout');
                    recordPointsSnapshot(stats.points, stats.lifetime, stats.today);
                    maybeClaim();
                    // 2.76.0: turn streak protection on by itself when the
                    // account can (the toggle is off and not used up).
                    try { if (typeof maybeEnableStreakProtection === 'function') maybeEnableStreakProtection(); } catch (e) { /* optional */ }
                    // 2.58.0: the flyout numbers decide the Daily set right
                    // away: no worker tab when the set is done.
                    try { if (typeof maybeDailySet === 'function') maybeDailySet(); } catch (e) { /* optional */ }
                    // 2.64.0: the Keep earning cards the app list does not have.
                    // While the app pass runs it claims the list cards first;
                    // the flyout pass then only tries what is left.
                    try { if (typeof completeFlyoutMoreOffers === 'function' && !(typeof dapiBusy !== 'undefined' && dapiBusy)) completeFlyoutMoreOffers(false); } catch (e) { /* optional */ }
                    render();
                    fetchSiteGoal(false);
                }
            } catch (e) { /* unexpected shape */ }
        };
        try {
            // 2.86.0: the flyout answer on rewards.bing.com clears the Rewards
            // session cookie (rn_S), and then the next click on the Rewards
            // site does a full sign-in redirect. The same answer from
            // www.bing.com does not clear it, so Rewards pages read the
            // flyout from www.bing.com with GM_xmlhttpRequest.
            const rewardsHost = /^rewards\.bing\.com$/i.test(String(location.hostname || ''));
            if (rewardsHost && typeof GM_xmlhttpRequest === 'function') {
                fetchFlyoutJson().then(function (d) { done(!!d, d); });
                return;
            }
            fetch(FLYOUT_API, { credentials: 'same-origin', headers: { Accept: 'application/json' }, cache: 'no-store' })
                .then(function (r) { if (!r.ok) throw new Error('bad'); return r.json(); })
                .then(function (d) { done(true, d); })
                .catch(function () { done(false, null); });
        } catch (e) { flyoutBusy = false; }
    }

    // ---- 2.63.0: the Bing app channel (dapi) --------------------------------
    // The Bing app can claim the Keep earning cards, the daily check-in and
    // the read-to-earn task. It uses an OAuth token from the Microsoft
    // account (the Bing app client id). The login.live.com cookies redirect
    // the authorize URL straight to the code, so the token is silent: no
    // window, no click. The token stays in GM storage and is never logged.
    const DAPI_KEY = 'ra_dapi_v1';                 // { refresh, access, exp }
    const DAPI_TRIED_KEY = 'ra_dapi_tried_v1';     // { day, ids } cards tried today
    const DAPI_CHECKIN_KEY = 'ra_dapi_checkin_v1'; // Bing day of the last check-in
    const DAPI_CLIENT_ID = '0000000040170455';
    const DAPI_REDIRECT = 'https://login.live.com/oauth20_desktop.srf';
    const DAPI_SCOPE = 'service::prod.rewardsplatform.microsoft.com::MBI_SSL';
    const DAPI_AUTH_URL = 'https://login.live.com/oauth20_authorize.srf?client_id=' + DAPI_CLIENT_ID + '&scope=' + encodeURIComponent(DAPI_SCOPE) + '&response_type=code&redirect_uri=' + encodeURIComponent(DAPI_REDIRECT);
    const DAPI_TOKEN_URL = 'https://login.live.com/oauth20_token.srf';
    const DAPI_ME_URL = 'https://prod.rewardsplatform.microsoft.com/dapi/me?channel=SAAndroid&options=613';
    const DAPI_ACT_URL = 'https://prod.rewardsplatform.microsoft.com/dapi/me/activities';
    const DAPI_APPID = 'SAAndroid/34.3.441014006';
    const DAPI_UA = 'Mozilla/5.0 (Linux; Android 16; MEIZU 20 Build/BQ2A.251110.001-BP2A.250605.031.A3; ) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/150.0.7871.181 Mobile Safari/537.36 BingSapphire/34.3.441014006';
    const DAPI_CHECKIN_ID = 'Gamification_Sapphire_DailyCheckIn';
    const DAPI_READ_ID = 'ENUS_readarticle3_30points';
    const DAPI_READ_MAX = 10;   // 10 calls a day, 3 points each (30 points)
    const DAPI_READ_STEP = 3;
    const DAPI_READ_PER_PASS = 3;
    function dapiCodeFrom(url) {
        const m = /[?&]code=([^&#]+)/.exec(String(url || ''));
        if (!m) return '';
        try { return decodeURIComponent(m[1]); } catch (e) { return m[1]; }
    }
    function dapiHeaders(token, country) {
        return {
            'user-agent': DAPI_UA,
            'authorization': 'Bearer ' + String(token || ''),
            'x-rewards-appid': DAPI_APPID,
            'x-rewards-ismobile': 'true',
            'x-rewards-country': String(country || 'us').toLowerCase(),
            'x-rewards-language': 'en',
            'x-rewards-partnerid': 'startapp',
            'x-rewards-flights': 'rwgobig',
            'accept': 'application/json',
            'content-type': 'application/json; charset=UTF-8'
        };
    }
    function dapiActivityBody(offerId, type, country, id) {
        return { amount: 1, country: String(country || 'us').toLowerCase(), id: String(id || ''), type: Number(type) || 101, channel: 'SAAndroid', attributes: { offerid: String(offerId || '') } };
    }
    function dapiJson(text) {
        try { const j = JSON.parse(String(text || '')); return j && typeof j === 'object' ? j : null; } catch (e) { return null; }
    }
    function dapiPromos(me) {
        const list = me && me.response && Array.isArray(me.response.promotions) ? me.response.promotions : [];
        const out = [];
        list.forEach(function (p) {
            if (!p || !p.attributes) return;
            const a = p.attributes;
            const id = String(a.offerid || p.name || '');
            if (!id) return;
            const pts = flyoutNum(a.max);
            const prog = flyoutNum(a.progress);
            out.push({
                offerId: id,
                title: String(a.title || '').replace(/[\u200b-\u200d\ufeff]/g, '').replace(/\s+/g, ' ').trim().slice(0, 80) || id,
                points: pts,
                progress: prog,
                complete: String(a.complete).toLowerCase() === 'true' || (pts > 0 && prog >= pts),
                type: String(a.type || '').toLowerCase(),
                destination: String(a.destination || '')
            });
        });
        return out;
    }
    function dapiCountry(me) {
        const a = me && me.response && me.response.profile && me.response.profile.attributes ? me.response.profile.attributes : {};
        const c = String(a.country || '').toLowerCase();
        return /^[a-z]{2}$/.test(c) ? c : 'us';
    }
    // The cards the app channel can claim: open urlreward cards with points
    // (Keep earning cards, old Daily set quizzes) and the one-time Sapphire
    // app bonus offers. Explore cards have their own flow. Today's and future
    // Daily set cards stay for the website flow: the app claim completes the
    // cards but does not mark the Daily Set check-in partner, so the check-in
    // streak would break. The website server action marks it.
    function dapiClaimable(promos, todayYmd) {
        const list = Array.isArray(promos) ? promos : [];
        const today = String(todayYmd || '');
        const out = [];
        list.forEach(function (o) {
            if (!o || !o.offerId) return;
            if (o.type !== 'urlreward' && o.type !== 'sapphire') return;
            if (o.complete) return;
            if (!(Number(o.points) > 0)) return;
            const id = String(o.offerId);
            if (/exploreonbing|visualsearch/i.test(id)) return;
            if (/pcparent|pcchild|punchcard/i.test(id)) return;
            if (/Install_RewardsApp/i.test(id)) return;
            if (/\/redeem\//i.test(o.destination || '')) return;
            if (/(redeem|claim)/i.test(id)) return;
            if (/search/i.test(id) && /(day|streak|\dx)/i.test(id)) return;
            const dm = /^Gamification_DailySet_(\d{8})_/i.exec(id);
            if (dm && (!today || dm[1] >= today)) return;
            out.push(o);
        });
        return out;
    }
    function dapiCheckInDue(promos, lastDay, today) {
        if (!today || lastDay === today) return false;
        const list = Array.isArray(promos) ? promos : [];
        const p = list.find(function (x) { return x && x.offerId === DAPI_CHECKIN_ID; });
        return !!p && !p.complete;
    }
    // 2.85.0: the read-to-earn offer id changes by market
    // (ENUS_readarticle3_30points, ...msnreadearn...): find it by name.
    function dapiReadOffer(promos) {
        const list = Array.isArray(promos) ? promos : [];
        return list.find(function (x) { return x && x.offerId === DAPI_READ_ID; })
            || list.find(function (x) { return x && /readarticle|msnreadearn/i.test(String(x.offerId || '')); })
            || null;
    }
    function dapiReadLeft(promos) {
        const p = dapiReadOffer(promos);
        if (!p || p.complete) return 0;
        const left = Math.ceil((Number(p.points) - Number(p.progress)) / DAPI_READ_STEP);
        return Math.max(0, Math.min(DAPI_READ_MAX, left));
    }
    function dapiLoad() {
        try {
            if (typeof GM_getValue !== 'function') return null;
            const v = JSON.parse(String(GM_getValue(DAPI_KEY, '') || 'null'));
            if (v && typeof v === 'object' && (v.refresh || v.access)) return v;
        } catch (e) { /* none */ }
        return null;
    }
    function dapiSave(v) {
        try { if (typeof GM_setValue === 'function') GM_setValue(DAPI_KEY, JSON.stringify(v || {})); } catch (e) { /* optional */ }
    }
    function dapiXhr(opts) {
        return new Promise(function (resolve) {
            if (typeof GM_xmlhttpRequest !== 'function') { resolve(null); return; }
            try {
                GM_xmlhttpRequest({
                    method: opts.method || 'GET',
                    url: opts.url,
                    headers: opts.headers || {},
                    data: opts.data,
                    timeout: opts.timeout || 15000,
                    onload: function (res) { resolve(res || null); },
                    onerror: function () { resolve(null); },
                    ontimeout: function () { resolve(null); }
                });
            } catch (e) { resolve(null); }
        });
    }
    async function dapiToken(force) {
        const now = Date.now();
        const cur = dapiLoad();
        if (!force && cur && cur.access && Number(cur.exp) > now + 60000) return cur.access;
        if (cur && cur.refresh) {
            const body = 'client_id=' + DAPI_CLIENT_ID + '&refresh_token=' + encodeURIComponent(cur.refresh) + '&scope=' + encodeURIComponent(DAPI_SCOPE) + '&grant_type=refresh_token';
            const res = await dapiXhr({ method: 'POST', url: DAPI_TOKEN_URL, headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, data: body });
            const j = dapiJson(res && res.responseText);
            if (j && j.access_token) {
                const next = { refresh: j.refresh_token || cur.refresh, access: j.access_token, exp: Date.now() + (Number(j.expires_in) || 3600) * 1000 };
                dapiSave(next);
                return next.access;
            }
            dapiSave({});
        }
        if (force) return '';
        const auth = await dapiXhr({ method: 'GET', url: DAPI_AUTH_URL, timeout: 20000 });
        const code = dapiCodeFrom(auth && (auth.finalUrl || auth.responseURL || ''));
        if (!code) return '';
        const body = 'client_id=' + DAPI_CLIENT_ID + '&code=' + encodeURIComponent(code) + '&redirect_uri=' + encodeURIComponent(DAPI_REDIRECT) + '&grant_type=authorization_code';
        const tr = await dapiXhr({ method: 'POST', url: DAPI_TOKEN_URL, headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, data: body });
        const j = dapiJson(tr && tr.responseText);
        if (!j || !j.access_token) return '';
        const next = { refresh: j.refresh_token || '', access: j.access_token, exp: Date.now() + (Number(j.expires_in) || 3600) * 1000 };
        dapiSave(next);
        return next.access;
    }
    async function dapiMe(token) {
        const res = await dapiXhr({ method: 'GET', url: DAPI_ME_URL, headers: dapiHeaders(token, 'us'), timeout: 15000 });
        if (!res || res.status !== 200) return null;
        const j = dapiJson(res.responseText);
        return j && j.response ? j : null;
    }
    async function dapiClaim(token, offerId, type, country) {
        const body = JSON.stringify(dapiActivityBody(offerId, type, country, dapiUuid()));
        const res = await dapiXhr({ method: 'POST', url: DAPI_ACT_URL, headers: dapiHeaders(token, country), data: body, timeout: 15000 });
        if (!res || res.status !== 200) return null;
        const j = dapiJson(res.responseText);
        if (!j || Number(j.code) !== 0) return null;
        const act = j.response && j.response.activity ? j.response.activity : {};
        return { ok: true, p: Number(act.p) || 0, dup: j.response && j.response.isDuplicate === true, balance: j.response && j.response.balance != null ? Number(j.response.balance) : null };
    }
    function dapiUuid() {
        try { if (typeof crypto !== 'undefined' && crypto && typeof crypto.randomUUID === 'function') return crypto.randomUUID(); } catch (e) { /* fallback */ }
        return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, function (c) { const r = Math.random() * 16 | 0; const v = c === 'x' ? r : (r & 0x3 | 0x8); return v.toString(16); });
    }
    function dapiSleep(ms) { return new Promise(function (res) { setTimeout(res, ms); }); }
    let dapiBusy = false;
    let dapiTriedAt = 0;
    let dapiOffUntil = 0;
    async function completeDapiOffers(force) {
        if (typeof suspendedNow === 'function' && suspendedNow()) return;
        // 3.0.9: the Bing app channel is off. It used an Android app token
        // from a desktop browser, which looks like a bot to Microsoft.
        if (typeof DAPI_ENABLED !== 'undefined' && !DAPI_ENABLED) return false;
        const now = Date.now();
        if (dapiBusy) return false;
        if (!force && now - dapiTriedAt < 60000) return false;
        if (now < dapiOffUntil) return false;
        if (typeof GM_xmlhttpRequest !== 'function') return false;
        dapiBusy = true;
        dapiTriedAt = now;
        try {
            const token = await dapiToken(false);
            if (!token) { dapiOffUntil = now + 30 * 60000; try { noteRetry('Bing app: sign-in failed, retry in 30 min'); } catch (e) { /* optional */ } return false; }
            const me = await dapiMe(token);
            if (!me) { dapiOffUntil = now + 5 * 60000; try { noteRetry('Bing app: list failed, retry in 5 min'); } catch (e) { /* optional */ } return false; }
            const promos = dapiPromos(me);
            const country = dapiCountry(me);
            const day = dailyDayKey();
            const todayYmd = day.replace(/-/g, '');
            let gained = 0;
            let did = 0;
            // 1) the daily check-in (keeps the Bing app streak).
            let lastCheck = '';
            try { lastCheck = String(GM_getValue(DAPI_CHECKIN_KEY, '') || ''); } catch (e) { lastCheck = ''; }
            let checkInDone = lastCheck === day;
            if (dapiCheckInDue(promos, lastCheck, day)) {
                const r = await dapiClaim(token, DAPI_CHECKIN_ID, 103, country);
                if (r && r.ok) {
                    checkInDone = true;
                    try { GM_setValue(DAPI_CHECKIN_KEY, day); } catch (e) { /* optional */ }
                    if (r.p > 0) { gained += r.p; did += 1; try { flashStatus('App check-in done +' + r.p + ' pts'); } catch (e) { /* optional */ } try { noteAct('App check-in', r.p); } catch (e) { /* optional */ } try { journalNote('checkin', true, r.p, 'dapi', ''); } catch (e) { /* optional */ } }
                }
            }
            // 2) the open cards: Keep earning cards, old Daily set quizzes and
            // the one-time app bonus offers. Today's Daily set cards stay for
            // the website flow (it marks the Daily Set check-in partner).
            const tried = readTriedIds(DAPI_TRIED_KEY);
            const open = dapiClaimable(promos, todayYmd).filter(function (o) { return tried.indexOf(o.offerId) < 0; });
            const nowTried = tried.slice();
            for (let i = 0; i < open.length && i < 16; i += 1) {
                const o = open[i];
                const r = await dapiClaim(token, o.offerId, 101, country);
                if (!r) { try { noteRetry('Bing app: request failed, retry in 1 min'); } catch (e) { /* optional */ } break; }
                if (r.p > 0) {
                    gained += r.p; did += 1;
                    try { if (typeof markFlyoutDone === 'function') markFlyoutDone(o.offerId); } catch (e) { /* optional */ }
                    const label = /^Gamification_DailySet_/i.test(o.offerId) ? 'Daily set done: ' : (o.type === 'sapphire' ? 'App bonus done: ' : 'Keep earning done: ');
                    try { flashStatus(label + o.title + ' +' + r.p + ' pts'); } catch (e) { /* optional */ }
                    try { noteAct(label.replace(/ done: $/, '') + ': ' + o.title, r.p); } catch (e) { /* optional */ }
                }
                if (nowTried.indexOf(o.offerId) < 0) nowTried.push(o.offerId);
                writeTriedIds(DAPI_TRIED_KEY, nowTried);
                if (i < open.length - 1) await dapiSleep(1200);
            }
            // 3) read to earn: 3 points a call, up to 30 points a day. A few
            // calls per pass, so it never bursts.
            const readOffer = dapiReadOffer(promos);
            const readId = readOffer ? readOffer.offerId : DAPI_READ_ID;
            const readLeft = Math.min(DAPI_READ_PER_PASS, dapiReadLeft(promos));
            let readGained = 0;
            for (let i = 0; i < readLeft; i += 1) {
                const r = await dapiClaim(token, readId, 101, country);
                if (!r || !(r.p > 0)) break;
                gained += r.p; did += 1; readGained += r.p;
                if (i < readLeft - 1) await dapiSleep(1500);
            }
            if (readGained > 0) { try { flashStatus('Read to earn +' + readGained + ' pts'); } catch (e) { /* optional */ } }
            if (readGained > 0) { try { noteAct('Read to earn', readGained); } catch (e) { /* optional */ } try { journalNote('read', true, readGained, 'dapi', ''); } catch (e) { /* optional */ } }
            // 4) the app numbers for the panel.
            const after = await dapiMe(token);
            if (after) {
                const ap = dapiPromos(after);
                const rd = dapiReadOffer(ap);
                stats.dapi = { ok: true, at: Date.now(), balance: after.response && after.response.balance != null ? Number(after.response.balance) : null, read: rd ? { done: Number(rd.progress) || 0, max: Number(rd.points) || 0 } : null, checkIn: checkInDone, gained: gained };
            }
            if (did > 0) {
                save(); render();
                // 2.64.0: refresh the flyout right away so the panel sees the
                // cards done.
                try { if (typeof fetchFlyoutStats === 'function') fetchFlyoutStats(true); } catch (e) { /* optional */ }
            }
            // 2.64.0: the Keep earning cards the app list does not have (the
            // level-locked ones) go through the flyout report with the hash.
            try { if (typeof completeFlyoutMoreOffers === 'function') completeFlyoutMoreOffers(false); } catch (e) { /* optional */ }
            return did > 0;
        } catch (e) { return false; } finally { dapiBusy = false; }
    }

    // ---- 2.64.0: the flyout report for the Keep earning cards ---------------
    // Some Keep earning cards are not in the app list (the level-locked ones:
    // The roots of hip hop, Natural wonders, Complete this puzzle). The flyout
    // report endpoint credits them with the flyout hash, the same call the
    // Explore cards use. The hash comes from flyoutResult.morePromotions.
    const FLYOUT_TRIED_KEY = 'ra_flyout_tried_v1';
    const FLYOUT_DONE_KEY = 'ra_flyout_done_v1';
    let flyoutCtx = null;
    let flyoutMoreBusy = false;
    let flyoutMoreTriedAt = 0;
    let flyoutMoreOffUntil = 0;
    // 2.64.0: the cards credited today. The flyout can take a moment to show
    // them done, so the panel keeps them done right away.
    function flyoutDoneToday() { return readTriedIds(FLYOUT_DONE_KEY); }
    function markFlyoutDone(id) {
        const v = String(id || '');
        if (!v) return;
        const ids = readTriedIds(FLYOUT_DONE_KEY);
        if (ids.indexOf(v) < 0) { ids.push(v); writeTriedIds(FLYOUT_DONE_KEY, ids); }
    }
    function flyoutReportCtx(data) {
        if (!data || typeof data !== 'object') return null;
        return { channel: String(data.channel || 'BingFlyout'), partnerId: String(data.partnerId || 'BingRewards'), userId: String(data.userId || '') };
    }
    function flyoutCardReport(entry, ctx) {
        return new Promise(function (resolve) {
            if (!entry || !entry.hash || !entry.offerId) { resolve(null); return; }
            if (typeof GM_xmlhttpRequest !== 'function') { resolve(null); return; }
            const c = ctx || {};
            const body = JSON.stringify({
                ActivityType: entry.activityType || 'bingredirect',
                ActivitySubType: '',
                OfferId: entry.offerId,
                Channel: c.channel || 'BingFlyout',
                PartnerId: c.partnerId || 'BingRewards',
                UserId: c.userId || '',
                AuthKey: entry.hash,
                ActivityCount: 1
            });
            const done = function (res) {
                if (!res || res.status < 200 || res.status >= 300) { resolve(null); return; }
                let j = null;
                try { j = JSON.parse(String(res.responseText || '')); } catch (e) { j = null; }
                if (!j || !j.ErrorDetail || Number(j.ErrorDetail.ErrorCode) !== 0) { resolve(null); return; }
                resolve({ ok: true, earned: Number(j.EarnedCredits) || 0, complete: j.ActivityComplete === true || j.OfferComplete === true });
            };
            try {
                GM_xmlhttpRequest({
                    method: 'POST',
                    url: 'https://www.bing.com/msrewards/api/v1/reportactivity',
                    timeout: 12000,
                    headers: { 'Content-Type': 'application/json', 'Accept': 'application/json, text/plain, */*' },
                    data: body,
                    onload: done,
                    onerror: function () { resolve(null); },
                    ontimeout: function () { resolve(null); }
                });
            } catch (e) { resolve(null); }
        });
    }
    async function completeFlyoutMoreOffers(force) {
        const now = Date.now();
        if (typeof warmupBlocks === 'function' && warmupBlocks('extras')) return false;
        if (flyoutMoreBusy) return false;
        if (!force && now - flyoutMoreTriedAt < 60000) return false;
        if (now < flyoutMoreOffUntil) return false;
        if (typeof GM_xmlhttpRequest !== 'function') return false;
        const ctx = flyoutCtx;
        const offers = Array.isArray(stats.moreOffers) ? stats.moreOffers : [];
        if (!ctx || !offers.length) return false;
        const tried = readTriedIds(FLYOUT_TRIED_KEY);
        const dapiTried = readTriedIds(DAPI_TRIED_KEY);
        const open = offers.filter(function (o) {
            return o && o.offerId && o.hash && !o.complete && tried.indexOf(o.offerId) < 0 && dapiTried.indexOf(o.offerId) < 0;
        });
        if (!open.length) return false;
        flyoutMoreBusy = true;
        flyoutMoreTriedAt = now;
        try {
            let gained = 0;
            let did = 0;
            const nowTried = tried.slice();
            for (let i = 0; i < open.length && i < 8; i += 1) {
                const o = open[i];
                const r = await flyoutCardReport({ offerId: o.offerId, hash: o.hash, activityType: 'bingredirect' }, ctx);
                if (nowTried.indexOf(o.offerId) < 0) nowTried.push(o.offerId);
                writeTriedIds(FLYOUT_TRIED_KEY, nowTried);
                if (!r) { flyoutMoreOffUntil = now + 5 * 60000; try { noteRetry('Keep earning: report failed, retry in 5 min'); } catch (e) { /* optional */ } break; }
                if (r.earned > 0) {
                    gained += r.earned; did += 1;
                    o.complete = true;
                    try { if (typeof markFlyoutDone === 'function') markFlyoutDone(o.offerId); } catch (e) { /* optional */ }
                    try { flashStatus('Keep earning done: ' + o.title + ' +' + r.earned + ' pts'); } catch (e) { /* optional */ }
                    try { noteAct('Keep earning: ' + o.title, r.earned); } catch (e) { /* optional */ }
                    try { journalNote('keep', true, r.earned, 'flyout', ''); } catch (e) { /* optional */ }
                } else if (r.complete) {
                    o.complete = true;
                    try { if (typeof markFlyoutDone === 'function') markFlyoutDone(o.offerId); } catch (e) { /* optional */ }
                }
                if (i < open.length - 1) await dapiSleep(1200);
            }
            if (did > 0) {
                save(); render();
                try { if (typeof fetchFlyoutStats === 'function') fetchFlyoutStats(true); } catch (e) { /* optional */ }
            }
            return did > 0;
        } catch (e) { return false; } finally { flyoutMoreBusy = false; }
    }

    function refreshStats(force) {
        if (typeof suspendedNow === 'function' && suspendedNow()) return;
        const now = Date.now();
        if (!force && now - stats.at < 4000) return;
        const pageData = readRewardsFromPage();
        if (onRewardsHost() && pageData.points == null && stats.points == null && pageData.claimable == null && hasSignInPrompt()) stats.signedIn = false;
        mergeStats(pageData, 'page');
        pageStats = pageData;
        pageStatsAt = Date.now();
        // 2.32.0: when the dashboard shows no usable "Daily set x/y" counter (the
        // API only returns a 0/1 summary), today's verified cards fill the goal
        // row: "Daily set 3/3" instead of "0/0" or "0/1".
        try {
            if (stats.signedIn !== false && onDashboardPage(document)) {
                const cardsNow = dailySetCollect(document);
                const dsT = state.dailySet && state.dailySet.date === dailyDayKey() ? state.dailySet : null;
                const verified = dsT && Array.isArray(dsT.done) ? dsT.done.length : 0;
                const apiMax = stats.dailySetMax != null && Number(stats.dailySetMax) >= 2 ? Number(stats.dailySetMax) : 0;
                const total = Math.max(cardsNow.length, verified, apiMax);
                if (total >= 2 && apiMax === 0 && (cardsNow.length >= 2 || (dsT && dsT.finished))) {
                    stats.dailySetMax = total;
                    stats.dailySetDone = Math.min(Math.max(verified, stats.dailySetDone != null ? Number(stats.dailySetDone) : 0), total);
                    stats.dailySetLocal = true; // derived from the cards + verified list, not a real counter
                }
            }
        } catch (e) { /* page mid-render */ }
        recordPointsSnapshot(stats.points, stats.lifetime, stats.today);
        // On the dashboard tab the API gives the numbers even before the React
        // tree finishes painting; on other pages the same-origin fetch only works
        // on rewards.bing.com, so there the page text is used on bing.com.
        if (onRewardsHost() || isBingHost()) {
            // 2.41.0: live counters on every Bing and Rewards tab, not only the dashboard.
            fetchStatsApi(!!force);
            // 2.86.0: the flyout response clears the Rewards session cookie
            // (rn_S). The flight read must go out first or it lands on /about
            // with no data and the lifetime total is lost on /earn, /redeem
            // and Bing. The dashboard already has lifetime from its own data.
            if (stats.lifetime == null) fetchFlightStats();
            // 2.56.0: on Bing pages the flyout endpoint is same-origin and gives
            // the live numbers, stamps, protection, streak bonus and check-in.
            if (flyoutHostOk()) fetchFlyoutStats(!!force);
            // 2.63.0: the Bing app channel claims the Keep earning cards, the
            // daily check-in and the read-to-earn task (throttled to 60 s).
            if (!(typeof APP_VIEWER !== 'undefined' && APP_VIEWER)) { try { if (typeof completeDapiOffers === 'function') completeDapiOffers(false); } catch (e) { /* optional */ } }
            if (onRewardsHost() && (!catalog.length || (catalogAt && Date.now() - catalogAt > CATALOG_TTL_MS))) fetchCatalog();
        }
        if (!(typeof APP_VIEWER !== 'undefined' && APP_VIEWER)) { maybeClaim(); maybeDailySet(); }
        // 2.29.0: new Daily set cards are watched like goals (once per card id).
        try {
            if (onRewardsHost() || /(^|\.)bing\.com$/i.test(location.hostname)) {
                const cards = dailySetCollect(document);
                if (cards.length) noteGoals(cards.map(function (c) { return { id: 'dset:' + c.id, title: 'Daily set · ' + (c.title || c.id) }; }));
            }
        } catch (e) { /* page mid-render */ }
        if (stats.at) render();
    }

    // 2.51.0: the counters are POINTS, not searches. The 2026 US account earns
    // 5 points per search; the page text can say another number ("5 points per
    // search"). "Desktop 20/30" means 10 points left = 2 searches, not 10.
    const POINTS_PER_SEARCH = 5;
    function pointsPerSearchOf(st) {
        const n = st && st.pointsPerSearch != null ? Number(st.pointsPerSearch) : NaN;
        return Number.isFinite(n) && n >= 1 && n <= 20 ? n : POINTS_PER_SEARCH;
    }
    // 2.16.0: searches the account still has today, from the REAL Bing counters
    // (pcSearch and mobileSearch pointProgress / pointProgressMax). null when
    // the counters have not arrived yet: the panel never invents a number.
    function searchesLeft(st) {
        if (!st) return null;
        let points = 0;
        let known = false;
        if (st.desktop != null && st.desktopMax != null) { points += Math.max(0, Number(st.desktopMax) - Number(st.desktop)); known = true; }
        if (st.mobile != null && st.mobileMax != null) { points += Math.max(0, Number(st.mobileMax) - Number(st.mobile)); known = true; }
        if (!known || !Number.isFinite(points)) return null;
        // 3.10.0: weekend off means no searches today; a daily target caps the
        // points to the ones still missing.
        if (typeof state !== 'undefined' && state) {
            if (typeof weekendOffNow === 'function' && weekendOffNow(Date.now(), state)) return 0;
            const target = Math.floor(Number(state.dailyTarget) || 0);
            if (target > 0 && st.today != null) points = Math.min(points, Math.max(0, target - Number(st.today)));
        }
        return Math.ceil(points / pointsPerSearchOf(st));
    }
    // 2.77.0: the plan is bigger than the searches left today. A finished day
    // (0 left) shows no warning: the status line already says it is done.
    function overSearchWarning(total, done, needNow) {
        if (needNow == null || Number(needNow) <= 0) return '';
        if (Number(total) - Number(done) > Number(needNow) + 1) return 'More searches than you need today (' + needNow + ' left). Extra searches may not count.';
        return '';
    }
    // 2.53.0: search points still open today from the live counters (65/200 ->
    // 135). Null when the counters are missing.
    function searchPointsLeft(st) {
        const s = st || {};
        let pts = 0;
        let known = false;
        if (s.desktop != null && s.desktopMax != null) { pts += Math.max(0, Number(s.desktopMax) - Number(s.desktop)); known = true; }
        if (s.mobile != null && s.mobileMax != null) { pts += Math.max(0, Number(s.mobileMax) - Number(s.mobile)); known = true; }
        if (!known || !Number.isFinite(pts)) return null;
        // 3.10.0: weekend off means no searches today; a daily target caps the
        // points to the ones still missing.
        if (typeof state !== 'undefined' && state) {
            if (typeof weekendOffNow === 'function' && weekendOffNow(Date.now(), state)) return 0;
            const target = Math.floor(Number(state.dailyTarget) || 0);
            if (target > 0 && s.today != null) pts = Math.min(pts, Math.max(0, target - Number(s.today)));
        }
        return pts;
    }
    // 2.53.0: the hero ring shows the real daily points when the live numbers
    // are there ("65 of 200 pts"), not the planned searches ("20 of 20"). The
    // planned searches are only the fallback while the counters are missing.
    function heroProgress(st) {
        const st2 = st || {};
        // 2.54.0: use whichever counters exist (desktop, mobile or both).
        const hasDesk = st2.desktop != null && st2.desktopMax != null && Number(st2.desktopMax) > 0;
        const hasMob = st2.mobile != null && st2.mobileMax != null && Number(st2.mobileMax) > 0;
        const hasPts = (hasDesk || hasMob) && st2.signedIn !== false;
        if (hasPts) {
            const donePts = (hasDesk ? Math.max(0, Number(st2.desktop)) : 0) + (hasMob ? Math.max(0, Number(st2.mobile)) : 0);
            const maxPts = (hasDesk ? Math.max(0, Number(st2.desktopMax)) : 0) + (hasMob ? Math.max(0, Number(st2.mobileMax)) : 0);
            // 3.10.0: a daily target shows progress toward the target instead
            // of the daily max. The ring, the number and the chip follow it.
            const target = (typeof state !== 'undefined' && state) ? Math.floor(Number(state.dailyTarget) || 0) : 0;
            if (target > 0) {
                const pctT = Math.max(0, Math.min(100, Math.round((donePts / target) * 100)));
                const leftT = Math.max(0, target - donePts);
                const leftS = Math.ceil(leftT / pointsPerSearchOf(st2));
                return { kind: 'points', done: donePts, max: target, pct: pctT, left: leftT, leftSearches: leftS, num: String(donePts), of: 'of ' + target + ' pts', pctText: pctT + '%', label: 'Daily target', target: true, hit: donePts >= target };
            }
            const pct = maxPts > 0 ? Math.max(0, Math.min(100, Math.round((donePts / maxPts) * 100))) : 0;
            const leftPts = Math.max(0, maxPts - donePts);
            const leftSearches = Math.ceil(leftPts / pointsPerSearchOf(st2));
            return { kind: 'points', done: donePts, max: maxPts, pct: pct, left: leftPts, leftSearches: leftSearches, num: String(donePts), of: 'of ' + maxPts + ' pts', pctText: pct + '%', label: 'Points today' };
        }
        const planned = Math.max(0, Number(totalPlanned()) || 0);
        const done = Math.max(0, Number(totalDone()) || 0);
        const pct = planned > 0 ? Math.max(0, Math.min(100, Math.round((done / planned) * 100))) : 0;
        return { kind: 'plan', done: done, max: planned, pct: pct, left: Math.max(0, planned - done), leftSearches: Math.max(0, planned - done), num: String(done), of: 'of ' + planned, pctText: pct + '%', label: 'Searches today' };
    }
    // A small pill under the meter: "9,346 pts · today 120 · 1/20 · 19 searches left · offers 110".
    function statsLine(st) {
        const parts = [];
        const fmt = function (n) { return n == null ? null : String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ','); };
        if (st.points != null) parts.push(fmt(st.points) + ' pts');
        if (st.today != null) parts.push('today ' + fmt(st.today));
        if (st.desktop != null && st.desktopMax != null) parts.push(st.desktop + '/' + st.desktopMax);
        if (st.dailySet != null && st.dailySetMax != null) parts.push('daily set ' + st.dailySet + '/' + st.dailySetMax);
        if (st.streak != null) parts.push('streak ' + st.streak);
        if (st.searches != null && st.searchesMax != null) parts.push(st.searches + ' of ' + st.searchesMax + ' searches');
        if (st.offers != null) parts.push('offers ' + fmt(st.offers));
        const left = searchesLeft(st);
        if (left != null && left > 0) parts.push(left + (left === 1 ? ' search left' : ' searches left'));
        return parts.join(' · ');
    }

    // 2.6.0: seven day chips under the live stats line: filled = searches done
    // that day (brass outline = full plan), hollow = no run, ring = today.
    function paintWeek() {
        if (!refs.week) return;
        const strip = weekStrip(readRuns(), todayKey());
        const hist = readPtsHistory();
        const node = refs.week;
        node.textContent = '';
        strip.forEach(function (day) {
            const dayPts = dayEarned(hist, day.key);
            const chip = el('span', { class: 'wk' + (day.today ? ' today' : '') + (day.done > 0 ? ' hit' : '') + (day.done > 0 && day.done >= day.planned ? ' full' : ''), title: day.key + ': ' + (day.done > 0 ? day.done + '/' + (day.planned || day.done) + ' searches' : 'no run') + (day.today ? ' (today)' : '') + (dayPts > 0 ? ' · +' + fmtPts(dayPts) + ' pts' : '') }, el('b', { text: day.label.slice(0, 1) }), el('i', { text: day.done > 0 ? String(day.done) : '·' }));
            chip.setAttribute('aria-label', day.label + ' ' + day.key + ': ' + (day.done > 0 ? day.done + ' searches' : 'no run') + (dayPts > 0 ? ', +' + fmtPts(dayPts) + ' pts' : ''));
            node.appendChild(chip);
        });
        const streak = streakOf(strip);
        const done = strip.reduce(function (n, d) { return n + (d.done > 0 ? 1 : 0); }, 0);
        const wkPts = weekPts(readPtsHistory(), todayKey());
        node.title = 'Last 7 days: ' + done + ' active, streak ' + streak + (wkPts != null ? ', +' + fmtPts(wkPts) + ' pts' : '');
        node.setAttribute('data-streak', String(streak));
        node.setAttribute('data-active', String(done));
        if (refs.weekNote) {
            const note = refs.weekNote;
            note.textContent = '';
            note.appendChild(el('span', { text: streak > 0 ? 'streak ' + streak + (streak === 1 ? ' day' : ' days') : 'no streak yet' }));
            const best = weekBest(strip);
            if (best) {
                note.appendChild(el('span', { class: 'wkbest', text: 'best ' + best.label + ' ' + best.done, title: best.label + ' ' + best.key + ': ' + best.done + ' searches (best of the last 7 days)' }));
            } else {
                note.appendChild(el('span', { class: 'wkbest none', text: 'no best day yet' }));
            }
            const bestRun = weekBestStreak(strip);
            if (bestRun > 0) {
                note.appendChild(el('span', { class: 'wkstreak', text: 'best streak ' + bestRun + (bestRun === 1 ? ' day' : ' days'), title: 'Longest run of consecutive days with a search in the last 7 days' }));
            }
            if (wkPts != null) {
                note.appendChild(el('span', { class: 'wkpts', text: '+' + fmtPts(wkPts) + ' pts this week', title: 'Points earned on the days this script recorded in the last 7 days' }));
            }
        }
    }

    // 2.93.0: download a text file from the page (no new tab, no window).
    function downloadTextFile(name, text, mime) {
        try {
            if (typeof Blob !== 'function' || typeof URL === 'undefined' || typeof URL.createObjectURL !== 'function') return false;
            const blob = new Blob([text], { type: mime || 'text/plain;charset=utf-8' });
            const url = URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url;
            a.download = name;
            a.style.display = 'none';
            (document.body || document.documentElement).appendChild(a);
            a.click();
            setTimeout(function () { try { a.remove(); } catch (e) { /* gone */ } try { URL.revokeObjectURL(url); } catch (e) { /* gone */ } }, 1500);
            return true;
        } catch (e) { return false; }
    }
    let csvFlashUntil = 0;
    let csvFlashText = '';
    // 2.93.0: the export CSV button: download the points history, or copy it
    // to the clipboard when the browser blocks the download.
    function exportHistoryCsv() {
        const csv = historyCsv(readPtsHistory());
        const name = historyCsvName(todayKey());
        let ok = downloadTextFile(name, '\ufeff' + csv, 'text/csv;charset=utf-8');
        let msg = 'saved';
        if (!ok) {
            try {
                if (typeof navigator !== 'undefined' && navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
                    const p = navigator.clipboard.writeText(csv);
                    if (p && typeof p.catch === 'function') p.catch(function () { csvFlashText = 'failed'; try { render(); } catch (e) { /* optional */ } });
                    ok = true;
                    msg = 'copied';
                }
            } catch (e) { ok = false; }
        }
        csvFlashUntil = Date.now() + 1800;
        csvFlashText = ok ? msg : 'failed';
        try { render(); } catch (e) { /* optional */ }
        return ok;
    }
    function csvButton(extraClass) {
        return el('button', { class: 'csvexport' + (extraClass ? ' ' + extraClass : ''), type: 'button', text: Date.now() < csvFlashUntil ? csvFlashText : 'export CSV', title: 'Download the points history as a CSV file', 'aria-label': 'Export the points history to CSV', on: { click: function (ev) { if (ev && ev.preventDefault) ev.preventDefault(); exportHistoryCsv(); } } });
    }

    // 2.90.0: points history and best value. Simple shows two small lines
    // (this week's points and the best value reward); Advanced shows the
    // 14-day bar chart, the summary, the last 4 weeks and the top 3 rewards.
    function paintHistory() {
        const signedOut = stats.signedIn === false;
        const hist = readPtsHistory();
        const today = todayKey();
        const wk = signedOut ? null : weekPts(hist, today);
        if (refs.weekLine) {
            refs.weekLine.hidden = wk == null;
            if (wk != null) {
                refs.weekLine.textContent = 'this week +' + fmtPts(wk) + ' pts';
                const sum = historySummary(hist, today, 7);
                refs.weekLine.title = 'Points earned on the days this script recorded in the last 7 days' + (sum && sum.best ? ' · best day ' + fmtPts(sum.best.earned) + ' pts on ' + sum.best.label : '');
                // 2.93.0: the week line is a small weekly summary: points of
                // the week, best day and streak, with an export CSV button.
                const dsDone = stats.dailySetDone != null && stats.dailySetMax != null && Number(stats.dailySetDone) >= Number(stats.dailySetMax);
                const doneToday = dailyDoneToday() || searchesLeft(stats) === 0 || dsDone || !!(stats.streakProtection && stats.streakProtection.todayDone);
                const info = signedOut ? null : streakInfo(stats, Date.now(), doneToday);
                const ws = weekSummary(hist, today, info);
                if (ws) {
                    const row = el('div', { class: 'ws-row' });
                    if (ws.best) row.appendChild(el('span', { class: 'ws-best' }, el('b', { text: 'best day ' }), el('span', { class: 'ws-val', text: fmtPts(ws.best.earned) + ' pts · ' + ws.best.label })));
                    if (ws.streakDays != null) row.appendChild(el('span', { class: 'ws-streak', 'data-risk': ws.atRisk ? 'true' : 'false' }, el('b', { text: 'streak ' }), el('span', { class: 'ws-val', text: ws.streakDays + (ws.streakDays === 1 ? ' day' : ' days') })));
                    row.appendChild(csvButton('ws-csv'));
                    refs.weekLine.appendChild(row);
                    refs.weekLine.title = 'Points earned on the days this script recorded in the last 7 days' + (ws.best ? ' · best day ' + fmtPts(ws.best.earned) + ' pts on ' + ws.best.label : '') + (ws.streakDays != null ? ' · streak ' + ws.streakDays + (ws.streakDays === 1 ? ' day' : ' days') : '');
                }
            }
        }
        if (refs.paceLine) {
            const rt = (typeof rateToday === 'function') ? rateToday(Date.now()) : null;
            const ss = (typeof savedTodaySec === 'function') ? savedTodaySec() : 0;
            const bits = [];
            if (rt && rt.perMin > 0) bits.push(rt.perMin.toFixed(1) + ' pts/min');
            if (ss >= 5 && typeof savedTimeText === 'function') bits.push(savedTimeText(ss) + ' saved today');
            const et = (typeof targetEta === 'function') ? targetEta(Date.now()) : null;
            if (et && et.min > 0) bits.push('~' + et.min + ' min to target');
            refs.paceLine.hidden = bits.length === 0;
            if (bits.length) refs.paceLine.textContent = bits.join(' · ');
        }
        const rows = signedOut ? [] : bestValueRewards(catalog, 3);
        if (refs.valueLine) {
            refs.valueLine.hidden = !rows.length;
            if (rows.length) {
                const b = rows[0];
                refs.valueLine.textContent = 'best value: ' + b.title + ' · ' + fmtPts(b.perDollar) + ' pts per ' + b.symbol + '1';
                refs.valueLine.title = valueTip(rows) + ' ' + valueNote(rows, catalog);
            }
        }
        if (refs.history) {
            const days = signedOut ? [] : historyDays(hist, today, 14);
            const sum = signedOut ? null : historySummary(hist, today, 14);
            const weeks = signedOut ? [] : historyWeeks(hist, today, 4).filter(function (w) { return w.days > 0; });
            const show = !!(sum && sum.days > 0);
            refs.history.hidden = !show;
            refs.history.textContent = '';
            if (show) {
                const max = days.reduce(function (m, d) { return Math.max(m, d.earned); }, 0) || 1;
                const spark = historySpark(hist, today, 14);
                const chart = el('div', { class: 'hchart', role: 'img', 'aria-label': 'Points earned on the last 14 days' + (sum.best ? ', best ' + fmtPts(sum.best.earned) + ' on ' + sum.best.label : '') });
                // 2.94.0: the sparkline: a smooth line with a soft fill under it,
                // drawn over the 14 day columns. The dots are HTML so they stay
                // round at any width.
                if (spark && typeof document.createElementNS === 'function') {
                    const svg = document.createElementNS(SVG_NS, 'svg');
                    svg.setAttribute('class', 'hspark');
                    svg.setAttribute('viewBox', '0 0 100 100');
                    svg.setAttribute('preserveAspectRatio', 'none');
                    svg.setAttribute('aria-hidden', 'true');
                    const defs = document.createElementNS(SVG_NS, 'defs');
                    const grad = document.createElementNS(SVG_NS, 'linearGradient');
                    grad.setAttribute('id', 'ra-hspark-fill');
                    grad.setAttribute('x1', '0'); grad.setAttribute('y1', '0'); grad.setAttribute('x2', '0'); grad.setAttribute('y2', '1');
                    const st1 = document.createElementNS(SVG_NS, 'stop');
                    st1.setAttribute('offset', '0'); st1.setAttribute('stop-color', 'var(--brass)'); st1.setAttribute('stop-opacity', '0.32');
                    const st2 = document.createElementNS(SVG_NS, 'stop');
                    st2.setAttribute('offset', '1'); st2.setAttribute('stop-color', 'var(--brass)'); st2.setAttribute('stop-opacity', '0');
                    grad.appendChild(st1); grad.appendChild(st2); defs.appendChild(grad); svg.appendChild(defs);
                    const baseLine = document.createElementNS(SVG_NS, 'line');
                    baseLine.setAttribute('class', 'hbase');
                    baseLine.setAttribute('x1', '0'); baseLine.setAttribute('y1', String(spark.base)); baseLine.setAttribute('x2', '100'); baseLine.setAttribute('y2', String(spark.base));
                    svg.appendChild(baseLine);
                    const area = document.createElementNS(SVG_NS, 'path');
                    area.setAttribute('class', 'harea');
                    area.setAttribute('d', spark.area);
                    area.setAttribute('fill', 'url(#ra-hspark-fill)');
                    svg.appendChild(area);
                    const line = document.createElementNS(SVG_NS, 'path');
                    line.setAttribute('class', 'hline');
                    line.setAttribute('d', spark.d);
                    svg.appendChild(line);
                    chart.appendChild(svg);
                }
                days.forEach(function (d) {
                    const bar = el('span', { class: 'hbar' + (d.today ? ' today' : '') + (d.earned > 0 ? ' hit' : ''), title: d.label + ': ' + (d.recorded ? '+' + fmtPts(d.earned) + ' pts' : 'no data') });
                    const fill = el('i', {});
                    fill.style.height = Math.max(4, Math.round(4 + (d.earned / max) * 88)) + '%';
                    bar.appendChild(fill);
                    chart.appendChild(bar);
                });
                if (spark) {
                    spark.points.forEach(function (p) {
                        if (!(p.earned > 0)) return;
                        const dot = el('i', { class: 'hdot' + (p.today ? ' today' : '') + (spark.best && p.key === spark.best.key ? ' best' : '') });
                        dot.style.left = p.x + '%';
                        dot.style.top = p.y + '%';
                        chart.appendChild(dot);
                    });
                }
                refs.history.appendChild(chart);
                refs.history.appendChild(el('div', { class: 'haxis' }, el('span', { text: days[0].label }), el('span', { text: 'today' })));
                refs.history.appendChild(el('div', { class: 'hsum', text: '14 days: +' + fmtPts(sum.total) + ' pts · avg +' + fmtPts(sum.avg) + '/day' + (sum.best ? ' · best ' + fmtPts(sum.best.earned) + ' on ' + sum.best.label : '') }));
                const fc = signedOut ? null : pointsForecast(hist, today, stats.points, catalog);
                if (fc) refs.history.appendChild(el('div', { class: 'hforecast', text: fc.text }));
                const table = el('div', { class: 'hweeks', role: 'list' });
                weeks.forEach(function (w) {
                    table.appendChild(el('div', { class: 'hweek', role: 'listitem' },
                        el('span', { class: 'hwlabel', text: w.label }),
                        el('span', { class: 'hwpts', text: '+' + fmtPts(w.pts) + ' pts' }),
                        el('span', { class: 'hwdays', text: w.days + (w.days === 1 ? ' day' : ' days') })
                    ));
                });
                refs.history.appendChild(table);
                refs.history.appendChild(csvButton(''));
            }
        }
        if (refs.valueBox) {
            refs.valueBox.hidden = !rows.length;
            refs.valueBox.textContent = '';
            if (rows.length) {
                rows.forEach(function (r) {
                    refs.valueBox.appendChild(el('div', { class: 'vrow', role: 'listitem' },
                        el('div', { class: 'vtop' },
                            el('span', { class: 'vtitle', text: r.title }),
                            el('span', { class: 'vrate', text: fmtPts(r.perDollar) + ' pts per ' + r.symbol + '1' })
                        ),
                        el('span', { class: 'vsub', text: fmtPts(r.points) + ' pts' })
                    ));
                });
                refs.valueBox.appendChild(el('div', { class: 'vtip', text: valueTip(rows) + ' ' + valueNote(rows, catalog) }));
            }
        }
    }

    // 3.0.2: the streak calendar (Advanced) and the streak line (Simple). Both
    // read the live streak count and the recorded points history, so the days
    // marked as done match the streak and the points history.
    let calMonthOffset = 0;              // 3.0.3: 0 = this month, -1 = last month
    let diagOpen = false;                // 3.0.4: the Diagnose box shows after the menu command
    function paintStreakCal() {
        const signedOut = stats.signedIn === false;
        const hist = readPtsHistory();
        const today = todayKey();
        const dsDone = stats.dailySetDone != null && stats.dailySetMax != null && Number(stats.dailySetDone) >= Number(stats.dailySetMax);
        const doneToday = dailyDoneToday() || searchesLeft(stats) === 0 || dsDone || !!(stats.streakProtection && stats.streakProtection.todayDone);
        const info = signedOut ? null : streakInfo(stats, Date.now(), doneToday);
        const days = info ? info.days : 0;
        const atRisk = !!(info && info.atRisk);
        if (refs.streakBar) {
            const line = signedOut ? null : streakLineInfo(hist, today, days, doneToday, atRisk);
            refs.streakBar.hidden = !line;
            refs.streakBar.textContent = '';
            if (line) {
                refs.streakBar.setAttribute('data-tone', line.tone);
                refs.streakBar.appendChild(el('span', { class: 'sb-ico', 'aria-hidden': 'true' }, icon('flame', 12)));
                refs.streakBar.appendChild(el('b', { class: 'sb-main', text: line.main }));
                if (line.rest) refs.streakBar.appendChild(el('span', { class: 'sb-rest', text: ' · ' + line.rest }));
                refs.streakBar.title = 'Daily streak from your Rewards account · ' + line.doneCount + (line.doneCount === 1 ? ' day' : ' days') + ' done in ' + line.month;
            }
        }
        if (refs.streakCal) {
            const cal = signedOut ? null : streakCalendar(hist, today, days, doneToday, calMonthOffset);
            if (cal && cal.offset !== calMonthOffset) calMonthOffset = cal.offset;
            const show = !!(cal && (cal.streakDays > 0 || cal.doneCount > 0 || cal.hasData));
            refs.streakCal.hidden = !show;
            refs.streakCal.textContent = '';
            if (refs.streakCalHead) refs.streakCalHead.hidden = !show;
            if (show) {
                refs.streakCal.setAttribute('data-month', cal.title);
                const sumText = cal.doneCount + (cal.doneCount === 1 ? ' day' : ' days') + ' done';
                const prevBtn = el('button', { class: 'sc-nav sc-prev', type: 'button', 'aria-label': 'Previous month', title: 'Previous month', text: '‹', disabled: !cal.canPrev, on: { click: function () { calMonthOffset = Math.max(-6, calMonthOffset - 1); paintStreakCal(); } } });
                const nextBtn = el('button', { class: 'sc-nav sc-next', type: 'button', 'aria-label': 'Next month', title: 'Next month', text: '›', disabled: !cal.canNext, on: { click: function () { calMonthOffset = Math.min(0, calMonthOffset + 1); paintStreakCal(); } } });
                refs.streakCal.appendChild(el('div', { class: 'sc-top' },
                    el('div', { class: 'sc-navwrap' }, prevBtn, el('b', { class: 'sc-month', text: cal.title }), nextBtn),
                    el('span', { class: 'sc-sum', text: sumText, title: sumText + ' in ' + cal.title + (cal.streakDays > 0 ? ' · streak ' + cal.streakDays + (cal.streakDays === 1 ? ' day' : ' days') : '') })
                ));
                const grid = el('div', { class: 'sc-grid', role: 'grid', 'aria-label': cal.title + ' streak calendar' });
                ['S', 'M', 'T', 'W', 'T', 'F', 'S'].forEach(function (d) { grid.appendChild(el('span', { class: 'sc-dow', 'aria-hidden': 'true', text: d })); });
                cal.weeks.forEach(function (week) {
                    week.forEach(function (c) {
                        if (!c) { grid.appendChild(el('span', { class: 'sc-day blank', 'aria-hidden': 'true' })); return; }
                        grid.appendChild(el('span', { class: 'sc-day ' + c.cls + (c.today ? ' today' : ''), text: String(c.day), title: c.title, 'aria-label': c.title }));
                    });
                });
                refs.streakCal.appendChild(grid);
                refs.streakCal.appendChild(el('div', { class: 'sc-legend' },
                    el('span', { class: 'sc-lg on' }, el('i', { 'aria-hidden': 'true' }), el('span', { text: 'streak day' })),
                    el('span', { class: 'sc-lg hit' }, el('i', { 'aria-hidden': 'true' }), el('span', { text: 'points day' })),
                    el('span', { class: 'sc-lg today' }, el('i', { 'aria-hidden': 'true' }), el('span', { text: 'today' }))
                ));
            }
        }
    }

    // 3.9.0: the year in points: 53 weeks of small cells colored by the points
    // earned that day. Advanced only.
    function paintYearMap() {
        if (!refs.yearMap) return;
        const signedOut = stats.signedIn === false;
        const hist = readPtsHistory();
        const map = (uiMode === 'advanced' && !signedOut) ? yearHeatmap(hist, todayKey()) : null;
        const show = !!(map && map.days > 0);
        refs.yearMap.hidden = !show;
        if (refs.yearMapHead) refs.yearMapHead.hidden = !show;
        if (!show) return;
        if (refs.yearMapSum) refs.yearMapSum.textContent = fmtPts(map.total) + ' pts · ' + map.days + (map.days === 1 ? ' day' : ' days') + ' · best ' + fmtPts(map.best.earned);
        if (refs.yearMapMonths) {
            refs.yearMapMonths.textContent = '';
            map.months.forEach(function (m) {
                refs.yearMapMonths.appendChild(el('span', { class: 'ym-m', text: m.label, style: 'grid-column:' + (m.col + 1) }));
            });
        }
        if (refs.yearMapGrid) {
            refs.yearMapGrid.textContent = '';
            map.cells.forEach(function (c) {
                refs.yearMapGrid.appendChild(el('span', { class: 'ym-cell' + (c.today ? ' today' : ''), 'data-level': String(c.level), title: c.title, 'aria-label': c.title }));
            });
        }
    }

    // 2.19.0: live numbers exactly as the Rewards dashboard shows them: a head
    // line (points, today, streak, ready to claim) and a breakdown line (search
    // progress, daily set, month, year, lifetime, pending activities). Nothing
    // hardcoded: fields the page did not provide stay out.
    function paintLive() {
        const a = refs.live;
        const b = refs.liveMore;
        if (!a && !b) return;
        if (stats.signedIn === false) {
            if (a) { a.hidden = true; a.textContent = ''; }
            if (b) { b.hidden = true; b.textContent = ''; }
            return;
        }
        const head = [];
        if (stats.points != null) head.push(fmtPts(stats.points) + ' pts');
        if (stats.today != null) head.push('today ' + fmtPts(stats.today));
        if (stats.streak != null) head.push('streak ' + stats.streak + (Number(stats.streak) === 1 ? ' day' : ' days'));
        const tot = totalsFromStats(stats);
        if (tot && tot.goalsTotal) head.push('goals ' + tot.goalsDone + '/' + tot.goalsTotal);
        if (stats.claimable != null) head.push('ready to claim ' + fmtPts(stats.claimable));
        if (a) {
            a.hidden = !head.length;
            a.textContent = head.length ? 'live · ' + head.join(' · ') : '';
            a.title = stats.at ? 'Read live from your Rewards page at ' + formatTime(stats.at) : '';
            a.setAttribute('data-source', stats.source || '');
        }
        const more = [];
        if (stats.desktop != null && stats.desktopMax != null) {
            const pts = stats.desktopPoints != null && stats.desktopPointsMax != null ? ' (' + stats.desktopPoints + '/' + stats.desktopPointsMax + ' pts)' : '';
            more.push('Bing search ' + stats.desktop + '/' + stats.desktopMax + pts);
        }
        if (stats.dailySetDone != null && stats.dailySetMax != null) more.push('Daily set ' + stats.dailySetDone + '/' + stats.dailySetMax);
        else if (stats.dailySet != null && stats.dailySetMax != null) more.push('Daily set ' + stats.dailySet + '/' + stats.dailySetMax);
        if (stats.month != null) more.push('this month ' + fmtPts(stats.month));
        if (stats.year != null) more.push('this year ' + fmtPts(stats.year));
        if (stats.lifetime != null) more.push('lifetime ' + fmtPts(stats.lifetime));
        if (stats.tier) more.push('tier ' + stats.tier);
        if (stats.starBonus && Number(stats.starBonus.max) > 0) more.push('star ' + fmtPts(stats.starBonus.done) + '/' + fmtPts(stats.starBonus.max));
        if (Array.isArray(stats.activities) && stats.activities.length) more.push('pending: ' + stats.activities.slice(0, 3).join(', '));
        if (b) {
            b.hidden = !more.length;
            b.textContent = more.join(' · ');
        }
    }

    // 2.22.0: live "today" section: plan computed from the real numbers, the
    // Daily set items (3 cards) and every goal card the page shows.
    // 2.77.0: today's activity log rows (Advanced) and the last action line (Simple).
    let todayActSig = '';
    function paintActLog() {
        const log = readActLog();
        const sum = actLogSummary(log);
        if (refs.actLog) {
            // 2.79.0: the "+N earlier today" row is a button that shows the
            // whole day (up to 40 rows) and back. The open state lives on the
            // node so the small test harness needs no extra global.
            const openAll = refs.actLog._open === true;
            if (!sum.count) refs.actLog._open = false;
            const sig = JSON.stringify(log.items.slice(-8)) + '|' + sum.count + '|' + sum.pts + '|' + (openAll ? 'all' : '8');
            refs.actLog.hidden = !sum.count;
            if (sig !== todayActSig) {
                todayActSig = sig;
                refs.actLog.textContent = '';
                if (sum.count) {
                    refs.actLog.appendChild(el('div', { class: 'actlog-head' },
                        el('span', { text: "Today's log" }),
                        el('span', { class: 'actlog-sum', text: sum.actions + (sum.actions === 1 ? ' action' : ' actions') + (sum.pts > 0 ? ' · +' + fmtPts(sum.pts) + ' pts' : '') + (sum.retries > 0 ? ' · ' + sum.retries + (sum.retries === 1 ? ' retry' : ' retries') : '') })
                    ));
                    const items = (openAll ? log.items : log.items.slice(-8)).reverse();
                    items.forEach(function (it) {
                        const retry = it.kind === 'retry';
                        refs.actLog.appendChild(el('div', { class: 'actrow' + (retry ? ' retry' : ''), role: 'listitem' },
                            el('span', { class: 'actt', text: formatTime(it.at) }),
                            el('span', { class: 'actx', text: it.text, title: it.text }),
                            it.pts > 0 ? el('span', { class: 'actp', text: '+' + fmtPts(it.pts) }) : (retry ? el('span', { class: 'actr', text: 'retry' }) : null)
                        ));
                    });
                    if (sum.count > 8) {
                        const more = el('button', { class: 'actrow more', type: 'button', 'aria-expanded': openAll ? 'true' : 'false' },
                            el('span', { class: 'actx', text: openAll ? 'show less' : '+' + (sum.count - 8) + ' earlier today' })
                        );
                        if (typeof more.addEventListener === 'function') {
                            more.addEventListener('click', function () {
                                refs.actLog._open = refs.actLog._open !== true;
                                todayActSig = '';
                                paintActLog();
                            });
                        }
                        refs.actLog.appendChild(more);
                    }
                }
            }
        }
        if (refs.lastAct) {
            const last = sum.last;
            refs.lastAct.hidden = !last;
            if (last) {
                refs.lastAct.textContent = 'last: ' + last.text + (last.pts > 0 ? ' +' + fmtPts(last.pts) : '') + ' · ' + formatTime(last.at);
                refs.lastAct.title = last.kind === 'retry' ? 'The newest note: a task failed and will try again by itself' : 'The newest action the script did today';
                refs.lastAct.setAttribute('data-kind', last.kind === 'retry' ? 'retry' : '');
            }
        }
    }
    function paintToday() {
        if (!refs.today) return;
        const signedOut = stats.signedIn === false;
        const plan = planActions(stats);
        if (refs.planLine) {
            refs.planLine.textContent = signedOut ? 'Sign in to see today’s plan.' : (plan ? plan.text : '');
        }
        // 2.58.0: the Goals button shows or hides the full goal list.
        if (refs.goalsBtn) {
            const shown = state.showGoals !== false;
            const n = signedOut ? 0 : goalsForDisplay(stats).length;
            refs.goalsBtn.hidden = !n;
            refs.goalsBtn.textContent = shown ? 'hide goals' : 'show goals (' + n + ')';
            refs.goalsBtn.setAttribute('aria-pressed', shown ? 'true' : 'false');
            refs.goalsBtn.setAttribute('aria-label', shown ? 'Hide all the goals' : 'Show all the goals (' + n + ')');
        }
        // 2.80.0: the Done button hides the goals that are already done.
        if (refs.doneBtn) {
            const all = signedOut ? [] : goalsForDisplay(stats);
            const doneN = all.filter(function (g) { return g.status === 'done'; }).length;
            const hideDone = state.hideDone === true;
            refs.doneBtn.hidden = !doneN;
            refs.doneBtn.textContent = (hideDone ? 'show done' : 'hide done') + ' (' + doneN + ')';
            refs.doneBtn.setAttribute('aria-pressed', hideDone ? 'true' : 'false');
            refs.doneBtn.setAttribute('aria-label', hideDone ? 'Show the done goals' : 'Hide the done goals');
        }
        // 2.49.0: streak pill and points left today, from live numbers only.
        if (refs.streakLine) {
            const dsDone = stats.dailySetDone != null && stats.dailySetMax != null && Number(stats.dailySetDone) >= Number(stats.dailySetMax);
            const doneToday = dailyDoneToday() || searchesLeft(stats) === 0 || dsDone || !!(stats.streakProtection && stats.streakProtection.todayDone);
            const info = signedOut ? null : streakInfo(stats, Date.now(), doneToday);
            refs.streakLine.hidden = !info;
            if (info) {
                refs.streakLine.textContent = info.text;
                refs.streakLine.setAttribute('data-risk', info.atRisk ? 'true' : 'false');
                refs.streakLine.title = info.atRisk
                    ? 'The Bing day resets in ' + fmtResetIn(info.resetIn) + '. Do one search or the Daily set to keep the streak.'
                    : 'Daily streak from your Rewards account';
            }
            // 2.87.0: the same warning in Simple, where the streak line is hidden.
            if (refs.riskLine) {
                const showRisk = !!(info && info.atRisk);
                refs.riskLine.hidden = !showRisk;
                if (showRisk) refs.riskLine.textContent = info.text + ' · resets in ' + fmtResetIn(info.resetIn);
            }
            // 2.94.0: the Simple streak guard: one clear card when the streak is
            // at risk or the Daily set is not done and the Bing day is almost
            // over. It takes the place of the small risk pill.
            if (refs.guardLine) {
                const guard = signedOut ? null : streakGuard(stats, Date.now(), doneToday, info);
                if (guard && streakRiskNote(guard, state, dailyDayKey())) {
                    state.streakRiskDay = dailyDayKey();
                    try { save(); } catch (e) { /* optional */ }
                    try { notify('Rewards Automator', 'Streak at risk: do 1 search or the daily set to keep it.'); } catch (e) { /* optional */ }
                }
                const lvlNow = Math.max(0, Math.floor(Number(stats.tierLevel) || 0));
                if (lvlNow > 0 && !(Number(state.levelSeen) > 0)) { state.levelSeen = lvlNow; try { save(); } catch (e) { /* optional */ } }
                const lvlNote = levelUpNote(state.levelSeen, lvlNow, stats.tier, state.notify);
                if (lvlNote) {
                    state.levelSeen = lvlNow;
                    try { save(); } catch (e) { /* optional */ }
                    try { notify('Rewards Automator', lvlNote); } catch (e) { /* optional */ }
                }
                if (targetDoneNote(state, dailyDayKey())) {
                    state.targetDoneDay = dailyDayKey();
                    try { save(); } catch (e) { /* optional */ }
                    try { notify('Rewards Automator', 'Daily target reached · ' + fmtPts(state.dailyTarget) + ' pts'); } catch (e) { /* optional */ }
                }
                const msNow = streakMilestone(stats.streak, state.streakMile);
                if (msNow > 0 && state.notify) {
                    state.streakMile = msNow;
                    try { save(); } catch (e) { /* optional */ }
                    try { notify('Rewards Automator', 'Streak milestone: ' + msNow + ' days'); } catch (e) { /* optional */ }
                }
                const quizNote = quizNewNote(stats.dailySetCards, state, dailyDayKey());
                if (quizNote) {
                    state.quizSeenDay = dailyDayKey();
                    try { save(); } catch (e) { /* optional */ }
                    try { notify('Rewards Automator', quizNote); } catch (e) { /* optional */ }
                }
                refs.guardLine.hidden = !guard;
                refs.guardLine.textContent = '';
                if (guard) {
                    if (refs.riskLine) refs.riskLine.hidden = true;
                    refs.guardLine.setAttribute('data-level', guard.level);
                    refs.guardLine.appendChild(el('div', { class: 'guard-head' },
                        el('span', { class: 'guard-icon', 'aria-hidden': 'true', text: '!' }),
                        el('b', { class: 'guard-title', text: guard.title }),
                        el('span', { class: 'guard-time', text: guard.time })
                    ));
                    refs.guardLine.appendChild(el('div', { class: 'guard-sub', text: guard.sub }));
                    if (guard.cards || guard.prot) {
                        const note = el('div', { class: 'guard-note' });
                        if (guard.cards) note.appendChild(el('span', { class: 'guard-cards', text: guard.cards }));
                        if (guard.prot) note.appendChild(el('span', { class: 'guard-prot' + (guard.protWarn ? ' warn' : ''), text: guard.prot }));
                        refs.guardLine.appendChild(note);
                    }
                    refs.guardLine.appendChild(el('button', { class: 'guard-cta', type: 'button', text: 'do daily set now', title: 'Run the Daily set first to keep the streak', on: { click: function (ev) { if (ev && ev.preventDefault) ev.preventDefault(); state.streakDailyAt = Date.now(); try { save(); } catch (e) { /* optional */ } runDailyNow(); } } }));
                }
            }
            // 2.88.0: Simple shows today's points and the streak in one small pill.
            if (refs.simpleStat) {
                const bits = [];
                if (stats.today != null) bits.push(fmtPts(stats.today) + ' pts earned today');
                const showStat = bits.length > 0 && !(info && info.atRisk);
                refs.simpleStat.hidden = !showStat;
                if (showStat) refs.simpleStat.textContent = bits.join(' · ');
            }
            // 2.89.0: Simple shows the points still on the table today.
            if (refs.leftStat) {
                const leftNow = signedOut ? null : pointsLeftToday(stats);
                const showLeft = leftNow != null && leftNow > 0 && !(info && info.atRisk);
                refs.leftStat.hidden = !showLeft;
                if (showLeft) refs.leftStat.textContent = fmtPts(leftNow) + ' pts left today';
            }
            if (refs.pills) refs.pills.hidden = !!(refs.simpleStat && refs.simpleStat.hidden) && !!(refs.leftStat && refs.leftStat.hidden);
        }
        if (refs.todayPts) {
            const left = signedOut ? null : pointsLeftToday(stats);
            refs.todayPts.hidden = left == null || left <= 0;
            if (left != null && left > 0) {
                refs.todayPts.textContent = '~' + fmtPts(left) + ' pts left today';
                refs.todayPts.title = 'Search points left, Daily set cards left, open More activities and ready-to-claim points from your live numbers';
            }
        }
        if (refs.todayMeta) refs.todayMeta.hidden = !!(refs.streakLine && refs.streakLine.hidden) && !!(refs.todayPts && refs.todayPts.hidden);
        // 2.51.0: one short line about the newest run, with a warn line when it
        // earned nothing (searches may not be counting).
        if (refs.lastRun) {
            const info = signedOut ? null : lastRunInfo(readRuns(), todayKey());
            refs.lastRun.hidden = !info;
            if (info) {
                refs.lastRun.textContent = info.text;
                refs.lastRun.setAttribute('data-warn', info.warn ? 'true' : 'false');
            }
        }
        // 2.52.0: streak chips from the RSC streaks (search, daily set, visual).
        // 2.56.0: the flyout check-in partners fill the chips when the payload
        // has no streaks, and stamps, streak bonus and protection add chips.
        if (refs.streakRow) {
            const sum = signedOut ? null : streakSummary(stats.streaks, stats.checkIn);
            const extra = signedOut ? [] : streakExtras(stats);
            refs.streakRow.hidden = !sum && !extra.length;
            refs.streakRow.textContent = '';
            if (sum) {
                sum.items.forEach(function (it) {
                    const chip = el('span', { class: 'st' + (it.done ? ' done' : ''), role: 'listitem', title: it.label + ' streak: ' + (it.done ? 'done today' : 'not done today') + (it.total > 0 ? ' \u00b7 ' + it.days + ' of ' + it.total + ' days' + (it.days < it.total ? ' \u00b7 stamp in ' + (it.total - it.days) + (it.total - it.days === 1 ? ' day' : ' days') : ' \u00b7 stamp earned') : '') + (it.prize > 0 ? ' \u00b7 prize ' + fmtPts(it.prize) + ' pts' : '') },
                        el('b', { text: (it.done ? '\u2713' : '\u25cb') + ' ' }),
                        el('span', { text: it.text })
                    );
                    refs.streakRow.appendChild(chip);
                });
            }
            extra.forEach(function (x) {
                const chip = el('span', { class: 'st' + (x.done ? ' done' : '') + (x.warn ? ' warn' : ''), role: 'listitem', title: x.title },
                    el('b', { text: (x.done ? '\u2713' : '\u2731') + ' ' }),
                    el('span', { text: x.text })
                );
                refs.streakRow.appendChild(chip);
            });
        }
        const dayKey = dailyDayKey();
        if (refs.dailyItems) {
            const ds = state.dailySet && state.dailySet.date === dayKey ? state.dailySet : null;
            let doneIds = ds && Array.isArray(ds.done) ? ds.done.slice() : [];
            let cards = [];
            try { if (typeof document !== 'undefined' && document.querySelectorAll && (onRewardsHost() || /(^|\.)bing\.com$/i.test(location.hostname))) cards = dailySetCollect(document); } catch (e) { cards = []; }
            if (!cards.length && typeof rscDailyCards === 'function') { try { cards = rscDailyCards(document); } catch (e) { cards = []; } }
            // 2.57.0: on Bing pages the flyout Daily set cards fill the chips.
            if (!cards.length && Array.isArray(stats.dailySetCards) && stats.dailySetCards.length) {
                cards = stats.dailySetCards;
                doneIds = cards.filter(function (c) { return c && c.done; }).map(function (c) { return c.id; });
            }
            // 2.81.0: the page cards often carry no done mark (the dashboard
            // puts "Completed" outside the link). The live flyout cards say
            // which cards are done: match by title, then by order.
            if (cards.length) doneIds = dailySetDoneIds(cards, stats.dailySetCards, doneIds);
            const items = dailySetItems(cards, doneIds);
            refs.dailyItems.hidden = !items.length || signedOut;
            refs.dailyItems.textContent = '';
            items.forEach(function (it) {
                const chip = el('span', { class: 'di' + (it.done ? ' done' : ''), role: 'listitem', title: it.title + (it.points != null ? ' · +' + it.points + ' pts' : '') + (it.done ? ' · done' : ' · to do') },
                    el('b', { text: it.done ? '✓' : '○' }),
                    el('span', { text: it.title })
                );
                refs.dailyItems.appendChild(chip);
            });
        }
        if (refs.goalItems) {
            try { stats.punchWait = punchWaitNow(); } catch (e) { /* optional */ }
            try { stats.questSteps = questStepsNow(); } catch (e) { /* optional */ }
            const goals = signedOut ? [] : goalsForDisplay(stats);
            const hideDone = state.hideDone === true;
            const shownGoals = hideDone ? goals.filter(function (g) { return g.status !== 'done'; }) : goals;
            const sig = JSON.stringify(shownGoals) + '|' + (hideDone ? 'h' : 'a');
            refs.goalItems.hidden = !shownGoals.length;
            if (sig !== todayGoalsSig) {
                todayGoalsSig = sig;
                refs.goalItems.textContent = '';
                const freshIds = {};
                (Array.isArray(state.goalNews) ? state.goalNews : []).forEach(function (n) { if (n && n.day === todayKey() && n.id) freshIds[n.id] = true; });
                let lastGroup = '';
                shownGoals.forEach(function (g) {
                    // 2.59.0: a small group label when the goal group changes
                    // (Streaks, Explore on Bing, Quests, Keep earning).
                    if (g.group && g.group !== lastGroup) {
                        lastGroup = g.group;
                        refs.goalItems.appendChild(el('div', { class: 'ggroup', role: 'presentation', text: g.group }));
                    }
                    const meta = [];
                    if (freshIds[g.id]) meta.push('new');
                    let pct = null;
                    if (g.progress && g.progress.max) {
                        // 2.86.0: thousands separators, like the rest of the panel.
                        meta.push(fmtPts(g.progress.done) + '/' + fmtPts(g.progress.max));
                        pct = Math.max(0, Math.min(100, Math.round((Number(g.progress.done) / Number(g.progress.max)) * 100)));
                        meta.push(pct + '%');
                    }
                    if (g.points != null) meta.push(fmtPts(g.points) + ' pts');
                    if (g.status === 'waiting') meta.push('waiting' + (g.waitAt ? ' · next look ' + formatTime(g.waitAt) : ''));
                    else if (g.status === 'locked' && g.unlockNote) meta.push(g.unlockNote);
                    else if (g.status) meta.push(g.status === 'claim' ? 'claim' : g.status);
                    if (g.note) meta.push(g.note);
                    const row = el('div', { class: 'gitem' + (pct != null ? ' has-bar' : '') + (g.nextStep ? ' has-next' : '') + (freshIds[g.id] ? ' fresh' : ''), role: 'listitem', 'data-status': g.status || 'pending', 'data-goal': g.id, 'data-pct': pct != null ? String(pct) : null, title: g.noteTitle || null },
                        el('span', { class: 'gt', text: g.title, title: g.title }),
                        el('span', { class: 'gm', text: meta.join(' · ') || '—' }),
                        g.offerId && g.status !== 'done' ? el('a', { class: 'gopen', href: rewardsBase() + '/earn/quest/' + encodeURIComponent(g.offerId), target: '_blank', rel: 'noreferrer noopener', text: 'open', title: 'Open the quest page to do the steps by hand' }) : null,
                        g.nextStep ? el('span', { class: 'gnext', text: 'next: ' + g.nextStep }) : null,
                        pct != null ? el('span', { class: 'gbar', 'aria-hidden': 'true' }, el('i', { style: 'width:' + pct + '%' })) : null
                    );
                    // 2.88.0: a long title is cut at a word, not in the middle of one.
                    const gt = row.querySelector('.gt');
                    if (gt) gt.textContent = cutTitle(g.title, 59);
                    refs.goalItems.appendChild(row);
                });
            }
        }
        // 2.29.0: the newest goal detected today, with the time it was first seen.
        if (refs.goalNews) {
            const day = todayKey();
            const news = (Array.isArray(state.goalNews) ? state.goalNews : []).filter(function (n) { return n && n.day === day && n.id; });
            refs.goalNews.hidden = !news.length || signedOut;
            refs.goalNews.textContent = news.length ? 'new goal · ' + news[0].title + ' · ' + formatTime(news[0].at) + (news.length > 1 ? ' (+' + (news.length - 1) + ' more)' : '') : '';
        }
        paintActLog();
    }

    // 2.51.0: Advanced only: a small debug line with retries, fail streak, auto
    // starts today and the last run. Simple stays clean.
    function paintDebug() {
        if (!refs.debugLine) return;
        const bits = [];
        bits.push('retries ' + (Number(state.recovered) || 0));
        bits.push('fail streak ' + (Number(state.failStreak) || 0));
        bits.push('auto runs ' + (Number(state.autoRuns) || 0) + '/6');
        const last = lastRunInfo(readRuns(), todayKey());
        if (last) bits.push(last.text.replace(/^last run(?: \([^)]+\))?: /, 'last '));
        if (stats.tier) bits.push('tier ' + stats.tier);
        if (stats.levelProgress) bits.push('level ' + fmtPts(stats.levelProgress.progress) + ' pts');
        if (stats.monthlyBonuses && stats.monthlyBonuses.actions && Number(stats.monthlyBonuses.actions.need) > 0) bits.push('actions ' + (Number(stats.monthlyBonuses.actions.done) || 0) + '/' + Number(stats.monthlyBonuses.actions.need));
        if (stats.dapi && stats.dapi.ok) bits.push('app ' + (stats.dapi.read ? fmtPts(stats.dapi.read.done) + '/' + fmtPts(stats.dapi.read.max) : 'on'));
        if (stats.source) bits.push('stats ' + stats.source);
        refs.debugLine.hidden = false;
        refs.debugLine.textContent = 'debug \u00b7 ' + bits.join(' \u00b7 ');
    }

    // 3.0.4: Diagnose. The Tampermonkey menu item and the Advanced button open
    // the panel and show a small box with the version, the page, the GM
    // functions and a storage test, so a user can see if the script runs.
    function diagLines() {
        const gm = [
            ['getValue', typeof GM_getValue === 'function'],
            ['setValue', typeof GM_setValue === 'function'],
            ['deleteValue', typeof GM_deleteValue === 'function'],
            ['xmlhttpRequest', typeof GM_xmlhttpRequest === 'function'],
            ['openInTab', typeof GM_openInTab === 'function'],
            ['notification', typeof GM_notification === 'function'],
            ['menu', typeof GM_registerMenuCommand === 'function']
        ];
        const have = [];
        const miss = [];
        gm.forEach(function (pair) { if (pair[1]) have.push(pair[0]); else miss.push(pair[0]); });
        let store = 'no GM storage';
        try {
            if (typeof GM_setValue === 'function' && typeof GM_getValue === 'function') {
                const key = 'ra_diag_test';
                GM_setValue(key, 'ok');
                store = GM_getValue(key, '') === 'ok' ? 'ok' : 'read back failed';
                if (typeof GM_deleteValue === 'function') GM_deleteValue(key);
            }
        } catch (e) { store = 'error: ' + (e && e.message ? e.message : String(e)); }
        const lines = [];
        lines.push('Rewards Automator v' + VERSION);
        lines.push('page: ' + location.host + location.pathname);
        lines.push('panel open: ' + (panelOpenNow() ? 'yes' : 'no') + ' \u00b7 ui: ' + uiMode + ' \u00b7 running: ' + (state.running ? 'yes' : 'no'));
        lines.push('GM: ' + (have.length ? have.join(', ') : 'none') + (miss.length ? ' \u00b7 missing: ' + miss.join(', ') : ''));
        lines.push('storage: ' + store);
        return lines;
    }

    function paintDiag() {
        if (!refs.diagBox) return;
        if (!diagOpen) { refs.diagBox.hidden = true; refs.diagBox.textContent = ''; return; }
        refs.diagBox.hidden = false;
        refs.diagBox.textContent = diagLines().join('\n');
    }

    function showDiagnose() {
        diagOpen = true;
        state.panelOpen = true;
        userExpandedOnResults = true;
        save();
        if (host && !document.documentElement.contains(host)) document.documentElement.appendChild(host);
        applyPos();
        render();
        try { console.log('[rewards-automator] diagnose: ' + diagLines().join(' | ')); } catch (e) { /* optional */ }
    }

    function paintStats() {
        if (!refs.statsLine) return;
        const line = statsLine(stats);
        const node = refs.statsLine;
        node.hidden = !line;
        node.textContent = line;
        node.title = stats.at ? 'Live from rewards.bing.com (' + formatTime(stats.at) + ')' : '';
        try {
            if (state.tabTitle && stats.signedIn !== false) {
                const left = searchesLeft(stats);
                const base = String(document.title || '').replace(/^\d+ · /, '');
                if (left != null) { if (left > 0) document.title = left + ' · ' + base; else if (/^\d+ · /.test(document.title)) document.title = base; }
                else if (/^\d+ · /.test(document.title)) document.title = String(document.title).replace(/^\d+ · /, '');
            } else if (state.tabTitle && stats.signedIn === false) {
                document.title = String(document.title || '').replace(/^\d+ · /, '');
            } else if (/^\d+ · /.test(String(document.title || ''))) {
                document.title = String(document.title).replace(/^\d+ · /, '');
            }
        } catch (e) { /* document.title is read-only in some embeds */ }
        if (refs.ptsLine) {
            const totals = periodTotals(readPtsHistory(), todayKey());
            const parts = [];
            if (stats.today != null) parts.push('today ' + fmtPts(stats.today));
            if (stats.month != null) parts.push('month ' + fmtPts(stats.month));
            else if (totals.month != null) parts.push('month ' + fmtPts(totals.month) + ' tracked');
            if (stats.year != null) parts.push('year ' + fmtPts(stats.year));
            else if (totals.year != null) parts.push('year ' + fmtPts(totals.year) + ' tracked');
            if (stats.lifetime != null) parts.push('lifetime ' + fmtPts(stats.lifetime));
            refs.ptsLine.textContent = stats.signedIn === false ? 'Not signed in: no points data.' : parts.join(' · ');
            refs.ptsLine.title = totals.since ? 'Month and year add up the days this script recorded since ' + totals.since : '';
            refs.ptsLine.setAttribute('data-signed', stats.signedIn === false ? 'out' : 'in');
        }
        paintWeekCard();
        paintLive();
        paintReportCard();
    }

    // 2.15.0: inline points-toward-goal chart (last 14 recorded days) inside the
    // goal box. Rebuilt only when the recorded numbers change.
    function paintGoalChart() {
        const wrap = refs.goalChart;
        if (!wrap) return;
        if (typeof document.createElementNS !== 'function') { wrap.hidden = true; return; }
        const ch = ptsChart(readPtsHistory(), 220, 38);
        if (!ch) { wrap.hidden = true; wrap.textContent = ''; chartSig = ''; return; }
        const sig = ch.points.map(function (p) { return p.key + ':' + p.points; }).join('|');
        wrap.hidden = false;
        if (sig === chartSig) return;
        chartSig = sig;
        wrap.textContent = '';
        const svg = document.createElementNS(SVG_NS, 'svg');
        svg.setAttribute('viewBox', '0 0 ' + ch.w + ' ' + ch.h);
        svg.setAttribute('preserveAspectRatio', 'none');
        svg.setAttribute('role', 'img');
        svg.setAttribute('aria-label', 'Points over the last ' + ch.points.length + ' days: ' + fmtPts(ch.lo) + ' to ' + fmtPts(ch.hi) + ' pts');
        const line = document.createElementNS(SVG_NS, 'polyline');
        line.setAttribute('points', ch.points.map(function (p) { return p.x + ',' + p.y; }).join(' '));
        svg.appendChild(line);
        const lastPt = ch.points[ch.points.length - 1];
        const dot = document.createElementNS(SVG_NS, 'circle');
        dot.setAttribute('cx', String(lastPt.x));
        dot.setAttribute('cy', String(lastPt.y));
        dot.setAttribute('r', '2.6');
        dot.setAttribute('class', 'goal-dot');
        svg.appendChild(dot);
        wrap.appendChild(svg);
        wrap.title = 'Points recorded the last ' + ch.points.length + ' days: ' + fmtPts(ch.lo) + ' → ' + fmtPts(ch.hi) + ' pts';
    }
    // 2.44.0: paint the goal line as a big first part and a small rest. The
    // hidden separator keeps textContent identical to the full line.
    function setGoalText(text) {
        if (!refs.goalText) return;
        const parts = splitGoalLine(text);
        refs.goalText.textContent = '';
        if (!parts.sep) { refs.goalText.textContent = parts.main; return; }
        refs.goalText.appendChild(el('b', { class: 'goal-main', text: parts.main }));
        refs.goalText.appendChild(el('span', { class: 'gsep', text: parts.sep }));
        refs.goalText.appendChild(el('span', { class: 'goal-sub', text: parts.sub }));
    }
    // 3.5.0: open the goal picker from the weekly report card or the popup.
    function openGoalPicker() {
        state.panelOpen = true;
        save();
        render();
        const form = refs.goalForm;
        if (form) form.hidden = false;
        if (refs.card) refs.card.classList.add('goal-open');
        goalSelSig = '';
        paintGoal();
        try {
            if (goalState && goalState.kind === 'custom') {
                if (refs.goalCName) refs.goalCName.value = goalState.title;
                if (refs.goalCPts) refs.goalCPts.value = goalState.points != null ? String(goalState.points) : '';
                if (refs.goalCName && refs.goalCName.focus) refs.goalCName.focus();
            } else if (refs.goalSelect && refs.goalSelect.focus) {
                refs.goalSelect.focus();
            }
        } catch (e) { /* optional */ }
        return true;
    }
    // 2.10.0: the goal box: live points, the reward picked (or own goal), what is
    // missing, percent, days at the real pace, plus the last claim record.
    function paintGoal() {
        if (!refs.goalBox) return;
        if (!goalState && catalog.length) autoPickGoal();
        const goal = goalState;
        const signedOut = stats.signedIn === false;
        const couponPts = !signedOut && stats.coupon && Number(stats.coupon.points) > 0 ? Number(stats.coupon.points) : 0;
        let reached = null;
        if (goal && !signedOut && stats.points != null) {
            reached = goalMath(stats.points, goalPointsLive(goal), paceOf(readPtsHistory(), stats.today, todayKey()), couponPts);
        }
        refs.goalBox.classList.toggle('reached', !!(reached && reached.reached));
        // 3.9.0: the goal is reached: a soft glow (CSS) and one notification.
        if (typeof goalCelebrate === 'function' && goalCelebrate(state, goal, reached)) {
            try { notify('Goal reached', goalTitleLive(goal) + ' — you can redeem it now.'); } catch (e) { /* optional */ }
            try { save(); } catch (e) { /* optional */ }
        }
        // 2.58.0: Simple hides the goal box until a goal is set.
        if (refs.card) refs.card.classList.toggle('has-goal', !!goal);
        refs.goalName.textContent = goal ? goalTitleLive(goal) : 'no goal set';
        if (refs.goalName) refs.goalName.title = goal ? refs.goalName.textContent : '';
        refs.goalBtnEdit.textContent = goal ? 'change goal' : 'set goal';
        if (reached) {
            refs.goalRail.hidden = false;
            refs.goalFill.style.width = reached.percent + '%';
            refs.goalRail.setAttribute('aria-valuenow', String(Math.round(reached.percent)));
            setGoalText(goalLine(reached, ''));
        } else {
            refs.goalRail.hidden = true;
            refs.goalFill.style.width = '0%';
            refs.goalRail.setAttribute('aria-valuenow', '0');
            if (signedOut) refs.goalText.textContent = 'Sign in to Microsoft Rewards to see your points and goal.';
            else if (stats.points == null) refs.goalText.textContent = 'reading live points…';
            else {
                const bits = [fmtPts(stats.points) + ' pts available'];
                if (stats.today != null) bits.push('today ' + fmtPts(stats.today));
                if (stats.month != null) bits.push('this month ' + fmtPts(stats.month));
                bits.push('pick a reward to see what is missing');
                setGoalText(bits.join(' · '));
            }
        }
        // 2.51.0: what the balance and the goal are worth in dollars, from the
        // live catalog. Hidden when the catalog has no dollar-priced reward.
        if (refs.goalWorth) {
            const rate = catalogDollarRate(catalog);
            const bits = [];
            if (rate && !signedOut && stats.points != null) bits.push(fmtPts(stats.points) + ' pts ' + worthText(stats.points, rate));
            if (rate && !signedOut && goal) bits.push('goal ' + worthText(goalPointsLive(goal), rate));
            refs.goalWorth.hidden = !bits.length;
            if (bits.length) refs.goalWorth.textContent = bits.join(' \u00b7 ');
        }
        // 2.95.0: the simple points forecast: at this pace, the date the goal
        // is reached and the days left. Hidden when reached, when the coupon
        // already covers it, or when there is no daily pace yet.
        if (refs.goalForecast) {
            const fc = signedOut ? null : goalForecast(reached, todayKey());
            refs.goalForecast.hidden = !fc;
            refs.goalForecast.textContent = '';
            if (fc) {
                refs.goalForecast.appendChild(el('span', { class: 'gf-lead', text: 'at this pace: ' }));
                refs.goalForecast.appendChild(el('b', { class: 'gf-date', text: fmtPts(fc.need) + ' pts on ' + fc.label }));
                refs.goalForecast.appendChild(el('span', { class: 'gf-days', text: ' \u00b7 ' + fc.days + (fc.days === 1 ? ' day' : ' days') + ' to go' }));
                refs.goalForecast.title = 'At ' + fmtPts(fc.pace) + ' pts a day, the goal is reached on ' + fc.label + ' (' + fc.days + (fc.days === 1 ? ' day' : ' days') + ' from today)';
            }
        }
        // 2.78.0: the goal is reached: show the link to the Rewards redeem page.
        if (refs.goalRedeem) {
            const showRedeem = !!(reached && reached.reached && !signedOut);
            refs.goalRedeem.hidden = !showRedeem;
            if (showRedeem) refs.goalRedeem.href = rewardsBase() + '/redeem';
        }
        // 2.91.0: a clear notice when the goal is reached, or when the monthly
        // coupon covers the last points, plus the coupon line and the percent.
        if (refs.goalReady) {
            const readyTxt = reached && reached.reached ? 'you can redeem it now' : (reached && reached.reachedWithCoupon ? 'ready with your ' + fmtPts(reached.coupon) + ' pts coupon' : '');
            refs.goalReady.hidden = !readyTxt;
            if (readyTxt) refs.goalReady.textContent = readyTxt;
            refs.goalReady.setAttribute('data-ready', reached && reached.reached ? 'yes' : (readyTxt ? 'coupon' : ''));
        }
        if (refs.goalRedeemCoupon) {
            const showCouponLink = !!(reached && reached.reachedWithCoupon && !reached.reached && !signedOut);
            refs.goalRedeemCoupon.hidden = !showCouponLink;
            if (showCouponLink) refs.goalRedeemCoupon.href = rewardsBase() + '/redeem';
        }
        if (refs.goalCoupon) {
            const showCoupon = !!(couponPts > 0 && !signedOut);
            refs.goalCoupon.hidden = !showCoupon;
            if (showCoupon) {
                const lvl = stats.coupon && stats.coupon.level ? stats.coupon.level + ' ' : '';
                refs.goalCoupon.textContent = lvl + 'coupon: ' + fmtPts(couponPts) + ' pts off one reward this month';
            }
        }
        if (refs.goalPct) {
            refs.goalPct.hidden = !reached;
            if (reached) refs.goalPct.textContent = Math.round(reached.percent) + '%';
        }
        const last = readClaims().slice(-1)[0];
        const knownZero = (stats.claimable != null && Number(stats.claimable) === 0) || (stats.claimable == null && readReadyFromPage() === 0);
        let claimTxt = '';
        // 2.30.0: "nothing to claim" is about claims only; it never hides a Daily
        // set or searches that are still pending.
        const dsDayN = state.dailySet && state.dailySet.date === dailyDayKey() ? state.dailySet : null;
        const dsPendingN = stats.dailySetDone != null && stats.dailySetMax != null ? Number(stats.dailySetDone) < Number(stats.dailySetMax) : !!(dsDayN && !dsDayN.finished && !(dsDayN.giveUpAt && Date.now() < dsDayN.giveUpAt));
        const workPendingN = (searchesLeft(stats) || 0) > 0 || !!state.dailyOnly || !!(dsDayN && !dsDayN.finished && (dsDayN.startedAt > 0 || (dsDayN.current && dsDayN.current.stage === 'verify')));
        if (claimNote && !(claimNote === 'nothing to claim' && ((stats.claimable != null && Number(stats.claimable) > 0) || workPendingN || dsPendingN))) claimTxt = claimNote;
        else if (last && last.at) {
            // 2.54.0: a click is a sent claim, not a confirmed claim.
            const pts = last.ok === false ? (last.sent ? 'claim sent' : 'claim not confirmed') : (last.points != null ? 'claimed +' + fmtPts(last.points) : 'claim sent');
            const bal = last.before != null && last.after != null && (last.after !== last.before || last.verified) ? ' · balance ' + fmtPts(last.before) + ' → ' + fmtPts(last.after) + (last.verified ? ' (verified +' + fmtPts(last.after - last.before) + ')' : '') : (last.before != null ? ' · balance ' + fmtPts(last.before) : '');
            claimTxt = pts + ' at ' + formatTime(last.at) + bal;
            const when = claimWhen(last.at, todayKey());
            if (when.indexOf('on ') === 0) claimTxt = pts + ' ' + when + bal;
        } else if (knownZero) {
            claimTxt = 'nothing to claim';
        } else if (stats.claimable != null && stats.claimable > 0) {
            claimTxt = fmtPts(stats.claimable) + ' pts ready to claim';
        }
        const pend = pendingCards();
        if (pend > 0 && !claimNote) claimTxt = (claimTxt ? claimTxt + ' \u00b7 ' : '') + 'pending: ' + pend + (pend === 1 ? ' card' : ' cards');
        refs.goalClaim.hidden = !claimTxt;
        if (claimTxt) refs.goalClaim.textContent = claimTxt;
        let claimKind = '';
        if (claimTxt) {
            if (/^claimed/.test(claimTxt)) claimKind = 'ok';
            else if (/^claim sent/.test(claimTxt)) claimKind = 'info';
            else if (/^claim not confirmed/.test(claimTxt)) claimKind = 'warn';
            else if (claimTxt === 'nothing to claim') claimKind = 'none';
            else if (/ready to claim|pending:/.test(claimTxt)) claimKind = 'ready';
            else claimKind = 'info';
        }
        refs.goalClaim.setAttribute('data-claim', claimKind);
        // 2.15.0: retry-claim button, price-drop alert and the points chart.
        const pds = readJsonKey(PRICE_KEY, null);
        // 2.54.0: the in-memory price drop note expires after 7 days too.
        const noteFresh = priceDropNote && priceDropNoteAt && Date.now() - priceDropNoteAt < 7 * 24 * 3600 * 1000;
        const drop = (noteFresh ? priceDropNote : '') || (pds && Array.isArray(pds.drops) && pds.drops[0] && Date.now() - (Number(pds.drops[0].at) || 0) < 7 * 24 * 3600 * 1000 ? priceDropText(pds.drops[0]) : '');
        if (refs.goalDrop) { refs.goalDrop.hidden = !drop; if (drop) refs.goalDrop.textContent = drop; }
        if (refs.goalRetry) {
            // 2.26.0: only offer retry when something is really claimable; a
            // failed claim with Ready to claim 0 shows nothing to claim instead.
            const showRetry = !signedOut && !knownZero && (pend > 0 || (last && last.ok === false && last.at && Date.now() - last.at < 24 * 3600 * 1000) || (stats.claimable != null && Number(stats.claimable) > 0));
            refs.goalRetry.hidden = !showRetry;
        }
        paintGoalChart();
        paintGoalSelect();
        const gNote = goalNote(reached, goal, state, dailyDayKey());
        if (gNote) {
            state.goalDoneDay = dailyDayKey();
            try { save(); } catch (e) { /* optional */ }
            try { notify('Rewards Automator', gNote); } catch (e) { /* optional */ }
        }
        // 3.47.0: one note when the goal passes 25, 50 or 75 percent.
        const gMile = goalMilestone(reached, goal, state);
        if (gMile) {
            state.goalMile = gMile.key;
            try { save(); } catch (e) { /* optional */ }
            try { notify('Rewards Automator', gMile.text); } catch (e) { /* optional */ }
        }
        const ballTxt = reached ? (reached.reached ? 'goal reached' : 'goal ' + reached.percent + '%') : '';
        if (refs.ballGoal) { refs.ballGoal.hidden = !ballTxt; refs.ballGoal.textContent = ballTxt; }
        if (refs.ball) {
            const fcBall = reached && goal && !signedOut ? goalForecast(reached, todayKey()) : null;
            refs.ball.title = reached && goal ? 'Open Rewards Automator · ' + goalLine(reached, goal.title) + (fcBall ? ' · on ' + fcBall.label : '') : 'Open Rewards Automator';
        }
        paintTodayPlan(reached, goal);
    }
    // 2.92.0: the Simple today plan: what is left to do today and how much is
    // left for the goal. Advanced hides it (the Today block has the plan line).
    function paintTodayPlan(reached, goal) {
        if (!refs.todayPlan) return;
        const signedOut = stats.signedIn === false;
        const plan = signedOut ? null : todayPlan(stats, reached && goal ? {
            name: goalTitleLive(goal),
            missing: reached.missing,
            days: reached.days,
            pace: reached.pace,
            percent: reached.percent,
            reached: reached.reached,
            coupon: reached.coupon,
            reachedWithCoupon: reached.reachedWithCoupon
        } : null);
        if (typeof doneChime === 'function' && doneChime(state, plan, dailyDayKey())) {
            state.chimeDay = dailyDayKey();
            try { save(); } catch (e) { /* optional */ }
            try { chime(); } catch (e) { /* optional */ }
        }
        if (plan && !signedOut && typeof leftTodayNote === 'function' && leftTodayNote(plan, state, dailyDayKey(), Date.now())) {
            state.leftNoteDay = dailyDayKey();
            try { save(); } catch (e) { /* optional */ }
            try { notify('Rewards Automator', 'Left today: ' + plan.left + (plan.left === 1 ? ' task' : ' tasks') + '. ' + plan.text); } catch (e) { /* optional */ }
        }
        const show = !!plan && !signedOut && (plan.items.length > 0 || !!plan.goal || plan.ready);
        refs.todayPlan.hidden = !show;
        if (!show) return;
        const done = plan.items.length === 0;
        refs.tpSum.textContent = done ? 'all done' : plan.items.length + ' left';
        refs.tpSum.setAttribute('data-done', done ? 'true' : 'false');
        refs.tpList.textContent = '';
        if (done) {
            refs.tpList.appendChild(el('div', { class: 'tp-done', role: 'listitem', text: 'all done for today' }));
        } else {
            plan.items.forEach(function (it) {
                refs.tpList.appendChild(el('span', { class: 'tp-item', role: 'listitem', title: it.pts != null ? it.text + ' · ' + it.ptsText : it.text, 'data-pts': it.pts != null ? String(it.pts) : null },
                    el('i', { class: 'tp-dot', 'aria-hidden': 'true' }),
                    el('span', { text: it.text }),
                    it.pts != null ? ' ' : null,
                    it.pts != null ? el('b', { class: 'tp-pts', text: it.ptsText }) : null
                ));
            });
        }
        if (plan.goal) {
            refs.tpGoal.hidden = false;
            refs.tpGoal.setAttribute('data-kind', plan.goal.kind);
            refs.tpGoalText.textContent = plan.goal.text;
            refs.tpGoalSub.textContent = plan.goal.sub;
        } else {
            refs.tpGoal.hidden = true;
        }
        refs.todayPlan.title = plan.text || '';
    }
    // 3.0.7: the More ways to earn card (Advanced only). It lists the extra
    // ways to earn points with the live progress of each one.
    function paintEarnMore() {
        if (!refs.earnMore) return;
        const show = uiMode === 'advanced' && stats.signedIn !== false;
        const rows = show ? earnWays(stats) : [];
        refs.earnMore.hidden = !show || rows.length === 0;
        if (refs.earnMore.hidden) return;
        const open = rows.filter(function (r) { return !r.done; });
        const pts = open.reduce(function (a, r) { return a + (r.pts || 0); }, 0);
        refs.emSum.textContent = open.length + ' open' + (pts > 0 ? ' · +' + fmtPts(pts) + ' pts' : '');
        refs.emList.textContent = '';
        rows.forEach(function (r) {
            const actLabel = r.act && !r.done ? (EARN_ACT_LABELS[r.act] || 'do now') : '';
            refs.emList.appendChild(el('div', { class: 'em-row', role: 'listitem', 'data-done': r.done ? 'true' : 'false', title: r.hint || r.label },
                el('i', { class: 'em-dot', 'aria-hidden': 'true' }),
                el('span', { class: 'em-label', text: r.label }),
                el('span', { class: 'em-text', text: r.text }),
                r.pts != null && !r.done ? el('b', { class: 'em-pts', text: '+' + fmtPts(r.pts) + ' pts' }) : null,
                actLabel ? el('button', { class: 'em-do', type: 'button', text: actLabel, title: r.hint || actLabel, 'aria-label': actLabel + ': ' + r.label, on: { click: function (ev) { if (ev && ev.preventDefault) ev.preventDefault(); earnDoNow(r.act); } } }) : null,
                r.pct != null ? el('span', { class: 'em-bar', 'aria-hidden': 'true' }, el('i', { class: 'em-fill', style: 'width:' + r.pct + '%' })) : null
            ));
        });
    }
    // 3.1.0: the AI agent card: what it learned, the last round proposals and
    // the result. Hidden until the agent has run at least once.
    let agentSig = '';
    function paintAgent() {
        if (!refs.agentCard) return;
        const st = agentStatus();
        const show = st.round > 0 || st.learnedCount > 0;
        refs.agentCard.hidden = !show;
        if (!show) return;
        const sig = JSON.stringify([st.round, st.version, st.learnedLine, st.insightLine, st.result, st.last ? st.last.proposals : null]);
        if (sig === agentSig) return;
        agentSig = sig;
        refs.agRound.textContent = 'round ' + st.round + (st.version ? ' · v' + st.version : '');
        refs.agLearned.textContent = st.learnedLine;
        refs.agInsight.textContent = st.insightLine || '';
        refs.agInsight.hidden = !st.insightLine;
        refs.agList.textContent = '';
        const props = st.last && Array.isArray(st.last.proposals) ? st.last.proposals : [];
        props.forEach(function (p) {
            refs.agList.appendChild(el('div', { class: 'ag-row', role: 'listitem', 'data-result': p.result },
                el('span', { class: 'ag-row-title', text: p.title }),
                el('span', { class: 'ag-chip', text: p.result === 'entered' ? 'in' : 'learned' })
            ));
        });
        refs.agList.hidden = props.length === 0;
        refs.agResult.textContent = st.result;
    }
    // 3.48.0: the repo agent line. Same text as the CLI report line.
    // 3.49.0: the tooltip shows the per-kind confidence and the streaks.
    function paintRepoAgent() {
        if (!refs.repoLine) return;
        const has = typeof RepoAgent !== 'undefined' && RepoAgent;
        const line = (has && typeof RepoAgent.line === 'function') ? RepoAgent.line() : 'agent: nothing to do · hit rate 0% (0/0) · 0 blocked';
        if (refs.repoLine.textContent !== line) refs.repoLine.textContent = line;
        const tip = (has && typeof RepoAgent.status_summary === 'function') ? RepoAgent.status_summary() : '';
        if (tip && refs.repoLine.title !== tip) refs.repoLine.title = tip;
    }
    // 3.3.0: the warm-up card: day, cap, slower gap and the day rail.
    let warmupSig = '';
    function paintWarmup() {
        if (!refs.warmupCard) return;
        const w = (typeof warmupNow === 'function') ? warmupNow() : null;
        refs.warmupCard.hidden = !w;
        if (!w) { warmupSig = ''; return; }
        const done = (typeof daySearches === 'function') ? daySearches() : 0;
        const pct = Math.max(0, Math.min(100, Math.round(done / Math.max(1, w.maxSearches) * 100)));
        const sig = JSON.stringify([w.day, w.maxSearches, w.gapMin, w.gapMax, w.extras, w.punch, done]);
        if (sig === warmupSig) return;
        warmupSig = sig;
        refs.wuDay.textContent = 'day ' + w.day + ' of ' + w.days;
        refs.wuLine.textContent = w.maxSearches + ' searches today · gaps ' + Math.round(w.gapMin / 60000) + '–' + Math.round(w.gapMax / 60000) + ' min · ' + w.label;
        refs.wuFill.style.width = pct + '%';
        refs.wuRail.setAttribute('aria-valuenow', String(pct));
        refs.wuRail.title = 'today ' + done + ' of ' + w.maxSearches + ' searches';
        const pips = refs.wuDays.querySelectorAll('.wu-pip');
        for (let i = 0; i < pips.length; i += 1) {
            const d = Number(pips[i].getAttribute('data-day'));
            pips[i].classList.toggle('on', d === w.day);
            pips[i].classList.toggle('done', d < w.day);
        }
    }
    // 3.3.0: the health score card (Advanced): 0-100, four parts and a warning
    // when the pace is too fast.
    let healthSig = '';
    function paintHealth() {
        if (!refs.healthCard) return;
        const h = (typeof healthScore === 'function') ? healthScore(readJournal(), Date.now(), state) : null;
        const show = !!h && uiMode === 'advanced';
        refs.healthCard.hidden = !show;
        if (!show) { healthSig = ''; return; }
        const sig = JSON.stringify([h.score, h.level, h.parts, h.warn, h.tips, h.runs]);
        if (sig === healthSig) return;
        healthSig = sig;
        refs.hlScore.textContent = String(h.score);
        refs.hlLevel.textContent = h.level;
        refs.hlLevel.setAttribute('data-level', h.level);
        refs.healthCard.setAttribute('data-level', h.level);
        refs.hlFill.style.width = h.score + '%';
        refs.hlBar.setAttribute('aria-valuenow', String(h.score));
        refs.hlBar.title = 'health ' + h.score + ' of 100 (' + h.level + ')';
        ['gaps', 'fails', 'speed', 'hours'].forEach(function (k) {
            const node = refs.hlParts && refs.hlParts[k];
            if (!node) return;
            const v = h.parts[k];
            node.val.textContent = String(v);
            node.fill.style.width = Math.round(v / 25 * 100) + '%';
            node.row.setAttribute('data-low', v < 18 ? 'true' : 'false');
        });
        refs.hlWarn.textContent = h.warn || '';
        refs.hlWarn.hidden = !h.warn;
        refs.hlTips.textContent = (h.tips || []).join(' · ');
    }
    // 3.4.0: the history and forecast card (Simple): 14 simple bars, the
    // average per day and the date the next gift card is reached.
    let forecastSig = '';
    function paintForecast() {
        if (!refs.forecastCard) return;
        const signedOut = stats.signedIn === false;
        const fc = signedOut ? null : pointsForecast(readPtsHistory(), todayKey(), stats.points, catalog);
        const proj = signedOut ? null : pointsProjection(readPtsHistory(), todayKey(), stats.points);
        const show = !!fc && uiMode === 'simple';
        refs.forecastCard.hidden = !show;
        if (!show) { forecastSig = ''; return; }
        const sig = JSON.stringify([fc.total, fc.avg, fc.gift.title, fc.gift.points, fc.gift.days, fc.gift.reached, fc.days.map(function (d) { return d.earned; }), stats.points, proj.on, proj.d7, proj.d30]);
        if (sig === forecastSig) return;
        forecastSig = sig;
        refs.fcAvg.textContent = fc.avg > 0 ? '+' + fmtPts(fc.avg) + ' pts/day' : 'no pace yet';
        refs.fcBars.textContent = '';
        const max = fc.days.reduce(function (m, d) { return Math.max(m, d.earned); }, 0) || 1;
        fc.days.forEach(function (d) {
            const bar = el('span', { class: 'fc-bar' + (d.today ? ' now' : '') + (d.earned > 0 ? ' hit' : ''), title: d.label + ': ' + (d.recorded ? '+' + fmtPts(d.earned) + ' pts' : 'no data') });
            if (d.recorded) {
                const fill = el('i', {});
                fill.style.height = Math.max(8, Math.round(d.earned / max * 100)) + '%';
                bar.appendChild(fill);
            }
            refs.fcBars.appendChild(bar);
        });
        refs.fcBars.setAttribute('aria-label', 'Points earned on the last 14 days' + (fc.best ? ', best ' + fmtPts(fc.best.earned) + ' on ' + fc.best.label : '') + ', avg +' + fmtPts(fc.avg) + ' per day');
        refs.fcLine.textContent = '';
        refs.fcLine.appendChild(el('span', { text: 'next gift card: ' }));
        refs.fcLine.appendChild(el('b', { text: fc.gift.title }));
        refs.fcLine.appendChild(el('span', { text: ' (' + fmtPts(fc.gift.points) + ' pts)' }));
        if (fc.gift.reached) refs.fcLine.appendChild(el('span', { class: 'fc-ready', text: ' — ready now' }));
        else if (fc.gift.days != null) {
            refs.fcLine.appendChild(el('span', { text: ' → ' }));
            refs.fcLine.appendChild(el('b', { class: 'fc-date', text: fc.gift.label }));
            refs.fcLine.appendChild(el('span', { text: ' · ' + fc.gift.days + (fc.gift.days === 1 ? ' day' : ' days') + ' at +' + fmtPts(fc.avg) + '/day' }));
        } else if (fc.gift.missing != null) refs.fcLine.appendChild(el('span', { text: ' — needs a daily pace' }));
        refs.fcLine.title = '14 days: +' + fmtPts(fc.total) + ' pts · avg +' + fmtPts(fc.avg) + '/day' + (fc.best ? ' · best ' + fmtPts(fc.best.earned) + ' on ' + fc.best.label : '');
        if (refs.fcProj) {
            const showProj = !!(proj && proj.on);
            refs.fcProj.hidden = !showProj;
            refs.fcProj.textContent = showProj ? proj.line : '';
            refs.fcProj.title = showProj ? 'At +' + fmtPts(proj.avg) + ' pts/day from the last 14 days' : '';
        }
    }
    // 3.44.0: the points by source card (Advanced): where the points came from
    // today, this week and this month.
    let sourcesSig = '';
    function paintSources() {
        if (!refs.sourceCard) return;
        const signedOut = stats.signedIn === false;
        const so = signedOut ? null : pointsBySource(Date.now());
        const show = !!so && so.on && uiMode === 'advanced';
        refs.sourceCard.hidden = !show;
        if (!show) { sourcesSig = ''; return; }
        const sig = JSON.stringify([so.today, so.week, so.month, so.top.map(function (r) { return [r.key, r.today, r.week, r.month]; })]);
        if (sig === sourcesSig) return;
        sourcesSig = sig;
        refs.srcSum.textContent = 'this week +' + fmtPts(so.week) + ' pts';
        refs.srcList.textContent = '';
        const max = so.top.reduce(function (m, r) { return Math.max(m, r.week); }, 0) || 1;
        so.top.forEach(function (r) {
            const row = el('div', { class: 'src-row', role: 'listitem' });
            row.appendChild(el('span', { class: 'src-label', text: r.label }));
            const bar = el('span', { class: 'src-bar', 'aria-hidden': 'true' });
            const fill = el('i', { class: 'src-fill' });
            fill.style.width = Math.max(6, Math.round(r.week / max * 100)) + '%';
            bar.appendChild(fill);
            row.appendChild(bar);
            row.appendChild(el('b', { class: 'src-pts', text: '+' + fmtPts(r.week) }));
            row.title = r.label + ': today +' + fmtPts(r.today) + ' · this week +' + fmtPts(r.week) + ' (' + (Number(r.share) || 0) + '%) · this month +' + fmtPts(r.month);
            refs.srcList.appendChild(row);
        });
        refs.srcFoot.textContent = 'today +' + fmtPts(so.today) + ' pts · this month +' + fmtPts(so.month) + ' pts';
    }
    // 3.44.0: the streak alert line: shown when the guard card is not up (late
    // day with today not done, or streak protection off).
    let streakAlertSig = '';
    function paintStreakAlert() {
        if (!refs.streakAlertLine) return;
        const signedOut = stats.signedIn === false;
        const dsDone = stats.dailySetDone != null && stats.dailySetMax != null && Number(stats.dailySetDone) >= Number(stats.dailySetMax);
        const doneToday = dailyDoneToday() || searchesLeft(stats) === 0 || dsDone || !!(stats.streakProtection && stats.streakProtection.todayDone);
        const info = signedOut ? null : streakInfo(stats, Date.now(), doneToday);
        const guard = signedOut ? null : streakGuard(stats, Date.now(), doneToday, info);
        const alert = signedOut ? null : streakAlert(stats, Date.now(), doneToday, info);
        const show = !!(alert && alert.on && !guard);
        refs.streakAlertLine.hidden = !show;
        if (!show) { streakAlertSig = ''; return; }
        const sig = alert.level + '|' + alert.text;
        if (sig === streakAlertSig) return;
        streakAlertSig = sig;
        refs.streakAlertLine.setAttribute('data-level', alert.level);
        refs.streakAlertLine.textContent = alert.text;
        refs.streakAlertLine.title = alert.level === 'off' ? 'Streak protection is off in the Rewards dashboard' : 'The Bing day resets in ' + fmtResetIn(alert.resetIn) + '. Do the daily set or one search to keep the streak.';
    }
    // 3.45.0: the streak restore helper card: shown when the streak broke after
    // a run of 2 or more days and the user has not hidden it for today.
    let streakRestoreSig = '';
    function paintStreakRestore() {
        if (!refs.restoreCard) return;
        const signedOut = stats.signedIn === false;
        const susp = typeof suspendedNow === 'function' && !!suspendedNow();
        if (!signedOut && !susp && stats.streak != null) {
            try { noteStreak(stats.streak, dailyDayKey()); } catch (e) { /* optional */ }
        }
        const rs = (signedOut || susp) ? null : streakRestore(stats, readStreakLog(), dailyDayKey(), state.streakRestoreDay);
        const show = !!(rs && rs.on);
        refs.restoreCard.hidden = !show;
        if (!show) { streakRestoreSig = ''; return; }
        const sig = rs.line + '|' + rs.best;
        if (sig === streakRestoreSig) return;
        streakRestoreSig = sig;
        refs.srLine.textContent = rs.line;
    }
    // 3.3.0: while the account is suspended, look again every 5 minutes: if the
    // account is back (points show and no suspension text), start the warm-up.
    function startBackTimer() {
        if (backTimer) return;
        backTimer = setInterval(function () {
            try { refreshStats(false); } catch (e) { /* optional */ }
            try { agentBackCheck(Date.now()); } catch (e) { /* optional */ }
        }, 300000);
    }
    function stopBackTimer() {
        if (backTimer) { try { clearInterval(backTimer); } catch (e) { /* optional */ } backTimer = null; }
    }
    function startWarmupTimer() {
        if (warmupTimer) return;
        warmupTimer = setInterval(function () {
            try { if (typeof warmupDetectBack === 'function') warmupDetectBack(Date.now()); } catch (e) { /* optional */ }
        }, 60000);
    }

    // 2.98.0: copy the report of the day to the clipboard. The clipboard API
    // first, then a hidden textarea when the browser blocks it.
    function copyFallback(text) {
        try {
            if (typeof document === 'undefined' || !document.body) return false;
            const prev = document.activeElement;
            const ta = document.createElement('textarea');
            ta.value = String(text == null ? '' : text);
            ta.setAttribute('readonly', '');
            ta.style.position = 'fixed';
            ta.style.left = '-9999px';
            ta.style.top = '0';
            ta.style.opacity = '0';
            document.body.appendChild(ta);
            try { ta.focus(); ta.select(); ta.setSelectionRange(0, ta.value.length); } catch (e) { /* optional */ }
            let ok = false;
            try { ok = !!document.execCommand('copy'); } catch (e) { ok = false; }
            try { ta.remove(); } catch (e) { /* gone */ }
            try { if (prev && typeof prev.focus === 'function') prev.focus({ preventScroll: true }); } catch (e) { /* optional */ }
            return ok;
        } catch (e) { return false; }
    }
    // 3.0.7: the panel in the app window asks the app to start, stop or run
    // the daily tasks. The app watches this key and runs the hidden browser.
    function appCommand(cmd) {
        try { GM_setValue('ra_app_cmd_v1', JSON.stringify({ cmd: String(cmd || ''), at: Date.now() })); } catch (e) { /* storage blocked */ }
    }
    function copyText(text) {
        const t = String(text == null ? '' : text);
        return new Promise(function (resolve) {
            let done = false;
            const finish = function (ok) { if (!done) { done = true; resolve(!!ok); } };
            try {
                if (typeof navigator !== 'undefined' && navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
                    const p = navigator.clipboard.writeText(t);
                    if (p && typeof p.then === 'function') {
                        p.then(function () { finish(true); }, function () { finish(copyFallback(t)); });
                        return;
                    }
                }
            } catch (e) { /* fall through */ }
            finish(copyFallback(t));
        });
    }
    let rcCopyFlashUntil = 0;
    let rcCopyFlashText = '';
    let rcCopyTimer = 0;
    function copyReport() {
        const rep = dayReport(stats, readActLog(), readRuns(), readClaims(), readPtsHistory(), todayKey());
        const text = reportText(rep);
        const flash = function (ok) {
            rcCopyFlashUntil = Date.now() + 1800;
            rcCopyFlashText = ok ? 'copied' : 'failed';
            try { paintReportCard(); } catch (e) { /* optional */ }
            if (rcCopyTimer) { try { clearTimeout(rcCopyTimer); } catch (e) { /* optional */ } }
            rcCopyTimer = setTimeout(function () { rcCopyTimer = 0; try { paintReportCard(); } catch (e) { /* optional */ } }, 1900);
        };
        try {
            const p = copyText(text);
            if (p && typeof p.then === 'function') { p.then(flash, function () { flash(false); }); return p; }
        } catch (e) { /* fall through */ }
        flash(false);
        return Promise.resolve(false);
    }
    // 3.2.0: copy the appeal text from the appeal helper card.
    let appealFlashTimer = 0;
    function copyAppeal() {
        const flash = function (ok) {
            if (refs.apSay) refs.apSay.textContent = ok ? 'copied' : 'copy failed';
            if (appealFlashTimer) { try { clearTimeout(appealFlashTimer); } catch (e) { /* optional */ } }
            appealFlashTimer = setTimeout(function () { appealFlashTimer = 0; if (refs.apSay) refs.apSay.textContent = ''; }, 1900);
        };
        try {
            const p = copyText(APPEAL_TEXT);
            if (p && typeof p.then === 'function') { p.then(flash, function () { flash(false); }); return p; }
        } catch (e) { /* fall through */ }
        flash(false);
        return Promise.resolve(false);
    }
    // 3.46.0: copy the ready-to-send restore request from the restore card.
    let restoreSayTimer = 0;
    function copyRestoreText() {
        const flash = function (ok) {
            if (refs.srSay) refs.srSay.textContent = ok ? 'copied' : 'copy failed';
            if (restoreSayTimer) { try { clearTimeout(restoreSayTimer); } catch (e) { /* optional */ } }
            restoreSayTimer = setTimeout(function () { restoreSayTimer = 0; if (refs.srSay) refs.srSay.textContent = ''; }, 1900);
        };
        const rs = streakRestore(stats, readStreakLog(), dailyDayKey(), state.streakRestoreDay);
        const text = rs && rs.text ? rs.text : '';
        if (!text) { flash(false); return Promise.resolve(false); }
        try {
            const p = copyText(text);
            if (p && typeof p.then === 'function') { p.then(flash, function () { flash(false); }); return p; }
        } catch (e) { /* fall through */ }
        flash(false);
        return Promise.resolve(false);
    }
    // 3.47.0: copy the points by source card as plain text.
    let sourcesSayTimer = 0;
    function copySources() {
        const flash = function (ok) {
            if (refs.srcSay) refs.srcSay.textContent = ok ? 'copied' : 'copy failed';
            if (sourcesSayTimer) { try { clearTimeout(sourcesSayTimer); } catch (e) { /* optional */ } }
            sourcesSayTimer = setTimeout(function () { sourcesSayTimer = 0; if (refs.srcSay) refs.srcSay.textContent = ''; }, 1900);
        };
        const text = sourcesText(pointsBySource(Date.now()));
        if (!text) { flash(false); return Promise.resolve(false); }
        try {
            const p = copyText(text);
            if (p && typeof p.then === 'function') { p.then(flash, function () { flash(false); }); return p; }
        } catch (e) { /* fall through */ }
        flash(false);
        return Promise.resolve(false);
    }
    // 2.99.0: the weekly report card: the last 7 days of tasks and time saved
    // plus the points of the week. Simple only, like the report card of the
    // day. It also stores today's report so the week adds up day by day.
    function paintWeekCard() {
        if (!refs.weekCard) return;
        const signedOut = stats.signedIn === false;
        const today = todayKey();
        const rep = signedOut ? null : dayReport(stats, readActLog(), readRuns(), readClaims(), readPtsHistory(), today);
        if (rep && rep.ready) noteWeekDay(rep, today);
        const wk = signedOut ? null : weekReport(readWeekLog(), readPtsHistory(), today, rep);
        const show = !!wk && wk.ready;
        refs.weekCard.hidden = !show;
        if (!show) return;
        if (wk.pts != null) {
            refs.wrPtsStat.hidden = false;
            refs.wrPts.textContent = '+' + fmtPts(wk.pts) + ' pts';
        } else {
            refs.wrPtsStat.hidden = true;
        }
        refs.wrDoneStat.hidden = wk.actions <= 0;
        refs.wrSavedStat.hidden = wk.actions <= 0;
        refs.wrDone.textContent = String(wk.actions);
        refs.wrSaved.textContent = wk.savedText || '—';
        refs.weekCard.title = wk.text ? wk.text + (wk.dateLabel ? ' · ' + wk.dateLabel : '') : '';
    }
    // 3.5.0: the weekly report card: this week vs last week, the best day, the
    // streak and the goal tracker. Simple and Advanced.
    // 3.7.0: the card flips between the weekly and the monthly report, copies
    // the report as plain text and shows the goal in dollars when the live
    // catalog has a dollar rate.
    let weekRecapSig = '';
    let lastSummary = null;
    let wrCopyFlashUntil = 0;
    let resetArmUntil = 0;
    let resetArmTimer = 0;
    let wrCopyFlashText = '';
    let wrCopyTimer = 0;
    function recapData() {
        const signedOut = stats.signedIn === false;
        const today = todayKey();
        const hist = readPtsHistory();
        const dsDone = stats.dailySetDone != null && stats.dailySetMax != null && Number(stats.dailySetDone) >= Number(stats.dailySetMax);
        const doneToday = dailyDoneToday() || searchesLeft(stats) === 0 || dsDone || !!(stats.streakProtection && stats.streakProtection.todayDone);
        const info = signedOut ? null : streakInfo(stats, Date.now(), doneToday);
        const g = goalState;
        const couponPts = !signedOut && stats.coupon && Number(stats.coupon.points) > 0 ? Number(stats.coupon.points) : 0;
        const rate = catalogDollarRate(catalog);
        const goalIn = g ? { title: goalTitleLive(g), have: stats.points, need: goalPointsLive(g), pace: paceOf(hist, stats.today, today), coupon: couponPts, rate: rate } : null;
        const week = signedOut ? null : weekRecap(hist, today, info, goalIn);
        const wsNote = weekSummaryNote(week, state, dailyDayKey(), Date.now());
        if (wsNote) {
            state.weekSumDay = dailyDayKey();
            try { save(); } catch (e) { /* optional */ }
            try { notify('Rewards Automator', wsNote); } catch (e) { /* optional */ }
        }
        const weNote = weekEndNote(state, Date.now());
        if (weNote) {
            state.weekEndDay = String(typeof weekResetAt === 'function' ? weekResetAt(Date.now()) : 0);
            try { save(); } catch (e) { /* optional */ }
            try { notify('Rewards Automator', weNote); } catch (e) { /* optional */ }
        }
        const month = signedOut ? null : monthRecap(hist, today, info, goalIn);
        const year = signedOut ? null : yearRecap(hist, today, info, goalIn);
        const money = signedOut ? null : moneySummary(hist, today, stats, rate);
        const view = recapView === 'year' && year ? 'year' : (recapView === 'month' && month ? 'month' : 'week');
        return { signedOut: signedOut, today: today, hist: hist, week: week, month: month, year: year, money: money, view: view, rec: view === 'year' ? year : (view === 'month' ? month : week) };
    }
    function toggleRecapView() {
        recapView = recapView === 'week' ? 'month' : (recapView === 'month' ? 'year' : 'week');
        try { if (typeof GM_setValue === 'function') GM_setValue(RECAP_VIEW_KEY, recapView); } catch (e) { /* storage blocked */ }
        weekRecapSig = '';
        try { paintWeekRecap(); } catch (e) { /* optional */ }
    }
    function copyRecap() {
        const d = recapData();
        if (!d.rec) return Promise.resolve(false);
        const text = recapText(d.rec, readWeekLog(), d.money, d.view);
        const flash = function (ok) {
            wrCopyFlashUntil = Date.now() + 1800;
            wrCopyFlashText = ok ? 'copied' : 'failed';
            try { paintWeekRecap(); } catch (e) { /* optional */ }
            if (wrCopyTimer) { try { clearTimeout(wrCopyTimer); } catch (e) { /* optional */ } }
            wrCopyTimer = setTimeout(function () { wrCopyTimer = 0; try { paintWeekRecap(); } catch (e) { /* optional */ } }, 1900);
        };
        try {
            const p = copyText(text);
            if (p && typeof p.then === 'function') { p.then(flash, function () { flash(false); }); return p; }
        } catch (e) { /* fall through */ }
        flash(false);
        return Promise.resolve(false);
    }
    // 3.34.0: the summary card as an image (SVG, saved as PNG).
    function summaryCardSvg(d) {
        const o = d || {};
        const esc = function (v) { return String(v == null ? '' : v).replace(/[&<>"]/g, function (c) { return c === '&' ? '&amp;' : c === '<' ? '&lt;' : c === '>' ? '&gt;' : '&quot;'; }); };
        const rows = [
            [o.thisLabel || 'this month', o.thisPts != null ? '+' + fmtPts(o.thisPts) + ' pts' : '—'],
            [o.thisLabel === 'this year' ? 'last year' : (o.thisLabel === 'this month' ? 'last month' : 'last week'), o.prevPts != null ? '+' + fmtPts(o.prevPts) + ' pts' : '—'],
            ['best day', o.best && o.best.earned != null ? fmtPts(o.best.earned) + ' pts' : '—'],
            ['streak', o.streakDays != null ? o.streakDays + (Number(o.streakDays) === 1 ? ' day' : ' days') : '—']
        ];
        const rowSvg = rows.map(function (r, i) {
            return '<text x="40" y="' + (178 + i * 30) + '" fill="#9aa4b4" font-size="14" font-family="Segoe UI,Arial,sans-serif">' + esc(r[0]) + '</text>' +
                '<text x="360" y="' + (178 + i * 30) + '" text-anchor="end" fill="#f4efe2" font-size="15" font-weight="700" font-family="Segoe UI,Arial,sans-serif">' + esc(r[1]) + '</text>';
        }).join('');
        const goal = o.goalPct != null ? '<text x="40" y="330" fill="#e9b04a" font-size="13" font-weight="700" font-family="Segoe UI,Arial,sans-serif">goal ' + esc(o.goalPct) + '%</text>' : '';
        return '<svg xmlns="http://www.w3.org/2000/svg" width="400" height="356" viewBox="0 0 400 356">' +
            '<rect width="400" height="356" rx="18" fill="#15181d"/>' +
            '<text x="40" y="50" fill="#e9b04a" font-size="12" font-weight="700" letter-spacing="2" font-family="Segoe UI,Arial,sans-serif">REWARDS AUTOMATOR</text>' +
            '<text x="40" y="92" fill="#f4efe2" font-size="24" font-weight="700" font-family="Segoe UI,Arial,sans-serif">' + esc(o.title || 'Monthly report') + '</text>' +
            '<text x="40" y="120" fill="#9aa4b4" font-size="13" font-family="Segoe UI,Arial,sans-serif">' + esc(o.range || '') + '</text>' +
            rowSvg + goal + '</svg>';
    }
    function saveSummaryImage() {
        try {
            if (!lastSummary) return;
            const svg = summaryCardSvg(lastSummary);
            const blob = new Blob([svg], { type: 'image/svg+xml;charset=utf-8' });
            const url = URL.createObjectURL(blob);
            const img = new Image();
            img.onload = function () {
                try {
                    const cv = document.createElement('canvas');
                    cv.width = 800;
                    cv.height = 712;
                    const cx = cv.getContext('2d');
                    cx.drawImage(img, 0, 0, 800, 712);
                    cv.toBlob(function (png) {
                        try {
                            const a = document.createElement('a');
                            a.href = URL.createObjectURL(png);
                            a.download = 'rewards-' + todayKey() + '.png';
                            document.body.appendChild(a);
                            a.click();
                            a.remove();
                            setTimeout(function () { URL.revokeObjectURL(a.href); URL.revokeObjectURL(url); }, 1200);
                            flashStatus('Image saved');
                        } catch (e) { /* optional */ }
                    }, 'image/png');
                } catch (e) { /* optional */ }
            };
            img.onerror = function () { URL.revokeObjectURL(url); flashStatus('Image failed'); };
            img.src = url;
        } catch (e) { flashStatus('Image failed'); }
    }
    function paintWeekRecap() {
        if (!refs.weekRecap) return;
        const d = recapData();
        const rec = d.rec;
        const show = !!rec;
        refs.weekRecap.hidden = !show;
        if (!show) { weekRecapSig = ''; return; }
        const rep = dayReport(stats, readActLog(), readRuns(), readClaims(), d.hist, d.today);
        const log = readWeekLog();
        const wk = weekReport(log, d.hist, d.today, rep);
        const mo = monthReport(log, d.hist, d.today, rep);
        const yr = yearReport(log, d.hist, d.today, rep);
        const yearView = d.view === 'year';
        const monthView = d.view === 'month';
        const tasks = yearView ? yr : (monthView ? mo : wk);
        const best = yearView ? rec.bestMonth : rec.best;
        const flashOn = Date.now() < wrCopyFlashUntil;
        const sig = JSON.stringify([d.view, rec.range, rec.thisWeek, rec.lastWeek, rec.thisMonth, rec.lastMonth, rec.thisYear, rec.lastYear, rec.deltaText, rec.best, rec.bestMonth, rec.streakDays, rec.atRisk, rec.days7 ? rec.days7.map(function (x) { return x.earned; }) : null, rec.monthDays ? rec.monthDays.map(function (x) { return x.earned; }) : null, rec.yearMonths ? rec.yearMonths.map(function (x) { return x.earned; }) : null, rec.goal, state.weeklyTarget, d.money, tasks && tasks.actions, tasks && tasks.savedText, Date.now() < csvFlashUntil ? csvFlashText : '', flashOn ? wrCopyFlashText : '']);
        if (sig === weekRecapSig) return;
        weekRecapSig = sig;
        lastSummary = {
            title: yearView ? 'Yearly report' : (monthView ? 'Monthly report' : 'Weekly report'),
            range: rec.range || '',
            thisLabel: yearView ? 'this year' : (monthView ? 'this month' : 'this week'),
            thisPts: yearView ? rec.thisYear : (monthView ? rec.thisMonth : rec.thisWeek),
            prevPts: yearView ? rec.lastYear : (monthView ? rec.lastMonth : rec.lastWeek),
            best: best ? { earned: best.earned, label: best.label } : null,
            streakDays: rec.streakDays,
            goalPct: rec.goal && rec.goal.percent != null ? Math.round(Number(rec.goal.percent)) : null
        };
        refs.wrTitle.textContent = yearView ? 'Yearly report' : (monthView ? 'Monthly report' : 'Weekly report');
        refs.wrView.textContent = yearView ? 'week' : (monthView ? 'year' : 'month');
        refs.wrView.title = yearView ? 'Show the weekly report' : (monthView ? 'Show the yearly report' : 'Show the monthly report');
        refs.wrView.setAttribute('aria-label', yearView ? 'Show the weekly report' : (monthView ? 'Show the yearly report' : 'Show the monthly report'));
        refs.wrRange.textContent = rec.range;
        refs.wrDelta.textContent = rec.deltaText;
        refs.wrDelta.setAttribute('data-kind', rec.deltaKind);
        refs.wrThisLabel.textContent = yearView ? 'this year' : (monthView ? 'this month' : 'this week');
        refs.wrPrevLabel.textContent = yearView ? 'last year' : (monthView ? 'last month' : 'last week');
        refs.wrThis.textContent = '+' + fmtPts(yearView ? rec.thisYear : (monthView ? rec.thisMonth : rec.thisWeek)) + ' pts';
        refs.wrPrev.textContent = '+' + fmtPts(yearView ? rec.lastYear : (monthView ? rec.lastMonth : rec.lastWeek)) + ' pts';
        refs.wrBest.textContent = best ? fmtPts(best.earned) + ' pts' : '—';
        refs.wrBestLabel.textContent = best ? 'best · ' + best.label : (yearView ? 'best month' : 'best day');
        refs.wrStreak.textContent = rec.streakDays != null ? rec.streakDays + (rec.streakDays === 1 ? ' day' : ' days') : '—';
        refs.wrStreak.setAttribute('data-risk', rec.atRisk ? 'true' : 'false');
        if (rec.goal) {
            refs.wrGoal.setAttribute('data-kind', rec.goal.reached ? 'reached' : (rec.goal.reachedWithCoupon ? 'coupon' : 'open'));
            refs.wrGoalTitle.textContent = rec.goal.title;
            refs.wrGoalPct.textContent = rec.goal.pctText;
            refs.wrGoalFill.style.width = Math.max(0, Math.min(100, Math.round(rec.goal.percent))) + '%';
            refs.wrGoalLine.textContent = rec.goal.line;
            refs.wrGoalBtn.textContent = 'change goal';
        } else {
            refs.wrGoal.setAttribute('data-kind', 'none');
            refs.wrGoalTitle.textContent = 'no goal yet';
            refs.wrGoalPct.textContent = '';
            refs.wrGoalFill.style.width = '0%';
            refs.wrGoalLine.textContent = 'pick a reward to track it here';
            refs.wrGoalBtn.textContent = 'set goal';
        }
        const wt = weeklyTargetInfo(rec.thisWeek, state.weeklyTarget);
        const wtShow = wt.on && !yearView && !monthView;
        refs.wrTarget.hidden = !wtShow;
        if (wtShow) {
            refs.wrTarget.setAttribute('data-hit', wt.hit ? 'true' : 'false');
            refs.wrTargetPct.textContent = wt.pctText;
            refs.wrTargetFill.style.width = wt.pct + '%';
            refs.wrTargetLine.textContent = wt.line;
        }
        const tasksOn = !!(tasks && tasks.actions > 0);
        refs.wrTasks.hidden = !tasksOn;
        refs.wrTasks.textContent = tasksOn ? tasks.actions + (tasks.actions === 1 ? ' task done' : ' tasks done') + (tasks.savedText ? ' · ' + tasks.savedText + ' saved' : '') : '';
        refs.wrCopy.textContent = flashOn ? wrCopyFlashText : (yearView ? 'copy year' : (monthView ? 'copy month' : 'copy week'));
        refs.wrCopy.title = yearView ? 'Copy the yearly report' : (monthView ? 'Copy the monthly report' : 'Copy the weekly report');
        refs.wrCopy.setAttribute('aria-label', yearView ? 'Copy the yearly report' : (monthView ? 'Copy the monthly report' : 'Copy the weekly report'));
        refs.wrCopy.setAttribute('data-copied', flashOn ? (wrCopyFlashText === 'copied' ? 'yes' : 'no') : '');
        if (refs.wrSay) refs.wrSay.textContent = flashOn ? (wrCopyFlashText === 'copied' ? 'Report copied' : 'Copy failed') : '';
        refs.wrCsv.textContent = Date.now() < csvFlashUntil ? csvFlashText : 'export CSV';
        if (refs.wrMoney) {
            refs.wrMoney.hidden = !d.money;
            if (d.money) {
                refs.wrMoneyMonth.textContent = d.money.month ? d.money.month.text : '—';
                refs.wrMoneyWeek.textContent = d.money.week ? d.money.week.text : '—';
                refs.wrMoneyTotal.textContent = d.money.total ? d.money.total.text : '—';
                refs.wrMoneyRate.textContent = d.money.rate.text;
                refs.wrMoney.title = d.money.text;
            }
        }
        refs.weekRecap.title = rec.text + ' · ' + rec.range;
    }
    // 2.97.0: the Simple report card of the day: what was done today, the
    // points earned and the time saved. Advanced hides it (the Today's log
    // has the full list).
    function paintReportCard() {
        if (!refs.reportCard) return;
        const signedOut = stats.signedIn === false;
        const rep = signedOut ? null : dayReport(stats, readActLog(), readRuns(), readClaims(), readPtsHistory(), todayKey());
        const show = !!rep && rep.ready;
        refs.reportCard.hidden = !show;
        if (!show) return;
        refs.rcBadge.textContent = rep.dateLabel || '';
        if (rep.pts != null) {
            refs.rcPtsStat.hidden = false;
            refs.rcPts.textContent = '+' + fmtPts(rep.pts) + ' pts';
        } else {
            refs.rcPtsStat.hidden = true;
        }
        refs.rcDone.textContent = String(rep.actions);
        refs.rcSaved.textContent = rep.savedText || '—';
        refs.rcList.textContent = '';
        rep.items.forEach(function (it) {
            refs.rcList.appendChild(el('span', { class: 'rc-item', role: 'listitem', title: it.pts != null ? it.text + ' · ' + it.ptsText : it.text, 'data-pts': it.pts != null ? String(it.pts) : null },
                el('span', { text: it.text }),
                it.pts != null ? ' ' : null,
                it.pts != null ? el('b', { class: 'rc-pts', text: it.ptsText }) : null
            ));
        });
        refs.reportCard.title = rep.text || '';
        const flashOn = Date.now() < rcCopyFlashUntil;
        if (refs.rcCopy) {
            refs.rcCopy.textContent = flashOn ? rcCopyFlashText : 'copy report';
            refs.rcCopy.setAttribute('data-copied', flashOn ? (rcCopyFlashText === 'copied' ? 'yes' : 'no') : '');
        }
        if (refs.rcSay) refs.rcSay.textContent = flashOn ? (rcCopyFlashText === 'copied' ? 'Report copied' : 'Copy failed') : '';
    }
    // 3.0.0: the what's new note. It shows once per version, with the last
    // rounds in plain words, and stays hidden after the user clicks "got it".
    function whatsNewText() {
        return 'New in ' + VERSION + ': ' + WHATS_NEW.map(function (it) { return it.text; }).join(' · ');
    }
    function whatsNewDismissed() {
        return String(readJsonKey(WHATS_NEW_KEY, '') || '') === VERSION;
    }
    function dismissWhatsNew() {
        writeJsonKey(WHATS_NEW_KEY, VERSION);
        paintWhatsNew();
    }
    function paintWhatsNew() {
        if (!refs.whatsNew) return;
        refs.whatsNew.hidden = whatsNewDismissed();
    }
    // 3.0.1: light or dark theme. The tokens live on .wrap, so the card and the
    // floating chip change together. The choice is remembered in ra_theme_v1.
    function paintTheme() {
        const theme = themeOf(themeMode);
        if (refs.wrap) refs.wrap.setAttribute('data-theme', theme);
        if (refs.card) refs.card.setAttribute('data-theme', theme);
        if (refs.themeTxt) refs.themeTxt.textContent = theme;
        if (refs.themeBtn) {
            const label = theme === 'light' ? 'Switch to dark theme' : 'Switch to light theme';
            refs.themeBtn.setAttribute('aria-pressed', theme === 'light' ? 'true' : 'false');
            refs.themeBtn.title = label;
            refs.themeBtn.setAttribute('aria-label', label);
        }
    }
    function toggleTheme() {
        themeMode = nextTheme(themeMode);
        try { if (typeof GM_setValue === 'function') GM_setValue(THEME_KEY, themeMode); } catch (e) { /* storage blocked */ }
        render();
    }
    function paintGoalSelect() {
        if (!refs.goalSelect) return;
        const sig = catalog.map(function (it) { return it.id + ':' + it.points; }).join('|') + '#' + (goalState ? goalState.kind + ':' + goalState.id : '');
        if (sig !== goalSelSig) {
            goalSelSig = sig;
            const sel = refs.goalSelect;
            sel.textContent = '';
            const cur = goalState && goalState.kind === 'reward' ? goalState.id : '';
            catalog.forEach(function (it) {
                const opt = el('option', { value: 'r:' + it.id, text: it.title + ' · ' + fmtPts(it.points) + ' pts' });
                if (it.id === cur) opt.selected = true;
                sel.appendChild(opt);
            });
            if (!catalog.length) {
                const none = el('option', { value: '', text: 'catalog not loaded yet (open rewards.bing.com/redeem once)' });
                none.selected = !cur;
                sel.appendChild(none);
            }
            const copt = el('option', { value: 'custom', text: 'custom goal (own name and points)' });
            if (goalState && goalState.kind === 'custom') copt.selected = true;
            sel.appendChild(copt);
            if (refs.goalCustom) refs.goalCustom.hidden = sel.value !== 'custom';
        }
    }

