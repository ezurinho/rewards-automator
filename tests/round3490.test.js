'use strict';

// 3.53.0 checks (no browser, no network):
// 1) the version and the what's new list;
// 2) the header check and fix_header (real check, dry-run, idempotent);
// 3) the gates check and refresh_gates (stale gate files, dry-run, honest failure);
// 4) context-aware success rates;
// 5) the recency-weighted rate reacts faster;
// 6) the failure streak resets on success and status shows confidence;
// 7) the cooldown before retrying a blocked pair, the explored action and the probe;
// 8) faster observation: in-memory build check, read cache, summary, CI cache;
// 9) the real actions fix a repo copy with the new header step and stay idempotent;
// 10) the real run cycle with the CLI, status confidence and the committed memory;
// 11) old 3.48.0 memory loads, upgrades on learn and stays on the schema;
// 12) the panel, popup, docs and gates cover 3.53.0 and the AI agent stays separate.

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const { createHash } = require('node:crypto');

const root = path.join(__dirname, '..');
const source = fs.readFileSync(path.join(root, 'rewards-automator.user.js'), 'utf8').replace(/\r\n/g, '\n');
const ext = (f) => fs.readFileSync(path.join(root, 'extension', f), 'utf8');
const cli = path.join(root, 'tools', 'agent-cli.mjs');
const { createRepoAgent } = require('../src/35-repo-agent.js');

const NEW_TEXT = 'repo agent: gitignore, archive check, streak fade';
const NOTE = 'New in 3.53.0: repo agent: gitignore, archive check, streak fade · repo agent: changelog trim, probes, budget · repo agent: links, fading retry, explore';
const CHECK_NAMES = ['version', 'whats_new', 'build', 'header', 'checksums', 'extension', 'workflow', 'gates', 'docs', 'links', 'changelog', 'readme', 'english', 'tests', 'memory', 'ci', 'gitignore', 'archive'];

function whats() {
  const start = source.indexOf('    const WHATS_NEW = [');
  const end = source.indexOf('];', start);
  return new Function(source.slice(start, end + 2) + '\nreturn WHATS_NEW;')();
}

function memEnv(over) {
  const o = over || {};
  const files = Object.assign({}, o.files || {});
  let memRaw = o.memory == null ? null : o.memory;
  let clock = o.now || Date.parse('2026-12-29T21:00:00.000Z');
  const env = {
    mode: o.mode || 'node',
    version: o.version,
    read: (rel) => (rel in files ? files[rel] : null),
    write: (rel, text) => {
      if (files[rel] === text) return { ok: true, changed: false };
      files[rel] = text;
      return { ok: true, changed: true };
    },
    exists: (rel) => rel in files,
    list: (rel) => (o.list && o.list[rel]) || [],
    run: o.run || (() => ({ ok: true, code: 0, out: '', err: '' })),
    sha256: o.sha256 || (() => 'a'.repeat(64)),
    readMemoryRaw: () => memRaw,
    writeMemoryRaw: (text) => { memRaw = text; return true; },
    writeArchive: () => true,
    now: () => clock,
    noTests: true
  };
  return { env: env, files: files, raw: () => memRaw, setNow: (ms) => { clock = ms; } };
}

function copyRepo() {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'ra-agent-349-'));
  const skip = new Set(['.git', 'dist', 'node_modules', '.agent']);
  fs.cpSync(root, tmp, {
    recursive: true,
    filter: (src) => {
      const rel = path.relative(root, src).split(path.sep).join('/');
      if (!rel) return true;
      return !skip.has(rel.split('/')[0]);
    }
  });
  return tmp;
}

function fileEnv(tmp, over) {
  const o = over || {};
  const at = (rel) => path.join(tmp, rel);
  const memPath = o.memory || path.join(tmp, '.agent', 'memory.json');
  let clock = o.now || Date.parse('2026-12-29T22:00:00.000Z');
  const reads = {};
  const calls = [];
  const env = {
    mode: 'node',
    read(rel) {
      reads[rel] = (reads[rel] || 0) + 1;
      try { return fs.readFileSync(at(rel), 'utf8').replace(/\r\n/g, '\n'); } catch (e) { return null; }
    },
    write(rel, text) {
      try {
        fs.mkdirSync(path.dirname(at(rel)), { recursive: true });
        fs.writeFileSync(at(rel), text);
        return { ok: true, changed: true };
      } catch (e) { return { ok: false, changed: false, detail: String(e) }; }
    },
    exists(rel) { return fs.existsSync(at(rel)); },
    list(rel) { try { return fs.readdirSync(at(rel)); } catch (e) { return []; } },
    sha256(rel) {
      try { return createHash('sha256').update(fs.readFileSync(at(rel))).digest('hex'); } catch (e) { return null; }
    },
    run(cmd, args) {
      calls.push(cmd + ' ' + (args || []).join(' '));
      if (o.run) return o.run(cmd, args);
      return { ok: true, code: 0, out: '', err: '' };
    },
    readMemoryRaw() { try { return fs.existsSync(memPath) ? fs.readFileSync(memPath, 'utf8') : null; } catch (e) { return null; } },
    writeMemoryRaw(text) {
      try {
        fs.mkdirSync(path.dirname(memPath), { recursive: true });
        const tmpFile = memPath + '.tmp-' + process.pid;
        fs.writeFileSync(tmpFile, text);
        fs.renameSync(tmpFile, memPath);
        return true;
      } catch (e) { return false; }
    },
    now: () => clock,
    noTests: true
  };
  return { env, reads, calls, setNow: (ms) => { clock = ms; }, getNow: () => clock };
}

function runCli(args, cwd) {
  const r = spawnSync(process.execPath, [cli].concat(args), {
    cwd: cwd || root,
    encoding: 'utf8',
    windowsHide: true,
    timeout: 120000
  });
  if (r.error) throw r.error;
  if (r.status !== 0 && r.status !== 1) throw new Error('agent-cli exited ' + r.status + ': ' + String(r.stderr || '').slice(0, 400));
  return r.stdout;
}

