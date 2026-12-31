'use strict';

// 3.53.0 checks (no browser, no network):
// 1) the version and the what's new list;
// 2) the links check: root-relative targets, dead links, anchors, images and external links;
// 3) fix_links rewrites root-relative targets, unlinks dead links, dry-run and idempotent;
// 4) the time-faded retry damp;
// 5) explored acts are saved in the history and counted in status;
// 6) exploration rests for 12 hours after two failed low-confidence tries;
// 7) the observation adds per-check timings and test-count cache counts;
// 8) the test-count cache re-reads changed test files and falls back without stat;
// 9) old memory without explored loads, upgrades on learn and drops bad flags;
// 10) the real run cycle with the CLI and the committed memory;
// 11) the links check on the real repo is clean;
// 12) the CLI status text shows the exploration line;
// 13) the panel, popup, docs and gates cover 3.53.0;
// 14) fix_links handles nested docs files.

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

const T53 = 'repo agent: gitignore, archive check, streak fade';
const T52 = 'repo agent: changelog trim, probes, budget';
const T51 = 'repo agent: links, fading retry, explore';
const NOTE = 'New in 3.53.0: ' + T53 + ' · ' + T52 + ' · ' + T51;
const CHECK_NAMES = ['version', 'whats_new', 'build', 'header', 'checksums', 'extension', 'workflow', 'gates', 'docs', 'links', 'changelog', 'readme', 'english', 'tests', 'memory', 'ci', 'gitignore', 'archive'];
const T0 = Date.parse('2026-12-30T12:00:00.000Z');
const H = 3600 * 1000;
const D = 24 * H;
const TEST_FILES = fs.readdirSync(path.join(root, 'tests')).filter((f) => /\.test\.js$/.test(f)).length;

function whats() {
  const start = source.indexOf('    const WHATS_NEW = [');
  const end = source.indexOf('];', start);
  return new Function(source.slice(start, end + 2) + '\nreturn WHATS_NEW;')();
}

function round4(n) {
  return Math.round(Number(n) * 10000) / 10000;
}

function memEnv(over) {
  const o = over || {};
  const files = Object.assign({}, o.files || {});
  let memRaw = o.memory == null ? null : o.memory;
  let clock = o.now || T0;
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
  return { env: env, files: files, raw: () => memRaw, setNow: (ms) => { clock = ms; }, getNow: () => clock };
}

function copyRepo() {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'ra-agent-351-'));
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

