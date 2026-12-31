    // ---- 3.48.0: the repo agent ---------------------------------------------
    // The repo agent keeps the repo healthy on its own. It has no LLM and no
    // network. It runs the same loop as the ezur-bot research agent:
    // OBSERVE the repo, DECIDE with rules, ACT (safe, idempotent fixes) and
    // LEARN from memory (an action that failed twice is left alone).
    // The Node CLI tools/agent-cli.mjs imports this same core and keeps its
    // memory in .agent/memory.json. In the page the agent checks the running
    // version and keeps the same memory schema in GM storage (ra_repo_agent_mem_v1).
    // 3.49.0: the agent learns better and observes faster. Rates are
    // context-aware, recent outcomes weigh more, a failed kind keeps a streak
    // that resets on success, a blocked pair rests for a cooldown that grows
    // with each failure, the next open action is explored when the top one is
    // blocked, the userscript header and the Edge gate files are checked (and
    // fixed), the build check runs in memory and reads are cached.
    // 3.50.0: the agent checks the extension package (manifest, files, zip
    // entries and CRCs) and the CI workflow, fixes broken README links and a
    // broken workflow, tries a little-used action when a well-known one is
    // only slightly ahead, damps an action that just failed, fades old history
    // by time, tracks win streaks, prunes stale blocks and shows the per-scope
    // confidence in status.
    // 3.51.0: the agent checks the local links in the docs folder and fixes
    // them (a root-relative link becomes relative, a dead one turns into its
    // label), fades the retry penalty with time, records whether an act came
    // from exploration and rests exploration for 12 hours after two failed
    // tries, and keeps a test-count cache plus per-check timings so observation
    // is faster and easier to read.
    // 3.52.0: the agent watches the size of CHANGELOG.md and moves the oldest
    // rounds into docs/changelog-archive.md when it grows past 20,000 bytes,
    // caps exploration at 4 low-confidence tries per day and picks the
    // least-tried fresh kind, marks probes (retries after a cooldown) in the
    // history and status, and shows the previous observation summary plus the
    // last outcome in the observation.
    // 3.53.0: the agent checks .gitignore (required build and agent cache
    // lines) and the changelog archive header and intro, fixes both, reports a
    // delta against the previous observation (ok, total, failed added or
    // fixed, elapsed time), and fades a failure streak after 7 days so two
    // failures far apart no longer block an action.
    function createRepoAgent(env) {
        const E = env || {};
        const MODE = E.mode === 'browser' ? 'browser' : 'node';
        const MEMORY_VERSION = 1;
        const HISTORY_MAX = 200;
        const BLOCK_AFTER = 2;
        const RECENT_WINDOW = 10;
        const RECENT_DECAY = 0.8;
        const RECENT_HALF_LIFE_MS = 14 * 24 * 3600 * 1000;
        const COOLDOWN_MS = 6 * 3600 * 1000;
        const COOLDOWN_MAX_MS = 48 * 3600 * 1000;
        const RETRY_DAMPEN = 0.85;
        const RETRY_HALF_LIFE_MS = 24 * 3600 * 1000;
        const EXPLORE_TRIES = 6;
        const EXPLORE_MAX_TRIES = 1;
        const EXPLORE_RATIO = 0.85;
        const EXPLORE_FAIL_STREAK = 2;
        const EXPLORE_REST_MS = 12 * 3600 * 1000;
        const STALE_BLOCK_MS = 7 * 24 * 3600 * 1000;
        const CI_CACHE_FILE = '.agent/ci.json';
        const OBS_CACHE_FILE = '.agent/obs-cache.json';
        const CI_CACHE_MS = 15 * 60 * 1000;
        const CHANGELOG_MAX_BYTES = 20000;
        const CHANGELOG_TARGET_BYTES = 19000;
        const CHANGELOG_FILE = 'CHANGELOG.md';
        const ARCHIVE_FILE = 'docs/changelog-archive.md';
        const EXPLORE_DAILY_MAX = 4;
        const EXPLORE_WINDOW_MS = 24 * 3600 * 1000;
        const STREAK_FADE_MS = 7 * 24 * 3600 * 1000;
        const GITIGNORE_FILE = '.gitignore';
        const GITIGNORE_REQUIRED = ['node_modules/', 'dist/', 'desktop/lib/', '.agent/tests.json', '.agent/ci.json', '.agent/obs-cache.json', '.agent/memory.archive-*.json'];
        const MEMORY_FILE = '.agent/memory.json';
        const TESTS_FILE = '.agent/tests.json';
        const TEST_COMMAND = 'node --test tests/*.test.js';
        const WORKFLOW_FILE = '.github/workflows/check.yml';
        const WORKFLOW_TEMPLATE = [
            'name: check',
            '',
            'on:',
            '  push:',
            '    branches: [main]',
            '  pull_request:',
            '  workflow_dispatch:',
            '',
            'permissions:',
            '  contents: read',
            '',
            'concurrency:',
            '  group: check-${{ github.ref }}',
            '  cancel-in-progress: true',
            '',
            'jobs:',
            '  check:',
            '    runs-on: ubuntu-latest',
            '    timeout-minutes: 10',
            '    steps:',
            '      - uses: actions/checkout@3d3c42e5aac5ba805825da76410c181273ba90b1 # v7.0.1',
            '        with:',
            '          persist-credentials: false',
            '      - uses: actions/setup-node@8fccf151e3ba8038c300f83b40c8fd1e94f9c5ce # v7.2.0',
            '        with:',
            '          node-version: "22"',
            '      - name: Syntax check',
            '        run: node --check rewards-automator.user.js',
            '      - name: Verify SHA256SUMS.txt',
            '        run: sha256sum -c --ignore-missing SHA256SUMS.txt',
            '      - name: Verify release staging copies',
            '        run: |',
            '          cmp rewards-automator.user.js _rel/rewards-automator.user.js',
            '          cmp SHA256SUMS.txt _rel/SHA256SUMS.txt',
            '          (cd _rel && sha256sum -c SHA256SUMS.txt)',
            '      - name: Userscript header',
            '        run: |',
            "          header=$(sed -n '1,60p' rewards-automator.user.js)",
            "          printf '%s\\n' \"$header\" | grep -qx '// ==UserScript=='",
            "          printf '%s\\n' \"$header\" | grep -q '^// @name[[:space:]]'",
            "          printf '%s\\n' \"$header\" | grep -q '^// @version[[:space:]]'",
            "          printf '%s\\n' \"$header\" | grep -q '^// ==/UserScript=='",
            '      - name: Run tests',
            '        run: node --test tests/*.test.js',
            '',
            '  browser:',
            '    runs-on: ubuntu-latest',
            '    timeout-minutes: 10',
            '    steps:',
            '      - uses: actions/checkout@3d3c42e5aac5ba805825da76410c181273ba90b1 # v7.0.1',
            '        with:',
            '          persist-credentials: false',
            '      - uses: actions/setup-node@8fccf151e3ba8038c300f83b40c8fd1e94f9c5ce # v7.2.0',
            '        with:',
            '          node-version: "22"',
            '      - name: Install Playwright',
            '        run: npm install --no-save --no-package-lock playwright@1.66.1',
            '      - name: Install Chromium',
            '        run: npx playwright install --with-deps chromium',
            '      - name: Browser check',
            '        run: node tools/browser-check.mjs',
            ''
        ].join('\n');
        const KIND_TITLES = {
            fix_version: 'fix version copy',
            fix_whats_new: "sync what's new list",
            rebuild_userscript: 'rebuild userscript',
            fix_header: 'fix userscript header',
            refresh_extension: 'refresh extension package',
            fix_readme_truth: 'fix README facts',
            refresh_gates: 'refresh Edge gates',
            add_research_note: 'write the round research note',
            fix_english: 'fix English leftovers',
            fix_docs_links: 'fix docs links',
            fix_links: 'fix doc links',
            fix_workflow: 'fix CI workflow',
            archive_changelog: 'archive old changelog rounds',
            fix_gitignore: 'add missing ignore lines',
            fix_archive_intro: 'fix the changelog archive intro',
            refresh_tests: 'run the test suite',
            memory_health: 'check memory health'
        };
        const HEADER_FACTS = [
            { key: 'name', line: '// @name         Rewards Automator', value: 'Rewards Automator' },
            { key: 'namespace', line: '// @namespace    https://github.com/ezurinho/rewards-automator', value: 'https://github.com/ezurinho/rewards-automator' },
            { key: 'author', line: '// @author       ezurinho', value: 'ezurinho' },
            { key: 'updateURL', line: '// @updateURL    https://github.com/ezurinho/rewards-automator/releases/latest/download/rewards-automator.user.js', value: 'https://github.com/ezurinho/rewards-automator/releases/latest/download/rewards-automator.user.js' },
            { key: 'downloadURL', line: '// @downloadURL  https://github.com/ezurinho/rewards-automator/releases/latest/download/rewards-automator.user.js', value: 'https://github.com/ezurinho/rewards-automator/releases/latest/download/rewards-automator.user.js' },
            { key: 'supportURL', line: '// @supportURL   https://github.com/ezurinho/rewards-automator/issues', value: 'https://github.com/ezurinho/rewards-automator/issues' },
            { key: 'run-at', line: '// @run-at       document-idle', value: 'document-idle' },
            { key: 'noframes', line: '// @noframes', value: '' }
        ];
        const HEADER_EXTRA = [
            { key: 'match', value: 'https://www.bing.com/*' },
            { key: 'match', value: 'https://*.bing.com/*' },
            { key: 'match', value: 'https://rewards.bing.com/*' },
            { key: 'match', value: 'https://rewards.microsoft.com/*' },
            { key: 'grant', value: 'GM_getValue' },
            { key: 'grant', value: 'GM_setValue' },
            { key: 'grant', value: 'GM_xmlhttpRequest' }
        ];
        const ENGLISH_RE = /\b(?:el|la|los|las|una|uno|unos|unas|del|que|como|pero|muy|sobre|entre|hasta|desde|cuando|donde|todo|toda|todos|todas|esta|este|estos|estas|ese|esa|tiene|tienen|hacer|puede|pueden|tambien|funcion|pagina|dia|dias)\b|[áéíóúüñÁÉÍÓÚÜÑ¿¡]/i;
        const ENGLISH_FIX = [
            [/\btambién\b/gi, 'too'], [/\bfunción\b/gi, 'function'], [/\bpágina\b/gi, 'page'], [/\bdía\b/gi, 'day'], [/\bdías\b/gi, 'days'],
            [/\bsí\b/gi, 'yes'], [/\bestá\b/gi, 'is'], [/\bestán\b/gi, 'are'], [/\bmás\b/gi, 'more'], [/\bqué\b/gi, 'what'], [/\bcómo\b/gi, 'how'],
            [/\bcuándo\b/gi, 'when'], [/\bdónde\b/gi, 'where'], [/\bporque\b/gi, 'because'], [/\bpara\b/gi, 'for'], [/\bdesde\b/gi, 'from'],
            [/\bhasta\b/gi, 'until'], [/\bcuando\b/gi, 'when'], [/\bdonde\b/gi, 'where'], [/\bpero\b/gi, 'but'], [/\bmuy\b/gi, 'very'],
            [/\blos\b/gi, 'the'], [/\blas\b/gi, 'the'], [/\buna\b/gi, 'a'], [/\buno\b/gi, 'a'], [/\bdel\b/gi, 'of the'], [/\bel\b/gi, 'the'], [/\bla\b/gi, 'the'],
            [/\bque\b/gi, 'that'], [/\bcomo\b/gi, 'like'], [/\bsobre\b/gi, 'about'], [/\bentre\b/gi, 'between'], [/\btodo\b/gi, 'all'], [/\btoda\b/gi, 'all'],
            [/\btodos\b/gi, 'all'], [/\btodas\b/gi, 'all'], [/\beste\b/gi, 'this'], [/\besta\b/gi, 'this'], [/\bestos\b/gi, 'these'], [/\bestas\b/gi, 'these'],
            [/\bese\b/gi, 'that'], [/\besa\b/gi, 'that'], [/\btiene\b/gi, 'has'], [/\btienen\b/gi, 'have'], [/\bhacer\b/gi, 'do'], [/\bpuede\b/gi, 'can'], [/\bpueden\b/gi, 'can']
        ];

        function round4(n) {
            const v = Number(n);
            if (!Number.isFinite(v)) return 0;
            return Math.round(v * 10000) / 10000;
        }
        function nowMs() {
            try { return typeof E.now === 'function' ? (Number(E.now()) || Date.now()) : Date.now(); } catch (e) { return Date.now(); }
        }
        function iso(ms) {
            return new Date(ms == null ? nowMs() : ms).toISOString();
        }
        let readCache = null;
        function read(rel) {
            if (readCache && readCache.has(rel)) return readCache.get(rel);
            let v = null;
            try { v = typeof E.read === 'function' ? E.read(rel) : null; } catch (e) { v = null; }
            if (readCache) readCache.set(rel, v);
            return v;
        }
        function exists(rel) {
            try {
                if (typeof E.exists === 'function') return !!E.exists(rel);
                return read(rel) != null;
            } catch (e) { return false; }
        }
        function list(rel) {
            try { return typeof E.list === 'function' ? (E.list(rel) || []) : []; } catch (e) { return []; }
        }
        function run(cmd, args, opts) {
            if (MODE !== 'node' || typeof E.run !== 'function') return { ok: false, code: -1, out: '', err: 'commands are not available here' };
            try { return E.run(cmd, args, opts || {}); } catch (e) { return { ok: false, code: -1, out: '', err: String(e && e.message || e) }; }
        }
        function sha256(rel) {
            try { return typeof E.sha256 === 'function' ? E.sha256(rel) : null; } catch (e) { return null; }
        }
        function escapeRe(s) { return String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); }
        function statOf(rel) {
            try {
                if (typeof E.stat === 'function') {
                    const st = E.stat(rel);
                    if (st && typeof st === 'object') return { size: Number(st.size) || 0, mtimeMs: Number(st.mtimeMs) || 0 };
                }
            } catch (e) { /* no stat here */ }
            return null;
        }

        function freshMemory() {
            return { version: MEMORY_VERSION, stats: {}, blocked: [], history: [] };
        }
        function readMemoryRaw() {
            try { return typeof E.readMemoryRaw === 'function' ? E.readMemoryRaw() : null; } catch (e) { return null; }
        }
        function parseMemory(raw) {
            if (raw == null || raw === '') return null;
            if (typeof raw === 'object') return raw;
            try { const v = JSON.parse(String(raw)); return v && typeof v === 'object' ? v : null; } catch (e) { return null; }
        }
        function normalizeContexts(raw) {
            const out = {};
            if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return out;
            Object.keys(raw).forEach(function (ctx) {
                const c = raw[ctx];
                if (!c || typeof c !== 'object') return;
                const wins = Math.max(0, Math.floor(Number(c.wins) || 0));
                const losses = Math.max(0, Math.floor(Number(c.losses) || 0));
                const tries = Math.max(wins + losses, Math.floor(Number(c.tries) || 0));
                out[ctx] = {
                    wins: wins,
                    losses: losses,
                    tries: tries,
                    streak: Math.max(0, Math.floor(Number(c.streak) || 0)),
                    win_streak: Math.max(0, Math.floor(Number(c.win_streak) || 0)),
                    last: typeof c.last === 'string' ? c.last : ''
                };
            });
            return out;
        }
        function normalizeMemory(m) {
            const src = m && typeof m === 'object' ? m : {};
            const out = freshMemory();
            const stats = src.stats && typeof src.stats === 'object' && !Array.isArray(src.stats) ? src.stats : {};
            Object.keys(stats).forEach(function (k) {
                const s = stats[k];
                if (!s || typeof s !== 'object') return;
                const wins = Math.max(0, Math.floor(Number(s.wins) || 0));
                const losses = Math.max(0, Math.floor(Number(s.losses) || 0));
                const tries = Math.max(wins + losses, Math.floor(Number(s.tries) || 0));
                out.stats[k] = {
                    wins: wins,
                    losses: losses,
                    tries: tries,
                    streak: Math.max(0, Math.floor(Number(s.streak) || 0)),
                    win_streak: Math.max(0, Math.floor(Number(s.win_streak) || 0)),
                    last: typeof s.last === 'string' ? s.last : '',
                    contexts: normalizeContexts(s.contexts)
                };
            });
            const seen = {};
            (Array.isArray(src.blocked) ? src.blocked : []).forEach(function (b) {
                if (!b || typeof b !== 'object') return;
                const kind = String(b.kind || '');
                const context = String(b.context == null ? '' : b.context);
                const failures = Math.floor(Number(b.failures) || 0);
                if (!kind || failures < BLOCK_AFTER) return;
                const key = kind + '|' + context;
                if (seen[key]) return;
                seen[key] = true;
                const item = { kind: kind, context: context, failures: failures, since: typeof b.since === 'string' && b.since ? b.since : iso() };
                if (typeof b.until === 'string' && b.until) item.until = b.until;
                out.blocked.push(item);
            });
            (Array.isArray(src.history) ? src.history : []).forEach(function (h) {
                if (!h || typeof h !== 'object' || !h.kind) return;
                const item = {
                    ts: typeof h.ts === 'string' && h.ts ? h.ts : iso(),
                    kind: String(h.kind),
                    context: String(h.context == null ? '' : h.context),
                    score: round4(Number(h.score) || 0),
                    ok: h.ok === true,
                    detail: String(h.detail == null ? '' : h.detail).slice(0, 200)
                };
                if (h.explored === true) {
                    item.explored = true;
                    if (h.explore_reason === 'low_confidence' || h.explore_reason === 'blocked_top') item.explore_reason = h.explore_reason;
                }
                if (h.probe === true) item.probe = true;
                out.history.push(item);
            });
            if (out.history.length > HISTORY_MAX) out.history = out.history.slice(-HISTORY_MAX);
            return out;
        }
        function loadMemory() {
            return normalizeMemory(parseMemory(readMemoryRaw()) || freshMemory());
        }
        function saveMemory(m) {
            const text = JSON.stringify(normalizeMemory(m), null, 2) + '\n';
            try {
                if (typeof E.writeMemoryRaw === 'function') return E.writeMemoryRaw(text) !== false;
            } catch (e) { return false; }
            return false;
        }
        function laplace(wins, losses) {
            const w = Math.max(0, Number(wins) || 0);
            const l = Math.max(0, Number(losses) || 0);
            return (w + 1) / (w + l + 2);
        }
        function kindRate(mem, kind) {
            const s = mem && mem.stats ? mem.stats[kind] : null;
            return s ? laplace(s.wins, s.losses) : 0.5;
        }
        function contextStats(mem, kind, context) {
            const s = mem && mem.stats ? mem.stats[kind] : null;
            if (!s || !s.contexts || !context) return null;
            const c = s.contexts[context];
            if (!c || (Number(c.wins) + Number(c.losses)) <= 0) return null;
            return { wins: c.wins, losses: c.losses };
        }
        function contextRate(mem, kind, context) {
            const c = contextStats(mem, kind, context);
            return c ? laplace(c.wins, c.losses) : kindRate(mem, kind);
        }
        function recentRate(mem, kind, context) {
            const hist = mem && Array.isArray(mem.history) ? mem.history : [];
            const now = nowMs();
            function calc(useContext) {
                let sum = 0;
                let wins = 0;
                let n = 0;
                for (let i = hist.length - 1; i >= 0 && n < RECENT_WINDOW; i -= 1) {
                    const h = hist[i];
                    if (!h || h.kind !== kind) continue;
                    if (useContext && h.context !== context) continue;
                    let age = 0;
                    const t = Date.parse(h.ts);
                    if (Number.isFinite(t)) age = Math.max(0, now - t);
                    const w = Math.pow(RECENT_DECAY, n) * Math.pow(0.5, age / RECENT_HALF_LIFE_MS);
                    sum += w;
                    if (h.ok === true) wins += w;
                    n += 1;
                }
                return n ? (wins + 1) / (sum + 2) : null;
            }
            if (context) {
                const own = calc(true);
                if (own != null) return own;
            }
            const all = calc(false);
            return all != null ? all : 0.5;
        }
        function lastOutcome(mem, kind, context) {
            const hist = mem && Array.isArray(mem.history) ? mem.history : [];
            for (let i = hist.length - 1; i >= 0; i -= 1) {
                const h = hist[i];
                if (h && h.kind === kind && h.context === context) return h;
            }
            return null;
        }
        function retryDampen(last, atMs) {
            if (!last || last.ok === true) return 1;
            const t = Date.parse(last.ts);
            let age = 0;
            if (Number.isFinite(t)) age = Math.max(0, (atMs == null ? nowMs() : atMs) - t);
            return 1 - (1 - RETRY_DAMPEN) * Math.pow(0.5, age / RETRY_HALF_LIFE_MS);
        }
        function effectiveRate(mem, kind, context) {
            const kr = kindRate(mem, kind);
            const cs = contextStats(mem, kind, context);
            const blend = cs ? (kr + laplace(cs.wins, cs.losses)) / 2 : kr;
            return 0.5 * blend + 0.5 * recentRate(mem, kind, context);
        }
        function confidenceOf(tries) {
            const t = Math.max(0, Number(tries) || 0);
            return t / (t + 4);
        }
        function statusFrom(mem) {
            const m = mem || freshMemory();
            let wins = 0;
            let tries = 0;
            const perKind = {};
            Object.keys(m.stats || {}).forEach(function (k) {
                const s = m.stats[k] || {};
                const w = Math.max(0, Number(s.wins) || 0);
                const l = Math.max(0, Number(s.losses) || 0);
                const t = Math.max(0, Number(s.tries) || 0);
                wins += w;
                tries += t;
                const ctxDetail = {};
                Object.keys(s.contexts || {}).forEach(function (ctx) {
                    const cs = s.contexts[ctx] || {};
                    const cw = Math.max(0, Number(cs.wins) || 0);
                    const cl = Math.max(0, Number(cs.losses) || 0);
                    const ct = Math.max(0, Number(cs.tries) || 0);
                    ctxDetail[ctx] = {
                        wins: cw,
                        losses: cl,
                        tries: ct,
                        last: cs.last || '',
                        rate: round4(laplace(cw, cl)),
                        recent_rate: round4(recentRate(m, k, ctx)),
                        confidence: round4(confidenceOf(ct)),
                        streak: Math.max(0, Math.floor(Number(cs.streak) || 0)),
                        win_streak: Math.max(0, Math.floor(Number(cs.win_streak) || 0))
                    };
                });
                perKind[k] = {
                    wins: w,
                    losses: l,
                    tries: t,
                    last: s.last || '',
                    rate: round4(laplace(w, l)),
                    hit_rate: (w + l) > 0 ? round4(w / (w + l)) : 0,
                    recent_rate: round4(recentRate(m, k)),
                    confidence: round4(confidenceOf(t)),
                    streak: Math.max(0, Math.floor(Number(s.streak) || 0)),
                    win_streak: Math.max(0, Math.floor(Number(s.win_streak) || 0)),
                    contexts: Object.keys(s.contexts || {}).length,
                    contexts_detail: ctxDetail
                };
            });
            let expTries = 0;
            let expWins = 0;
            let probeTries = 0;
            let probeWins = 0;
            m.history.forEach(function (h) {
                if (h && h.explored === true) {
                    expTries += 1;
                    if (h.ok === true) expWins += 1;
                }
                if (h && h.probe === true) {
                    probeTries += 1;
                    if (h.ok === true) probeWins += 1;
                }
            });
            return {
                hit_rate: tries > 0 ? round4(wins / tries) : 0,
                wins: wins,
                tries: tries,
                confidence: round4(confidenceOf(tries)),
                per_kind: perKind,
                blocked: (m.blocked || []).slice(),
                explored: { tries: expTries, wins: expWins, hit_rate: expTries > 0 ? round4(expWins / expTries) : 0 },
                probes: { tries: probeTries, wins: probeWins, hit_rate: probeTries > 0 ? round4(probeWins / probeTries) : 0 },
                last: m.history.length ? m.history[m.history.length - 1] : null
            };
        }
        function hitRate() {
            return statusFrom(loadMemory()).hit_rate;
        }
        function statusSummary(mem) {
            const st = statusFrom(mem);
            const parts = Object.keys(st.per_kind).map(function (k) {
                const p = st.per_kind[k];
                return k + ' ' + p.wins + '/' + p.tries + ' (conf ' + Math.round(p.confidence * 100) + '%)';
            });
            return 'confidence ' + Math.round(st.confidence * 100) + '%' + (parts.length ? ' · ' + parts.join(' · ') : '');
        }
        function lineFor(mem, title) {
            const st = statusFrom(mem);
            const name = title || (st.last && st.last.kind ? (KIND_TITLES[st.last.kind] || st.last.kind) : 'nothing to do');
            return 'agent: ' + name + ' · hit rate ' + Math.round(st.hit_rate * 100) + '% (' + st.wins + '/' + st.tries + ') · ' + st.blocked.length + ' blocked';
        }
        function line() {
            return lineFor(loadMemory(), '');
        }

        // ---- observation helpers ------------------------------------------
        function versionOf() {
            if (typeof E.version === 'function') {
                try { const v = E.version(); if (v) return String(v); } catch (e) { /* fall through */ }
            }
            const src = read('src/10-constants.js') || '';
            const m = src.match(/const VERSION = '([0-9][0-9.]*)';/);
            return m ? m[1] : '';
        }
        function parseWhatsNew(text) {
            const out = [];
            if (!text) return out;
            const m = String(text).match(/const WHATS_NEW = \[([\s\S]*?)\];/);
            if (!m) return out;
            const re = /\{\s*v:\s*'([^']+)',\s*text:\s*'([^']*)'\s*\}/g;
            let x;
            while ((x = re.exec(m[1]))) out.push({ v: x[1], text: x[2] });
            return out;
        }
        function parseFallbackWhatsNew(text) {
            const out = [];
            if (!text) return out;
            const m = String(text).match(/const FALLBACK_WHATS_NEW = \[([\s\S]*?)\];/);
            if (!m) return out;
            const re = /\{\s*v:\s*'([^']+)',\s*text:\s*'([^']*)'\s*\}/g;
            let x;
            while ((x = re.exec(m[1]))) out.push({ v: x[1], text: x[2] });
            return out;
        }
        function countTests(cache) {
            let n = 0;
            const files = list('tests').filter(function (f) { return /\.test\.js$/.test(f); });
            const prev = cache && cache.prev && cache.prev.tests && typeof cache.prev.tests === 'object' ? cache.prev.tests : {};
            const next = {};
            let cached = 0;
            let readFiles = 0;
            files.forEach(function (f) {
                const rel = 'tests/' + f;
                const st = statOf(rel);
                const p = prev[f];
                if (st && p && Number(p.size) === st.size && Number(p.mtimeMs) === st.mtimeMs && p.count != null) {
                    const c = Math.max(0, Math.floor(Number(p.count) || 0));
                    next[f] = { size: st.size, mtimeMs: st.mtimeMs, count: c };
                    n += c;
                    cached += 1;
                } else {
                    const t = read(rel) || '';
                    const m = t.match(/^test\s*\(/gm);
                    const c = m ? m.length : 0;
                    next[f] = { size: st ? st.size : null, mtimeMs: st ? st.mtimeMs : null, count: c };
                    n += c;
                    readFiles += 1;
                }
            });
            if (cache) {
                cache.next = { version: 1, tests: next };
                cache.stats = { files: files.length, cached: cached, read: readFiles };
            }
            return n;
        }
        function checkVersion(version) {
            const bad = [];
            function want(file, re, label) {
                const t = read(file);
                if (t == null) { bad.push({ file: file, found: 'missing', want: version, at: label }); return; }
                const m = t.match(re);
                const got = m ? m[1] : '';
                if (got !== version) bad.push({ file: file, found: got || 'not found', want: version, at: label });
            }
            want('src/00-header.js', /@version\s+([0-9][0-9.]*)/, 'header');
            want('src/10-constants.js', /const VERSION = '([0-9][0-9.]*)';/, 'VERSION');
            {
                const t = read('extension/manifest.json');
                let got = '';
                try { got = t ? String(JSON.parse(t).version || '') : ''; } catch (e) { got = 'bad json'; }
                if (got !== version) bad.push({ file: 'extension/manifest.json', found: got || 'missing', want: version, at: 'version' });
            }
            want('extension/shim.js', /globalThis\.__RA_EXT__ = '([0-9][0-9.]*)';/, '__RA_EXT__');
            want('extension/popup.html', /id="ver">v([0-9][0-9.]*)</, 'ver');
            want('extension/popup.html', /id="upd">v([0-9][0-9.]*)</, 'upd');
            want('extension/popup.html', /id="updateLine">v([0-9][0-9.]*)</, 'updateLine');
            want('extension/popup.js', /let version = '([0-9][0-9.]*)';/, 'version');
            want('extension/update.js', /let version = '([0-9][0-9.]*)';/, 'version');
            want('extension/background.js', /Rewards Automator ([0-9][0-9.]*) - Edge extension background/, 'header');
            want('extension/bridge.js', /Rewards Automator ([0-9][0-9.]*) - Edge extension content script/, 'header');
            return { name: 'version', ok: bad.length === 0, detail: JSON.stringify({ version: version, bad: bad }) };
        }
        function checkWhatsNew(version) {
            const whats = parseWhatsNew(read('src/10-constants.js') || '');
            const fallback = parseFallbackWhatsNew(read('extension/popup.js') || '');
            const issues = [];
            if (whats.length !== 3) issues.push('whats_new_count_' + whats.length);
            if (!whats.length || whats[0].v !== version) issues.push('whats_new_top');
            whats.forEach(function (w, i) { if (!w.text) issues.push('whats_new_text_' + i); });
            if (fallback.length !== whats.length) issues.push('popup_count_' + fallback.length);
            for (let i = 0; i < Math.max(whats.length, fallback.length); i += 1) {
                const a = whats[i] || {};
                const b = fallback[i] || {};
                if (a.v !== b.v || a.text !== b.text) { issues.push('popup_' + i); break; }
            }
            const note = whats.length ? ('New in ' + version + ': ' + whats.map(function (w) { return w.text; }).join(' · ')) : '';
            if (note.length > 160) issues.push('note_too_long_' + note.length);
            return { name: 'whats_new', ok: issues.length === 0, detail: JSON.stringify({ issues: issues, top: whats[0] || null, note: note.length }) };
        }
        function checkWhatsNewBundle(version) {
            let list = [];
            try { list = typeof E.whatsNew === 'function' ? E.whatsNew() : []; } catch (e) { list = []; }
            if (!Array.isArray(list)) list = [];
            const issues = [];
            if (list.length !== 3) issues.push('whats_new_count_' + list.length);
            if (!list.length || !list[0] || list[0].v !== version) issues.push('whats_new_top');
            list.forEach(function (w, i) { if (!w || !w.text) issues.push('whats_new_text_' + i); });
            const note = list.length ? ('New in ' + version + ': ' + list.map(function (w) { return w && w.text; }).join(' · ')) : '';
            if (note.length > 160) issues.push('note_too_long_' + note.length);
            return { name: 'whats_new', ok: issues.length === 0, detail: JSON.stringify({ issues: issues, top: list[0] || null, note: note.length, source: 'bundle' }) };
        }
        function checkBuild() {
            const rootText = read('rewards-automator.user.js');
            const extText = read('extension/rewards-automator.user.js');
            const copyOk = rootText != null && extText != null && rootText === extText;
            let runOk = false;
            let info = '';
            // 3.49.0: join the src/ modules in memory, like tools/build-userscript.mjs.
            // This is faster than starting a Node child process on every observe.
            const names = list('src').filter(function (f) { return /\.js$/.test(f); }).sort();
            let built = null;
            if (names.length >= 2) {
                const parts = names.map(function (f) { return read('src/' + f); });
                if (parts.every(function (p) { return typeof p === 'string'; })) built = parts.join('');
            }
            if (built != null) {
                runOk = rootText === built;
                info = runOk ? ('matches src/ (' + names.length + ' modules)') : 'rewards-automator.user.js is stale: run node tools/build-userscript.mjs';
            } else if (MODE === 'node' && typeof E.run === 'function') {
                const r = run('node', ['tools/build-userscript.mjs', '--check']);
                runOk = !!r.ok;
                info = String(r.ok ? r.out : (r.err || r.out || 'failed')).trim().slice(0, 200);
            } else {
                runOk = copyOk;
                info = 'browser mode: the build is not reachable';
            }
            return { name: 'build', ok: runOk && copyOk, detail: JSON.stringify({ check: runOk, copy: copyOk, info: info }) };
        }
        function headerBlock(text) {
            const s = String(text || '');
            const start = s.indexOf('// ==UserScript==');
            if (start < 0) return null;
            const close = '// ==/UserScript==';
            const end = s.indexOf(close, start);
            if (end < 0) return null;
            return { start: start, end: end + close.length, text: s.slice(start, end + close.length) };
        }
        function headerValue(line) {
            return String(line || '').replace(/^\/\/\s*@\S+\s*/, '').trim();
        }
        function headerIssues(text) {
            const issues = [];
            const block = headerBlock(text);
            if (!block) return ['header_block'];
            const lines = block.text.split('\n').map(function (l) { return l.trim(); });
            HEADER_FACTS.forEach(function (f) {
                const hit = lines.filter(function (l) { return new RegExp('^// @' + escapeRe(f.key) + '(\\s|$)').test(l); })[0];
                if (!hit) issues.push('missing:' + f.key);
                else if (headerValue(hit) !== f.value) issues.push('wrong:' + f.key);
            });
            HEADER_EXTRA.forEach(function (x) {
                const want = new RegExp('^// @' + escapeRe(x.key) + '\\s+' + escapeRe(x.value) + '$');
                if (!lines.some(function (l) { return want.test(l); })) issues.push('missing:' + x.key + ':' + x.value);
            });
            return issues;
        }
        function checkHeader() {
            const text = read('src/00-header.js');
            if (text == null) return { name: 'header', ok: false, detail: JSON.stringify({ issues: ['missing_src_header'] }) };
            const issues = headerIssues(text);
            return { name: 'header', ok: issues.length === 0, detail: JSON.stringify({ issues: issues }) };
        }
        function checkGates(version) {
            const issues = [];
            [['agent-gate.json', 'agent'], ['popup-gate.json', 'popup']].forEach(function (pair) {
                const t = read(pair[0]);
                if (t == null) { issues.push(pair[1] + ':missing'); return; }
                let j = null;
                try { j = JSON.parse(t); } catch (e) { issues.push(pair[1] + ':bad_json'); return; }
                if (!j || typeof j !== 'object') { issues.push(pair[1] + ':bad_json'); return; }
                if (j.version !== version) issues.push(pair[1] + ':version:' + String(j.version || 'none'));
                if (j.ok !== true) issues.push(pair[1] + ':not_ok');
                const bad = (Array.isArray(j.checks) ? j.checks : []).filter(function (c) { return !c || c.ok !== true; });
                if (bad.length) issues.push(pair[1] + ':failed:' + bad.map(function (c) { return c && c.name; }).join(','));
            });
            return { name: 'gates', ok: issues.length === 0, detail: JSON.stringify({ issues: issues }) };
        }
        let crcTable = null;
        function crc32(buf) {
            if (!crcTable) {
                crcTable = new Uint32Array(256);
                for (let n = 0; n < 256; n += 1) {
                    let c = n;
                    for (let k = 0; k < 8; k += 1) c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
                    crcTable[n] = c >>> 0;
                }
            }
            let c = 0xffffffff;
            for (let i = 0; i < buf.length; i += 1) c = crcTable[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
            return (c ^ 0xffffffff) >>> 0;
        }
        function zipEntries(buf) {
            if (!buf || typeof buf.readUInt32LE !== 'function' || buf.length < 22) return null;
            let eocd = -1;
            const min = Math.max(0, buf.length - 65557);
            for (let i = buf.length - 22; i >= min; i -= 1) {
                if (buf.readUInt32LE(i) === 0x06054b50) { eocd = i; break; }
            }
            if (eocd < 0) return null;
            const count = buf.readUInt16LE(eocd + 10);
            let off = buf.readUInt32LE(eocd + 16);
            const out = {};
            for (let n = 0; n < count; n += 1) {
                if (off + 46 > buf.length || buf.readUInt32LE(off) !== 0x02014b50) return null;
                const crc = buf.readUInt32LE(off + 16);
                const nameLen = buf.readUInt16LE(off + 28);
                const extraLen = buf.readUInt16LE(off + 30);
                const commentLen = buf.readUInt16LE(off + 32);
                if (off + 46 + nameLen > buf.length) return null;
                const name = buf.slice(off + 46, off + 46 + nameLen).toString('utf8');
                out[name] = crc >>> 0;
                off += 46 + nameLen + extraLen + commentLen;
            }
            return out;
        }
        function extensionFiles() {
            const files = [];
            function collect(dir, prefix) {
                list(dir).slice().sort().forEach(function (f) {
                    const rel = prefix ? prefix + '/' + f : f;
                    const sub = list(dir + '/' + f);
                    if (sub && sub.length) collect(dir + '/' + f, rel);
                    else files.push(rel);
                });
            }
            collect('extension', '');
            return files;
        }
        function readBytes(rel) {
            try { return typeof E.readBytes === 'function' ? E.readBytes(rel) : null; } catch (e) { return null; }
        }
        function checkExtension(version) {
            const issues = [];
            const mtext = read('extension/manifest.json');
            if (mtext == null) issues.push('manifest:missing');
            let manifest = null;
            try { manifest = mtext ? JSON.parse(mtext) : null; } catch (e) { manifest = null; issues.push('manifest:bad_json'); }
            if (manifest && typeof manifest === 'object') {
                if (manifest.manifest_version !== 3) issues.push('manifest_version:' + String(manifest.manifest_version || 'none'));
                if (!manifest.name) issues.push('name');
                if (manifest.author !== 'ezurinho') issues.push('author:' + String(manifest.author || 'none'));
                const desc = String(manifest.description || '');
                if (!desc) issues.push('description');
                else if (new RegExp(ENGLISH_RE.source, 'i').test(desc)) issues.push('description_language');
                if (manifest.version !== version) issues.push('version:' + String(manifest.version || 'none'));
                const refs = [];
                const bg = manifest.background && manifest.background.service_worker;
                if (!bg) issues.push('background');
                else refs.push(bg);
                const popup = manifest.action && manifest.action.default_popup;
                if (!popup) issues.push('popup');
                else refs.push(popup);
                const cs = Array.isArray(manifest.content_scripts) ? manifest.content_scripts : [];
                if (!cs.length) issues.push('content_scripts');
                const matches = [];
                cs.forEach(function (c) {
                    (c && Array.isArray(c.js) ? c.js : []).forEach(function (f) { refs.push(f); });
                    (c && Array.isArray(c.matches) ? c.matches : []).forEach(function (m) { matches.push(m); });
                });
                ['https://www.bing.com/*', 'https://*.bing.com/*', 'https://rewards.bing.com/*', 'https://rewards.microsoft.com/*'].forEach(function (m) {
                    if (matches.indexOf(m) < 0) issues.push('match:' + m);
                });
                const icons = manifest.icons || {};
                Object.keys(icons).forEach(function (k) { refs.push(icons[k]); });
                const actionIcons = (manifest.action && manifest.action.default_icon) || {};
                Object.keys(actionIcons).forEach(function (k) { refs.push(actionIcons[k]); });
                ['16', '32', '48', '128'].forEach(function (k) {
                    if (!icons[k]) issues.push('icon:' + k);
                });
                refs.forEach(function (f) {
                    if (f && !exists('extension/' + f)) issues.push('missing_file:' + f);
                });
            }
            const extFiles = extensionFiles();
            const zipInfo = { checked: false, entries: 0, missing: [], extra: [], stale: [] };
            if (extFiles.length && typeof E.readBytes === 'function') {
                const zipRel = '_rel/rewards-automator-extension-' + version + '.zip';
                const bytes = readBytes(zipRel);
                if (!bytes) issues.push('zip:missing');
                else {
                    const entries = zipEntries(bytes);
                    if (!entries) issues.push('zip:bad');
                    else {
                        zipInfo.checked = true;
                        zipInfo.entries = Object.keys(entries).length;
                        const set = {};
                        extFiles.forEach(function (f) {
                            set[f] = true;
                            if (!(f in entries)) zipInfo.missing.push(f);
                            else {
                                const fileBytes = readBytes('extension/' + f);
                                if (fileBytes && crc32(fileBytes) !== entries[f]) zipInfo.stale.push(f);
                            }
                        });
                        Object.keys(entries).forEach(function (n) {
                            if (n.charAt(n.length - 1) === '/') return;
                            if (!set[n]) zipInfo.extra.push(n);
                        });
                        if (zipInfo.missing.length) issues.push('zip_missing:' + zipInfo.missing.join(','));
                        if (zipInfo.extra.length) issues.push('zip_extra:' + zipInfo.extra.join(','));
                        if (zipInfo.stale.length) issues.push('zip_stale:' + zipInfo.stale.join(','));
                    }
                }
            }
            return { name: 'extension', ok: issues.length === 0, detail: JSON.stringify({ issues: issues, files: extFiles.length, zip: zipInfo }) };
        }
        function workflowIssues(text) {
            if (text == null) return ['missing'];
            const yml = String(text);
            const facts = {
                name: /^name:\s*check\s*$/m.test(yml),
                push: /^\s*push:\s*$/m.test(yml) && /branches:\s*\[\s*main\s*\]/.test(yml),
                pull: /^\s*pull_request:\s*$/m.test(yml),
                dispatch: /^\s*workflow_dispatch:\s*$/m.test(yml),
                node: /node-version:\s*["']?22["']?/.test(yml),
                syntax: yml.indexOf('node --check rewards-automator.user.js') >= 0,
                sums: yml.indexOf('sha256sum -c --ignore-missing SHA256SUMS.txt') >= 0,
                rel: yml.indexOf('cmp rewards-automator.user.js _rel/rewards-automator.user.js') >= 0,
                header: yml.indexOf('// ==UserScript==') >= 0 && yml.indexOf('// @version') >= 0,
                tests: yml.indexOf('node --test tests/*.test.js') >= 0,
                browser: yml.indexOf('tools/browser-check.mjs') >= 0
            };
            return Object.keys(facts).filter(function (k) { return !facts[k]; });
        }
        function checkWorkflow() {
            const issues = workflowIssues(read(WORKFLOW_FILE));
            return { name: 'workflow', ok: issues.length === 0, detail: JSON.stringify({ issues: issues }) };
        }
        function checkChecksums(version) {
            const sums = read('SHA256SUMS.txt');
            const zipName = 'rewards-automator-extension-' + version + '.zip';
            const issues = [];
            const userHash = sha256('rewards-automator.user.js') || '';
            const zipHash = sha256('_rel/' + zipName) || '';
            const map = {};
            String(sums || '').trim().split('\n').filter(Boolean).forEach(function (l) {
                const m = l.match(/^([0-9a-f]{64}) \*(.+)$/);
                if (m) map[m[2]] = m[1];
            });
            if (!sums) issues.push('no_sums');
            if (!userHash || map['rewards-automator.user.js'] !== userHash) issues.push('user_hash');
            if (!zipHash) issues.push('no_zip');
            if (!zipHash || map[zipName] !== zipHash) issues.push('zip_hash');
            const relSums = read('_rel/SHA256SUMS.txt');
            if (relSums == null || relSums !== sums) issues.push('rel_sums');
            const relUser = read('_rel/rewards-automator.user.js');
            const rootUser = read('rewards-automator.user.js');
            if (relUser == null || rootUser == null || relUser !== rootUser) issues.push('rel_user');
            const relZips = list('_rel').filter(function (f) { return /^rewards-automator-extension-.*\.zip$/.test(f); });
            if (relZips.length !== 1 || relZips[0] !== zipName) issues.push('old_zip:' + relZips.join(','));
            return { name: 'checksums', ok: issues.length === 0, detail: JSON.stringify({ issues: issues, zip: zipName }) };
        }
        function checkDocs(version) {
            const missing = [];
            const research = read('docs/research/round-' + version + '.md');
            if (research == null) missing.push('research');
            else if (research.indexOf('Round ' + version) < 0) missing.push('research_version');
            if ((read('docs/changes.md') || '').indexOf('## What ' + version + ' changes') < 0) missing.push('changes');
            if (!new RegExp('^## ' + escapeRe(version) + ' - ', 'm').test(read('CHANGELOG.md') || '')) missing.push('changelog');
            if ((read('docs/features.md') || '').indexOf('(' + version + ')') < 0) missing.push('features');
            const repoDoc = read('docs/REPO-AGENT.md') || '';
            if (!repoDoc || repoDoc.indexOf('node tools/agent-cli.mjs run') < 0) missing.push('repo_agent_doc');
            const readme = read('README.md') || '';
            if (readme.indexOf('## Repo agent') < 0) missing.push('readme_repo_agent');
            const links = [];
            const re = /\]\(([^)#\s]+)\)/g;
            let m;
            while ((m = re.exec(readme))) {
                const target = m[1];
                if (/^(https?:|mailto:|#)/.test(target)) continue;
                const rel = target.replace(/^\.\//, '').replace(/\/$/, '');
                if (rel && !exists(rel)) links.push(target);
            }
            if (links.length) missing.push('links:' + links.join(','));
            return { name: 'docs', ok: missing.length === 0, detail: JSON.stringify({ missing: missing }) };
        }
        function docsMarkdownFiles() {
            const out = [];
            function walk(dir) {
                list(dir).slice().sort().forEach(function (name) {
                    const rel = dir + '/' + name;
                    if (/\.md$/.test(name)) { out.push(rel); return; }
                    const sub = list(rel);
                    if (sub && sub.length) walk(rel);
                });
            }
            walk('docs');
            return out;
        }
        function linkItems(text) {
            const out = [];
            const re = /(!?)\[([^\]]*)\]\(([^)\s]+)\)/g;
            let m;
            while ((m = re.exec(text))) {
                if (m[1] === '!') continue;
                const raw = m[3];
                if (/^(https?:|mailto:|#)/.test(raw)) continue;
                const target = raw.split('#')[0];
                if (!target) continue;
                out.push({ label: m[2], raw: raw, target: target });
            }
            return out;
        }
        function resolveFromDir(file, target) {
            const clean = target.replace(/^\.\//, '').replace(/\/$/, '');
            const dir = file.indexOf('/') >= 0 ? file.slice(0, file.lastIndexOf('/')) : '';
            const stack = [];
            (dir ? dir.split('/') : []).concat(clean.split('/')).forEach(function (p) {
                if (!p || p === '.') return;
                if (p === '..') stack.pop();
                else stack.push(p);
            });
            return stack.join('/');
        }
        function rootExists(target) {
            const clean = target.replace(/^\.\//, '').replace(/\/$/, '');
            if (!clean || clean.indexOf('..') === 0) return false;
            return exists(clean);
        }
        function pathRelative(fromDir, target) {
            const clean = target.replace(/^\.\//, '').replace(/\/$/, '');
            const from = fromDir ? fromDir.split('/') : [];
            const to = clean.split('/');
            let i = 0;
            while (i < from.length && i < to.length && from[i] === to[i]) i += 1;
            const parts = [];
            for (let k = i; k < from.length; k += 1) parts.push('..');
            parts.push.apply(parts, to.slice(i));
            return parts.join('/') || '.';
        }
        function checkLinks() {
            const files = docsMarkdownFiles();
            const broken = [];
            let total = 0;
            files.forEach(function (f) {
                const text = read(f);
                if (text == null) return;
                linkItems(text).forEach(function (l) {
                    total += 1;
                    const resolved = resolveFromDir(f, l.target);
                    if (resolved && exists(resolved)) return;
                    const dir = f.indexOf('/') >= 0 ? f.slice(0, f.lastIndexOf('/')) : '';
                    broken.push({ file: f, target: l.raw, hint: rootExists(l.target) ? pathRelative(dir, l.target) : '' });
                });
            });
            return { name: 'links', ok: broken.length === 0, detail: JSON.stringify({ files: files.length, links: total, broken: broken.slice(0, 20) }) };
        }
        function fixLinksText(file, text) {
            const fixes = [];
            const dir = file.indexOf('/') >= 0 ? file.slice(0, file.lastIndexOf('/')) : '';
            const next = text.replace(/(!?)\[([^\]]*)\]\(([^)\s]+)\)/g, function (whole, bang, label, raw) {
                if (bang === '!') return whole;
                if (/^(https?:|mailto:|#)/.test(raw)) return whole;
                const hashAt = raw.indexOf('#');
                const anchor = hashAt >= 0 ? raw.slice(hashAt) : '';
                const target = hashAt >= 0 ? raw.slice(0, hashAt) : raw;
                if (!target) return whole;
                const resolved = resolveFromDir(file, target);
                if (resolved && exists(resolved)) return whole;
                if (rootExists(target)) {
                    const rel = pathRelative(dir, target);
                    if (rel && rel !== target) {
                        fixes.push(file + ': ' + raw + ' -> ' + rel + anchor);
                        return '[' + label + '](' + rel + anchor + ')';
                    }
                    return whole;
                }
                fixes.push(file + ': ' + raw + ' unlinked');
                return label;
            });
            return { text: next, fixes: fixes };
        }
        function actFixLinks(dryRun) {
            const files = docsMarkdownFiles();
            const plans = [];
            const names = [];
            files.forEach(function (f) {
                const text = read(f);
                if (text == null) return;
                const r = fixLinksText(f, text);
                if (r.fixes.length) {
                    plans.push({ file: f, text: r.text, fixes: r.fixes });
                    names.push(f + ' (' + r.fixes.length + ')');
                }
            });
            if (!plans.length) return { ok: true, changed: false, detail: 'docs links are clean' };
            const detail = (dryRun ? 'would fix ' : 'fixed ') + names.join(', ');
            if (dryRun) return { ok: true, changed: true, detail: detail };
            for (let i = 0; i < plans.length; i += 1) {
                const w = writeIfChanged(plans[i].file, plans[i].text, false);
                if (!w.ok) return { ok: false, changed: true, detail: 'updated some docs links; ' + plans[i].file + ': ' + w.detail };
            }
            return { ok: true, changed: true, detail: detail };
        }
        function utf8Bytes(text) {
            let n = 0;
            const s = String(text || '');
            for (let i = 0; i < s.length; i += 1) {
                const c = s.charCodeAt(i);
                if (c < 0x80) n += 1;
                else if (c < 0x800) n += 2;
                else if (c >= 0xd800 && c <= 0xdbff && i + 1 < s.length) {
                    const d = s.charCodeAt(i + 1);
                    if (d >= 0xdc00 && d <= 0xdfff) { n += 4; i += 1; } else n += 3;
                } else n += 3;
            }
            return n;
        }
        function changelogParts(text) {
            const parts = String(text || '').split(/(?=^## )/m);
            const header = parts.shift() || '';
            const sections = parts.map(function (p) {
                const m = p.match(/^## ([0-9][0-9.]*)/);
                return { version: m ? m[1] : '', text: p };
            });
            return { header: header, sections: sections };
        }
        function checkChangelog() {
            const text = read(CHANGELOG_FILE);
            if (text == null) return { name: 'changelog', ok: false, detail: JSON.stringify({ bytes: 0, max: CHANGELOG_MAX_BYTES, sections: 0, newest: '', issues: ['missing'] }) };
            const bytes = utf8Bytes(text);
            const parts = changelogParts(text);
            return {
                name: 'changelog',
                ok: bytes <= CHANGELOG_MAX_BYTES,
                detail: JSON.stringify({ bytes: bytes, max: CHANGELOG_MAX_BYTES, sections: parts.sections.length, newest: parts.sections.length ? parts.sections[0].version : '' })
            };
        }
        function archiveChangelogPlan() {
            const text = read(CHANGELOG_FILE);
            if (text == null) return { ok: false, detail: 'CHANGELOG.md is missing' };
            const bytes = utf8Bytes(text);
            if (bytes <= CHANGELOG_MAX_BYTES) return { ok: true, changed: false, bytes: bytes, afterBytes: bytes, moved: [], detail: 'CHANGELOG.md is under the size limit (' + bytes + ' bytes)' };
            const archive = read(ARCHIVE_FILE);
            if (archive == null) return { ok: false, detail: 'docs/changelog-archive.md is missing' };
            const parts = changelogParts(text);
            const sections = parts.sections.slice();
            const moved = [];
            while (sections.length > 1 && utf8Bytes(parts.header + sections.map(function (s) { return s.text; }).join('')) > CHANGELOG_TARGET_BYTES) {
                moved.unshift(sections.pop());
            }
            if (!moved.length) return { ok: false, detail: 'CHANGELOG.md is over the limit and has no old rounds to move' };
            const nextChangelog = parts.header + sections.map(function (s) { return s.text; }).join('');
            const aparts = changelogParts(archive);
            const oldest = sections[sections.length - 1].version;
            const intro = aparts.header.replace(/Rounds before [0-9][0-9.]*, newest first\./, 'Rounds before ' + oldest + ', newest first.');
            const movedText = moved.map(function (s) {
                return s.text.endsWith('\n\n') ? s.text : s.text.replace(/\n*$/, '\n\n');
            }).join('');
            const nextArchive = intro + movedText + aparts.sections.map(function (s) { return s.text; }).join('');
            const movedNames = moved.map(function (s) { return s.version; });
            const afterBytes = utf8Bytes(nextChangelog);
            return {
                ok: true, changed: true, bytes: bytes, afterBytes: afterBytes, moved: movedNames,
                changelog: nextChangelog, archive: nextArchive,
                summary: movedNames.join(', ') + ' to docs/changelog-archive.md (' + bytes + ' -> ' + afterBytes + ' bytes)'
            };
        }
        function actArchiveChangelog(dryRun) {
            const plan = archiveChangelogPlan();
            if (!plan.ok) return { ok: false, changed: false, detail: plan.detail };
            if (!plan.changed) return { ok: true, changed: false, detail: plan.detail };
            if (dryRun) return { ok: true, changed: true, detail: 'would move ' + plan.summary };
            const w1 = writeIfChanged(CHANGELOG_FILE, plan.changelog, false);
            if (!w1.ok) return w1;
            const w2 = writeIfChanged(ARCHIVE_FILE, plan.archive, false);
            if (!w2.ok) return { ok: false, changed: true, detail: 'updated CHANGELOG.md; ' + w2.detail };
            return { ok: true, changed: true, detail: 'moved ' + plan.summary };
        }
        function roundVersionParts(v) {
            return String(v || '').split('.').map(function (n) { return Math.max(0, parseInt(n, 10) || 0); });
        }
        function compareRoundVersions(a, b) {
            const x = roundVersionParts(a);
            const y = roundVersionParts(b);
            const len = Math.max(x.length, y.length);
            for (let i = 0; i < len; i += 1) {
                const d = (x[i] || 0) - (y[i] || 0);
                if (d !== 0) return d < 0 ? -1 : 1;
            }
            return 0;
        }
        function gitignoreMissing(text) {
            const lines = String(text || '').split('\n').map(function (l) { return l.trim(); });
            return GITIGNORE_REQUIRED.filter(function (l) { return lines.indexOf(l) < 0; });
        }
        function checkGitignore() {
            const text = read(GITIGNORE_FILE);
            if (text == null) return { name: 'gitignore', ok: false, detail: JSON.stringify({ issues: ['missing'], missing: GITIGNORE_REQUIRED.slice() }) };
            const missing = gitignoreMissing(text);
            return { name: 'gitignore', ok: missing.length === 0, detail: JSON.stringify({ missing: missing }) };
        }
        function actFixGitignore(dryRun) {
            const text = read(GITIGNORE_FILE);
            const missing = gitignoreMissing(text);
            if (text != null && !missing.length) return { ok: true, changed: false, detail: '.gitignore has every required line' };
            const add = text == null ? GITIGNORE_REQUIRED.slice() : missing;
            const base = text == null ? '' : String(text);
            const sep = base && !base.endsWith('\n') ? '\n' : '';
            const next = base + sep + add.join('\n') + '\n';
            const names = add.join(', ');
            const unit = add.length === 1 ? ' line: ' : ' lines: ';
            const verb = text == null ? 'created .gitignore with ' : 'added ';
            const dryVerb = text == null ? 'would create .gitignore with ' : 'would add ';
            if (dryRun) return { ok: true, changed: true, detail: dryVerb + add.length + unit + names };
            const w = writeIfChanged(GITIGNORE_FILE, next, false);
            if (!w.ok) return w;
            return { ok: true, changed: true, detail: verb + add.length + unit + names };
        }
        function archiveState(archiveText, changelogText) {
            const issues = [];
            const cparts = changelogParts(changelogText || '');
            const cVersions = cparts.sections.map(function (s) { return s.version; }).filter(Boolean);
            const oldest = cVersions.length ? cVersions[cVersions.length - 1] : '';
            const aparts = changelogParts(archiveText || '');
            const header = aparts.header;
            const introLine = oldest ? 'Rounds before ' + oldest + ', newest first.' : '';
            let intro = '';
            const introMatch = header.match(/^Rounds before [0-9][0-9.]*, newest first\..*$/m);
            if (introMatch) intro = introMatch[0].trim();
            if (!/^# Changelog archive\s*$/m.test(header)) issues.push('header');
            if (!oldest) issues.push('changelog_empty');
            else if (header.indexOf(introLine) < 0) issues.push('intro');
            if (!aparts.sections.length) issues.push('empty');
            let prev = '';
            aparts.sections.forEach(function (s) {
                if (!s.version) { issues.push('bad_version'); return; }
                if (oldest && compareRoundVersions(s.version, oldest) >= 0) issues.push('overlap:' + s.version);
                if (prev && compareRoundVersions(s.version, prev) >= 0) issues.push('order:' + s.version);
                prev = s.version;
            });
            return { issues: issues, oldest_changelog: oldest, intro: intro, introLine: introLine, header: header, sections: aparts.sections };
        }
        function checkChangelogArchive() {
            const archive = read(ARCHIVE_FILE);
            const changelog = read(CHANGELOG_FILE);
            if (archive == null) {
                const cparts = changelogParts(changelog || '');
                const versions = cparts.sections.map(function (s) { return s.version; }).filter(Boolean);
                return { name: 'archive', ok: false, detail: JSON.stringify({ issues: ['missing'], oldest_changelog: versions.length ? versions[versions.length - 1] : '', intro: '' }) };
            }
            const st = archiveState(archive, changelog);
            return { name: 'archive', ok: st.issues.length === 0, detail: JSON.stringify({ issues: st.issues, oldest_changelog: st.oldest_changelog, intro: st.intro }) };
        }
        function actFixArchiveIntro(dryRun) {
            const archive = read(ARCHIVE_FILE);
            if (archive == null) return { ok: false, changed: false, detail: 'docs/changelog-archive.md is missing' };
            const changelog = read(CHANGELOG_FILE);
            if (changelog == null) return { ok: false, changed: false, detail: 'CHANGELOG.md is missing' };
            const st = archiveState(archive, changelog);
            if (!st.oldest_changelog) return { ok: false, changed: false, detail: 'CHANGELOG.md has no rounds' };
            const remaining = st.issues.filter(function (x) { return x !== 'header' && x !== 'intro'; });
            if (remaining.length) return { ok: false, changed: false, detail: 'the archive order or duplicate rounds need a manual fix' };
            if (!st.issues.length) return { ok: true, changed: false, detail: 'the archive intro is current' };
            let header = st.header;
            if (!/^# Changelog archive\s*$/m.test(header)) {
                header = '# Changelog archive\n\n' + header.replace(/^\s+/, '');
            }
            if (/Rounds before [0-9][0-9.]*, newest first\./.test(header)) {
                header = header.replace(/Rounds before [0-9][0-9.]*, newest first\./, st.introLine);
            } else {
                const idx = header.indexOf('\n');
                if (idx >= 0) {
                    const head = header.slice(0, idx + 1);
                    const rest = header.slice(idx + 1).replace(/^\n+/, '');
                    header = head + '\n' + st.introLine + '\n' + (rest ? '\n' + rest : '');
                } else header = header.replace(/\s*$/, '') + '\n\n' + st.introLine + '\n';
            }
            header = header.replace(/\n*$/, '\n\n');
            const next = header + st.sections.map(function (s) { return s.text; }).join('');
            if (next === archive) return { ok: true, changed: false, detail: 'the archive intro is current' };
            if (dryRun) return { ok: true, changed: true, detail: 'would update the archive intro to ' + st.introLine };
            const w = writeIfChanged(ARCHIVE_FILE, next, false);
            if (!w.ok) return w;
            return { ok: true, changed: true, detail: 'updated the archive intro to ' + st.introLine };
        }
        function checkReadmeTruth(version, cache) {
            const readme = read('README.md') || '';
            const testsCount = countTests(cache);
            const facts = {
                zip: readme.indexOf('rewards-automator-extension-' + version + '.zip') >= 0,
                latest: readme.indexOf('The latest round is ' + version + '.') >= 0,
                metadata: readme.indexOf('metadata ' + version) >= 0,
                count: new RegExp('\\b' + testsCount + ' checks\\b').test(readme),
                range: readme.indexOf('from 2.40.0 to ' + version) >= 0
            };
            const bad = Object.keys(facts).filter(function (k) { return !facts[k]; });
            return { name: 'readme', ok: bad.length === 0, detail: JSON.stringify({ bad: bad, wantCount: testsCount, facts: facts }) };
        }
        function englishTexts(version) {
            const out = [];
            ['README.md', 'CHANGELOG.md', 'docs/REPO-AGENT.md', 'docs/SAFETY.md', 'docs/features.md', 'docs/AGENT.md', 'docs/research/round-' + version + '.md'].forEach(function (f) {
                const t = read(f);
                if (t != null) out.push({ file: f, text: t });
            });
            const changes = read('docs/changes.md');
            if (changes != null) {
                const start = changes.indexOf('## What ' + version + ' changes');
                if (start >= 0) {
                    const rest = changes.slice(start + 1);
                    const next = rest.indexOf('\n## What ');
                    const end = next < 0 ? changes.length : start + 1 + next;
                    out.push({ file: 'docs/changes.md (latest)', text: changes.slice(start, end) });
                }
            }
            return out;
        }
        function checkEnglish(version) {
            const hits = [];
            englishTexts(version).forEach(function (item) {
                const re = new RegExp(ENGLISH_RE.source, 'gi');
                let m;
                while ((m = re.exec(item.text))) {
                    hits.push(item.file + ': ' + m[0]);
                    if (hits.length >= 10) break;
                }
            });
            return { name: 'english', ok: hits.length === 0, detail: JSON.stringify({ hits: hits }) };
        }
        function checkMemory(parsed, raw) {
            const issues = [];
            if (raw != null && raw !== '' && parsed == null) issues.push('unreadable');
            const m = parsed || freshMemory();
            if (m.version !== MEMORY_VERSION) issues.push('version');
            if (!m.stats || typeof m.stats !== 'object' || Array.isArray(m.stats)) issues.push('stats');
            else {
                Object.keys(m.stats).forEach(function (k) {
                    const s = m.stats[k] || {};
                    if (!(Number(s.wins) >= 0) || !(Number(s.losses) >= 0) || !(Number(s.tries) >= 0)) issues.push('stats:' + k);
                    if (s.streak != null && !(Number(s.streak) >= 0)) issues.push('streak:' + k);
                    if (s.contexts != null) {
                        if (typeof s.contexts !== 'object' || Array.isArray(s.contexts)) issues.push('contexts:' + k);
                        else Object.keys(s.contexts).forEach(function (ctx) {
                            const c = s.contexts[ctx] || {};
                            if (!(Number(c.wins) >= 0) || !(Number(c.losses) >= 0) || !(Number(c.tries) >= 0)) issues.push('context:' + k + ':' + ctx);
                        });
                    }
                });
            }
            if (!Array.isArray(m.blocked)) issues.push('blocked');
            else {
                const seen = {};
                m.blocked.forEach(function (b) {
                    if (!b || !b.kind || typeof b.context !== 'string' || !(Number(b.failures) >= BLOCK_AFTER) || !b.since) issues.push('blocked_item');
                    else {
                        const key = b.kind + '|' + b.context;
                        if (seen[key]) issues.push('blocked_dup:' + key);
                        if (b.until != null && typeof b.until !== 'string') issues.push('blocked_until');
                        seen[key] = true;
                    }
                });
            }
            if (!Array.isArray(m.history)) issues.push('history');
            else {
                if (m.history.length > HISTORY_MAX) issues.push('history_long:' + m.history.length);
                m.history.forEach(function (h) { if (!h || !h.kind || typeof h.ok !== 'boolean' || !h.ts) issues.push('history_item'); });
            }
            return { name: 'memory', ok: issues.length === 0, detail: JSON.stringify({ issues: issues.slice(0, 8), history: Array.isArray(m.history) ? m.history.length : 0, blocked: Array.isArray(m.blocked) ? m.blocked.length : 0 }) };
        }
        function readSavedTests() {
            const raw = read(TESTS_FILE);
            if (!raw) return null;
            try {
                const j = JSON.parse(raw);
                if (!j || typeof j !== 'object') return null;
                return {
                    total: Math.max(0, Number(j.total) || 0),
                    passed: Math.max(0, Number(j.passed) || 0),
                    failed: Math.max(0, Number(j.failed) || 0),
                    skipped: Math.max(0, Number(j.skipped) || 0),
                    command: typeof j.command === 'string' ? j.command : TEST_COMMAND,
                    at: typeof j.at === 'string' ? j.at : '',
                    errors: Array.isArray(j.errors) ? j.errors.map(String).slice(0, 10) : []
                };
            } catch (e) { return null; }
        }
        function readCi(opts) {
            const o = opts || {};
            const wf = list('.github/workflows').filter(function (f) { return /\.ya?ml$/.test(f); });
            const yml = read('.github/workflows/check.yml') || '';
            const out = {
                state: 'unknown',
                available: wf.length > 0,
                workflows: wf,
                syntaxStep: yml.indexOf('node --check rewards-automator.user.js') >= 0,
                sumsStep: yml.indexOf('sha256sum -c --ignore-missing SHA256SUMS.txt') >= 0,
                relStep: yml.indexOf('cmp rewards-automator.user.js _rel/rewards-automator.user.js') >= 0,
                testStep: yml.indexOf('node --test tests/*.test.js') >= 0,
                browserStep: yml.indexOf('browser-check.mjs') >= 0,
                last: null,
                cached: false
            };
            const canRun = MODE === 'node' && typeof E.run === 'function' && exists('.git') && !E.noNetwork && !o.noNetwork;
            if (!canRun) return out;
            const ms = nowMs();
            const cache = parseMemory(read(CI_CACHE_FILE));
            if (cache && cache.last && Number(cache.at) && (ms - Number(cache.at)) >= 0 && (ms - Number(cache.at)) < CI_CACHE_MS) {
                out.last = cache.last;
                out.state = String(cache.last.conclusion || cache.last.status || 'unknown');
                out.cached = true;
                return out;
            }
            const r = run('gh', ['run', 'list', '--limit', '1', '--json', 'conclusion,status,workflowName,headBranch,createdAt'], { timeout: 4000 });
            if (r.ok && r.out) {
                try {
                    const arr = JSON.parse(r.out);
                    if (Array.isArray(arr) && arr.length) {
                        out.last = arr[0];
                        out.state = String(arr[0].conclusion || arr[0].status || 'unknown');
                        if (o.saveCache !== false && typeof E.write === 'function') {
                            try {
                                E.write(CI_CACHE_FILE, JSON.stringify({ at: ms, last: arr[0] }, null, 2) + '\n');
                                if (readCache) readCache.delete(CI_CACHE_FILE);
                            } catch (e) { /* cache is optional */ }
                        }
                    }
                } catch (e) { /* unknown */ }
            }
            return out;
        }
        function readDeps() {
            const out = { manifest: false, missing: 0, outdated: 0, pinned: 0 };
            const pkg = read('package.json');
            if (!pkg) return out;
            try {
                const j = JSON.parse(pkg);
                const deps = Object.assign({}, j.dependencies || {}, j.devDependencies || {});
                const names = Object.keys(deps);
                out.manifest = true;
                out.pinned = names.filter(function (n) { return /^[0-9]/.test(String(deps[n])); }).length;
                out.missing = names.filter(function (n) { return !exists('node_modules/' + n); }).length;
            } catch (e) { /* no manifest */ }
            return out;
        }

        function summarizeChecks(checks) {
            const list = Array.isArray(checks) ? checks : [];
            const failed = list.filter(function (c) { return c && c.ok === false; }).map(function (c) { return c.name; });
            return { total: list.length, ok: list.length - failed.length, failed: failed };
        }
        function memoryInfo(parsed, atMs) {
            const m = normalizeMemory(parsed || freshMemory());
            const st = statusFrom(m);
            let active = 0;
            let probes = 0;
            let next = null;
            (m.blocked || []).forEach(function (b) {
                if (blockActive(b, atMs)) {
                    active += 1;
                    if (b.until && (!next || b.until < next)) next = b.until;
                } else probes += 1;
            });
            return {
                hit_rate: st.hit_rate,
                confidence: st.confidence,
                blocked: (m.blocked || []).length,
                active_blocks: active,
                probes_due: probes,
                next_probe: next,
                explored: st.explored,
                probes: st.probes,
                last: st.last
            };
        }
        function observe(options) {
            const opts = options || {};
            const started = nowMs();
            const prevCache = readCache;
            readCache = new Map();
            try {
                const ms = started;
                const version = versionOf();
                const raw = readMemoryRaw();
                const parsed = parseMemory(raw);
                const checks = [];
                const timings = {};
                const tests = { total: 0, passed: 0, failed: 0, skipped: 0, command: TEST_COMMAND };
                let errors = [];
                const ci = { state: 'unknown', available: false, workflows: [] };
                const deps = { manifest: false, missing: 0, outdated: 0, pinned: 0 };
                const memInfo = memoryInfo(parsed, ms);
                const emptyCache = { tests_files: 0, tests_cached: 0, tests_read: 0 };
                function timed(name, fn) {
                    const t0 = Date.now();
                    const c = fn();
                    timings[name] = Math.max(0, Math.round((Date.now() - t0) * 10) / 10);
                    checks.push(c);
                }
                if (MODE === 'browser') {
                    timed('whats_new', function () { return checkWhatsNewBundle(version); });
                    timed('ext_version', function () {
                        const ext = typeof E.extVersion === 'function' ? String(E.extVersion() || '') : '';
                        return { name: 'ext_version', ok: !ext || ext === version, detail: JSON.stringify({ ext: ext || 'standalone', version: version }) };
                    });
                    timed('memory', function () { return checkMemory(parsed, raw); });
                    return {
                        version: version, tests: tests, checks: checks, ci: ci, errors: errors, deps: deps, memory: memInfo,
                        timestamp: iso(ms), elapsed_ms: Math.max(0, nowMs() - started), summary: summarizeChecks(checks),
                        timings: timings, cache: emptyCache, previous: null, delta: null
                    };
                }
                const obsCacheRaw = read(OBS_CACHE_FILE);
                let obsPrev = null;
                try { obsPrev = obsCacheRaw ? JSON.parse(obsCacheRaw) : null; } catch (e) { obsPrev = null; }
                const countCache = { prev: obsPrev && obsPrev.tests ? obsPrev : null, next: null, stats: null };
                const previous = obsPrev && obsPrev.previous && typeof obsPrev.previous === 'object' ? obsPrev.previous : null;
                const saved = readSavedTests();
                if (saved) {
                    tests.total = saved.total;
                    tests.passed = saved.passed;
                    tests.failed = saved.failed;
                    tests.skipped = saved.skipped;
                    tests.command = saved.command || TEST_COMMAND;
                    errors = saved.errors.slice(0, 10);
                }
                timed('version', function () { return checkVersion(version); });
                timed('whats_new', function () { return checkWhatsNew(version); });
                timed('build', function () { return checkBuild(); });
                timed('header', function () { return checkHeader(); });
                timed('checksums', function () { return checkChecksums(version); });
                timed('extension', function () { return checkExtension(version); });
                timed('workflow', function () { return checkWorkflow(); });
                timed('gates', function () { return checkGates(version); });
                timed('docs', function () { return checkDocs(version); });
                timed('links', function () { return checkLinks(); });
                timed('changelog', function () { return checkChangelog(); });
                timed('readme', function () { return checkReadmeTruth(version, countCache); });
                timed('english', function () { return checkEnglish(version); });
                timed('tests', function () {
                    return {
                        name: 'tests',
                        ok: saved ? saved.failed === 0 : true,
                        detail: JSON.stringify({ saved: !!saved, total: tests.total, passed: tests.passed, failed: tests.failed, at: saved ? saved.at : '' })
                    };
                });
                timed('memory', function () { return checkMemory(parsed, raw); });
                let ciInfo = { state: 'unknown', available: false, workflows: [], syntaxStep: false, sumsStep: false, relStep: false, testStep: false, browserStep: false, last: null };
                timed('ci', function () {
                    ciInfo = readCi({ noNetwork: opts.noNetwork, saveCache: opts.saveCache });
                    return {
                        name: 'ci',
                        ok: ciInfo.available && ciInfo.syntaxStep && ciInfo.sumsStep && ciInfo.relStep && ciInfo.testStep && ciInfo.browserStep,
                        detail: JSON.stringify({
                            available: ciInfo.available, workflows: ciInfo.workflows, syntaxStep: ciInfo.syntaxStep, sumsStep: ciInfo.sumsStep,
                            relStep: ciInfo.relStep, testStep: ciInfo.testStep, browserStep: ciInfo.browserStep, last: ciInfo.last
                        })
                    };
                });
                timed('gitignore', function () { return checkGitignore(); });
                timed('archive', function () { return checkChangelogArchive(); });
                const depsInfo = readDeps();
                const cacheInfo = countCache.stats ? { tests_files: countCache.stats.files, tests_cached: countCache.stats.cached, tests_read: countCache.stats.read } : emptyCache;
                const summary = summarizeChecks(checks);
                const elapsed = Math.max(0, nowMs() - started);
                const prevFailed = previous && Array.isArray(previous.failed) ? previous.failed : [];
                const delta = previous ? {
                    ok: summary.ok - (Number(previous.ok) || 0),
                    total: summary.total - (Number(previous.total) || 0),
                    failed_added: summary.failed.filter(function (n) { return prevFailed.indexOf(n) < 0; }),
                    failed_fixed: prevFailed.filter(function (n) { return summary.failed.indexOf(n) < 0; }),
                    elapsed_ms: elapsed - (Number(previous.elapsed_ms) || 0)
                } : null;
                if (opts.saveCache !== false && MODE === 'node' && typeof E.write === 'function' && typeof E.stat === 'function' && countCache.next) {
                    const nextPrevious = { at: iso(ms), version: version, total: summary.total, ok: summary.ok, failed: summary.failed.slice(0, 10), elapsed_ms: elapsed };
                    const sameTests = obsPrev && obsPrev.version === 1 && obsPrev.tests && JSON.stringify(obsPrev.tests) === JSON.stringify(countCache.next.tests);
                    const samePrev = obsPrev && obsPrev.previous && JSON.stringify(obsPrev.previous) === JSON.stringify(nextPrevious);
                    if (!sameTests || !samePrev) {
                        try { E.write(OBS_CACHE_FILE, JSON.stringify({ version: 1, at: iso(ms), tests: countCache.next.tests, previous: nextPrevious }, null, 2) + '\n'); } catch (e) { /* cache is optional */ }
                    }
                }
                return {
                    version: version,
                    tests: tests,
                    checks: checks,
                    ci: {
                        state: ciInfo.state, available: ciInfo.available, workflows: ciInfo.workflows,
                        syntaxStep: ciInfo.syntaxStep, sumsStep: ciInfo.sumsStep, relStep: ciInfo.relStep,
                        testStep: ciInfo.testStep, browserStep: ciInfo.browserStep, last: ciInfo.last
                    },
                    errors: errors.slice(0, 10),
                    deps: depsInfo,
                    memory: memInfo,
                    timestamp: iso(ms),
                    elapsed_ms: elapsed,
                    summary: summary,
                    timings: timings,
                    cache: cacheInfo,
                    previous: previous,
                    delta: delta
                };
            } finally {
                readCache = prevCache;
            }
        }

        // ---- decide ---------------------------------------------------------
        function decide(observation) {
            const obs = observation || {};
            const mem = loadMemory();
            const checks = Array.isArray(obs.checks) ? obs.checks : [];
            const by = {};
            checks.forEach(function (c) { if (c && c.name) by[c.name] = c; });
            const list = [];
            const now = nowMs();
            function add(kind, context, reason, base, expected) {
                const rate = effectiveRate(mem, kind, context);
                const last = lastOutcome(mem, kind, context);
                const dampen = last && last.ok === false ? retryDampen(last, now) : 1;
                list.push({
                    id: kind + ':' + context,
                    kind: kind,
                    context: context,
                    title: KIND_TITLES[kind] || kind,
                    reason: String(reason || '').slice(0, 240),
                    base: round4(base),
                    score: round4(base * (0.25 + 0.75 * rate) * dampen),
                    expected: String(expected || '')
                });
            }
            function failed(name) { return !!by[name] && by[name].ok === false; }
            function detailOf(name) { return by[name] ? String(by[name].detail || '') : ''; }
            if (failed('version')) add('fix_version', 'version', 'version copies differ: ' + detailOf('version'), 0.95, 'all version copies match ' + obs.version);
            if (failed('whats_new')) add('fix_whats_new', 'whats_new', "the what's new list differs: " + detailOf('whats_new'), 0.84, "the what's new list matches");
            if (failed('build')) add('rebuild_userscript', 'build', 'the built userscript is stale: ' + detailOf('build'), 0.92, 'the userscript matches src/');
            if (failed('header')) add('fix_header', 'header', 'the userscript header has issues: ' + detailOf('header'), 0.9, 'the userscript header has every required line');
            if (failed('checksums')) add('refresh_extension', 'checksums', 'the package sums or copies are stale: ' + detailOf('checksums'), 0.88, 'SHA256SUMS and _rel match the files');
            if (failed('extension')) add('refresh_extension', 'extension', 'the extension package has issues: ' + detailOf('extension'), 0.87, 'the extension manifest, files and zip match ' + obs.version);
            if (failed('workflow')) add('fix_workflow', 'workflow', 'the CI workflow is incomplete: ' + detailOf('workflow'), 0.8, WORKFLOW_FILE + ' has every required step');
            if (failed('readme')) add('fix_readme_truth', 'readme', 'README facts are stale: ' + detailOf('readme'), 0.86, 'README facts match the repo');
            if (failed('docs')) {
                let missing = [];
                try { missing = JSON.parse(detailOf('docs')).missing || []; } catch (e) { missing = []; }
                if (missing.indexOf('research') >= 0) add('add_research_note', 'docs', 'the round research note is missing', 0.65, 'docs/research/round-' + obs.version + '.md exists');
                if (missing.some(function (m) { return typeof m === 'string' && m.indexOf('links:') === 0; })) {
                    add('fix_docs_links', 'docs_links', 'README has broken local links: ' + detailOf('docs'), 0.7, 'every local README link exists');
                }
            }
            if (failed('links')) add('fix_links', 'links', 'docs have broken local links: ' + detailOf('links'), 0.75, 'every local docs link exists');
            if (failed('changelog')) add('archive_changelog', 'changelog', 'CHANGELOG.md is over the size limit: ' + detailOf('changelog'), 0.74, 'CHANGELOG.md stays under ' + CHANGELOG_MAX_BYTES + ' bytes');
            if (failed('gitignore')) add('fix_gitignore', 'gitignore', '.gitignore is missing required lines: ' + detailOf('gitignore'), 0.7, '.gitignore ignores build output and agent caches');
            if (failed('archive')) add('fix_archive_intro', 'archive', 'docs/changelog-archive.md does not match CHANGELOG.md: ' + detailOf('archive'), 0.68, 'docs/changelog-archive.md matches CHANGELOG.md');
            if (failed('english')) add('fix_english', 'english', 'Spanish words or accents in the docs: ' + detailOf('english'), 0.78, 'the docs use simple English');
            if (failed('gates')) add('refresh_gates', 'gates', 'the Edge gate files are stale: ' + detailOf('gates'), 0.72, 'agent-gate.json and popup-gate.json match ' + obs.version);
            if (MODE === 'node' && !E.noTests) {
                const saved = readSavedTests();
                if (saved && saved.failed > 0) {
                    add('refresh_tests', 'tests', 'the last test run has ' + saved.failed + ' failures', 0.82, 'the tests pass');
                } else {
                    const stale = !saved || !saved.at || (nowMs() - Date.parse(saved.at)) > 24 * 3600 * 1000;
                    if (stale) add('refresh_tests', 'tests', saved ? 'the saved test result is old' : 'no saved test result yet', 0.6, 'test results are saved');
                }
            }
            if (failed('memory')) add('memory_health', 'memory', 'the memory file has issues: ' + detailOf('memory'), 0.4, 'the memory file is valid');
            if (MODE === 'browser' && failed('ext_version')) {
                add('fix_version', 'ext_version', 'the extension version differs from the script: ' + detailOf('ext_version'), 0.9, 'extension and script versions match');
            }
            const hasIdle = list.some(function (c) { return c.kind === 'memory_health' && c.context === 'memory'; });
            if (!hasIdle) add('memory_health', 'memory', list.length ? 'lower priority: check memory health' : 'nothing to fix; check memory health', 0.2, 'memory is clean');
            list.sort(function (a, b) {
                if (b.score !== a.score) return b.score - a.score;
                if (b.base !== a.base) return b.base - a.base;
                return a.kind < b.kind ? -1 : (a.kind > b.kind ? 1 : 0);
            });
            return list;
        }

        // ---- act ------------------------------------------------------------
        function writeIfChanged(rel, text, dryRun) {
            const cur = read(rel);
            if (cur === text) return { ok: true, changed: false, detail: rel + ' is already current' };
            if (dryRun) return { ok: true, changed: true, detail: 'would update ' + rel };
            if (typeof E.write !== 'function') return { ok: false, changed: false, detail: 'cannot write ' + rel + ' here' };
            try {
                const r = E.write(rel, text);
                if (r && r.ok === false) return { ok: false, changed: false, detail: String(r.detail || ('could not write ' + rel)) };
            } catch (e) {
                return { ok: false, changed: false, detail: 'could not write ' + rel + ': ' + String(e && e.message || e).slice(0, 120) };
            }
            if (readCache) readCache.delete(rel);
            return { ok: true, changed: true, detail: 'updated ' + rel };
        }
        function actFixHeader(dryRun) {
            const text = read('src/00-header.js');
            if (text == null) return { ok: false, changed: false, detail: 'src/00-header.js is missing' };
            const block = headerBlock(text);
            if (!block) return { ok: false, changed: false, detail: 'the userscript header block is missing' };
            const lines = block.text.split('\n');
            const fixes = [];
            const missing = [];
            HEADER_FACTS.forEach(function (f) {
                const re = new RegExp('^// @' + escapeRe(f.key) + '(\\s|$)');
                let found = -1;
                for (let i = 0; i < lines.length; i += 1) {
                    if (re.test(lines[i].trim())) { found = i; break; }
                }
                if (found < 0) { missing.push(f.line); fixes.push(f.key); return; }
                if (headerValue(lines[found]) !== f.value) { lines[found] = f.line; fixes.push(f.key); }
            });
            HEADER_EXTRA.forEach(function (x) {
                const want = new RegExp('^// @' + escapeRe(x.key) + '\\s+' + escapeRe(x.value) + '$');
                if (lines.some(function (l) { return want.test(l.trim()); })) return;
                missing.push('// @' + x.key + '        ' + x.value);
                fixes.push(x.key + ':' + x.value);
            });
            if (!fixes.length) return { ok: true, changed: false, detail: 'the userscript header is complete' };
            if (missing.length) {
                const close = lines.length - 1;
                lines.splice.apply(lines, [close, 0].concat(missing));
            }
            const next = text.slice(0, block.start) + lines.join('\n') + text.slice(block.end);
            if (dryRun) return { ok: true, changed: true, detail: 'would fix the userscript header: ' + fixes.join(', ') };
            const w = writeIfChanged('src/00-header.js', next, false);
            if (!w.ok) return w;
            return { ok: true, changed: true, detail: 'fixed the userscript header: ' + fixes.join(', ') };
        }
        function actRefreshGates(dryRun) {
            if (MODE !== 'node' || typeof E.run !== 'function') return { ok: false, changed: false, detail: 'only the Node CLI can run the Edge gates' };
            if (dryRun) return { ok: true, changed: true, detail: 'would run node tools/agent-gate.mjs and node tools/popup-gate.mjs' };
            const before = [sha256('agent-gate.json'), sha256('popup-gate.json')].join('|');
            const a = run('node', ['tools/agent-gate.mjs'], { timeout: 180000 });
            if (!a.ok) return { ok: false, changed: false, detail: 'agent-gate failed: ' + String(a.err || a.out || '').trim().slice(0, 140) };
            const p = run('node', ['tools/popup-gate.mjs'], { timeout: 180000 });
            if (!p.ok) return { ok: false, changed: false, detail: 'popup-gate failed: ' + String(p.err || p.out || '').trim().slice(0, 140) };
            const after = [sha256('agent-gate.json'), sha256('popup-gate.json')].join('|');
            const changed = before !== after;
            return { ok: true, changed: changed, detail: changed ? 'refreshed agent-gate.json and popup-gate.json' : 'the gates were already current' };
        }
        function actFixVersion(version, dryRun) {
            if (!version) return { ok: false, changed: false, detail: 'no version found in src/10-constants.js' };
            const edits = [
                ['src/00-header.js', /(@version\s+)[0-9][0-9.]*/],
                ['extension/shim.js', /(globalThis\.__RA_EXT__ = ')[0-9][0-9.]*(';)/],
                ['extension/popup.html', /(id="ver">v)[0-9][0-9.]*(<\/span>)/],
                ['extension/popup.html', /(id="upd">v)[0-9][0-9.]*(<\/span>)/],
                ['extension/popup.html', /(id="updateLine">v)[0-9][0-9.]*(<\/div>)/],
                ['extension/popup.js', /(let version = ')[0-9][0-9.]*(';)/],
                ['extension/update.js', /(let version = ')[0-9][0-9.]*(';)/],
                ['extension/background.js', /(Rewards Automator )[0-9][0-9.]*( - Edge extension background)/],
                ['extension/bridge.js', /(Rewards Automator )[0-9][0-9.]*( - Edge extension content script)/]
            ];
            const texts = {};
            const changedFiles = [];
            const missing = [];
            function load(rel) {
                if (!(rel in texts)) texts[rel] = read(rel);
                return texts[rel];
            }
            {
                const rel = 'extension/manifest.json';
                const t = load(rel);
                if (t == null) missing.push(rel);
                else {
                    try {
                        const j = JSON.parse(t);
                        if (j.version !== version) {
                            j.version = version;
                            texts[rel] = JSON.stringify(j, null, 2) + '\n';
                            changedFiles.push(rel);
                        }
                    } catch (e) { missing.push(rel + ':bad-json'); }
                }
            }
            edits.forEach(function (ed) {
                const rel = ed[0];
                const t = load(rel);
                if (t == null) { if (missing.indexOf(rel) < 0) missing.push(rel); return; }
                const next = t.replace(ed[1], function (m, a, b) { return a + version + (typeof b === 'string' ? b : ''); });
                if (next !== t) {
                    texts[rel] = next;
                    if (changedFiles.indexOf(rel) < 0) changedFiles.push(rel);
                }
            });
            if (missing.length) return { ok: false, changed: false, detail: 'missing files: ' + missing.join(', ') };
            if (!changedFiles.length) return { ok: true, changed: false, detail: 'all version copies already match ' + version };
            if (dryRun) return { ok: true, changed: true, detail: 'would update ' + changedFiles.join(', ') };
            for (let i = 0; i < changedFiles.length; i += 1) {
                const rel = changedFiles[i];
                const r = writeIfChanged(rel, texts[rel], false);
                if (!r.ok) return r;
            }
            return { ok: true, changed: true, detail: 'updated ' + changedFiles.join(', ') };
        }
        function rebuildPackage() {
            if (MODE !== 'node' || typeof E.run !== 'function') return { ok: true, skipped: true, detail: '' };
            const r = run('node', ['tools/build-extension.mjs']);
            if (!r.ok) return { ok: false, skipped: false, detail: 'build-extension failed: ' + String(r.err || r.out || '').trim().slice(0, 140) };
            let info = {};
            try { info = JSON.parse(String(r.out).trim()); } catch (e) { info = {}; }
            return { ok: true, skipped: false, detail: info.zip || 'rewards-automator-extension.zip' };
        }
        function actFixWhatsNew(dryRun) {
            const whats = parseWhatsNew(read('src/10-constants.js') || '');
            if (whats.length !== 3) return { ok: false, changed: false, detail: 'src/10-constants.js WHATS_NEW must have 3 entries' };
            const version = versionOf();
            if (whats[0].v !== version) return { ok: false, changed: false, detail: "the what's new top version is " + whats[0].v + ', version is ' + version };
            const popup = read('extension/popup.js');
            if (popup == null) return { ok: false, changed: false, detail: 'extension/popup.js is missing' };
            if (!/const FALLBACK_WHATS_NEW = \[[\s\S]*?\];/.test(popup)) return { ok: false, changed: false, detail: 'FALLBACK_WHATS_NEW was not found in extension/popup.js' };
            const block = 'const FALLBACK_WHATS_NEW = [\n' + whats.map(function (w, i) {
                return "  { v: '" + w.v + "', text: '" + w.text + "' }" + (i < whats.length - 1 ? ',' : '');
            }).join('\n') + '\n];';
            const next = popup.replace(/const FALLBACK_WHATS_NEW = \[[\s\S]*?\];/, block);
            const w = writeIfChanged('extension/popup.js', next, dryRun);
            if (!w.ok || !w.changed || dryRun) return w;
            const pack = rebuildPackage();
            if (pack.skipped) return w;
            if (!pack.ok) return { ok: false, changed: true, detail: 'updated extension/popup.js; ' + pack.detail };
            return { ok: true, changed: true, detail: 'updated extension/popup.js; rebuilt ' + pack.detail };
        }
        function actRebuildUserscript(dryRun) {
            if (MODE !== 'node' || typeof E.run !== 'function') return { ok: false, changed: false, detail: 'only the Node CLI can rebuild files' };
            if (dryRun) {
                const b = checkBuild();
                return { ok: true, changed: !b.ok, detail: b.ok ? 'the userscript is already current' : 'would rebuild rewards-automator.user.js and the extension copy' };
            }
            const r = run('node', ['tools/build-userscript.mjs']);
            if (!r.ok) return { ok: false, changed: false, detail: 'build-userscript failed: ' + String(r.err || r.out || '').trim().slice(0, 140) };
            let info = {};
            try { info = JSON.parse(String(r.out).trim().split('\n').pop()); } catch (e) { info = {}; }
            let changed = !!info.changed;
            const rootText = read('rewards-automator.user.js');
            const extText = read('extension/rewards-automator.user.js');
            if (rootText != null && extText !== rootText) {
                const w = writeIfChanged('extension/rewards-automator.user.js', rootText, false);
                if (!w.ok) return w;
                changed = true;
            }
            return { ok: true, changed: changed, detail: 'rebuilt userscript' + (info.modules ? ' (' + info.modules + ' modules)' : '') + (changed ? '' : ', already current') };
        }
        function actRefreshExtension(dryRun) {
            if (MODE !== 'node' || typeof E.run !== 'function') return { ok: false, changed: false, detail: 'only the Node CLI can rebuild files' };
            if (dryRun) return { ok: true, changed: true, detail: 'would rebuild the extension zip, SHA256SUMS.txt and the _rel copies' };
            const version = versionOf();
            const zipName = 'rewards-automator-extension-' + version + '.zip';
            const before = [sha256('SHA256SUMS.txt'), sha256('rewards-automator.user.js'), sha256('_rel/' + zipName), sha256('_rel/SHA256SUMS.txt')].join('|');
            const r = run('node', ['tools/build-extension.mjs']);
            if (!r.ok) return { ok: false, changed: false, detail: 'build-extension failed: ' + String(r.err || r.out || '').trim().slice(0, 140) };
            let info = {};
            try { info = JSON.parse(String(r.out).trim()); } catch (e) { info = {}; }
            const after = [sha256('SHA256SUMS.txt'), sha256('rewards-automator.user.js'), sha256('_rel/' + zipName), sha256('_rel/SHA256SUMS.txt')].join('|');
            const changed = before !== after;
            if (readCache) { readCache.delete('extension/manifest.json'); readCache.delete('SHA256SUMS.txt'); }
            const check = checkExtension(version);
            if (!check.ok) {
                let issues = [];
                try { issues = JSON.parse(check.detail).issues || []; } catch (e) { issues = []; }
                return { ok: false, changed: changed, detail: 'rebuilt ' + (info.zip || 'the extension zip') + ' but the extension still has issues: ' + issues.slice(0, 4).join(', ') };
            }
            return { ok: true, changed: changed, detail: 'rebuilt ' + (info.zip || 'the extension zip') + (info.zipBytes ? ' (' + info.zipBytes + ' bytes)' : '') + (changed ? '' : ', already current') };
        }
        function actFixDocsLinks(dryRun) {
            const readme = read('README.md');
            if (readme == null) return { ok: false, changed: false, detail: 'README.md is missing' };
            const re = /(!?)\[([^\]]*)\]\(([^)#\s]+)\)/g;
            let next = '';
            let last = 0;
            let m;
            const fixed = [];
            while ((m = re.exec(readme))) {
                const bang = m[1];
                const label = m[2];
                const target = m[3];
                if (bang || /^(https?:|mailto:|#)/.test(target)) continue;
                const rel = target.replace(/^\.\//, '').replace(/\/$/, '');
                if (!rel || exists(rel)) continue;
                next += readme.slice(last, m.index) + label;
                last = m.index + m[0].length;
                fixed.push(target);
            }
            if (!fixed.length) return { ok: true, changed: false, detail: 'README links are fine' };
            next += readme.slice(last);
            const w = writeIfChanged('README.md', next, dryRun);
            if (!w.ok) return w;
            return { ok: true, changed: true, detail: (dryRun ? 'would unlink ' : 'unlinked ') + fixed.join(', ') + ' in README.md' };
        }
        function actFixWorkflow(dryRun) {
            const issues = workflowIssues(read(WORKFLOW_FILE));
            if (!issues.length) return { ok: true, changed: false, detail: 'the CI workflow is complete' };
            if (dryRun) return { ok: true, changed: true, detail: 'would restore ' + WORKFLOW_FILE };
            const w = writeIfChanged(WORKFLOW_FILE, WORKFLOW_TEMPLATE, false);
            if (!w.ok) return w;
            const left = workflowIssues(WORKFLOW_TEMPLATE);
            if (left.length) return { ok: false, changed: w.changed, detail: 'the workflow template is incomplete: ' + left.join(', ') };
            return { ok: true, changed: true, detail: 'restored ' + WORKFLOW_FILE };
        }
        function actFixReadmeTruth(version, dryRun) {
            const readme = read('README.md');
            if (readme == null) return { ok: false, changed: false, detail: 'README.md is missing' };
            const count = countTests();
            let next = readme;
            const fixes = [];
            const zipNext = next.replace(/rewards-automator-extension-[0-9][0-9.]*\.zip/g, 'rewards-automator-extension-' + version + '.zip');
            if (zipNext !== next) { next = zipNext; fixes.push('zip'); }
            const latestRe = /The latest round is [0-9][0-9.]*\./;
            if (latestRe.test(next) && next.indexOf('The latest round is ' + version + '.') < 0) { next = next.replace(latestRe, 'The latest round is ' + version + '.'); fixes.push('latest'); }
            const metaRe = /metadata [0-9][0-9.]*/;
            if (metaRe.test(next) && next.indexOf('metadata ' + version) < 0) { next = next.replace(metaRe, 'metadata ' + version); fixes.push('metadata'); }
            const countRe = /\(\d+ checks across/;
            if (countRe.test(next) && !new RegExp('\\(\\b' + count + ' checks across').test(next)) { next = next.replace(countRe, '(' + count + ' checks across'); fixes.push('count'); }
            const rangeRe = /from 2\.40\.0 to [0-9][0-9.]*/;
            if (rangeRe.test(next) && next.indexOf('from 2.40.0 to ' + version) < 0) { next = next.replace(rangeRe, 'from 2.40.0 to ' + version); fixes.push('range'); }
            if (!fixes.length) return { ok: true, changed: false, detail: 'README facts already match the repo' };
            const w = writeIfChanged('README.md', next, dryRun);
            if (!w.ok) return w;
            return { ok: true, changed: true, detail: (dryRun ? 'would update README: ' : 'updated README: ') + fixes.join(', ') };
        }
        function actAddResearchNote(version, observation, dryRun) {
            const rel = 'docs/research/round-' + version + '.md';
            if (exists(rel)) return { ok: true, changed: false, detail: rel + ' already exists' };
            const obs = observation || observe();
            const checks = Array.isArray(obs.checks) ? obs.checks : [];
            const bad = checks.filter(function (c) { return !c.ok; }).map(function (c) { return c.name; });
            const t = obs.tests || {};
            const text = '# Round ' + version + ' — repo agent\n\n'
                + 'Written by the repo agent because the round research note was missing.\n\n'
                + '- Version: ' + version + '\n'
                + '- Date: ' + iso().slice(0, 10) + '\n'
                + '- Checks: ' + (checks.length - bad.length) + '/' + checks.length + ' ok' + (bad.length ? ' (' + bad.join(', ') + ' failed)' : '') + '\n'
                + '- Tests: ' + (Number(t.total) || 0) + ' total, ' + (Number(t.passed) || 0) + ' passed, ' + (Number(t.failed) || 0) + ' failed\n'
                + '- Command: `' + TEST_COMMAND + '`\n';
            const w = writeIfChanged(rel, text, dryRun);
            if (!w.ok) return w;
            return { ok: true, changed: true, detail: (dryRun ? 'would write ' : 'wrote ') + rel };
        }
        function fixEnglishText(text) {
            let next = text;
            for (let i = 0; i < ENGLISH_FIX.length; i += 1) next = next.replace(ENGLISH_FIX[i][0], ENGLISH_FIX[i][1]);
            return next;
        }
        function actFixEnglish(version, dryRun) {
            const changed = [];
            const texts = {};
            const files = ['README.md', 'CHANGELOG.md', 'docs/REPO-AGENT.md', 'docs/SAFETY.md', 'docs/features.md', 'docs/AGENT.md', 'docs/research/round-' + version + '.md'];
            files.forEach(function (f) {
                const t = read(f);
                if (t == null) return;
                const next = fixEnglishText(t);
                if (next !== t) { texts[f] = next; changed.push(f); }
            });
            const changes = read('docs/changes.md');
            if (changes != null) {
                const start = changes.indexOf('## What ' + version + ' changes');
                if (start >= 0) {
                    const rest = changes.slice(start + 1);
                    const nextIdx = rest.indexOf('\n## What ');
                    const end = nextIdx < 0 ? changes.length : start + 1 + nextIdx;
                    const sec = changes.slice(start, end);
                    const secNext = fixEnglishText(sec);
                    if (secNext !== sec) {
                        texts['docs/changes.md'] = changes.slice(0, start) + secNext + changes.slice(end);
                        changed.push('docs/changes.md (latest)');
                    }
                }
            }
            if (!changed.length) return { ok: true, changed: false, detail: 'docs already use simple English' };
            if (dryRun) return { ok: true, changed: true, detail: 'would fix English in ' + changed.join(', ') };
            const keys = Object.keys(texts);
            for (let i = 0; i < keys.length; i += 1) {
                const w = writeIfChanged(keys[i], texts[keys[i]], false);
                if (!w.ok) return w;
            }
            return { ok: true, changed: true, detail: 'fixed English in ' + changed.join(', ') };
        }
        function actRefreshTests(dryRun) {
            if (MODE !== 'node' || typeof E.run !== 'function' || E.noTests) return { ok: false, changed: false, detail: 'the test runner is not available here' };
            if (dryRun) return { ok: true, changed: true, detail: 'would run ' + TEST_COMMAND + ' and save ' + TESTS_FILE };
            const files = list('tests').filter(function (f) { return /\.test\.js$/.test(f); }).sort().map(function (f) { return 'tests/' + f; });
            if (!files.length) return { ok: false, changed: false, detail: 'no test files found' };
            const r = run('node', ['--test'].concat(files), { timeout: 300000 });
            const out = String(r.out || '');
            function num(label) {
                const m = out.match(new RegExp('^\\u2139 ' + label + ' (\\d+)', 'm'));
                return m ? Number(m[1]) : 0;
            }
            const total = num('tests');
            const passed = num('pass');
            const failed = num('fail');
            const skipped = num('skipped');
            const errors = [];
            const failRe = /^\u2716\s+(.+)$/gm;
            let fm;
            while ((fm = failRe.exec(out)) && errors.length < 10) errors.push(fm[1].trim().slice(0, 120));
            if (!total && !passed && !r.ok) return { ok: false, changed: false, detail: 'test run failed: ' + String(r.err || out || '').trim().slice(0, 140) };
            const saved = { total: total, passed: passed, failed: failed, skipped: skipped, command: TEST_COMMAND, at: iso(), errors: errors };
            if (typeof E.write === 'function') E.write(TESTS_FILE, JSON.stringify(saved, null, 2) + '\n');
            return { ok: failed === 0, changed: true, detail: 'ran ' + total + ' tests: ' + passed + ' passed, ' + failed + ' failed' + (skipped ? ', ' + skipped + ' skipped' : '') };
        }
        function pruneMemory(mem, atMs) {
            const now = atMs == null ? nowMs() : atMs;
            const before = mem.blocked.length;
            mem.blocked = mem.blocked.filter(function (b) {
                if (!b || !b.until) return true;
                const t = Date.parse(b.until);
                if (!Number.isFinite(t)) return true;
                return (now - t) < STALE_BLOCK_MS;
            });
            let prunedContexts = 0;
            Object.keys(mem.stats || {}).forEach(function (k) {
                const s = mem.stats[k];
                if (!s || !s.contexts) return;
                Object.keys(s.contexts).forEach(function (c) {
                    const cs = s.contexts[c];
                    if (!cs || (Number(cs.wins) + Number(cs.losses)) <= 0) {
                        delete s.contexts[c];
                        prunedContexts += 1;
                    }
                });
            });
            return { blocks: before - mem.blocked.length, contexts: prunedContexts };
        }
        function actMemoryHealth(dryRun) {
            const raw = readMemoryRaw();
            const parsed = parseMemory(raw);
            const base = parsed || freshMemory();
            const cleaned = normalizeMemory(base);
            const prune = pruneMemory(cleaned, nowMs());
            const changed = raw != null && (parsed == null || JSON.stringify(cleaned) !== JSON.stringify(parsed));
            if (!changed) return { ok: true, changed: false, detail: 'memory is clean' };
            if (dryRun) return { ok: true, changed: true, detail: 'would clean the memory file' };
            const ok = saveMemory(cleaned);
            const note = prune.blocks ? ': pruned ' + prune.blocks + ' stale block' + (prune.blocks === 1 ? '' : 's') : '';
            return ok ? { ok: true, changed: true, detail: 'cleaned the memory file' + note } : { ok: false, changed: false, detail: 'could not save the memory file' };
        }
        function act(candidate, options) {
            const opts = options || {};
            const dryRun = opts.dryRun === true;
            const c = candidate || {};
            const kind = String(c.kind || '');
            if (MODE === 'browser' && kind !== 'memory_health') {
                return { ok: false, changed: false, detail: 'only the Node CLI can change repo files (node tools/agent-cli.mjs run)' };
            }
            const version = versionOf();
            try {
                if (kind === 'fix_version') return actFixVersion(version, dryRun);
                if (kind === 'fix_whats_new') return actFixWhatsNew(dryRun);
                if (kind === 'rebuild_userscript') return actRebuildUserscript(dryRun);
                if (kind === 'fix_header') return actFixHeader(dryRun);
                if (kind === 'refresh_extension') return actRefreshExtension(dryRun);
                if (kind === 'fix_readme_truth') return actFixReadmeTruth(version, dryRun);
                if (kind === 'refresh_gates') return actRefreshGates(dryRun);
                if (kind === 'add_research_note') return actAddResearchNote(version, opts.observation, dryRun);
                if (kind === 'fix_english') return actFixEnglish(version, dryRun);
                if (kind === 'fix_docs_links') return actFixDocsLinks(dryRun);
                if (kind === 'fix_links') return actFixLinks(dryRun);
                if (kind === 'fix_workflow') return actFixWorkflow(dryRun);
                if (kind === 'archive_changelog') return actArchiveChangelog(dryRun);
                if (kind === 'fix_gitignore') return actFixGitignore(dryRun);
                if (kind === 'fix_archive_intro') return actFixArchiveIntro(dryRun);
                if (kind === 'refresh_tests') return actRefreshTests(dryRun);
                if (kind === 'memory_health') return actMemoryHealth(dryRun);
                return { ok: false, changed: false, detail: 'unknown action kind: ' + kind };
            } catch (e) {
                return { ok: false, changed: false, detail: 'error: ' + String(e && e.message || e).slice(0, 160) };
            }
        }

        // ---- learn ----------------------------------------------------------
        function trailingFailures(mem, kind, context) {
            let n = 0;
            const at = nowMs();
            for (let i = mem.history.length - 1; i >= 0; i -= 1) {
                const h = mem.history[i];
                if (h.kind !== kind || h.context !== context) continue;
                if (h.ok === true) break;
                const t = Date.parse(h.ts);
                if (Number.isFinite(t) && (at - t) > STREAK_FADE_MS) break;
                n += 1;
            }
            return n;
        }
        function cooldownFor(failures) {
            const extra = Math.max(0, Math.min(3, (Number(failures) || BLOCK_AFTER) - BLOCK_AFTER));
            return Math.min(COOLDOWN_MAX_MS, COOLDOWN_MS * Math.pow(2, extra));
        }
        function findBlock(mem, kind, context) {
            return (mem && Array.isArray(mem.blocked) ? mem.blocked : []).filter(function (b) { return b.kind === kind && b.context === context; })[0] || null;
        }
        function blockActive(b, atMs) {
            if (!b) return false;
            if (!b.until) return true;
            const t = Date.parse(b.until);
            if (!Number.isFinite(t)) return true;
            return (atMs == null ? nowMs() : atMs) < t;
        }
        function learn(candidate, result) {
            const c = candidate || {};
            const kind = String(c.kind || 'unknown');
            const context = String(c.context == null ? '' : c.context);
            const ok = !!(result && result.ok === true);
            const ts = iso();
            const ms = nowMs();
            const mem = loadMemory();
            const st = mem.stats[kind] || { wins: 0, losses: 0, tries: 0, streak: 0, win_streak: 0, last: '', contexts: {} };
            if (!st.contexts) st.contexts = {};
            st.tries += 1;
            if (ok) { st.wins += 1; st.streak = 0; st.win_streak = Math.max(0, Number(st.win_streak) || 0) + 1; }
            else {
                const stLast = Date.parse(st.last);
                if ((Number(st.streak) || 0) > 0 && Number.isFinite(stLast) && (ms - stLast) > STREAK_FADE_MS) st.streak = 0;
                st.losses += 1; st.streak = Math.max(0, Number(st.streak) || 0) + 1; st.win_streak = 0;
            }
            st.last = ts;
            const cs = st.contexts[context] || { wins: 0, losses: 0, tries: 0, streak: 0, win_streak: 0, last: '' };
            cs.tries += 1;
            if (ok) { cs.wins += 1; cs.streak = 0; cs.win_streak = Math.max(0, Number(cs.win_streak) || 0) + 1; }
            else {
                const csLast = Date.parse(cs.last);
                if ((Number(cs.streak) || 0) > 0 && Number.isFinite(csLast) && (ms - csLast) > STREAK_FADE_MS) cs.streak = 0;
                cs.losses += 1; cs.streak = Math.max(0, Number(cs.streak) || 0) + 1; cs.win_streak = 0;
            }
            cs.last = ts;
            st.contexts[context] = cs;
            mem.stats[kind] = st;
            const rec = {
                ts: ts,
                kind: kind,
                context: context,
                score: round4(Number(c.score) || 0),
                ok: ok,
                detail: String(result && result.detail != null ? result.detail : '').slice(0, 200)
            };
            if (c.explored === true) {
                rec.explored = true;
                if (c.explore_reason === 'low_confidence' || c.explore_reason === 'blocked_top') rec.explore_reason = c.explore_reason;
            }
            if (c.probe === true) rec.probe = true;
            mem.history.push(rec);
            if (mem.history.length > HISTORY_MAX) mem.history = mem.history.slice(-HISTORY_MAX);
            if (!ok) {
                const streak = Math.max(cs.streak, trailingFailures(mem, kind, context));
                if (streak >= BLOCK_AFTER) {
                    const until = iso(ms + cooldownFor(streak));
                    const hit = findBlock(mem, kind, context);
                    if (hit) { hit.failures = Math.max(hit.failures, streak); hit.until = until; }
                    else mem.blocked.push({ kind: kind, context: context, failures: streak, since: ts, until: until });
                }
            } else {
                mem.blocked = mem.blocked.filter(function (b) { return !(b.kind === kind && b.context === context); });
            }
            saveMemory(mem);
            return statusFrom(mem);
        }

        // ---- run cycle and status ------------------------------------------
        function exploreResting(mem, atMs) {
            const hist = mem && Array.isArray(mem.history) ? mem.history : [];
            let fails = 0;
            let lastTs = 0;
            for (let i = hist.length - 1; i >= 0; i -= 1) {
                const h = hist[i];
                if (!h || h.explored !== true || h.explore_reason !== 'low_confidence') continue;
                if (h.ok === true) break;
                fails += 1;
                if (fails === 1) {
                    const t = Date.parse(h.ts);
                    if (Number.isFinite(t)) lastTs = t;
                }
            }
            if (fails < EXPLORE_FAIL_STREAK) return false;
            if (!lastTs) return true;
            return ((atMs == null ? nowMs() : atMs) - lastTs) < EXPLORE_REST_MS;
        }
        function explorationsInWindow(mem, atMs) {
            const at = atMs == null ? nowMs() : atMs;
            const hist = mem && Array.isArray(mem.history) ? mem.history : [];
            let n = 0;
            hist.forEach(function (h) {
                if (!h || h.explored !== true || h.explore_reason !== 'low_confidence') return;
                const t = Date.parse(h.ts);
                if (!Number.isFinite(t)) return;
                const age = at - t;
                if (age >= 0 && age < EXPLORE_WINDOW_MS) n += 1;
            });
            return n;
        }
        function explorationBudget(mem, atMs) {
            const used = explorationsInWindow(mem, atMs);
            return { used: used, max: EXPLORE_DAILY_MAX, left: Math.max(0, EXPLORE_DAILY_MAX - used) };
        }
        function chooseOpen(open, mem, blockedTop) {
            if (!open.length) return { chosen: null, reason: null };
            const top = open[0];
            if (blockedTop) return { chosen: top, reason: 'blocked_top' };
            const topTries = (mem.stats[top.kind] && Number(mem.stats[top.kind].tries)) || 0;
            if (topTries < EXPLORE_TRIES) return { chosen: top, reason: null };
            if (exploreResting(mem, nowMs())) return { chosen: top, reason: null };
            if (explorationBudget(mem, nowMs()).left <= 0) return { chosen: top, reason: null };
            let best = null;
            let bestTries = 0;
            for (let i = 1; i < open.length; i += 1) {
                const c = open[i];
                if (c.kind === top.kind) continue;
                const tries = (mem.stats[c.kind] && Number(mem.stats[c.kind].tries)) || 0;
                if (tries > EXPLORE_MAX_TRIES) continue;
                if (c.score < round4(top.score * EXPLORE_RATIO)) continue;
                if (!best || tries < bestTries || (tries === bestTries && c.score > best.score)) { best = c; bestTries = tries; }
            }
            if (best) return { chosen: best, reason: 'low_confidence' };
            return { chosen: top, reason: null };
        }
        function run_cycle(options) {
            const opts = options || {};
            const dryRun = opts.dryRun === true;
            const memory = loadMemory();
            const observation = observe(Object.assign({}, opts, { saveCache: !dryRun && opts.saveCache !== false }));
            const candidates = decide(observation);
            const now = nowMs();
            const blocked = {};
            (memory.blocked || []).forEach(function (b) { if (blockActive(b, now)) blocked[b.kind + '|' + b.context] = b; });
            const open = candidates.filter(function (c) { return !blocked[c.kind + '|' + c.context]; });
            const skipped = candidates.filter(function (c) { return !!blocked[c.kind + '|' + c.context]; }).map(function (c) { return c.id; });
            const pick = chooseOpen(open, memory, candidates.length > 0 && open.length > 0 && candidates[0].id !== open[0].id);
            const chosen = pick.chosen;
            const exploreReason = pick.reason;
            const explored = !!chosen && candidates.length > 0 && candidates[0].id !== chosen.id;
            const memoryOut = function (st) { return { hit_rate: st.hit_rate, confidence: st.confidence, per_kind: st.per_kind, blocked: st.blocked, explored: st.explored, probes: st.probes }; };
            if (dryRun) {
                const lineText = lineFor(memory, chosen ? chosen.title : 'nothing to do');
                const st = statusFrom(memory);
                return {
                    observation: observation,
                    candidates: candidates,
                    chosen: chosen,
                    explored: explored,
                    explore_reason: exploreReason,
                    skipped_blocked: skipped,
                    result: null,
                    memory: memoryOut(st),
                    report_line: lineText
                };
            }
            if (!chosen) {
                const st = statusFrom(memory);
                return {
                    observation: observation,
                    candidates: candidates,
                    chosen: null,
                    explored: false,
                    explore_reason: null,
                    skipped_blocked: skipped,
                    result: null,
                    memory: memoryOut(st),
                    report_line: lineFor(memory, 'nothing to do')
                };
            }
            const actOpts = Object.assign({}, opts, { observation: observation });
            const result = act(chosen, actOpts);
            const blockHit = findBlock(memory, chosen.kind, chosen.context);
            const probe = !!blockHit && !blockActive(blockHit, now);
            const st = learn(Object.assign({}, chosen, { explored: explored, explore_reason: exploreReason, probe: probe }), result);
            return {
                observation: observation,
                candidates: candidates,
                chosen: chosen,
                explored: explored,
                explore_reason: exploreReason,
                skipped_blocked: skipped,
                result: result,
                memory: memoryOut(st),
                report_line: lineFor(loadMemory(), chosen.title)
            };
        }
        function maybe_run(options) {
            const opts = options || {};
            const mem = loadMemory();
            const last = mem.history.length ? mem.history[mem.history.length - 1] : null;
            const lastMs = last && last.ts ? Date.parse(last.ts) : 0;
            if (!opts.force && lastMs && (nowMs() - lastMs) < 6 * 3600 * 1000) {
                return { skipped: true, chosen: null, result: null, report_line: line() };
            }
            return run_cycle(opts);
        }
        function status() {
            return statusFrom(loadMemory());
        }
        function reset_memory() {
            const raw = readMemoryRaw();
            let archived = '';
            const ts = iso().replace(/[:.]/g, '-');
            if (raw && typeof E.writeArchive === 'function') {
                const name = 'memory.archive-' + ts + '.json';
                try { if (E.writeArchive(name, raw)) archived = '.agent/' + name; } catch (e) { archived = ''; }
            }
            saveMemory(freshMemory());
            return { ok: true, archived: archived, memory: statusFrom(freshMemory()) };
        }

        return {
            mode: MODE,
            memory_file: MEMORY_FILE,
            tests_file: TESTS_FILE,
            test_command: TEST_COMMAND,
            kinds: KIND_TITLES,
            observe: observe,
            decide: decide,
            act: act,
            learn: learn,
            run_cycle: run_cycle,
            maybe_run: maybe_run,
            status: status,
            line: line,
            status_summary: function () { return statusSummary(loadMemory()); },
            hit_rate: hitRate,
            rate: function (kind, context) {
                const mem = loadMemory();
                return round4(context ? contextRate(mem, kind, context) : kindRate(mem, kind));
            },
            recent_rate: function (kind, context) { return round4(recentRate(loadMemory(), kind, context)); },
            effective_rate: function (kind, context) { return round4(effectiveRate(loadMemory(), kind, context)); },
            failure_streak: function (kind, context) {
                const mem = loadMemory();
                const s = mem.stats[kind];
                if (context != null && context !== '') {
                    const c = s && s.contexts ? s.contexts[context] : null;
                    if (c) return Math.max(0, Math.floor(Number(c.streak) || 0));
                } else if (s) {
                    return Math.max(0, Math.floor(Number(s.streak) || 0));
                }
                return trailingFailures(mem, kind, String(context == null ? '' : context));
            },
            kind_streak: function (kind) {
                const s = loadMemory().stats[kind];
                return s ? Math.max(0, Math.floor(Number(s.streak) || 0)) : 0;
            },
            win_streak: function (kind, context) {
                const mem = loadMemory();
                const s = mem.stats[kind];
                if (!s) return 0;
                if (context != null && context !== '') {
                    const c = s.contexts ? s.contexts[context] : null;
                    return c ? Math.max(0, Math.floor(Number(c.win_streak) || 0)) : 0;
                }
                return Math.max(0, Math.floor(Number(s.win_streak) || 0));
            },
            retry_dampen: function (kind, context, atMs) {
                return round4(retryDampen(lastOutcome(loadMemory(), kind, String(context == null ? '' : context)), atMs));
            },
            explore_resting: function (atMs) { return exploreResting(loadMemory(), atMs); },
            exploration_budget: function (atMs) { return explorationBudget(loadMemory(), atMs); },
            is_blocked: function (kind, context, atMs) {
                return blockActive(findBlock(loadMemory(), kind, String(context == null ? '' : context)), atMs);
            },
            reset_memory: reset_memory
        };
    }

    const RepoAgent = (typeof window !== 'undefined' && typeof GM_getValue === 'function') ? createRepoAgent({
        mode: 'browser',
        version: function () { return typeof VERSION !== 'undefined' ? VERSION : ''; },
        whatsNew: function () { return typeof WHATS_NEW !== 'undefined' ? WHATS_NEW : null; },
        extVersion: function () { return (typeof window !== 'undefined' && window.__RA_EXT__) ? String(window.__RA_EXT__) : ''; },
        now: function () { return Date.now(); },
        readMemoryRaw: function () {
            try {
                const v = GM_getValue('ra_repo_agent_mem_v1', '');
                if (v == null || v === '') return null;
                return typeof v === 'string' ? v : JSON.stringify(v);
            } catch (e) { return null; }
        },
        writeMemoryRaw: function (text) {
            try { GM_setValue('ra_repo_agent_mem_v1', text); return true; } catch (e) { return false; }
        }
    }) : null;
    if (typeof window !== 'undefined' && RepoAgent) {
        try { window.RewardsRepoAgent = RepoAgent; } catch (e) { /* optional */ }
    }
    if (typeof window === 'undefined' && typeof module !== 'undefined' && module.exports) {
        module.exports = { createRepoAgent: createRepoAgent };
    }