test('3.53.0: the version and the what\'s new list', () => {
  assert.match(source, /\/\/ @version\s+3\.53\.0/);
  assert.match(source, /const VERSION = '3\.53\.0';/);
  const w = whats();
  assert.equal(w.length, 3);
  assert.deepEqual(w.map((x) => x.v), ['3.53.0', '3.52.0', '3.51.0']);
  assert.equal(w[0].text, NEW_TEXT);
  assert.equal(w[1].text, 'repo agent: changelog trim, probes, budget');
  assert.equal(w[2].text, 'repo agent: links, fading retry, explore');
  const note = 'New in 3.53.0: ' + w.map((x) => x.text).join(' · ');
  assert.ok(note.length <= 160, 'the note is ' + note.length + ' chars');
  assert.equal(note, NOTE);
  assert.equal(JSON.parse(ext('manifest.json')).version, '3.53.0');
  assert.match(ext('shim.js'), /globalThis\.__RA_EXT__ = '3\.53\.0';/);
  assert.match(ext('popup.html'), /<span class="sub" id="ver">v3\.53\.0<\/span>/);
  assert.match(ext('popup.js'), /let version = '3\.53\.0';/);
  assert.match(ext('popup.js'), /\{ v: '3\.53\.0', text: 'repo agent: gitignore, archive check, streak fade' \},\n  \{ v: '3\.52\.0', text: 'repo agent: changelog trim, probes, budget' \},\n  \{ v: '3\.51\.0', text: 'repo agent: links, fading retry, explore' \}/);
  assert.match(ext('update.js'), /let version = '3\.53\.0';/);
  assert.match(ext('background.js'), /Rewards Automator 3\.53\.0 - Edge extension background/);
  assert.match(ext('bridge.js'), /Rewards Automator 3\.53\.0 - Edge extension content script/);
  assert.match(fs.readFileSync(path.join(root, 'README.md'), 'utf8'), /rewards-automator-extension-3\.53\.0\.zip/);
});