function fileEnv(tmp, opts) {
  const o = opts || {};
  const reads = {};
  let clock = o.now || T0;
  const env = {
    mode: 'node',
    noTests: true,
    noNetwork: true,
    now: () => clock,
    read(rel) {
      reads[rel] = (reads[rel] || 0) + 1;
      try { return fs.readFileSync(path.join(tmp, rel), 'utf8').replace(/\r\n/g, '\n'); } catch (e) { return null; }
    },
    write(rel, text) {
      const full = path.join(tmp, rel);
      let cur = null;
      try { cur = fs.readFileSync(full, 'utf8').replace(/\r\n/g, '\n'); } catch (e) { cur = null; }
      if (cur === text) return { ok: true, changed: false };
      fs.mkdirSync(path.dirname(full), { recursive: true });
      fs.writeFileSync(full, text);
      return { ok: true, changed: true };
    },
    exists(rel) { return fs.existsSync(path.join(tmp, rel)); },
    list(rel) { try { return fs.readdirSync(path.join(tmp, rel)); } catch (e) { return []; } },
    sha256(rel) { try { return createHash('sha256').update(fs.readFileSync(path.join(tmp, rel))).digest('hex'); } catch (e) { return null; } },
    readBytes(rel) { try { return fs.readFileSync(path.join(tmp, rel)); } catch (e) { return null; } },
    readMemoryRaw() {
      try {
        const p = path.join(tmp, '.agent', 'memory.json');
        return fs.existsSync(p) ? fs.readFileSync(p, 'utf8') : null;
      } catch (e) { return null; }
    },
    writeMemoryRaw(text) {
      const p = path.join(tmp, '.agent', 'memory.json');
      fs.mkdirSync(path.dirname(p), { recursive: true });
      fs.writeFileSync(p, text);
      return true;
    },
    writeArchive(name) {
      fs.mkdirSync(path.join(tmp, '.agent'), { recursive: true });
      fs.writeFileSync(path.join(tmp, '.agent', name), '{}');
      return true;
    }
  };
  if (o.stat !== false) {
    env.stat = (rel) => {
      try { const st = fs.statSync(path.join(tmp, rel)); return { size: st.size, mtimeMs: st.mtimeMs }; } catch (e) { return null; }
    };
  }
  return { env: env, reads: reads, setNow: (ms) => { clock = ms; }, getNow: () => clock };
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

function obsOf(checks) {
  return {
    version: '3.53.0',
    tests: { total: 0, passed: 0, failed: 0, skipped: 0, command: 'node --test tests/*.test.js' },
    checks: checks,
    ci: {}, errors: [], deps: {}, timestamp: '2026-12-30T12:00:00.000Z'
  };
}

function testReads(reads) {
  return Object.keys(reads).filter((k) => /^tests\/.*\.test\.js$/.test(k)).reduce((n, k) => n + reads[k], 0);
}

test('3.53.0: the version and the what\'s new list', () => {
  assert.match(source, /\/\/ @version\s+3\.53\.0/);
  assert.match(source, /const VERSION = '3\.53\.0';/);
  const w = whats();
  assert.equal(w.length, 3);
  assert.deepEqual(w.map((x) => x.v), ['3.53.0', '3.52.0', '3.51.0']);
  assert.equal(w[0].text, T53);
  assert.equal(w[1].text, T52);
  assert.equal(w[2].text, T51);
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

test('3.53.0: the links check finds broken local docs links', () => {
  const files = {
    'docs/a.md': [
      '# A',
      '',
      '[ok](b.md)',
      '[anchor](b.md#part)',
      '[top](#part)',
      '[root link](docs/b.md)',
      '[dead](missing.md)',
      '![img](nope.png)',
      '[ext](https://example.com/x)',
      '[mail](mailto:a@b.c)'
    ].join('\n'),
    'docs/b.md': '# B\n\n[back](a.md)\n',
    'docs/sub/c.md': '# C\n\n[up](../b.md)\n'
  };
  const list = { docs: ['a.md', 'b.md', 'sub'], 'docs/sub': ['c.md'] };
  const m = memEnv({ files: files, list: list });
  const agent = createRepoAgent(m.env);
  const obs = agent.observe({ noNetwork: true, saveCache: false });
  const links = obs.checks.find((c) => c.name === 'links');
  assert.equal(links.ok, false);
  const d = JSON.parse(links.detail);
  assert.equal(d.files, 3);
  assert.equal(d.links, 6, 'images, external links, mail links and anchors are not counted');
  assert.deepEqual(d.broken, [
    { file: 'docs/a.md', target: 'docs/b.md', hint: 'b.md' },
    { file: 'docs/a.md', target: 'missing.md', hint: '' }
  ]);
  assert.deepEqual(obs.checks.map((c) => c.name).slice(8, 11), ['docs', 'links', 'changelog']);
  const cands = agent.decide(obs);
  const fl = cands.find((c) => c.kind === 'fix_links');
  assert.ok(fl, 'fix_links is a candidate when links fails');
  assert.equal(fl.context, 'links');
  assert.equal(fl.base, 0.75);
  assert.match(fl.reason, /broken local links/);
  assert.equal(fl.expected, 'every local docs link exists');
});

test('3.53.0: fix_links rewrites root-relative links and unlinks dead ones', () => {
  const tmp = copyRepo();
  try {
    const { createAgent } = require('../tools/agent-cli.mjs');
    const rel = 'docs/links-test.md';
    const before = [
      '# Links test',
      '',
      '[root link](docs/SAFETY.md)',
      '[dead](docs/NOPE.md)',
      '[anchor](docs/SAFETY.md#rules)',
      '![img](docs/NOPE.png)',
      '[ext](https://example.com/x)',
      '[ok](../README.md)'
    ].join('\n') + '\n';
    fs.writeFileSync(path.join(tmp, rel), before);
    const agent = createAgent({ root: tmp, noTests: true, noNetwork: true });
    const obs0 = agent.observe({ noNetwork: true });
    const links0 = obs0.checks.find((c) => c.name === 'links');
    assert.equal(links0.ok, false);
    const d0 = JSON.parse(links0.detail);
    const mine = d0.broken.filter((b) => b.file === rel);
    assert.deepEqual(mine, [
      { file: rel, target: 'docs/SAFETY.md', hint: 'SAFETY.md' },
      { file: rel, target: 'docs/NOPE.md', hint: '' },
      { file: rel, target: 'docs/SAFETY.md#rules', hint: 'SAFETY.md' }
    ]);
    const dry = agent.act({ kind: 'fix_links', context: 'links' }, { dryRun: true });
    assert.equal(dry.ok, true);
    assert.equal(dry.changed, true);
    assert.equal(dry.detail, 'would fix ' + rel + ' (3)');
    assert.equal(fs.readFileSync(path.join(tmp, rel), 'utf8'), before, 'dry-run leaves the file alone');
    const real = agent.act({ kind: 'fix_links', context: 'links' }, {});
    assert.equal(real.ok, true);
    assert.equal(real.changed, true);
    assert.equal(real.detail, 'fixed ' + rel + ' (3)');
    const after = fs.readFileSync(path.join(tmp, rel), 'utf8');
    assert.ok(after.includes('[root link](SAFETY.md)'), 'the root-relative link becomes relative');
    assert.ok(after.includes('[anchor](SAFETY.md#rules)'), 'the anchor stays on the rewritten link');
    assert.ok(after.includes('\ndead\n'), 'the dead link becomes its label text');
    assert.ok(!after.includes('docs/NOPE.md'), 'the dead target is gone');
    assert.ok(after.includes('![img](docs/NOPE.png)'), 'images stay');
    assert.ok(after.includes('[ext](https://example.com/x)'), 'external links stay');
    assert.ok(after.includes('[ok](../README.md)'), 'working links stay');
    const again = agent.act({ kind: 'fix_links', context: 'links' }, {});
    assert.equal(again.ok, true);
    assert.equal(again.changed, false);
    assert.equal(again.detail, 'docs links are clean');
    const obs1 = agent.observe({ noNetwork: true });
    const links1 = obs1.checks.find((c) => c.name === 'links');
    assert.equal(links1.ok, true, links1.detail);
    assert.deepEqual(JSON.parse(links1.detail).broken, []);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('3.53.0: the time-faded retry damp', () => {
  const m = memEnv({ now: T0 });
  const agent = createRepoAgent(m.env);
  const obs = obsOf([
    { name: 'version', ok: false, detail: '{"bad":[{"file":"extension/shim.js","found":"3.40.0","want":"3.53.0"}]}' },
    { name: 'readme', ok: false, detail: '{"bad":["zip"]}' }
  ]);
  const fresh = agent.decide(obs).find((c) => c.kind === 'fix_version');
  assert.equal(fresh.score, 0.5938);
  assert.equal(agent.retry_dampen('fix_version', 'version'), 1, 'no failure, no damp');
  agent.learn(fresh, { ok: false, changed: false, detail: 'missing files' });
  const s0 = agent.decide(obs).find((c) => c.kind === 'fix_version');
  assert.equal(s0.score, 0.4038, 'right after a failure the 0.85 damp applies');
  assert.equal(agent.retry_dampen('fix_version', 'version'), 0.85);
  m.setNow(T0 + D);
  assert.equal(agent.retry_dampen('fix_version', 'version'), 0.925, 'after one day the damp is half gone');
  assert.equal(agent.decide(obs).find((c) => c.kind === 'fix_version').score, 0.4412);
  assert.equal(agent.effective_rate('fix_version', 'version'), 0.3361);
  m.setNow(T0 + 2 * D);
  assert.equal(agent.retry_dampen('fix_version', 'version'), 0.9625, 'after two days the damp is 96.25%');
  assert.equal(agent.decide(obs).find((c) => c.kind === 'fix_version').score, 0.4609);
  assert.equal(agent.effective_rate('fix_version', 'version'), 0.3387);
  agent.learn(fresh, { ok: true, changed: true, detail: 'updated src/00-header.js' });
  assert.equal(agent.retry_dampen('fix_version', 'version'), 1, 'a success clears the damp');
  m.setNow(T0 + 2 * D + 60000);
  const after = agent.decide(obs).find((c) => c.kind === 'fix_version');
  assert.equal(agent.effective_rate('fix_version', 'version'), 0.5185);
  assert.equal(after.score, 0.6069);
  assert.equal(after.score, round4(0.95 * (0.25 + 0.75 * agent.effective_rate('fix_version', 'version'))));
  const other = createRepoAgent(memEnv().env);
  assert.equal(other.retry_dampen('fix_version', 'version'), 1);
  assert.equal(other.retry_dampen('unknown_kind', 'nope'), 1);
});

test('3.53.0: explored acts are recorded in the history and in status', () => {
  const tmp = copyRepo();
  try {
    const shimPath = path.join(tmp, 'extension', 'shim.js');
    fs.writeFileSync(shimPath, fs.readFileSync(shimPath, 'utf8').replace("globalThis.__RA_EXT__ = '3.53.0';", "globalThis.__RA_EXT__ = '3.40.0';"));
    fs.rmSync(path.join(tmp, 'README.md'));
    const { createAgent } = require('../tools/agent-cli.mjs');
    const agent = createAgent({ root: tmp, noTests: true, noNetwork: true });
    for (let i = 0; i < 6; i += 1) agent.learn({ kind: 'fix_version', context: 'version', score: 0.5 }, { ok: i >= 3, changed: i >= 3, detail: i >= 3 ? 'ok' : 'no' });
    const r1 = agent.run_cycle({ noNetwork: true });
    assert.equal(r1.candidates[0].kind, 'fix_version');
    assert.equal(r1.candidates[0].score, 0.631);
    assert.equal(r1.candidates[1].kind, 'refresh_extension');
    assert.equal(r1.candidates[1].score, 0.5438);
    assert.equal(r1.chosen.kind, 'refresh_extension');
    assert.equal(r1.chosen.context, 'extension');
    assert.equal(r1.explored, true);
    assert.equal(r1.explore_reason, 'low_confidence');
    assert.equal(r1.result.ok, true, r1.result.detail);
    assert.match(r1.result.detail, /rebuilt rewards-automator-extension-3\.53\.0\.zip/);
    assert.deepEqual(r1.memory.explored, { tries: 1, wins: 1, hit_rate: 1 });
    const mem = JSON.parse(fs.readFileSync(path.join(tmp, '.agent', 'memory.json'), 'utf8'));
    const last = mem.history[mem.history.length - 1];
    assert.equal(last.kind, 'refresh_extension');
    assert.equal(last.ok, true);
    assert.equal(last.explored, true);
    assert.equal(last.explore_reason, 'low_confidence');
    assert.deepEqual(Object.keys(last).sort(), ['context', 'detail', 'explore_reason', 'explored', 'kind', 'ok', 'score', 'ts']);
    const st = agent.status();
    assert.deepEqual(st.explored, { tries: 1, wins: 1, hit_rate: 1 });
    const sj = JSON.parse(runCli(['status', '--json', '--root', tmp]));
    assert.deepEqual(sj.explored, { tries: 1, wins: 1, hit_rate: 1 });
    const stText = runCli(['status', '--root', tmp]);
    assert.match(stText, /explored: 1\/1 \(100%\)/);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('3.53.0: exploration rests for 12 hours after two failed tries', () => {
  const tmp = copyRepo();
  try {
    const shimPath = path.join(tmp, 'extension', 'shim.js');
    fs.writeFileSync(shimPath, fs.readFileSync(shimPath, 'utf8').replace("globalThis.__RA_EXT__ = '3.53.0';", "globalThis.__RA_EXT__ = '3.40.0';"));
    const fe = fileEnv(tmp, { now: T0 });
    const agent = createRepoAgent(fe.env);
    for (let i = 0; i < 6; i += 1) agent.learn({ kind: 'fix_version', context: 'version', score: 0.5 }, { ok: i >= 3, changed: i >= 3, detail: i >= 3 ? 'ok' : 'no' });
    const failedTry = { kind: 'fix_english', context: 'english', score: 0.4, explored: true, explore_reason: 'low_confidence' };
    agent.learn(failedTry, { ok: false, changed: false, detail: 'nothing to fix' });
    assert.equal(agent.explore_resting(T0), false, 'one failed try is not enough to rest');
    agent.learn(failedTry, { ok: false, changed: false, detail: 'nothing to fix' });
    assert.equal(agent.explore_resting(T0), true);
    const dry1 = agent.run_cycle({ dryRun: true, noNetwork: true });
    assert.equal(dry1.candidates[0].kind, 'fix_version');
    assert.equal(dry1.candidates[0].score, 0.631);
    assert.equal(dry1.chosen.kind, 'fix_version', 'exploration rests, so the top action runs');
    assert.equal(dry1.explored, false);
    assert.equal(dry1.explore_reason, null);
    assert.equal(agent.explore_resting(T0 + 12 * H - 1000), true, 'just before 12 hours it still rests');
    assert.equal(agent.explore_resting(T0 + 12 * H), false, 'after 12 hours the rest ends');
    fe.setNow(T0 + 12 * H + 60000);
    const dry2 = agent.run_cycle({ dryRun: true, noNetwork: true });
    assert.equal(dry2.chosen.kind, 'refresh_extension', 'after the rest the fresh kind is explored again');
    assert.equal(dry2.chosen.context, 'extension');
    assert.equal(dry2.explored, true);
    assert.equal(dry2.explore_reason, 'low_confidence');
    assert.equal(JSON.parse(fs.readFileSync(path.join(tmp, '.agent', 'memory.json'), 'utf8')).history.length, 8, 'dry runs do not learn');
    fe.setNow(T0);
    agent.learn({ kind: 'refresh_extension', context: 'extension', score: 0.5438, explored: true, explore_reason: 'low_confidence' }, { ok: true, changed: true, detail: 'rebuilt' });
    assert.equal(agent.explore_resting(T0), false, 'a successful exploration resets the rest');
    const st = agent.status();
    assert.deepEqual(st.explored, { tries: 3, wins: 1, hit_rate: 0.3333 });
    const mem = JSON.parse(fs.readFileSync(path.join(tmp, '.agent', 'memory.json'), 'utf8'));
    const last = mem.history[mem.history.length - 1];
    assert.equal(last.kind, 'refresh_extension');
    assert.equal(last.explored, true);
    assert.equal(last.explore_reason, 'low_confidence');
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('3.53.0: the observation adds timings and cache counts', () => {
  const tmp = copyRepo();
  try {
    const { createAgent } = require('../tools/agent-cli.mjs');
    const agent = createAgent({ root: tmp, noTests: true, noNetwork: true });
    const obs1 = agent.observe({ noNetwork: true });
    assert.deepEqual(Object.keys(obs1.timings), CHECK_NAMES, 'one timing per check, in check order');
    for (const name of CHECK_NAMES) {
      assert.equal(typeof obs1.timings[name], 'number', name + ' has a timing');
      assert.ok(obs1.timings[name] >= 0, name + ' timing is not negative');
    }
    assert.deepEqual(obs1.cache, { tests_files: TEST_FILES, tests_cached: 0, tests_read: TEST_FILES });
    const readme1 = JSON.parse(obs1.checks.find((c) => c.name === 'readme').detail);
    assert.equal(readme1.wantCount, 1380);
    const cachePath = path.join(tmp, '.agent', 'obs-cache.json');
    assert.ok(fs.existsSync(cachePath), '.agent/obs-cache.json is written after a real observation');
    const cached = JSON.parse(fs.readFileSync(cachePath, 'utf8'));
    assert.equal(cached.version, 1);
    assert.equal(Object.keys(cached.tests).length, TEST_FILES);
    assert.equal(typeof cached.tests['round3530.test.js'].count, 'number');
    assert.equal(typeof cached.tests['round3530.test.js'].size, 'number');
    assert.equal(typeof cached.tests['round3530.test.js'].mtimeMs, 'number');
    const obs2 = createAgent({ root: tmp, noTests: true, noNetwork: true }).observe({ noNetwork: true });
    assert.deepEqual(obs2.cache, { tests_files: TEST_FILES, tests_cached: TEST_FILES, tests_read: 0 }, 'a warm observation reads no test files');
    assert.equal(JSON.parse(obs2.checks.find((c) => c.name === 'readme').detail).wantCount, 1380);
    fs.rmSync(cachePath);
    const dry = JSON.parse(runCli(['run', '--dry-run', '--no-network', '--json', '--root', tmp]));
    assert.deepEqual(dry.observation.cache, { tests_files: TEST_FILES, tests_cached: 0, tests_read: TEST_FILES });
    assert.equal(fs.existsSync(cachePath), false, 'a dry run does not write the observation cache');
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('3.53.0: the test-count cache re-reads changed test files and falls back without stat', () => {
  const tmp = copyRepo();
  try {
    const fe = fileEnv(tmp);
    const agent = createRepoAgent(fe.env);
    const obs1 = agent.observe({ noNetwork: true });
    assert.deepEqual(obs1.cache, { tests_files: TEST_FILES, tests_cached: 0, tests_read: TEST_FILES });
    assert.equal(testReads(fe.reads), TEST_FILES, 'the cold observation reads every test file once');
    assert.equal(JSON.parse(obs1.checks.find((c) => c.name === 'readme').detail).wantCount, 1380);
    const before2 = testReads(fe.reads);
    const agent2 = createRepoAgent(fe.env);
    const obs2 = agent2.observe({ noNetwork: true });
    assert.equal(testReads(fe.reads) - before2, 0, 'the warm observation reads no test files');
    assert.deepEqual(obs2.cache, { tests_files: TEST_FILES, tests_cached: TEST_FILES, tests_read: 0 });
    assert.equal(JSON.parse(obs2.checks.find((c) => c.name === 'readme').detail).wantCount, 1380);
    fs.appendFileSync(path.join(tmp, 'tests', 'round3530.test.js'), "\ntest('extra 3.53.0 check', () => {});\n");
    const before3 = testReads(fe.reads);
    const obs3 = agent2.observe({ noNetwork: true });
    assert.equal(testReads(fe.reads) - before3, 1, 'only the changed test file is read again');
    assert.deepEqual(obs3.cache, { tests_files: TEST_FILES, tests_cached: TEST_FILES - 1, tests_read: 1 });
    assert.equal(JSON.parse(obs3.checks.find((c) => c.name === 'readme').detail).wantCount, 1381, 'the changed file adds one test');
    const fe2 = fileEnv(tmp, { stat: false });
    const obs4 = createRepoAgent(fe2.env).observe({ noNetwork: true });
    assert.equal(testReads(fe2.reads), TEST_FILES, 'without stat every test file is read');
    assert.deepEqual(obs4.cache, { tests_files: TEST_FILES, tests_cached: 0, tests_read: TEST_FILES });
    assert.equal(JSON.parse(obs4.checks.find((c) => c.name === 'readme').detail).wantCount, 1381);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('3.53.0: old memory without explored loads and upgrades on learn', () => {
  const old = {
    version: 1,
    stats: {
      memory_health: {
        wins: 1, losses: 0, tries: 1, streak: 0, win_streak: 1, last: '2026-12-29T20:00:00.000Z',
        contexts: { memory: { wins: 1, losses: 0, tries: 1, streak: 0, win_streak: 1, last: '2026-12-29T20:00:00.000Z' } }
      }
    },
    blocked: [],
    history: [
      { ts: '2026-12-29T20:00:00.000Z', kind: 'memory_health', context: 'memory', score: 0.125, ok: true, detail: 'memory is clean' }
    ]
  };
  const m = memEnv({ memory: JSON.stringify(old), now: T0 });
  const agent = createRepoAgent(m.env);
  assert.deepEqual(agent.status().explored, { tries: 0, wins: 0, hit_rate: 0 });
  const cand = { kind: 'fix_english', context: 'english', score: 0.4, explored: true, explore_reason: 'low_confidence' };
  agent.learn(cand, { ok: true, changed: false, detail: 'nothing to fix' });
  let saved = JSON.parse(m.raw());
  assert.deepEqual(saved.history[0], old.history[0], 'the old entry keeps its shape');
  let last = saved.history[saved.history.length - 1];
  assert.equal(last.explored, true);
  assert.equal(last.explore_reason, 'low_confidence');
  assert.deepEqual(Object.keys(last).sort(), ['context', 'detail', 'explore_reason', 'explored', 'kind', 'ok', 'score', 'ts']);
  assert.deepEqual(agent.status().explored, { tries: 1, wins: 1, hit_rate: 1 });
  agent.learn({ kind: 'fix_english', context: 'english', score: 0.4, explored: true, explore_reason: 'weird' }, { ok: false, changed: false, detail: 'no' });
  saved = JSON.parse(m.raw());
  last = saved.history[saved.history.length - 1];
  assert.equal(last.explored, true);
  assert.equal('explore_reason' in last, false, 'an unknown reason is not saved');
  assert.deepEqual(Object.keys(last).sort(), ['context', 'detail', 'explored', 'kind', 'ok', 'score', 'ts']);
  assert.deepEqual(agent.status().explored, { tries: 2, wins: 1, hit_rate: 0.5 });
  agent.learn({ kind: 'fix_english', context: 'english', score: 0.4, explored: 'yes' }, { ok: false, changed: false, detail: 'no' });
  saved = JSON.parse(m.raw());
  last = saved.history[saved.history.length - 1];
  assert.equal('explored' in last, false, 'only explored: true is saved');
  assert.deepEqual(agent.status().explored, { tries: 2, wins: 1, hit_rate: 0.5 });

  const raw = {
    version: 1, stats: {}, blocked: [],
    history: [
      { ts: '2026-12-29T20:00:00.000Z', kind: 'memory_health', context: 'memory', score: 0.1, ok: true, detail: 'a', explored: 1, explore_reason: 'low_confidence' },
      { ts: '2026-12-29T20:01:00.000Z', kind: 'memory_health', context: 'memory', score: 0.1, ok: true, detail: 'b', explored: true, explore_reason: 'bogus' }
    ]
  };
  const m2 = memEnv({ memory: JSON.stringify(raw), now: T0 });
  const agent2 = createRepoAgent(m2.env);
  assert.deepEqual(agent2.status().explored, { tries: 1, wins: 1, hit_rate: 1 }, 'only explored: true counts');
  agent2.learn({ kind: 'memory_health', context: 'memory', score: 0.1 }, { ok: true, changed: false, detail: 'c' });
  const norm = JSON.parse(m2.raw());
  assert.equal('explored' in norm.history[0], false, 'a non-true explored flag is dropped on load');
  assert.equal(norm.history[1].explored, true);
  assert.equal('explore_reason' in norm.history[1], false, 'a bad reason is dropped on load');
});

test('3.53.0: the real run cycle with the CLI and the committed memory', () => {
  const tmp = copyRepo();
  try {
    const out = runCli(['run', '--no-tests', '--no-network', '--json', '--root', tmp]);
    const report = JSON.parse(out);
    assert.equal(report.chosen.kind, 'memory_health');
    assert.equal(report.chosen.context, 'memory');
    assert.equal(report.explored, false);
    assert.equal(report.explore_reason, null);
    assert.deepEqual(report.skipped_blocked, []);
    assert.equal(report.result.ok, true);
    assert.equal(report.result.changed, false);
    assert.equal(report.result.detail, 'memory is clean');
    assert.equal(report.report_line, 'agent: check memory health · hit rate 100% (1/1) · 0 blocked');
    assert.equal(report.memory.confidence, 0.2);
    assert.deepEqual(report.memory.explored, { tries: 0, wins: 0, hit_rate: 0 });
    assert.deepEqual(report.observation.checks.map((c) => c.name), CHECK_NAMES);
    assert.equal(report.observation.summary.total, 18);
    assert.equal(report.observation.summary.ok, 18);
    assert.deepEqual(report.observation.summary.failed, []);
    assert.deepEqual(Object.keys(report.observation.timings), CHECK_NAMES);
    assert.deepEqual(report.observation.cache, { tests_files: TEST_FILES, tests_cached: 0, tests_read: TEST_FILES });
    const memPath = path.join(tmp, '.agent', 'memory.json');
    assert.ok(fs.existsSync(memPath), '.agent/memory.json is written');
    const mem = JSON.parse(fs.readFileSync(memPath, 'utf8'));
    assert.deepEqual(Object.keys(mem), ['version', 'stats', 'blocked', 'history']);
    assert.equal(mem.version, 1);
    assert.equal(mem.history.length, 1);
    assert.equal(mem.history[0].detail, 'memory is clean');
    assert.equal('explored' in mem.history[0], false, 'a normal act does not add explored');
    const st = JSON.parse(runCli(['status', '--json', '--root', tmp]));
    assert.equal(st.hit_rate, 1);
    assert.equal(st.line, report.report_line);
    assert.deepEqual(st.explored, { tries: 0, wins: 0, hit_rate: 0 });
    const stText = runCli(['status', '--root', tmp]);
    assert.match(stText, /explored: none yet/);
    const reset = JSON.parse(runCli(['reset-memory', '--json', '--root', tmp]));
    assert.equal(reset.ok, true);
    assert.deepEqual(JSON.parse(fs.readFileSync(memPath, 'utf8')), { version: 1, stats: {}, blocked: [], history: [] });
    const dry = JSON.parse(runCli(['run', '--dry-run', '--json', '--no-tests', '--no-network', '--root', tmp]));
    assert.equal(dry.report_line, 'agent: check memory health · hit rate 0% (0/0) · 0 blocked');
    assert.deepEqual(JSON.parse(fs.readFileSync(memPath, 'utf8')), { version: 1, stats: {}, blocked: [], history: [] }, 'dry-run leaves the fresh memory alone');

    const realMem = path.join(root, '.agent', 'memory.json');
    assert.ok(fs.existsSync(realMem), 'the repo ships .agent/memory.json');
    const committed = JSON.parse(fs.readFileSync(realMem, 'utf8'));
    assert.deepEqual(Object.keys(committed), ['version', 'stats', 'blocked', 'history']);
    assert.equal(committed.version, 1);
    assert.ok(committed.history.length >= 1);
    const realSt = JSON.parse(runCli(['status', '--json']));
    assert.match(realSt.line, /^agent: .+ · hit rate \d+% \(\d+\/\d+\) · \d+ blocked$/);
    assert.equal(typeof realSt.explored.tries, 'number');
    assert.equal(typeof realSt.explored.wins, 'number');
    assert.equal(typeof realSt.explored.hit_rate, 'number');
    const realText = runCli(['status']);
    assert.match(realText, /explored: (\d+\/\d+ \(\d+%\)|none yet)/);
    const realDry = JSON.parse(runCli(['run', '--dry-run', '--json', '--no-network']));
    assert.deepEqual(realDry.observation.checks.map((c) => c.name), CHECK_NAMES);
    assert.equal(realDry.observation.checks.filter((c) => !c.ok).length, 0, 'the real repo passes every check');
    assert.ok(realDry.chosen, 'the real repo has an action to pick');
    assert.equal(realDry.explored, false);
    assert.equal(fs.readFileSync(realMem, 'utf8'), JSON.stringify(committed, null, 2) + '\n', 'dry-run does not change the repo memory');
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('3.53.0: the links check on the real repo is clean', () => {
  const { createAgent } = require('../tools/agent-cli.mjs');
  const agent = createAgent({ root: root, noTests: true, noNetwork: true });
  const obs = agent.observe({ noNetwork: true, saveCache: false });
  assert.deepEqual(obs.checks.map((c) => c.name), CHECK_NAMES);
  const links = obs.checks.find((c) => c.name === 'links');
  assert.equal(links.ok, true, links.detail);
  const d = JSON.parse(links.detail);
  assert.ok(d.files >= 128, 'docs has ' + d.files + ' markdown files');
  assert.ok(d.links >= 14, 'docs has ' + d.links + ' local links');
  assert.deepEqual(d.broken, []);
  assert.deepEqual(obs.summary, { total: 18, ok: 18, failed: [] });
  const cands = agent.decide(obs);
  assert.equal(cands[0].kind, 'memory_health', 'only the idle action is open on a clean repo');
  assert.equal(cands.some((c) => c.kind === 'fix_links'), false);
});

test('3.53.0: the CLI status text shows the exploration line', () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'ra-agent-351-status-'));
  try {
    const mem = {
      version: 1,
      stats: {
        refresh_extension: {
          wins: 1, losses: 0, tries: 1, streak: 0, win_streak: 1, last: '2026-12-29T20:00:00.000Z',
          contexts: { extension: { wins: 1, losses: 0, tries: 1, streak: 0, win_streak: 1, last: '2026-12-29T20:00:00.000Z' } }
        },
        fix_readme_truth: {
          wins: 0, losses: 2, tries: 2, streak: 2, win_streak: 0, last: '2026-12-29T20:07:00.000Z',
          contexts: { readme: { wins: 0, losses: 2, tries: 2, streak: 2, win_streak: 0, last: '2026-12-29T20:07:00.000Z' } }
        },
        memory_health: {
          wins: 1, losses: 0, tries: 1, streak: 0, win_streak: 1, last: '2026-12-29T20:10:00.000Z',
          contexts: { memory: { wins: 1, losses: 0, tries: 1, streak: 0, win_streak: 1, last: '2026-12-29T20:10:00.000Z' } }
        }
      },
      blocked: [],
      history: [
        { ts: '2026-12-29T20:00:00.000Z', kind: 'refresh_extension', context: 'extension', score: 0.5438, ok: true, detail: 'rebuilt', explored: true, explore_reason: 'low_confidence' },
        { ts: '2026-12-29T20:05:00.000Z', kind: 'fix_readme_truth', context: 'readme', score: 0.5375, ok: false, detail: 'README.md is missing', explored: true, explore_reason: 'low_confidence' },
        { ts: '2026-12-29T20:07:00.000Z', kind: 'fix_readme_truth', context: 'readme', score: 0.5, ok: false, detail: 'README.md is missing', explored: true, explore_reason: 'blocked_top' },
        { ts: '2026-12-29T20:10:00.000Z', kind: 'memory_health', context: 'memory', score: 0.2, ok: true, detail: 'memory is clean' }
      ]
    };
    fs.mkdirSync(path.join(tmp, '.agent'), { recursive: true });
    fs.writeFileSync(path.join(tmp, '.agent', 'memory.json'), JSON.stringify(mem, null, 2) + '\n');
    const sj = JSON.parse(runCli(['status', '--json', '--root', tmp]));
    assert.deepEqual(sj.explored, { tries: 3, wins: 1, hit_rate: 0.3333 });
    assert.equal(sj.hit_rate, 0.5);
    assert.match(sj.line, /^agent: check memory health · hit rate 50% \(2\/4\) · 0 blocked$/);
    const text = runCli(['status', '--root', tmp]);
    assert.match(text, /explored: 1\/3 \(33%\)/);
    assert.match(text, /hit rate 50% \(2\/4\)/);
    assert.match(text, /kinds: /);
    assert.match(text, /blocked: none/);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('3.53.0: the panel, popup, docs and gates cover 3.53.0', () => {
  assert.match(source, /const RETRY_HALF_LIFE_MS = 24 \* 3600 \* 1000;/);
  assert.match(source, /const EXPLORE_FAIL_STREAK = 2;/);
  assert.match(source, /const EXPLORE_REST_MS = 12 \* 3600 \* 1000;/);
  assert.match(source, /const OBS_CACHE_FILE = '\.agent\/obs-cache\.json';/);
  assert.match(source, /function statOf\(rel\) \{/);
  assert.match(source, /function retryDampen\(last, atMs\) \{/);
  assert.match(source, /function docsMarkdownFiles\(\) \{/);
  assert.match(source, /function checkLinks\(\) \{/);
  assert.match(source, /function fixLinksText\(file, text\) \{/);
  assert.match(source, /function actFixLinks\(dryRun\) \{/);
  assert.match(source, /function exploreResting\(mem, atMs\) \{/);
  assert.match(source, /explored: \{ tries: expTries, wins: expWins, hit_rate: expTries > 0 \? round4\(expWins \/ expTries\) : 0 \},/);
  assert.match(source, /if \(failed\('links'\)\) add\('fix_links', 'links',/);
  assert.match(source, /if \(c\.explored === true\) \{/);
  assert.match(source, /rec\.explore_reason = c\.explore_reason;/);
  assert.match(source, /timings: timings,/);
  assert.match(source, /cache: cacheInfo/);
  assert.match(source, /retry_dampen: function \(kind, context, atMs\) \{/);
  assert.match(source, /explore_resting: function \(atMs\) \{ return exploreResting\(loadMemory\(\), atMs\); \},/);
  assert.match(source, /const obsCacheRaw = read\(OBS_CACHE_FILE\);/);
  assert.match(source, /E\.write\(OBS_CACHE_FILE,/);
  assert.match(source, /const observation = observe\(Object\.assign\(\{\}, opts, \{ saveCache: !dryRun && opts\.saveCache !== false \}\)\);/);
  assert.match(source, /if \(opts\.saveCache !== false && MODE === 'node' && typeof E\.write === 'function' && typeof E\.stat === 'function' && countCache\.next\) \{/);
  assert.match(source, /const dampen = last && last\.ok === false \? retryDampen\(last, now\) : 1;/);
  assert.match(source, /if \(h\.explored === true\) \{/);
  assert.match(source, /if \(fails < EXPLORE_FAIL_STREAK\) return false;/);
  const cliText = fs.readFileSync(cli, 'utf8');
  assert.match(cliText, /\/\/ 3\.51\.0: the env reports file size and mtime for the test-count cache/);
  assert.match(cliText, /stat\(rel\) \{/);
  assert.match(cliText, /fs\.statSync\(at\(rel\)\)/);
  assert.match(cliText, /lines\.push\('explored: ' \+ \(st\.explored && st\.explored\.tries/);
  assert.match(fs.readFileSync(path.join(root, '.gitignore'), 'utf8'), /^\.agent\/obs-cache\.json$/m);
  const readme = fs.readFileSync(path.join(root, 'README.md'), 'utf8');
  const repoDoc = fs.readFileSync(path.join(root, 'docs', 'REPO-AGENT.md'), 'utf8');
  const features = fs.readFileSync(path.join(root, 'docs', 'features.md'), 'utf8');
  const changes = fs.readFileSync(path.join(root, 'docs', 'changes.md'), 'utf8');
  const changelog = fs.readFileSync(path.join(root, 'CHANGELOG.md'), 'utf8');
  const safety = fs.readFileSync(path.join(root, 'docs', 'SAFETY.md'), 'utf8');
  const agentDoc = fs.readFileSync(path.join(root, 'docs', 'AGENT.md'), 'utf8');
  const research = fs.readFileSync(path.join(root, 'docs', 'research', 'round-3.53.0.md'), 'utf8');
  assert.match(readme, /## Repo agent/);
  assert.match(readme, /fix_links/);
  assert.match(readme, /RETRY_HALF_LIFE_MS/);
  assert.match(readme, /obs-cache\.json/);
  assert.match(readme, /links/);
  assert.match(readme, /1380 checks/);
  assert.match(readme, /The latest round is 3\.53\.0\./);
  assert.match(readme, /metadata 3\.53\.0/);
  assert.match(readme, /from 2\.40\.0 to 3\.53\.0/);
  assert.match(readme, /rewards-automator-extension-3\.53\.0\.zip/);
  assert.match(repoDoc, /checkLinks/);
  assert.match(repoDoc, /fix_links/);
  assert.match(repoDoc, /RETRY_HALF_LIFE_MS/);
  assert.match(repoDoc, /EXPLORE_REST_MS/);
  assert.match(repoDoc, /EXPLORE_FAIL_STREAK/);
  assert.match(repoDoc, /timings/);
  assert.match(repoDoc, /obs-cache\.json/);
  assert.match(repoDoc, /explored/);
  assert.match(repoDoc, /round3530\.test\.js/);
  assert.match(features, /\*\*Repo agent doc links and fading retries\*\* \(3\.51\.0\)/);
  assert.match(features, /\*\*Repo agent package check\*\* \(3\.50\.0\)/);
  assert.match(changes, /## What 3\.53\.0 changes/);
  assert.match(changes, /fix_links/);
  assert.match(changes, /checkLinks/);
  assert.match(changes, /RETRY_HALF_LIFE_MS/);
  assert.match(changes, /1380 checks/);
  assert.match(changelog, /## 3\.53\.0 - 2026-12-31/);
  assert.match(changelog, /1380 checks \(14 new in `tests\/round3530\.test\.js`\)/);
  assert.match(changelog, /fix_links/);
  assert.match(safety, /fix_links/);
  assert.match(safety, /observation cache/);
  assert.match(safety, /\.agent\/obs-cache\.json/);
  assert.match(agentDoc, /## Repo agent \(3\.53\.0\)/);
  assert.match(agentDoc, /checkLinks/);
  assert.match(agentDoc, /fix_links/);
  assert.match(research, /# Round 3\.53\.0/);
  assert.match(research, /no new web sources/);
  assert.match(research, /quota/);
  const agentGate = fs.readFileSync(path.join(root, 'tools', 'agent-gate.mjs'), 'utf8');
  const popupGate = fs.readFileSync(path.join(root, 'tools', 'popup-gate.mjs'), 'utf8');
  const render = fs.readFileSync(path.join(root, 'tools', 'render.mjs'), 'utf8');
  assert.match(agentGate, /A\.version === '3\.53\.0'/);
  assert.match(agentGate, /add\('repoAgentLine'/);
  assert.match(popupGate, /payload\.version === '3\.53\.0'/);
  assert.match(popupGate, /payload\.whatsNew\[0\]\.v === '3\.53\.0' && payload\.whatsNew\[0\]\.text === 'repo agent: gitignore, archive check, streak fade'/);
  assert.match(popupGate, /add\('popupRepoAgent'/);
  assert.match(popupGate, /v3\.53\.0 → v3\.54\.0 ready/);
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
  assert.equal(fs.existsSync(path.join(root, '_rel', 'rewards-automator-extension-3.50.0.zip')), false, 'the old zip is gone');
  const sums = fs.readFileSync(path.join(root, 'SHA256SUMS.txt'), 'utf8');
  assert.match(sums, /rewards-automator-extension-3\.53\.0\.zip/);
  assert.equal(fs.readFileSync(path.join(root, '_rel', 'SHA256SUMS.txt'), 'utf8'), sums, '_rel sums match');
  assert.equal(fs.readFileSync(path.join(root, '_rel', 'rewards-automator.user.js'), 'utf8'), source, '_rel userscript is current');
  assert.equal(ext('rewards-automator.user.js'), source, 'the extension carries the same userscript');
  const note = 'New in 3.53.0: ' + whats().map((w) => w.text).join(' · ');
  assert.ok(note.length <= 160, 'the note is ' + note.length + ' characters (3 lines at 270px)');
  assert.equal(note, NOTE);
  const sha = createHash('sha256').update(fs.readFileSync(path.join(root, 'rewards-automator.user.js'))).digest('hex');
  assert.ok(sums.startsWith(sha + ' *rewards-automator.user.js'), 'SHA256SUMS matches the userscript');
});

test('3.53.0: fix_links handles nested docs files', () => {
  const tmp = copyRepo();
  try {
    const { createAgent } = require('../tools/agent-cli.mjs');
    const rel = 'docs/research/links-nested-test.md';
    const before = [
      '# Nested links',
      '',
      '[bad root](docs/SAFETY.md)',
      '[dead](../NOPE.md)',
      '[ok](../../README.md)',
      '![pic](../../docs/NOPE.png)'
    ].join('\n') + '\n';
    fs.writeFileSync(path.join(tmp, rel), before);
    const agent = createAgent({ root: tmp, noTests: true, noNetwork: true });
    const obs0 = agent.observe({ noNetwork: true });
    const links0 = obs0.checks.find((c) => c.name === 'links');
    assert.equal(links0.ok, false);
    const mine = JSON.parse(links0.detail).broken.filter((b) => b.file === rel);
    assert.deepEqual(mine, [
      { file: rel, target: 'docs/SAFETY.md', hint: '../SAFETY.md' },
      { file: rel, target: '../NOPE.md', hint: '' }
    ]);
    const dry = agent.act({ kind: 'fix_links', context: 'links' }, { dryRun: true });
    assert.equal(dry.ok, true);
    assert.equal(dry.changed, true);
    assert.equal(dry.detail, 'would fix ' + rel + ' (2)');
    assert.equal(fs.readFileSync(path.join(tmp, rel), 'utf8'), before);
    const real = agent.act({ kind: 'fix_links', context: 'links' }, {});
    assert.equal(real.ok, true);
    assert.equal(real.changed, true);
    assert.equal(real.detail, 'fixed ' + rel + ' (2)');
    const after = fs.readFileSync(path.join(tmp, rel), 'utf8');
    assert.ok(after.includes('[bad root](../SAFETY.md)'), 'a nested file gets the right relative path');
    assert.ok(after.includes('\ndead\n'), 'a dead link in a nested file becomes its label');
    assert.ok(!after.includes('(docs/SAFETY.md)'));
    assert.ok(!after.includes('(../NOPE.md)'));
    assert.ok(after.includes('[ok](../../README.md)'), 'a working nested link stays');
    assert.ok(after.includes('![pic](../../docs/NOPE.png)'), 'a nested image stays');
    const obs1 = agent.observe({ noNetwork: true });
    const links1 = obs1.checks.find((c) => c.name === 'links');
    assert.equal(links1.ok, true, links1.detail);
    const again = agent.act({ kind: 'fix_links', context: 'links' }, {});
    assert.equal(again.ok, true);
    assert.equal(again.changed, false);
    assert.equal(again.detail, 'docs links are clean');
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});
