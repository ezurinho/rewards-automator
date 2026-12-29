    // ---- boot --------------------------------------------------------------
    // 3.0.8: the Edge extension popup reads the status and sends Start / Stop.
    function installExtHook() {
        if (typeof window === 'undefined' || !window.__RA_EXT__) return;
        window.__RA_EXT_HOOK__ = {
            status: function () {
                const recapInfo = function () {
                    const dsDone = stats.dailySetDone != null && stats.dailySetMax != null && Number(stats.dailySetDone) >= Number(stats.dailySetMax);
                    const doneToday = dailyDoneToday() || searchesLeft(stats) === 0 || dsDone || !!(stats.streakProtection && stats.streakProtection.todayDone);
                    return streakInfo(stats, Date.now(), doneToday);
                };
                const recapGoal = function () {
                    const g = (typeof goalState !== 'undefined' && goalState) ? goalState : null;
                    if (!g) return null;
                    const couponPts = stats.coupon && Number(stats.coupon.points) > 0 ? Number(stats.coupon.points) : 0;
                    return { title: goalTitleLive(g), have: stats.points, need: goalPointsLive(g), pace: paceOf(readPtsHistory(), stats.today, todayKey()), coupon: couponPts, rate: catalogDollarRate(catalog) };
                };
                return {
                    version: VERSION,
                    running: !!state.running,
                    paused: state.paused || '',
                    autoPaused: !!state.autoPaused,
                    autoDaily: !!state.autoDaily,
                    dailyOnly: !!state.dailyOnly,
                    workTab: !!state.workTab,
                    today: stats.today != null ? Number(stats.today) : null,
                    points: stats.points != null ? Number(stats.points) : null,
                    left: (typeof searchesLeft === 'function' ? searchesLeft(stats) : null),
                    leftPoints: (typeof searchPointsLeft === 'function' ? searchPointsLeft(stats) : null),
                    claimable: stats.claimable != null ? Number(stats.claimable) : null,
                    dailySetDone: stats.dailySetDone != null ? Number(stats.dailySetDone) : null,
                    dailySetMax: stats.dailySetMax != null ? Number(stats.dailySetMax) : null,
                    signedIn: stats.signedIn !== false,
                    streak: stats.streak != null ? Number(stats.streak) : null,
                    streakBest: (typeof streakBest === 'function' ? streakBest(readPtsHistory(), todayKey()) : null),
                    edge: !!(typeof EDGE_API !== 'undefined' && EDGE_API),
                    edgeBlocked: (typeof edgeBlockedNow === 'function' ? edgeBlockedNow() : false),
                    suspended: !!(typeof suspendedNow === 'function' && suspendedNow()),
                    warmup: (typeof warmupNow === 'function' ? warmupNow() : null),
                    daySearches: (typeof daySearches === 'function' ? daySearches() : null),
                    health: (typeof healthScore === 'function' ? healthScore(readJournal(), Date.now(), state) : null),
                    guard: (typeof streakGuard === 'function' && stats.signedIn !== false) ? (function () {
                        const dsDone = stats.dailySetDone != null && stats.dailySetMax != null && Number(stats.dailySetDone) >= Number(stats.dailySetMax);
                        const doneToday = dailyDoneToday() || searchesLeft(stats) === 0 || dsDone || !!(stats.streakProtection && stats.streakProtection.todayDone);
                        return streakGuard(stats, Date.now(), doneToday);
                    })() : null,
                    forecast: (typeof pointsForecast === 'function' && stats.signedIn !== false) ? pointsForecast(readPtsHistory(), todayKey(), stats.points, catalog) : null,
                    projection: (typeof pointsProjection === 'function' && stats.signedIn !== false) ? pointsProjection(readPtsHistory(), todayKey(), stats.points) : null,
                    sources: (typeof pointsBySource === 'function' && stats.signedIn !== false) ? pointsBySource(Date.now()) : null,
                    streakAlert: (typeof streakAlert === 'function' && stats.signedIn !== false) ? (function () {
                        const dsDone = stats.dailySetDone != null && stats.dailySetMax != null && Number(stats.dailySetDone) >= Number(stats.dailySetMax);
                        const doneToday = dailyDoneToday() || searchesLeft(stats) === 0 || dsDone || !!(stats.streakProtection && stats.streakProtection.todayDone);
                        return streakAlert(stats, Date.now(), doneToday);
                    })() : null,
                    quick: !!state.quickOnly,
                    streakRestore: (typeof streakRestore === 'function' && stats.signedIn !== false) ? streakRestore(stats, readStreakLog(), dailyDayKey(), state.streakRestoreDay) : null,
                    week: (typeof weekRecap === 'function' && stats.signedIn !== false) ? weekRecap(readPtsHistory(), todayKey(), recapInfo(), recapGoal()) : null,
                    month: (typeof monthRecap === 'function' && stats.signedIn !== false) ? monthRecap(readPtsHistory(), todayKey(), recapInfo(), recapGoal()) : null,
                    year: (typeof yearRecap === 'function' && stats.signedIn !== false) ? yearRecap(readPtsHistory(), todayKey(), recapInfo(), recapGoal()) : null,
                    weekDays: (function () {
                        if (typeof readWeekLog !== 'function') return {};
                        const log = readWeekLog();
                        const out = {};
                        Object.keys(log.days || {}).forEach(function (k) {
                            const row = log.days[k] || {};
                            out[k] = { actions: Math.max(0, Number(row.actions) || 0), savedSec: Math.max(0, Number(row.savedSec) || 0) };
                        });
                        return out;
                    })(),
                    money: (typeof moneySummary === 'function' && stats.signedIn !== false) ? moneySummary(readPtsHistory(), todayKey(), stats, catalogDollarRate(catalog)) : null,
                    whatsNew: WHATS_NEW.map(function (w) { return { v: w.v, text: w.text }; }),
                    goal: (function () {
                        const g = (typeof goalState !== 'undefined' && goalState) ? goalState : null;
                        if (!g || stats.signedIn === false || stats.points == null) return null;
                        const couponPts = stats.coupon && Number(stats.coupon.points) > 0 ? Number(stats.coupon.points) : 0;
                        const m = goalMath(stats.points, goalPointsLive(g), paceOf(readPtsHistory(), stats.today, todayKey()), couponPts);
                        if (!m) return null;
                        const fc = goalForecast(m, todayKey());
                        const rate = catalogDollarRate(catalog);
                        const money = rate && !m.reached ? worthText(m.missing, rate) : '';
                        return { title: goalTitleLive(g), missing: m.missing, need: m.need, percent: m.percent, reached: m.reached, forecast: fc ? fc.text : '', moneyText: money };
                    })(),
                    agent: (typeof agentStatus === 'function' ? agentStatus() : null),
                    repoAgent: (typeof RepoAgent !== 'undefined' && RepoAgent) ? (function () {
                        const rs = RepoAgent.status();
                        return { line: RepoAgent.line(), summary: typeof RepoAgent.status_summary === 'function' ? RepoAgent.status_summary() : '', hit_rate: rs.hit_rate, confidence: rs.confidence, wins: rs.wins, tries: rs.tries, blocked: rs.blocked.length };
                    })() : null,
                    quiet: (function () {
                        const now = Date.now();
                        const until = (typeof quietNow === 'function' ? quietNow(now, state) : 0);
                        return { on: !!state.quietHours, from: state.quietFrom, to: state.quietTo, active: !!until, until: until };
                    })(),
                    target: (function () {
                        const t = Math.max(0, Number(state.dailyTarget) || 0);
                        const hit = (typeof dailyTargetHit === 'function') ? dailyTargetHit(stats.today, t) : false;
                        return { on: t > 0, points: t, hit: !!hit };
                    })(),
                    weekend: (function () {
                        const now = Date.now();
                        const until = (typeof weekendOffNow === 'function' ? weekendOffNow(now, state) : 0);
                        return { on: !!state.weekendOff, active: !!until, until: until };
                    })(),
                    pausedUntil: Math.max(0, Number(state.pausedUntil) || 0),
                    pausedKind: state.pausedKind || '',
                    snoozeMin: clampInt(state.snoozeMin, 5, 720, 60),
                    tier: (typeof tierInfo === 'function' ? tierInfo(stats.tier, stats.tierLevel) : null),
                    tierNext: (typeof tierNext === 'function' ? tierNext(stats.tier, stats.month, stats.tierLevel) : null),
                    tierPerks: (typeof tierPerks === 'function' ? tierPerks(stats.tier, stats.tierLevel, stats.monthlyBonuses) : null),
                    plan: (typeof todayPlan === 'function' ? (function () { const p = todayPlan(stats, null); return { left: p.left, text: p.text, ready: p.ready }; })() : null),
                    stamps: (typeof stampLine === 'function' ? stampLine(stats.stamps) : null),
                    weekTarget: (function () {
                        const t = Math.max(0, Number(state.weeklyTarget) || 0);
                        const pts = (typeof weekPts === 'function') ? weekPts(readPtsHistory(), todayKey()) : null;
                        const hit = (typeof weeklyTargetHit === 'function') ? weeklyTargetHit(pts, t) : false;
                        return { on: t > 0, points: t, hit: !!hit, weekPoints: pts };
                    })(),
                    rate: (typeof rateToday === 'function' ? rateToday(Date.now()) : null),
                    eta: (typeof targetEta === 'function' ? targetEta(Date.now()) : null),
                    flat: (typeof flatDays === 'function' ? flatDays() : 0),
                    status: (typeof statusText === 'function' ? statusText() : ''),
                    at: stats.at || 0
                };
            },
            start: function () {
                if (state.autoPaused || !state.autoDaily) resumeAuto();
                if (!state.running && !state.dailyOnly) startRun();
                return true;
            },
            stop: function () { stopRun(); return true; },
            daily: function () { runDailyNow(); return true; },
            quick: function () { toggleQuickOnly(); return true; },
            restoreSeen: function () { dismissStreakRestore(); return true; },
            snooze: function () { snoozeAuto(); return true; },
            tomorrow: function () { pauseUntilTomorrow(); return true; },
            goal: function () { openGoalPicker(); return true; },
            back: function () { warmupStart('popup'); return true; },
            endWarmup: function () { warmupEnd(); return true; }
        };
    }
    function boot() {
        bootAt = Date.now();
        // 3.0.4: one line in the console so a user can see the script runs.
        try { console.log('[rewards-automator] v' + VERSION + ' running on ' + location.href); } catch (e) { /* optional */ }
        if (isWorkTab()) adoptWorkTab();
        if (!buildPanel()) return;
        // 3.48.0: the repo agent runs its light page cycle before the first paint.
        try { if (typeof RepoAgent !== 'undefined' && RepoAgent && typeof RepoAgent.maybe_run === 'function') RepoAgent.maybe_run(); } catch (e) { /* optional */ }
        if (typeof edgeBlockedNow === 'function' && edgeBlockedNow()) { render(); return; }
        // 2.22.0: saved settings take effect at open, without pressing anything.
        applySavedSettings(state);
        // 3.0.9: a suspended account stops everything at once. The banner stays
        // and nothing runs again.
        if (typeof suspendedNow === 'function') {
            const sus = suspendedNow();
            if (sus) { state.suspended = sus; state.autoPaused = true; state.autoDaily = false; state.running = false; state.dailyOnly = false; state.workTab = false; state.paused = 'suspended'; }
            else if (typeof suspendTextHit === 'function' && suspendTextHit(document.body ? document.body.innerText : '')) { markSuspended('page'); }
            if (state.suspended) { render(); installExtHook(); return; }
        }
        if (typeof startWarmupTimer === 'function') startWarmupTimer();
        if (!APP_VIEWER) { resumeFrameRun(); resumeHttpRun(); }
        applyPos();
        render();
        installExtHook();
        startRgbLoop();
        try {
            if (typeof window.BroadcastChannel === 'function') {
                const ch = new BroadcastChannel('rewards-automator');
                ch.onmessage = function (ev) {
                    const msg = ev && ev.data;
                    if (!msg) return;
                    if (msg.type === 'ping') {
                        state.workTabPing = Date.now();
                        // 2.61.0: a daily-only worker (Daily set, Explore, Visual
                        // Search) never turns into a search run from a ping.
                        if (state.workTab && !state.dailyOnly) { state.running = true; state.nextAt = Date.now() + 400; save(); }
                        render();
                    } else if (msg.type === 'closed') {
                        // 2.17.0: the worker finished and closed itself; drop the
                        // handle too so no hidden Bing window survives.
                        state.closeRequested = 0;
                        closeWorkTab();
                        pull();
                        render();
                    } else if (msg.type === 'state' && typeof msg.state === 'string') {
                        try { const next = JSON.parse(msg.state); if (next && typeof next === 'object') { state = Object.assign(loadState(), next); render(); } } catch (e) { /* keep */ }
                    }
                };
            }
        } catch (e) { /* no channel */ }
        // On a dashboard tab: when the work tab stops pinging for 46 s while the
        // run is still marked as running, the work tab died or was closed. The
        // dashboard cannot navigate itself, so it re-opens the ONE work tab,
        // which resumes the run from the shared state.
        if (!APP_VIEWER) wdOpenTimer = setInterval(function () {
            // 2.17.0: a worker that could not close itself (background tab opened
            // by the script manager) leaves closeRequested; close its handle now.
            if (!state.workTab) {
                pull();
                if (state.closeRequested) {
                    closeWorkTab();
                    state.closeRequested = 0;
                    save();
                    render();
                }
            }
            // 2.30.0: a Daily set worker that went silent (left Bing, dead tab, stuck
            // page) is reopened; the card they were visiting counts as a failed try.
            if (state.dailyOnly && !state.workTab && !state.running) {
                const dsp = state.workTabPing || 0;
                if (dsp && Date.now() - dsp > 35000) {
                    pull();
                    const dsx = state.dailySet && state.dailySet.date === dailyDayKey() ? state.dailySet : null;
                    if (dsx) {
                        if (dsx.current && dsx.current.id) {
                            dsx.tries = dsx.tries && typeof dsx.tries === 'object' ? dsx.tries : {};
                            dsx.tries[dsx.current.id] = (dsx.tries[dsx.current.id] || 0) + 1;
                            try { noteRetry('Daily set: ' + (dsx.current.title || 'card') + ' went silent, retry #' + dsx.tries[dsx.current.id]); } catch (e) { /* optional */ }
                        }
                        dsx.current = null;
                        dsx.nextClickAt = 0;
                        dsx.startedAt = Date.now();
                    }
                    const claimOnly = !dsx || dsx.finished || (dsx.giveUpAt && Date.now() < dsx.giveUpAt);
                    state.dailyOnlyAt = Date.now();
                    state.workTabPing = Date.now();
                    save();
                    if (claimOnly) openWorkTab(true, DAILY_URL); else openWorkTab();
                    render();
                }
            }
            if (!state.running || state.workTab || state.paused) return;
            const ping = state.workTabPing || 0;
            if (!ping || Date.now() - ping < 46000) return;
            pull();
            if (!state.running || state.workTab) return;
            pull();
            const opened = openWorkTab();
            if (!opened) state.workTabPing = Date.now();
            save();
            render();
        }, 5000);
        // 2.41.0: full auto on every Bing and Rewards tab. The run starts by
        // itself as soon as the numbers arrive, or with the plain daily plan
        // after a 9 s grace period when they do not; a verification pause
        // retries by itself after 10 minutes.
        if (!APP_VIEWER) autoTimer = setInterval(function () {
            autoRetryPaused(Date.now());
            if (typeof streakDailyDue === 'function' && streakDailyDue(Date.now())) { state.streakDailyAt = Date.now(); save(); runDailyNow(); }
            else if (autoStartDue(Date.now())) startRun();
            else if (typeof autoDailyDue === 'function' && autoDailyDue(Date.now())) startDailyOnly();
        }, 6000);
        if (!APP_VIEWER) setTimeout(function () {
            autoRetryPaused(Date.now());
            if (typeof streakDailyDue === 'function' && streakDailyDue(Date.now())) { state.streakDailyAt = Date.now(); save(); runDailyNow(); }
            else if (autoStartDue(Date.now())) startRun();
            else if (typeof autoDailyDue === 'function' && autoDailyDue(Date.now())) startDailyOnly();
        }, 2500);
        tick();
        if (timer) clearInterval(timer);
        timer = setInterval(function () { tick(); paintReset(); }, 1000);
        // 2.59.0: the Web Worker timer keeps the 1 s beat in a hidden tab.
        startTickWorker();
        if (wdTimer) clearInterval(wdTimer);
        wdTimer = setInterval(watchdog, 1000);
        if (statsTimer) clearInterval(statsTimer);
        statsTimer = setInterval(function () { refreshStats(false); }, 5000);
        setTimeout(function () { refreshStats(true); }, 800);
        document.addEventListener('visibilitychange', function () {
            if (!document.hidden) { tick(); refreshStats(false); checkUpdate(false); }
        });
        window.addEventListener('focus', function () { checkUpdate(false); });
        if (updateTimer) clearInterval(updateTimer);
        updateTimer = setInterval(function () { checkUpdate(false); }, UPDATE_EVERY_MS);
        setTimeout(function () { checkUpdate(false); }, 1500);
        if (agentTimer) clearInterval(agentTimer);
        agentTimer = setInterval(function () {
            if (typeof agentRoundDue === 'function' && agentRoundDue(Date.now())) { try { agentRunRound({}); } catch (e) { /* optional */ } }
            if (typeof agentSecondPassDue === 'function' && agentSecondPassDue(Date.now())) { try { agentSecondPass(); } catch (e) { /* optional */ } }
        }, 60000);
        setTimeout(function () {
            if (typeof agentRoundDue === 'function' && agentRoundDue(Date.now())) { try { agentRunRound({}); } catch (e) { /* optional */ } }
        }, 4500);
        // 3.1.0: the agent test hook for tools/agent-gate.mjs (real Edge headless).
        // 3.43.0: the test hook is only exposed when a gate sets window.__RA_GATE__.
        if (typeof window !== 'undefined' && window.__RA_GATE__ === true) {
            window.__RA_AGENT__ = {
                version: VERSION,
                gate: AGENT_GATE,
                render: render,
                agentRound: agentRound,
                agentGate: agentGate,
                agentApply: agentApply,
                agentRollback: agentRollback,
                agentRunRound: agentRunRound,
                agentStatus: agentStatus,
                repoAgent: RepoAgent,
                agentAttribution: agentAttribution,
                agentProbe: agentProbe,
                agentGuard: agentGuard,
                agentRoundDue: agentRoundDue,
                agentSecondPassDue: agentSecondPassDue,
                agentSecondPass: agentSecondPass,
                journalNote: journalNote,
                readJournal: readJournal,
                writeJournal: writeJournal,
                readMem: readAgentMem,
                writeMem: writeAgentMem,
                readCfg: readAgentCfg,
                writeCfg: writeAgentCfg,
                via: agentVia,
                earn: agentEarn,
                gap: agentGap,
                warmupNow: warmupNow,
                warmupStart: warmupStart,
                warmupEnd: warmupEnd,
                warmupDetectBack: warmupDetectBack,
                agentBackCheck: agentBackCheck,
                warmupBlocks: warmupBlocks,
                healthScore: healthScore,
                pointsForecast: pointsForecast,
                pointsProjection: pointsProjection,
                pointsBySource: pointsBySource,
                nextGiftCard: nextGiftCard,
                streakGuard: streakGuard,
                streakAlert: streakAlert,
                streakRestore: streakRestore,
                noteStreak: noteStreak,
                readStreakLog: readStreakLog,
                dismissStreakRestore: dismissStreakRestore,
                toggleQuickOnly: toggleQuickOnly,
                streakDailyDue: streakDailyDue,
                streakInfo: streakInfo,
                readPtsHistory: readPtsHistory,
                todayKey: todayKey,
                dailyDayKey: dailyDayKey,
                goalMath: goalMath,
                goalForecast: goalForecast,
                goalPointsLive: goalPointsLive,
                goalTitleLive: goalTitleLive,
                paceOf: paceOf,
                fmtPts: fmtPts,
                weekPts: weekPts,
                weekRecap: weekRecap,
                monthRecap: monthRecap,
                yearRecap: yearRecap,
                goalTracker: goalTracker,
                goalCelebrate: goalCelebrate,
                yearHeatmap: yearHeatmap,
                inQuietHours: inQuietHours,
                quietEndAt: quietEndAt,
                quietNow: quietNow,
                distractionPause: distractionPause,
                recapText: recapText,
                weekReport: weekReport,
                monthReport: monthReport,
                yearReport: yearReport,
                weekSummary: weekSummary,
                dayEarned: dayEarned,
                historyDays: historyDays,
                historyWeeks: historyWeeks,
                historySummary: historySummary,
                catalogDollarRate: catalogDollarRate,
                moneySummary: moneySummary,
                moneyRateText: moneyRateText,
                typingChunks: typingChunks,
                typingDelays: typingDelays,
                pickResultLink: pickResultLink,
                shouldScroll: shouldScroll,
                shouldOpenResult: shouldOpenResult,
                scrollSteps: scrollSteps,
                scrollPlan: scrollPlan,
                mousePath: mousePath,
                resultCount: resultCount,
                readDelay: readDelay,
                typingPlan: typingPlan,
                typoOf: typoOf,
                thinkingPause: thinkingPause,
                relatedQueries: relatedQueries,
                noteRelated: noteRelated,
                takeRelated: takeRelated,
                pickQueryNow: pickQueryNow,
                httpScrollUrl: httpScrollUrl,
                queryKey: queryKey,
                querySeen: querySeen,
                openGoalPicker: openGoalPicker,
                daySearchesLeft: daySearchesLeft,
                delayForNext: delayForNext,
                breakDelay: breakDelay,
                statusText: statusText,
                extStatus: function () { return (typeof window !== 'undefined' && window.__RA_EXT_HOOK__ && typeof window.__RA_EXT_HOOK__.status === 'function') ? window.__RA_EXT_HOOK__.status() : null; },
                dailyTargetHit: dailyTargetHit,
                weekendOffNow: weekendOffNow,
                quietWindowText: quietWindowText,
                quietPresetAt: quietPresetAt,
                QUIET_PRESETS: QUIET_PRESETS,
                pauseUntilTomorrow: pauseUntilTomorrow,
                autoRetryPaused: autoRetryPaused,
                fmtWait: fmtWait,
                formatDayTime: formatDayTime,
                snoozeAuto: snoozeAuto,
                pauseUntil: pauseUntil,
                SNOOZE_MS: SNOOZE_MS,
                weeklyTargetHit: weeklyTargetHit,
                weekResetAt: weekResetAt,
                settingsExport: settingsExport,
                settingsImport: settingsImport,
                SETTINGS_KEYS: SETTINGS_KEYS,
                GAP_PRESETS: GAP_PRESETS,
                gapPresetAt: gapPresetAt,
                gapPresetText: gapPresetText,
                SNOOZE_PRESETS: SNOOZE_PRESETS,
                snoozeMs: snoozeMs,
                snoozeLabel: snoozeLabel,
                snoozePresetAt: snoozePresetAt,
                parseCustomQueries: parseCustomQueries,
                WORD_PACKS: WORD_PACKS,
                wordPackWords: wordPackWords,
                wordPackAt: wordPackAt,
                tierInfo: tierInfo,
                tierNext: tierNext,
                tierPerks: tierPerks,
                streakRiskNote: streakRiskNote,
                stampLine: stampLine,
                streakBest: streakBest,
                leftTodayNote: leftTodayNote,
                quizNewNote: quizNewNote,
                targetDoneNote: targetDoneNote,
                levelUpNote: levelUpNote,
                doneChime: doneChime,
                chime: chime,
                travelHour: travelHour,
                weekSummaryNote: weekSummaryNote,
                weekEndNote: weekEndNote,
                summaryCardSvg: summaryCardSvg,
                streakMilestone: streakMilestone,
                goalNote: goalNote,
                testNotify: testNotify,
                runDoneText: runDoneText,
                weeklyTargetInfo: weeklyTargetInfo,
                resetSettings: resetSettings,
                state: state,
                stats: stats,
                suspendedNow: suspendedNow,
                refreshStats: refreshStats,
                fetchStatsApi: fetchStatsApi,
                fetchFlyoutStats: fetchFlyoutStats,
                fetchFlightStats: fetchFlightStats,
                fetchCatalog: fetchCatalog,
                maybeClaim: maybeClaim,
                maybeDailySet: maybeDailySet,
                completeDapiOffers: completeDapiOffers,
                httpPost: httpPost,
                gmRequestText: gmRequestText,
                runAppCommand: runAppCommand,
                sourcesText: sourcesText,
                goalMilestone: goalMilestone
            };
        }
        setTimeout(markVersionGood, 5000);
        window.addEventListener('resize', function () { applyPos(); render(); });
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', boot, { once: true });
    } else {
        boot();
    }
})();