test('3.53.0: the header check and fix_header (real check, dry-run, idempotent)', () => {
  const m = memEnv({
    files: {
      'src/00-header.js': '// ==UserScript==\n// @name         Rewards Automator\n// ==/UserScript==\n(function () {\n'
    }
  });
  const a = createRepoAgent(m.env);
  const dry = a.act({ kind: 'fix_header', context: 'header' }, { dryRun: true });
  assert.equal(dry.ok, true);
  assert.equal(dry.changed, true);
  assert.match(dry.detail, /would fix the userscript header: /);
  assert.ok(dry.detail.includes('updateURL'));
  assert.ok(dry.detail.includes('match:https://rewards.microsoft.com/*'));
  assert.ok(!m.files['src/00-header.js'].includes('@updateURL'), 'dry-run did not edit the header');
  const real = a.act({ kind: 'fix_header', context: 'header' });
  assert.equal(real.ok, true);
  assert.equal(real.changed, true);
  const text = m.files['src/00-header.js'];
  assert.ok(text.includes('// @author       ezurinho'));
  assert.ok(text.includes('// @updateURL    https://github.com/ezurinho/rewards-automator/releases/latest/download/rewards-automator.user.js'));
  assert.ok(text.includes('// @downloadURL  https://github.com/ezurinho/rewards-automator/releases/latest/download/rewards-automator.user.js'));
  assert.ok(text.includes('// @supportURL   https://github.com/ezurinho/rewards-automator/issues'));
  assert.ok(text.includes('// @match        https://rewards.microsoft.com/*'));
  assert.ok(text.includes('// @grant        GM_xmlhttpRequest'));
  assert.ok(text.includes('// @run-at       document-idle'));
  assert.ok(text.endsWith('(function () {\n'));
  assert.equal((text.match(/^\/\/ @name\s+Rewards Automator$/gm) || []).length, 1, 'the existing name line is kept once');
  const again = a.act({ kind: 'fix_header', context: 'header' });
  assert.equal(again.ok, true);
  assert.equal(again.changed, false);
  assert.equal(again.detail, 'the userscript header is complete');
  const missing = createRepoAgent(memEnv({ files: { 'src/00-header.js': '// no header here\n' } }).env);
  const bad = missing.act({ kind: 'fix_header', context: 'header' });
  assert.equal(bad.ok, false);
  assert.match(bad.detail, /header block is missing/);

  const tmp = copyRepo();
  try {
    const headerPath = path.join(tmp, 'src', '00-header.js');
    const orig = fs.readFileSync(headerPath, 'utf8');
    const broken = orig
      .replace(/^\/\/ @author\s+ezurinho\n/m, '')
      .replace(/^\/\/ @updateURL\s+.+\n/m, '')
      .replace(/^\/\/ @match\s+https:\/\/rewards\.microsoft\.com\/\*\n/m, '');
    assert.notEqual(broken, orig);
    fs.writeFileSync(headerPath, broken);
    const { createAgent } = require('../tools/agent-cli.mjs');
    const agent = createAgent({ root: tmp, noTests: true });
    const obs0 = agent.observe();
    const header0 = obs0.checks.find((c) => c.name === 'header');
    assert.equal(header0.ok, false);
    const issues = JSON.parse(header0.detail).issues;
    assert.ok(issues.includes('missing:author'));
    assert.ok(issues.includes('missing:updateURL'));
    assert.ok(issues.includes('missing:match:https://rewards.microsoft.com/*'));
    assert.equal(obs0.checks.find((c) => c.name === 'build').ok, false, 'the userscript no longer matches src/');
    const cands = agent.decide(obs0);
    const hc = cands.find((c) => c.kind === 'fix_header');
    assert.ok(hc, 'fix_header is a candidate');
    assert.equal(hc.context, 'header');
    assert.equal(hc.base, 0.9);
    assert.equal(hc.title, 'fix userscript header');
    const fixed = agent.act(hc, {});
    assert.equal(fixed.ok, true);
    assert.equal(fixed.changed, true);
    assert.equal(agent.observe().checks.find((c) => c.name === 'header').ok, true);
    const rebuilt = agent.act({ kind: 'rebuild_userscript', context: 'build' }, {});
    assert.equal(rebuilt.ok, true);
    assert.equal(agent.observe().checks.find((c) => c.name === 'build').ok, true);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('3.53.0: the gates check and refresh_gates (stale gate files, dry-run, honest failure)', () => {
  const tmp = copyRepo();
  try {
    const gatePath = path.join(tmp, 'agent-gate.json');
    const gate = JSON.parse(fs.readFileSync(gatePath, 'utf8'));
    gate.version = '3.40.0';
    fs.writeFileSync(gatePath, JSON.stringify(gate, null, 1) + '\n');
    const { createAgent } = require('../tools/agent-cli.mjs');
    const agent = createAgent({ root: tmp, noTests: true });
    const obs = agent.observe();
    const g = obs.checks.find((c) => c.name === 'gates');
    assert.equal(g.ok, false);
    assert.ok(JSON.parse(g.detail).issues.includes('agent:version:3.40.0'));
    const cands = agent.decide(obs);
    const rc = cands.find((c) => c.kind === 'refresh_gates');
    assert.ok(rc, 'refresh_gates is a candidate');
    assert.equal(rc.context, 'gates');
    assert.equal(rc.base, 0.72);
    assert.equal(rc.title, 'refresh Edge gates');
    assert.equal(agent.observe().checks.find((c) => c.name === 'build').ok, true, 'the gate file does not break the build check');
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
  const m = memEnv();
  const a = createRepoAgent(m.env);
  const dry = a.act({ kind: 'refresh_gates', context: 'gates' }, { dryRun: true });
  assert.equal(dry.ok, true);
  assert.equal(dry.changed, true);
  assert.equal(dry.detail, 'would run node tools/agent-gate.mjs and node tools/popup-gate.mjs');
  const failEnv = memEnv({ run: () => ({ ok: false, code: 1, out: '', err: 'Cannot find module playwright' }) }).env;
  const fail = createRepoAgent(failEnv).act({ kind: 'refresh_gates', context: 'gates' }, {});
  assert.equal(fail.ok, false);
  assert.match(fail.detail, /agent-gate failed: Cannot find module playwright/);
  let n = 0;
  const changeEnv = memEnv({
    run: () => ({ ok: true, code: 0, out: 'ok', err: '' }),
    sha256: () => { n += 1; return n <= 2 ? 'a'.repeat(64) : 'b'.repeat(64); }
  }).env;
  const changed = createRepoAgent(changeEnv).act({ kind: 'refresh_gates', context: 'gates' }, {});
  assert.equal(changed.ok, true);
  assert.equal(changed.changed, true);
  assert.equal(changed.detail, 'refreshed agent-gate.json and popup-gate.json');
  const same = createRepoAgent(memEnv({ sha256: () => 'a'.repeat(64) }).env).act({ kind: 'refresh_gates', context: 'gates' }, {});
  assert.equal(same.ok, true);
  assert.equal(same.changed, false);
  assert.equal(same.detail, 'the gates were already current');
  const browser = createRepoAgent(memEnv({ mode: 'browser' }).env).act({ kind: 'refresh_gates', context: 'gates' }, {});
  assert.equal(browser.ok, false);
  assert.match(browser.detail, /only the Node CLI can change repo files/);
});

test('3.53.0: context-aware success rates', () => {
  const m = memEnv();
  const agent = createRepoAgent(m.env);
  const cv = { kind: 'fix_version', context: 'version', score: 0.5 };
  const ce = { kind: 'fix_version', context: 'ext_version', score: 0.5 };
  for (let i = 0; i < 5; i += 1) agent.learn(cv, { ok: true, changed: true, detail: 'ok' });
  for (let i = 0; i < 5; i += 1) agent.learn(ce, { ok: false, changed: false, detail: 'no' });
  assert.equal(agent.rate('fix_version'), 0.5, 'the kind Laplace rate blends both contexts');
  assert.equal(agent.rate('fix_version', 'version'), 0.8571, '(5 + 1) / (5 + 0 + 2)');
  assert.equal(agent.rate('fix_version', 'ext_version'), 0.1429, '(0 + 1) / (0 + 5 + 2)');
  assert.equal(agent.rate('fix_version', 'unseen'), 0.5, 'an unseen context uses the kind rate');
  assert.equal(agent.recent_rate('fix_version'), 0.3252, 'the kind recent rate sees the newer losses');
  assert.equal(agent.recent_rate('fix_version', 'version'), 0.8135, 'the context recent rate keeps the 5 wins');
  assert.equal(agent.recent_rate('fix_version', 'ext_version'), 0.1865);
  assert.equal(agent.effective_rate('fix_version', 'version'), 0.746, '0.5 * blend + 0.5 * context recent');
  assert.equal(agent.effective_rate('fix_version', 'ext_version'), 0.254);
  assert.equal(agent.effective_rate('fix_version', 'unseen'), 0.4126, 'unseen context: 0.5 * kind rate + 0.5 * kind recent');
  assert.ok(agent.effective_rate('fix_version', 'version') > agent.effective_rate('fix_version', 'unseen'));
  assert.ok(agent.effective_rate('fix_version', 'unseen') > agent.effective_rate('fix_version', 'ext_version'));
  const st = agent.status();
  assert.equal(st.per_kind.fix_version.contexts, 2);
  assert.equal(st.per_kind.fix_version.streak, 5, 'the last 5 acts were losses');
  const obs = {
    version: '3.53.0',
    tests: { total: 0, passed: 0, failed: 0, skipped: 0, command: 'node --test tests/*.test.js' },
    checks: [{ name: 'version', ok: false, detail: '{"bad":[]}' }],
    ci: {}, errors: [], deps: {}, timestamp: '2026-12-29T21:00:00.000Z'
  };
  const cand = agent.decide(obs)[0];
  assert.equal(cand.kind, 'fix_version');
  assert.equal(cand.score, 0.769, '0.95 * (0.25 + 0.75 * 0.746): the score uses the context-aware rate');
  const fresh = createRepoAgent(memEnv().env);
  assert.equal(fresh.decide(obs)[0].score, 0.5938, 'a fresh context starts at 0.5');
});

test('3.53.0: the recency-weighted rate reacts faster', () => {
  const m1 = memEnv();
  const a1 = createRepoAgent(m1.env);
  const c = { kind: 'memory_health', context: 'memory', score: 0.1 };
  for (let i = 0; i < 8; i += 1) a1.learn(c, { ok: true, changed: false, detail: 'ok' });
  a1.learn(c, { ok: false, changed: false, detail: 'bad' });
  assert.equal(a1.rate('memory_health'), 0.8182, '(8 + 1) / (8 + 1 + 2)');
  assert.equal(a1.recent_rate('memory_health'), 0.684, 'the newest loss weighs 1 and the 8 wins decay by 0.8');
  assert.equal(a1.effective_rate('memory_health', 'memory'), 0.7511);
  assert.ok(a1.recent_rate('memory_health') < a1.rate('memory_health'), 'a recent loss pulls the recent rate down');
  const m2 = memEnv();
  const a2 = createRepoAgent(m2.env);
  a2.learn(c, { ok: false, changed: false, detail: 'bad' });
  for (let i = 0; i < 8; i += 1) a2.learn(c, { ok: true, changed: false, detail: 'ok' });
  assert.equal(a2.rate('memory_health'), 0.8182, 'the Laplace rate ignores the order');
  assert.equal(a2.recent_rate('memory_health'), 0.8155, 'the newest 8 wins outweigh the old loss');
  assert.ok(a2.recent_rate('memory_health') > a1.recent_rate('memory_health'), 'the same totals in a different order give a different recent rate');
  assert.ok(a2.effective_rate('memory_health', 'memory') > a1.effective_rate('memory_health', 'memory'));
  const m3 = memEnv();
  const a3 = createRepoAgent(m3.env);
  for (let i = 0; i < 10; i += 1) a3.learn(c, { ok: true, changed: false, detail: 'ok' });
  a3.learn(c, { ok: false, changed: false, detail: 'bad' });
  assert.equal(a3.rate('memory_health'), 0.8462);
  assert.equal(a3.recent_rate('memory_health'), 0.6906);
  assert.ok(a3.rate('memory_health') - a3.recent_rate('memory_health') > 0.15, 'a recent loss drops the recent rate much faster than the Laplace rate');
  const st = a3.status();
  assert.equal(st.per_kind.memory_health.recent_rate, 0.6906);
  assert.equal(st.per_kind.memory_health.rate, 0.8462);
});

test('3.53.0: the failure streak resets on success and status shows confidence', () => {
  const m = memEnv();
  const agent = createRepoAgent(m.env);
  const cv = { kind: 'fix_version', context: 'version', score: 0.5 };
  const ce = { kind: 'fix_version', context: 'ext_version', score: 0.5 };
  const ok = { kind: 'memory_health', context: 'memory', score: 0.1 };
  agent.learn(cv, { ok: false, changed: false, detail: 'missing files' });
  agent.learn(ok, { ok: true, changed: false, detail: 'memory is clean' });
  agent.learn(cv, { ok: false, changed: false, detail: 'missing files' });
  assert.equal(agent.failure_streak('fix_version', 'version'), 2, 'another kind in between does not reset the streak');
  assert.equal(agent.kind_streak('fix_version'), 2);
  assert.equal(agent.status().blocked.length, 1);
  assert.equal(agent.status().blocked[0].context, 'version');
  agent.learn(ce, { ok: false, changed: false, detail: 'missing files' });
  assert.equal(agent.kind_streak('fix_version'), 3, 'the kind streak counts every context');
  assert.equal(agent.failure_streak('fix_version', 'ext_version'), 1);
  const cleared = agent.learn(cv, { ok: true, changed: true, detail: 'updated extension/shim.js' });
  assert.equal(agent.kind_streak('fix_version'), 0, 'a success resets the kind streak');
  assert.equal(agent.failure_streak('fix_version', 'version'), 0, 'a success resets the context streak');
  assert.equal(agent.failure_streak('fix_version', 'ext_version'), 1, 'the other context keeps its streak');
  assert.equal(cleared.blocked.length, 0, 'the version block is cleared');
  assert.equal(cleared.per_kind.fix_version.confidence, 0.5, '4 tries: 4 / (4 + 4)');
  assert.equal(cleared.per_kind.fix_version.streak, 0);
  assert.equal(cleared.per_kind.fix_version.contexts, 2);
  assert.equal(cleared.per_kind.memory_health.confidence, 0.2, '1 try: 1 / (1 + 4)');
  assert.equal(cleared.confidence, 0.5556, '5 tries: 5 / (5 + 4)');
  assert.equal(agent.status().confidence, 0.5556);
  assert.match(agent.status_summary(), /^confidence 56% · /);
  assert.ok(agent.status_summary().includes('fix_version 1/4 (conf 50%)'));
  assert.ok(agent.status_summary().includes('memory_health 1/1 (conf 20%)'));
  assert.equal(agent.kind_streak('memory_health'), 0);
});

test('3.53.0: the cooldown before retrying a blocked pair, the explored action and the probe', () => {
  const tmp = copyRepo();
  try {
    const readmePath = path.join(tmp, 'README.md');
    const readme = fs.readFileSync(readmePath, 'utf8');
    fs.writeFileSync(readmePath, readme.replace('metadata 3.53.0', 'metadata 3.49.0'));
    const fe = fileEnv(tmp);
    let failReadme = true;
    const baseWrite = fe.env.write;
    fe.env.write = (rel, text) => {
      if (rel === 'README.md' && failReadme) return { ok: false, changed: false, detail: 'disk full' };
      return baseWrite(rel, text);
    };
    const agent = createRepoAgent(fe.env);
    const T0 = fe.getNow();
    const H = 3600 * 1000;
    const r1 = agent.run_cycle({});
    assert.equal(r1.chosen.kind, 'fix_readme_truth');
    assert.equal(r1.chosen.context, 'readme');
    assert.equal(r1.result.ok, false);
    assert.match(r1.result.detail, /disk full/);
    assert.equal(r1.explored, false);
    assert.deepEqual(r1.skipped_blocked, []);
    assert.equal(r1.report_line, 'agent: fix README facts · hit rate 0% (0/1) · 0 blocked');
    const r2 = agent.run_cycle({});
    assert.equal(r2.chosen.kind, 'fix_readme_truth');
    assert.equal(r2.result.ok, false);
    assert.equal(r2.memory.blocked.length, 1);
    assert.equal(r2.memory.blocked[0].failures, 2);
    assert.equal(r2.memory.blocked[0].until, new Date(T0 + 6 * H).toISOString(), 'the first cooldown is 6 hours');
    assert.equal(agent.is_blocked('fix_readme_truth', 'readme', T0 + 6 * H - 1), true);
    assert.equal(agent.is_blocked('fix_readme_truth', 'readme', T0 + 6 * H), false);
    assert.equal(r2.report_line, 'agent: fix README facts · hit rate 0% (0/2) · 1 blocked');

    fe.setNow(T0 + 1 * H);
    const r3 = agent.run_cycle({});
    assert.equal(r3.chosen.kind, 'memory_health', 'the blocked top action is skipped and the next open one runs');
    assert.equal(r3.explored, true, 'the report says a lower-ranked action was explored');
    assert.deepEqual(r3.skipped_blocked, ['fix_readme_truth:readme']);
    assert.equal(r3.result.ok, true);
    assert.equal(r3.report_line, 'agent: check memory health · hit rate 33% (1/3) · 1 blocked');

    fe.setNow(T0 + 6 * H + 60000);
    assert.equal(agent.is_blocked('fix_readme_truth', 'readme'), false, 'the cooldown is over');
    const r4 = agent.run_cycle({});
    assert.equal(r4.chosen.kind, 'fix_readme_truth', 'the cooldown lets the agent probe the pair again');
    assert.equal(r4.explored, false);
    assert.equal(r4.result.ok, false);
    assert.equal(r4.memory.blocked.length, 1);
    assert.equal(r4.memory.blocked[0].failures, 3);
    assert.equal(r4.memory.blocked[0].until, new Date(T0 + 6 * H + 60000 + 12 * H).toISOString(), 'the second cooldown doubles to 12 hours');
    assert.equal(r4.report_line, 'agent: fix README facts · hit rate 25% (1/4) · 1 blocked');

    failReadme = false;
    fe.setNow(T0 + 6 * H + 60000 + 12 * H + 60000);
    const r5 = agent.run_cycle({});
    assert.equal(r5.chosen.kind, 'fix_readme_truth');
    assert.equal(r5.result.ok, true);
    assert.equal(r5.result.changed, true);
    assert.equal(r5.memory.blocked.length, 0, 'a success clears the block');
    assert.equal(r5.report_line, 'agent: fix README facts · hit rate 40% (2/5) · 0 blocked');
    assert.equal(agent.kind_streak('fix_readme_truth'), 0);
    assert.equal(agent.failure_streak('fix_readme_truth', 'readme'), 0);
    assert.match(fs.readFileSync(readmePath, 'utf8'), /metadata 3\.53\.0/);
    const hist = JSON.parse(fs.readFileSync(path.join(tmp, '.agent', 'memory.json'), 'utf8')).history;
    assert.deepEqual(hist.map((h) => h.ok), [false, false, true, false, true]);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('3.53.0: faster observation: in-memory build check, read cache, summary, CI cache', () => {
  const tmp = copyRepo();
  try {
    const fe = fileEnv(tmp);
    const agent = createRepoAgent(fe.env);
    const obs = agent.observe({ noNetwork: true });
    assert.deepEqual(obs.checks.map((c) => c.name), CHECK_NAMES);
    assert.deepEqual(obs.summary, { total: 18, ok: 18, failed: [] });
    assert.equal(typeof obs.elapsed_ms, 'number');
    assert.ok(obs.elapsed_ms >= 0);
    assert.equal(fe.calls.length, 0, 'the build check runs in memory and no gh call is made with noNetwork');
    assert.ok(obs.checks.find((c) => c.name === 'build').detail.includes('matches src/ (18 modules)'));
    assert.equal(fe.reads['README.md'], 1, 'README.md is read once thanks to the read cache');
    assert.equal(fe.reads['src/00-header.js'], 1, 'src/00-header.js is read once for the version, the build and the header checks');
    assert.equal(fe.reads['src/10-constants.js'], 1);
    assert.equal(obs.ci.available, true);
    assert.equal(obs.ci.syntaxStep, true);
    assert.equal(obs.ci.sumsStep, true);
    assert.equal(obs.ci.relStep, true);
    assert.equal(obs.ci.testStep, true);
    assert.equal(obs.ci.browserStep, true);
    assert.equal(obs.ci.state, 'unknown');
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
  const tmp2 = copyRepo();
  try {
    fs.mkdirSync(path.join(tmp2, '.git'));
    const ghOut = JSON.stringify([{ conclusion: 'success', status: 'completed', workflowName: 'check', headBranch: 'main', createdAt: '2026-12-29T21:30:26Z' }]);
    const fe = fileEnv(tmp2, {
      run: (cmd) => (cmd === 'gh' ? { ok: true, code: 0, out: ghOut, err: '' } : { ok: true, code: 0, out: '', err: '' })
    });
    const agent = createRepoAgent(fe.env);
    const T = fe.getNow();
    const o1 = agent.observe({});
    assert.equal(fe.calls.filter((c) => c.startsWith('gh ')).length, 1);
    assert.equal(o1.ci.state, 'success');
    assert.equal(o1.ci.last.conclusion, 'success');
    assert.ok(fs.existsSync(path.join(tmp2, '.agent', 'ci.json')), 'the CI state is cached in .agent/ci.json');
    const o2 = agent.observe({});
    assert.equal(fe.calls.filter((c) => c.startsWith('gh ')).length, 1, 'the second observe within 15 min uses the cache');
    assert.equal(o2.ci.state, 'success');
    fe.setNow(T + 16 * 60 * 1000);
    const o3 = agent.observe({});
    assert.equal(fe.calls.filter((c) => c.startsWith('gh ')).length, 2, 'after 15 min the CI state is checked again');
    assert.equal(o3.ci.state, 'success');
  } finally {
    fs.rmSync(tmp2, { recursive: true, force: true });
  }
  const tmp3 = copyRepo();
  try {
    fs.mkdirSync(path.join(tmp3, '.git'));
    const ghOut = JSON.stringify([{ conclusion: 'success', status: 'completed', workflowName: 'check', headBranch: 'main', createdAt: '2026-12-29T21:30:26Z' }]);
    const fe = fileEnv(tmp3, {
      run: (cmd) => (cmd === 'gh' ? { ok: true, code: 0, out: ghOut, err: '' } : { ok: true, code: 0, out: '', err: '' })
    });
    const agent = createRepoAgent(fe.env);
    const dry = agent.run_cycle({ dryRun: true });
    assert.equal(dry.chosen.kind, 'memory_health');
    assert.equal(fe.calls.filter((c) => c.startsWith('gh ')).length, 1, 'dry-run still observes CI');
    assert.equal(fs.existsSync(path.join(tmp3, '.agent', 'ci.json')), false, 'dry-run does not write the CI cache');
    assert.equal(fs.existsSync(path.join(tmp3, '.agent', 'memory.json')), false, 'dry-run does not write the memory');
  } finally {
    fs.rmSync(tmp3, { recursive: true, force: true });
  }
});

test('3.53.0: the real actions fix a repo copy with the new header step and stay idempotent', async () => {
  const tmp = copyRepo();
  try {
    const { createAgent } = await import('../tools/agent-cli.mjs');
    const read = (rel) => fs.readFileSync(path.join(tmp, rel), 'utf8');
    const write = (rel, text) => fs.writeFileSync(path.join(tmp, rel), text);
    write('src/00-header.js', read('src/00-header.js')
      .replace(/^\/\/ @author\s+ezurinho\n/m, '')
      .replace(/^\/\/ @updateURL\s+.+\n/m, '// @updateURL    https://example.com/old.user.js\n'));
    write('extension/shim.js', read('extension/shim.js').replace("globalThis.__RA_EXT__ = '3.53.0';", "globalThis.__RA_EXT__ = '3.40.0';"));
    write('extension/popup.js', read('extension/popup.js').replace("text: 'repo agent: links, fading retry, explore'", "text: 'old note'"));
    write('README.md', read('README.md')
      .replace('rewards-automator-extension-3.53.0.zip', 'rewards-automator-extension-3.40.0.zip')
      .replace('The latest round is 3.53.0.', 'The latest round is 3.40.0.')
      .replace('metadata 3.53.0', 'metadata 3.40.0')
      .replace('1380 checks across', '1000 checks across')
      .replace('from 2.40.0 to 3.53.0', 'from 2.40.0 to 3.40.0'));
    fs.rmSync(path.join(tmp, 'docs', 'research', 'round-3.53.0.md'));
    write('docs/SAFETY.md', '- La función de prueba.\n' + read('docs/SAFETY.md'));
    write('rewards-automator.user.js', read('rewards-automator.user.js') + '// repo-agent-stale\n');
    write('_rel/rewards-automator.user.js', read('_rel/rewards-automator.user.js') + '// repo-agent-stale\n');
    fs.mkdirSync(path.join(tmp, '.agent'), { recursive: true });
    write('.agent/memory.json', '{bad');
    const agent = createAgent({ root: tmp, noTests: true });
    const obs0 = agent.observe();
    const failing = obs0.checks.filter((c) => !c.ok).map((c) => c.name);
    for (const name of ['version', 'whats_new', 'build', 'header', 'checksums', 'readme', 'docs', 'english', 'memory']) {
      assert.ok(failing.includes(name), name + ' fails before the fixes');
    }
    assert.equal(obs0.checks.find((c) => c.name === 'gates').ok, true, 'the gate files are fine');
    const done = [];
    let report = null;
    for (let i = 0; i < 20; i += 1) {
      report = agent.run_cycle({});
      assert.ok(report.chosen, 'cycle ' + i + ' has a chosen action');
      assert.equal(report.result.ok, true, report.chosen.kind + ' should succeed: ' + report.result.detail);
      done.push(report.chosen.kind);
      if (report.chosen.kind === 'memory_health' && report.result.changed === false) break;
    }
    for (const kind of ['fix_version', 'rebuild_userscript', 'fix_header', 'refresh_extension', 'fix_readme_truth', 'fix_whats_new', 'fix_english', 'add_research_note']) {
      assert.ok(done.includes(kind), kind + ' ran in the loop: ' + done.join(', '));
    }
    assert.equal(done[done.length - 1], 'memory_health');
    assert.match(read('src/00-header.js'), /^\/\/ @author\s+ezurinho$/m);
    assert.match(read('src/00-header.js'), /^\/\/ @updateURL\s+https:\/\/github\.com\/ezurinho\/rewards-automator\/releases\/latest\/download\/rewards-automator\.user\.js$/m);
    assert.match(read('rewards-automator.user.js'), /\/\/ @author\s+ezurinho\n/);
    assert.match(read('rewards-automator.user.js'), /\/\/ @updateURL\s+https:\/\/github\.com\/ezurinho\/rewards-automator\/releases\/latest\/download\/rewards-automator\.user\.js\n/);
    const obs1 = agent.observe();
    const left = obs1.checks.filter((c) => !c.ok).map((c) => c.name);
    assert.deepEqual(left, [], 'every check passes after the fixes: ' + JSON.stringify(obs1.checks.filter((c) => !c.ok)));
    const again = agent.act({ kind: 'fix_header', context: 'header' }, { dryRun: false });
    assert.equal(again.ok, true);
    assert.equal(again.changed, false);
    assert.equal(again.detail, 'the userscript header is complete');
    const pack = agent.act({ kind: 'refresh_extension', context: '' }, { dryRun: false });
    assert.equal(pack.ok, true);
    assert.equal(pack.changed, false, 'the extension package is current after the loop');
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('3.53.0: the real run cycle with the CLI, status confidence and the committed memory', () => {
  const tmp = copyRepo();
  try {
    const out = runCli(['run', '--no-tests', '--no-network', '--json', '--root', tmp]);
    const report = JSON.parse(out);
    assert.equal(report.chosen.kind, 'memory_health');
    assert.equal(report.explored, false);
    assert.deepEqual(report.skipped_blocked, []);
    assert.equal(report.result.ok, true);
    assert.equal(report.result.changed, false);
    assert.equal(report.report_line, 'agent: check memory health · hit rate 100% (1/1) · 0 blocked');
    assert.equal(report.memory.confidence, 0.2);
    assert.equal(report.memory.per_kind.memory_health.confidence, 0.2);
    assert.equal(report.memory.per_kind.memory_health.recent_rate, 0.6667);
    assert.equal(report.memory.per_kind.memory_health.streak, 0);
    assert.equal(report.memory.per_kind.memory_health.contexts, 1);
    assert.equal(typeof report.observation.elapsed_ms, 'number');
    assert.deepEqual(report.observation.checks.map((c) => c.name), CHECK_NAMES);
    assert.equal(report.observation.summary.total, 18);
    assert.deepEqual(report.observation.summary.failed, []);
    const memPath = path.join(tmp, '.agent', 'memory.json');
    assert.ok(fs.existsSync(memPath), '.agent/memory.json is written');
    const mem = JSON.parse(fs.readFileSync(memPath, 'utf8'));
    assert.deepEqual(Object.keys(mem), ['version', 'stats', 'blocked', 'history']);
    assert.equal(mem.version, 1);
    assert.equal(mem.stats.memory_health.wins, 1);
    assert.equal(mem.stats.memory_health.tries, 1);
    assert.equal(mem.stats.memory_health.streak, 0);
    assert.equal(mem.stats.memory_health.contexts.memory.wins, 1);
    assert.equal(mem.stats.memory_health.contexts.memory.streak, 0);
    assert.equal(mem.history.length, 1);
    assert.equal(mem.history[0].ok, true);
    assert.equal(mem.history[0].detail, 'memory is clean');
    const st = JSON.parse(runCli(['status', '--json', '--root', tmp]));
    assert.equal(st.hit_rate, 1);
    assert.equal(st.confidence, 0.2);
    assert.equal(st.line, report.report_line);
    assert.equal(st.memory_file, '.agent/memory.json');
    assert.equal(st.per_kind.memory_health.confidence, 0.2);
    assert.equal(st.per_kind.memory_health.recent_rate, 0.6667);
    const stText = runCli(['status', '--root', tmp]);
    assert.match(stText, /hit rate 100% · confidence 20%/);
    assert.match(stText, /memory_health 1\/1 \(67% · conf 20% · recent 67% · wins 1\) \[memory 1\/1 \(conf 20%\)\]/);
    assert.match(stText, /blocked: none/);
    const reset = JSON.parse(runCli(['reset-memory', '--json', '--root', tmp]));
    assert.equal(reset.ok, true);
    assert.match(reset.archived, /^\.agent\/memory\.archive-[0-9TZ-]+\.json$/);
    const fresh = JSON.parse(fs.readFileSync(memPath, 'utf8'));
    assert.deepEqual(fresh, { version: 1, stats: {}, blocked: [], history: [] });
    const dry = JSON.parse(runCli(['run', '--dry-run', '--json', '--no-tests', '--no-network', '--root', tmp]));
    assert.equal(dry.report_line, 'agent: check memory health · hit rate 0% (0/0) · 0 blocked');
    assert.deepEqual(JSON.parse(fs.readFileSync(memPath, 'utf8')), fresh, 'dry-run leaves the fresh memory alone');
    const realMem = path.join(root, '.agent', 'memory.json');
    assert.ok(fs.existsSync(realMem), 'the repo ships .agent/memory.json');
    const committed = JSON.parse(fs.readFileSync(realMem, 'utf8'));
    assert.deepEqual(Object.keys(committed), ['version', 'stats', 'blocked', 'history']);
    assert.equal(committed.version, 1);
    assert.ok(committed.stats && typeof committed.stats === 'object');
    assert.ok(Array.isArray(committed.blocked) && Array.isArray(committed.history));
    assert.ok(committed.history.length >= 1);
    const realSt = JSON.parse(runCli(['status', '--json']));
    assert.match(realSt.line, /^agent: .+ · hit rate \d+% \(\d+\/\d+\) · \d+ blocked$/);
    assert.ok(typeof realSt.confidence === 'number' && realSt.confidence >= 0 && realSt.confidence <= 1);
    for (const k of Object.keys(realSt.per_kind)) {
      assert.ok(typeof realSt.per_kind[k].confidence === 'number', k + ' shows a confidence');
      assert.ok(typeof realSt.per_kind[k].recent_rate === 'number', k + ' shows a recent rate');
    }
    const realDry = JSON.parse(runCli(['run', '--dry-run', '--json', '--no-network']));
    assert.deepEqual(realDry.observation.checks.map((c) => c.name), CHECK_NAMES);
    assert.equal(realDry.observation.checks.filter((c) => !c.ok).length, 0, 'the real repo passes every check');
    assert.equal(fs.readFileSync(realMem, 'utf8'), JSON.stringify(committed, null, 2) + '\n', 'dry-run does not change the repo memory');
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('3.53.0: old 3.48.0 memory loads, upgrades on learn and stays on the schema', () => {
  const oldMem = {
    version: 1,
    stats: { fix_version: { wins: 2, losses: 1, tries: 3, last: '2026-12-29T20:00:00.000Z' } },
    blocked: [{ kind: 'fix_whats_new', context: 'whats_new', failures: 2, since: '2026-12-29T20:00:00.000Z' }],
    history: [
      { ts: '2026-12-29T19:00:00.000Z', kind: 'fix_version', context: 'version', score: 0.6, ok: true, detail: 'a' },
      { ts: '2026-12-29T19:30:00.000Z', kind: 'fix_version', context: 'version', score: 0.6, ok: false, detail: 'b' },
      { ts: '2026-12-29T20:00:00.000Z', kind: 'fix_version', context: 'version', score: 0.6, ok: true, detail: 'c' }
    ]
  };
  const m = memEnv({ memory: JSON.stringify(oldMem) });
  const agent = createRepoAgent(m.env);
  const st0 = agent.status();
  assert.equal(st0.per_kind.fix_version.rate, 0.6);
  assert.equal(st0.per_kind.fix_version.confidence, 0.4286);
  assert.equal(st0.per_kind.fix_version.contexts, 0);
  assert.equal(st0.per_kind.fix_version.streak, 0);
  assert.equal(st0.blocked.length, 1);
  assert.equal(agent.is_blocked('fix_whats_new', 'whats_new'), true, 'an old block without until stays active');
  assert.equal(agent.failure_streak('fix_version', 'version'), 0, 'the history fallback sees the last win');
  const cleared = agent.learn({ kind: 'fix_whats_new', context: 'whats_new', score: 0.5 }, { ok: true, changed: true, detail: 'updated extension/popup.js' });
  assert.equal(cleared.blocked.length, 0, 'a success clears the old block');
  agent.learn({ kind: 'fix_version', context: 'version', score: 0.5 }, { ok: false, changed: false, detail: 'missing files' });
  const saved = JSON.parse(m.raw());
  assert.deepEqual(Object.keys(saved), ['version', 'stats', 'blocked', 'history']);
  assert.equal(saved.stats.fix_version.contexts.version.losses, 1);
  assert.equal(saved.stats.fix_version.contexts.version.streak, 1);
  assert.equal(saved.stats.fix_version.streak, 1);
  const reloaded = createRepoAgent(m.env);
  assert.equal(reloaded.failure_streak('fix_version', 'version'), 1);
  assert.equal(reloaded.kind_streak('fix_version'), 1);
  assert.equal(reloaded.status().per_kind.fix_version.contexts, 1);
  reloaded.learn({ kind: 'fix_version', context: 'version', score: 0.5 }, { ok: false, changed: false, detail: 'missing files' });
  const blocked = JSON.parse(m.raw()).blocked;
  assert.equal(blocked.length, 1);
  assert.equal(blocked[0].kind, 'fix_version');
  assert.equal(blocked[0].context, 'version');
  assert.equal(blocked[0].failures, 2);
  assert.equal(blocked[0].until, '2026-12-30T03:00:00.000Z', 'the cooldown starts at 6 hours');
  assert.equal(reloaded.is_blocked('fix_version', 'version'), true);
  assert.equal(reloaded.is_blocked('fix_version', 'version', Date.parse('2026-12-30T02:59:59.000Z')), true);
  assert.equal(reloaded.is_blocked('fix_version', 'version', Date.parse('2026-12-30T03:00:00.000Z')), false);
  const m2 = memEnv();
  const a2 = createRepoAgent(m2.env);
  for (let i = 0; i < 205; i += 1) a2.learn({ kind: 'memory_health', context: 'memory', score: 0.125 }, { ok: true, changed: false, detail: 'run ' + i });
  const capped = JSON.parse(m2.raw());
  assert.equal(capped.history.length, 200);
  assert.equal(capped.history[199].detail, 'run 204');
  assert.equal(capped.stats.memory_health.tries, 205);
  assert.equal(capped.stats.memory_health.contexts.memory.tries, 205);
});

test('3.53.0: the panel, popup, docs and gates cover 3.53.0 and the AI agent stays separate', () => {
  assert.match(source, /const RECENT_WINDOW = 10;/);
  assert.match(source, /const RECENT_DECAY = 0\.8;/);
  assert.match(source, /const COOLDOWN_MS = 6 \* 3600 \* 1000;/);
  assert.match(source, /const CI_CACHE_FILE = '\.agent\/ci\.json';/);
  assert.match(source, /const CI_CACHE_MS = 15 \* 60 \* 1000;/);
  assert.match(source, /const HEADER_FACTS = \[/);
  assert.match(source, /function checkHeader\(\) \{/);
  assert.match(source, /function checkGates\(version\) \{/);
  assert.match(source, /function actFixHeader\(dryRun\) \{/);
  assert.match(source, /function actRefreshGates\(dryRun\) \{/);
  assert.match(source, /function contextStats\(mem, kind, context\) \{/);
  assert.match(source, /function recentRate\(mem, kind, context\) \{/);
  assert.match(source, /function effectiveRate\(mem, kind, context\) \{/);
  assert.match(source, /function confidenceOf\(tries\) \{/);
  assert.match(source, /function statusSummary\(mem\) \{/);
  assert.match(source, /function cooldownFor\(failures\) \{/);
  assert.match(source, /const explored = !!chosen && candidates\.length > 0 && candidates\[0\]\.id !== chosen\.id;/);
  assert.match(source, /skipped_blocked: skipped,/);
  assert.match(source, /elapsed_ms: Math\.max\(0, nowMs\(\) - started\),/);
  assert.match(source, /summary: summarizeChecks\(checks\)/);
  assert.match(source, /status_summary: function \(\) \{ return statusSummary\(loadMemory\(\)\); \},/);
  assert.match(source, /if \(tip && refs\.repoLine\.title !== tip\) refs\.repoLine\.title = tip;/);
  assert.match(source, /summary: typeof RepoAgent\.status_summary === 'function' \? RepoAgent\.status_summary\(\) : '',/);
  assert.match(ext('popup.js'), /repoLine\.title = ra && ra\.summary \? ra\.summary : '';/);
  const aiAgent = fs.readFileSync(path.join(root, 'src', '30-agent.js'), 'utf8');
  assert.match(aiAgent, /\/\/ ---- 3\.1\.0: the AI agent/);
  assert.match(aiAgent, /function agentRound\(ctx\) \{/);
  assert.match(aiAgent, /const AGENT_GATE = \{ edge: '159\.0\.4402\.78', at: '2026-12-25', kinds: \['fix', 'timing', 'earn'\], ok: true \};/);
  assert.match(aiAgent, /const JOURNAL_KEY = 'ra_journal_v1';/);
  assert.match(source, /function createRepoAgent\(env\) \{/);
  assert.match(source, /function agentRound\(ctx\) \{/);
  const readme = fs.readFileSync(path.join(root, 'README.md'), 'utf8');
  const repoDoc = fs.readFileSync(path.join(root, 'docs', 'REPO-AGENT.md'), 'utf8');
  const features = fs.readFileSync(path.join(root, 'docs', 'features.md'), 'utf8');
  const changes = fs.readFileSync(path.join(root, 'docs', 'changes.md'), 'utf8');
  const changelog = fs.readFileSync(path.join(root, 'CHANGELOG.md'), 'utf8');
  const safety = fs.readFileSync(path.join(root, 'docs', 'SAFETY.md'), 'utf8');
  const agentDoc = fs.readFileSync(path.join(root, 'docs', 'AGENT.md'), 'utf8');
  const research = fs.readFileSync(path.join(root, 'docs', 'research', 'round-3.53.0.md'), 'utf8');
  assert.match(readme, /## Repo agent/);
  assert.match(readme, /node tools\/agent-cli\.mjs run/);
  assert.match(readme, /--no-network/);
  assert.match(readme, /fix_header/);
  assert.match(readme, /refresh_gates/);
  assert.match(readme, /cooldown/);
  assert.match(readme, /confidence/);
  assert.match(readme, /\.agent\/memory\.json/);
  assert.match(readme, /docs\/REPO-AGENT\.md/);
  assert.match(repoDoc, /OBSERVE/);
  assert.match(repoDoc, /DECIDE/);
  assert.match(repoDoc, /ACT/);
  assert.match(repoDoc, /LEARN/);
  assert.match(repoDoc, /\(wins \+ 1\) \/ \(wins \+ losses \+ 2\)/);
  assert.match(repoDoc, /RECENT_DECAY/);
  assert.match(repoDoc, /0\.8/);
  assert.match(repoDoc, /fix_header/);
  assert.match(repoDoc, /refresh_gates/);
  assert.match(repoDoc, /until/);
  assert.match(repoDoc, /confidence/);
  assert.match(repoDoc, /elapsed_ms/);
  assert.match(repoDoc, /--no-network/);
  assert.match(repoDoc, /node tools\/agent-cli\.mjs run/);
  assert.match(repoDoc, /\.agent\/memory\.json/);
  assert.match(repoDoc, /failed twice/);
  assert.match(features, /\*\*Repo agent\*\* \(3\.48\.0\)/);
  assert.match(features, /\*\*Repo agent package check\*\* \(3\.50\.0\)/);
  assert.match(features, /fix_header/);
  assert.match(features, /cooldown/);
  assert.match(changes, /## What 3\.53\.0 changes/);
  assert.match(changes, /tools\/agent-cli\.mjs/);
  assert.match(changelog, /## 3\.53\.0 - 2026-12-31/);
  assert.match(changelog, /1380 checks \(14 new in `tests\/round3530\.test\.js`\)/);
  assert.match(safety, /## Repo agent/);
  assert.match(safety, /windowsHide: true/);
  assert.match(safety, /cooldown/);
  assert.match(agentDoc, /## Repo agent \(3\.53\.0\)/);
  assert.match(agentDoc, /3\.53\.0/);
  assert.match(research, /# Round 3\.53\.0/);
  assert.match(research, /no new web sources/);
  assert.match(research, /quota/);
  assert.match(readme, /rewards-automator-extension-3\.53\.0\.zip/);
  assert.match(readme, /The latest round is 3\.53\.0\./);
  assert.match(readme, /1380 checks/);
  assert.match(readme, /metadata 3\.53\.0/);
  assert.match(readme, /from 2\.40\.0 to 3\.53\.0/);
  const agentGate = fs.readFileSync(path.join(root, 'tools', 'agent-gate.mjs'), 'utf8');
  const popupGate = fs.readFileSync(path.join(root, 'tools', 'popup-gate.mjs'), 'utf8');
  const render = fs.readFileSync(path.join(root, 'tools', 'render.mjs'), 'utf8');
  assert.match(agentGate, /A\.version === '3\.53\.0'/);
  assert.match(agentGate, /wWhats === '3\.53\.0:repo agent: gitignore, archive check, streak fade\|3\.52\.0:repo agent: changelog trim, probes, budget\|3\.51\.0:repo agent: links, fading retry, explore'/);
  assert.match(agentGate, /add\('repoAgentLine'/);
  assert.match(agentGate, /raSt\.confidence/);
  assert.match(popupGate, /payload\.version === '3\.53\.0'/);
  assert.match(popupGate, /payload\.whatsNew\[0\]\.v === '3\.53\.0' && payload\.whatsNew\[0\]\.text === 'repo agent: gitignore, archive check, streak fade'/);
  assert.match(popupGate, /add\('popupRepoAgent'/);
  assert.match(popupGate, /payload\.repoAgent\.summary/);
  assert.match(render, /ra_whatsnew_v1: JSON\.stringify\('3\.53\.0'\)/);
  assert.match(render, /New in 3\.53\.0: repo agent: gitignore, archive check, streak fade · repo agent: changelog trim, probes, budget · repo agent: links, fading retry, explore/);
  const ag = JSON.parse(fs.readFileSync(path.join(root, 'agent-gate.json'), 'utf8'));
  const pg = JSON.parse(fs.readFileSync(path.join(root, 'popup-gate.json'), 'utf8'));
  assert.equal(ag.version, '3.53.0');
  assert.equal(ag.ok, true);
  assert.equal(ag.checks.find((c) => c.name === 'repoAgentLine').ok, true);
  assert.deepEqual(ag.checks.filter((c) => !c.ok), []);
  assert.equal(pg.version, '3.53.0');
  assert.equal(pg.ok, true);
  assert.equal(pg.checks.find((c) => c.name === 'popupRepoAgent').ok, true);
  assert.deepEqual(pg.checks.filter((c) => !c.ok), []);
  const zip = path.join(root, '_rel', 'rewards-automator-extension-3.53.0.zip');
  assert.ok(fs.existsSync(zip), '_rel has the 3.53.0 extension zip');
  assert.equal(fs.existsSync(path.join(root, '_rel', 'rewards-automator-extension-3.49.0.zip')), false, 'the old zip is gone');
  const sums = fs.readFileSync(path.join(root, 'SHA256SUMS.txt'), 'utf8');
  assert.match(sums, /rewards-automator-extension-3\.53\.0\.zip/);
  assert.equal(fs.readFileSync(path.join(root, '_rel', 'SHA256SUMS.txt'), 'utf8'), sums, '_rel sums match');
  assert.equal(fs.readFileSync(path.join(root, '_rel', 'rewards-automator.user.js'), 'utf8'), source, '_rel userscript is current');
  assert.equal(ext('rewards-automator.user.js'), source, 'the extension carries the same userscript');
  const note = 'New in 3.53.0: ' + whats().map((w) => w.text).join(' · ');
  assert.ok(note.length <= 160, 'the note is ' + note.length + ' characters (3 lines at 270px)');
  assert.equal(note, NOTE);
});
