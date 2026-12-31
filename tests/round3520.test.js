'use strict';

// 3.53.0 checks (no browser, no network):
// 1) the version and the what's new list;
// 2) the changelog check and the archive_changelog rule;
// 3) archive_changelog moves the oldest rounds to the archive on a repo copy;
// 4) archive_changelog edge cases and UTF-8 byte counts;
// 5) exploration has a budget of 4 low-confidence tries per 24 hours;
// 6) exploration picks the least-tried fresh kind first;
// 7) a retry after a cooldown is saved as a probe and counted in status;
// 8) the CLI status text shows the probe hit rate;
// 9) the observation reports the previous saved summary;
// 10) the observation memory summary adds explored, probes and last;
// 11) old memory without probes loads and probe flags are normalized;
// 12) the real run cycle with the CLI and the committed memory;
// 13) the changelog and links checks on the real repo are clean;
// 14) the panel, popup, docs and gates cover 3.53.0.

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
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'ra-agent-352-'));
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

function cleanCopy() {
  const tmp = copyRepo();
  fs.writeFileSync(path.join(tmp, 'CHANGELOG.md'), '# Changelog\n## 3.53.0 - 2026-12-31\n\n- **Small note.** A short round note for the agent test copy.\n\n## 3.51.0 - 2026-12-30\n\n- **Old note.** Another short note.\n');
  fs.writeFileSync(path.join(tmp, 'docs', 'changelog-archive.md'), '# Changelog archive\n\nRounds before 3.51.0, newest first. The current rounds are in [CHANGELOG.md](../CHANGELOG.md).\n\n## 3.40.0 - 2026-12-20\n\n- **Older note.** A short archive note.\n');
  fs.writeFileSync(path.join(tmp, 'agent-gate.json'), JSON.stringify({ version: '3.53.0', ok: true, checks: [] }, null, 2) + '\n');
  fs.writeFileSync(path.join(tmp, 'popup-gate.json'), JSON.stringify({ version: '3.53.0', ok: true, checks: [] }, null, 2) + '\n');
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

function testReads(reads) {
  return Object.keys(reads).filter((k) => /^tests\/.*\.test\.js$/.test(k)).reduce((n, k) => n + reads[k], 0);
}

test('3.53.0: the version and the what\'s new list', () => {
  assert.match(source, /\/\/ @version\s+3\.53\.0/);
  assert.match(source, /const VERSION = '3\.53\.0';/);
  assert.match(source, /\/\/ 3\.52\.0: the agent watches the size of CHANGELOG\.md/);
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

test('3.53.0: the changelog check flags a big changelog and the rule adds archive_changelog', () => {
  const base = '# Changelog\n## 3.53.0 - 2026-12-31\n\n- **A.** short\n\n## 3.51.0 - 2026-12-30\n\n- **B.** short\n';
  const m = memEnv({ files: { 'src/10-constants.js': "const VERSION = '3.53.0';", 'CHANGELOG.md': base }, now: T0 });
  const agent = createRepoAgent(m.env);
  const obs = agent.observe({ noNetwork: true, saveCache: false });
  assert.deepEqual(obs.checks.map((c) => c.name), CHECK_NAMES);
  assert.equal(obs.checks.findIndex((c) => c.name === 'changelog'), 10, 'changelog comes after links and before readme');
  assert.equal(obs.checks[9].name, 'links');
  assert.equal(obs.checks[11].name, 'readme');
  const ck = obs.checks.find((c) => c.name === 'changelog');
  assert.equal(ck.ok, true);
  const d = JSON.parse(ck.detail);
  assert.equal(d.bytes, Buffer.byteLength(base, 'utf8'));
  assert.equal(d.max, 20000);
  assert.equal(d.sections, 2);
  assert.equal(d.newest, '3.53.0');
  const big = '# Changelog\n## 3.53.0 - 2026-12-31\n\n- **Big.** ' + 'x'.repeat(20050) + '\n';
  const m2 = memEnv({ files: { 'src/10-constants.js': "const VERSION = '3.53.0';", 'CHANGELOG.md': big }, now: T0 });
  const agent2 = createRepoAgent(m2.env);
  const obs2 = agent2.observe({ noNetwork: true, saveCache: false });
  const ck2 = obs2.checks.find((c) => c.name === 'changelog');
  assert.equal(ck2.ok, false);
  const d2 = JSON.parse(ck2.detail);
  assert.equal(d2.bytes, Buffer.byteLength(big, 'utf8'));
  assert.ok(d2.bytes > 20000);
  const cands = agent2.decide(obs2);
  const cand = cands.find((c) => c.kind === 'archive_changelog');
  assert.ok(cand, 'the rule adds archive_changelog');
  assert.equal(cand.id, 'archive_changelog:changelog');
  assert.equal(cand.context, 'changelog');
  assert.equal(cand.title, 'archive old changelog rounds');
  assert.equal(cand.base, 0.74);
  assert.equal(cand.expected, 'CHANGELOG.md stays under 20000 bytes');
  assert.match(cand.reason, /^CHANGELOG\.md is over the size limit: /);
  const m3 = memEnv({ files: { 'src/10-constants.js': "const VERSION = '3.53.0';" }, now: T0 });
  const ck3 = createRepoAgent(m3.env).observe({ noNetwork: true, saveCache: false }).checks.find((c) => c.name === 'changelog');
  assert.equal(ck3.ok, false);
  assert.deepEqual(JSON.parse(ck3.detail).issues, ['missing']);
  const multi = '# Changelog\n## 3.53.0 - 2026-12-31\n\n- **A.** a · b — c\n';
  const m4 = memEnv({ files: { 'src/10-constants.js': "const VERSION = '3.53.0';", 'CHANGELOG.md': multi }, now: T0 });
  const ck4 = createRepoAgent(m4.env).observe({ noNetwork: true, saveCache: false }).checks.find((c) => c.name === 'changelog');
  assert.equal(JSON.parse(ck4.detail).bytes, Buffer.byteLength(multi, 'utf8'));
  assert.notEqual(Buffer.byteLength(multi, 'utf8'), multi.length, 'the check counts UTF-8 bytes, not characters');
});

test('3.53.0: archive_changelog moves the oldest rounds to the archive on a repo copy', () => {
  const tmp = cleanCopy();
  try {
    const changelogPath = path.join(tmp, 'CHANGELOG.md');
    const archivePath = path.join(tmp, 'docs', 'changelog-archive.md');
    const before = '# Changelog\n## 3.53.0 - 2026-12-31\n\n- **New.** ' + 'n '.repeat(4000) + '\n\n## 3.52.0 - 2026-12-30\n\n- **Mid.** ' + 'm '.repeat(4000) + '\n\n## 3.51.0 - 2026-12-30\n\n- **Old.** ' + 'o '.repeat(2000) + '\n\n## 3.50.0 - 2026-12-29\n\n- **Older.** ' + 'p '.repeat(2000) + '\n';
    fs.writeFileSync(changelogPath, before);
    assert.ok(Buffer.byteLength(before, 'utf8') > 20000);
    const archiveBefore = fs.readFileSync(archivePath, 'utf8');
    const firstOld = (archiveBefore.match(/^## ([0-9][0-9.]*) - /m) || [])[1];
    assert.ok(firstOld, 'the archive has old rounds');
    const fe = fileEnv(tmp, { now: T0 });
    const agent = createRepoAgent(fe.env);
    const obs1 = agent.observe({ noNetwork: true, saveCache: false });
    assert.equal(obs1.checks.find((c) => c.name === 'changelog').ok, false);
    const dry = agent.act({ kind: 'archive_changelog', context: 'changelog' }, { dryRun: true });
    assert.equal(dry.ok, true);
    assert.equal(dry.changed, true);
    assert.match(dry.detail, /^would move .+ to docs\/changelog-archive\.md \(\d+ -> \d+ bytes\)$/);
    assert.equal(fs.readFileSync(changelogPath, 'utf8'), before, 'dry-run leaves CHANGELOG.md alone');
    assert.equal(fs.readFileSync(archivePath, 'utf8'), archiveBefore, 'dry-run leaves the archive alone');
    const real = agent.act({ kind: 'archive_changelog', context: 'changelog' }, {});
    assert.equal(real.ok, true);
    assert.equal(real.changed, true);
    assert.match(real.detail, /^moved .+ to docs\/changelog-archive\.md \(\d+ -> \d+ bytes\)$/);
    const moved = real.detail.replace(/^moved /, '').replace(/ to docs\/changelog-archive\.md.*$/, '').split(', ');
    assert.deepEqual(moved, ['3.51.0', '3.50.0'], 'two old rounds moved to fit under 19,000 bytes');
    const after = fs.readFileSync(changelogPath, 'utf8');
    assert.ok(Buffer.byteLength(after, 'utf8') <= 19000, 'CHANGELOG.md is ' + Buffer.byteLength(after, 'utf8') + ' bytes');
    assert.ok(after.startsWith('# Changelog\n## 3.53.0 - 2026-12-31\n'), 'the newest round stays');
    assert.equal(/^## 3\.53\.0 - /m.test(after), true, 'the current round stays');
    moved.forEach((v) => assert.equal(after.indexOf('## ' + v + ' - '), -1, v + ' left CHANGELOG.md'));
    const archiveAfter = fs.readFileSync(archivePath, 'utf8');
    assert.match(archiveAfter, /^# Changelog archive\n\nRounds before \d+\.\d+\.\d+, newest first\. The current rounds are in \[CHANGELOG\.md\]\(\.\.\/CHANGELOG\.md\)\.\n\n/);
    let pos = archiveAfter.indexOf('## ' + moved[0] + ' - ');
    assert.ok(pos > 0, 'the moved rounds are in the archive');
    moved.forEach((v) => { const p = archiveAfter.indexOf('## ' + v + ' - '); assert.ok(p >= pos, v + ' is in newest-first order'); pos = p; });
    assert.ok(archiveAfter.indexOf('## ' + moved[moved.length - 1] + ' - ') < archiveAfter.indexOf('## ' + firstOld + ' - '), 'the moved rounds sit before the older rounds');
    const leftVersions = after.match(/^## ([0-9][0-9.]*) - /gm).map((l) => l.replace(/^## /, '').replace(/ - $/, ''));
    const oldestLeft = leftVersions[leftVersions.length - 1];
    assert.match(archiveAfter, new RegExp('Rounds before ' + oldestLeft.replace(/\./g, '\\.') + ', newest first\\.'));
    const again = agent.act({ kind: 'archive_changelog', context: 'changelog' }, {});
    assert.equal(again.ok, true);
    assert.equal(again.changed, false);
    assert.match(again.detail, /^CHANGELOG\.md is under the size limit \(\d+ bytes\)$/);
    const obs2 = agent.observe({ noNetwork: true, saveCache: false });
    assert.equal(obs2.checks.find((c) => c.name === 'changelog').ok, true);
    assert.equal(obs2.checks.find((c) => c.name === 'links').ok, true);
    assert.deepEqual(JSON.parse(obs2.checks.find((c) => c.name === 'links').detail).broken, []);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('3.53.0: archive_changelog edge cases and UTF-8 byte counts', () => {
  const over = '# Changelog\n## 3.53.0 - 2026-12-31\n\n- **A.** small\n\n## 3.51.0 - 2026-12-30\n\n- **B.** ' + 'x'.repeat(20500) + '\n';
  const arch = '# Changelog archive\n\nRounds before 3.50.0, newest first. The current rounds are in [CHANGELOG.md](../CHANGELOG.md).\n\n## 3.24.0 - 2026-12-26\n\n- **Old.** old note\n';
  const m = memEnv({ files: { 'src/10-constants.js': "const VERSION = '3.53.0';", 'CHANGELOG.md': over, 'docs/changelog-archive.md': arch }, now: T0 });
  const agent = createRepoAgent(m.env);
  const dry = agent.act({ kind: 'archive_changelog', context: 'changelog' }, { dryRun: true });
  assert.equal(dry.ok, true);
  assert.equal(dry.changed, true);
  assert.match(dry.detail, /^would move 3\.51\.0 to docs\/changelog-archive\.md \(\d+ -> \d+ bytes\)$/);
  assert.equal(m.files['CHANGELOG.md'], over, 'dry-run does not write CHANGELOG.md');
  assert.equal(m.files['docs/changelog-archive.md'], arch, 'dry-run does not write the archive');
  const real = agent.act({ kind: 'archive_changelog', context: 'changelog' }, {});
  assert.equal(real.ok, true);
  assert.equal(real.changed, true);
  assert.equal(real.detail, 'moved 3.51.0 to docs/changelog-archive.md (' + Buffer.byteLength(over, 'utf8') + ' -> ' + Buffer.byteLength(m.files['CHANGELOG.md'], 'utf8') + ' bytes)');
  assert.match(m.files['docs/changelog-archive.md'], /^# Changelog archive\n\nRounds before 3\.53\.0, newest first\./);
  assert.match(m.files['docs/changelog-archive.md'], /## 3\.51\.0 - 2026-12-30\n\n- \*\*B\.\*\* x{20500}\n\n## 3\.24\.0 - 2026-12-26/);
  const m2 = memEnv({ files: { 'CHANGELOG.md': over }, now: T0 });
  const r2 = createRepoAgent(m2.env).act({ kind: 'archive_changelog', context: 'changelog' }, {});
  assert.deepEqual({ ok: r2.ok, changed: r2.changed, detail: r2.detail }, { ok: false, changed: false, detail: 'docs/changelog-archive.md is missing' });
  const one = '# Changelog\n## 3.53.0 - 2026-12-31\n\n- **Big.** ' + 'x'.repeat(20500) + '\n';
  const m3 = memEnv({ files: { 'CHANGELOG.md': one, 'docs/changelog-archive.md': arch }, now: T0 });
  const r3 = createRepoAgent(m3.env).act({ kind: 'archive_changelog', context: 'changelog' }, {});
  assert.deepEqual({ ok: r3.ok, changed: r3.changed, detail: r3.detail }, { ok: false, changed: false, detail: 'CHANGELOG.md is over the limit and has no old rounds to move' });
  const m4 = memEnv({ files: { 'docs/changelog-archive.md': arch }, now: T0 });
  const r4 = createRepoAgent(m4.env).act({ kind: 'archive_changelog', context: 'changelog' }, {});
  assert.deepEqual({ ok: r4.ok, changed: r4.changed, detail: r4.detail }, { ok: false, changed: false, detail: 'CHANGELOG.md is missing' });
  const small = '# Changelog\n## 3.53.0 - 2026-12-31\n\n- **A.** small\n';
  const m5 = memEnv({ files: { 'CHANGELOG.md': small, 'docs/changelog-archive.md': arch }, now: T0 });
  const r5 = createRepoAgent(m5.env).act({ kind: 'archive_changelog', context: 'changelog' }, {});
  assert.equal(r5.ok, true);
  assert.equal(r5.changed, false);
  assert.equal(r5.detail, 'CHANGELOG.md is under the size limit (' + Buffer.byteLength(small, 'utf8') + ' bytes)');
  const multi = '# Changelog\n## 3.53.0 - 2026-12-31\n\n- **A.** small\n\n## 3.51.0 - 2026-12-30\n\n- **B.** ' + '·'.repeat(10300) + '\n';
  assert.ok(multi.length < 20000 && Buffer.byteLength(multi, 'utf8') > 20000, 'the text has fewer than 20,000 characters but more than 20,000 bytes');
  const m6 = memEnv({ files: { 'CHANGELOG.md': multi, 'docs/changelog-archive.md': arch }, now: T0 });
  const ck6 = createRepoAgent(m6.env).observe({ noNetwork: true, saveCache: false }).checks.find((c) => c.name === 'changelog');
  assert.equal(ck6.ok, false);
  assert.equal(JSON.parse(ck6.detail).bytes, Buffer.byteLength(multi, 'utf8'));
  const r6 = createRepoAgent(m6.env).act({ kind: 'archive_changelog', context: 'changelog' }, {});
  assert.equal(r6.ok, true);
  assert.equal(r6.changed, true);
  assert.equal(r6.detail, 'moved 3.51.0 to docs/changelog-archive.md (' + Buffer.byteLength(multi, 'utf8') + ' -> ' + Buffer.byteLength(m6.files['CHANGELOG.md'], 'utf8') + ' bytes)');
  assert.ok(Buffer.byteLength(m6.files['CHANGELOG.md'], 'utf8') <= 19000);
  assert.match(m6.files['docs/changelog-archive.md'], /Rounds before 3\.53\.0, newest first\./);
});

test('3.53.0: exploration has a budget of 4 low-confidence tries per 24 hours', () => {
  const tmp = cleanCopy();
  try {
    const readmePath = path.join(tmp, 'README.md');
    const readme = fs.readFileSync(readmePath, 'utf8').replace('metadata 3.53.0', 'metadata 3.50.0') + '\nThis line has pero in it.\n';
    fs.writeFileSync(readmePath, readme);
    const fe = fileEnv(tmp, { now: T0 });
    const agent = createRepoAgent(fe.env);
    const outcomes = [false, true, false, true, false, true];
    outcomes.forEach((ok) => agent.learn({ kind: 'fix_readme_truth', context: 'readme', score: 0.5 }, { ok: ok, changed: ok, detail: ok ? 'fixed' : 'disk full' }));
    assert.deepEqual(agent.exploration_budget(T0), { used: 0, max: 4, left: 4 });
    for (let i = 0; i < 4; i += 1) {
      agent.learn({ kind: 'fix_links', context: 'links', score: 0.4, explored: true, explore_reason: 'low_confidence' }, { ok: true, changed: true, detail: 'fixed link ' + i });
    }
    assert.deepEqual(agent.exploration_budget(T0), { used: 4, max: 4, left: 0 });
    assert.deepEqual(agent.exploration_budget(T0 + D - 1000), { used: 4, max: 4, left: 0 }, 'the window is rolling 24 hours');
    assert.deepEqual(agent.exploration_budget(T0 + D), { used: 0, max: 4, left: 4 });
    const dry = agent.run_cycle({ dryRun: true, noTests: true, noNetwork: true });
    assert.equal(dry.chosen.kind, 'fix_readme_truth');
    assert.equal(dry.explored, false);
    assert.equal(dry.explore_reason, null, 'no exploration when the budget is spent');
    assert.equal(dry.candidates[0].kind, 'fix_readme_truth');
    assert.ok(dry.candidates.some((c) => c.kind === 'fix_english'), 'the fresh kind is a candidate');
    fe.setNow(T0 + D);
    assert.deepEqual(agent.exploration_budget(T0 + D), { used: 0, max: 4, left: 4 });
    const next = agent.run_cycle({ dryRun: true, noTests: true, noNetwork: true });
    assert.equal(next.candidates[0].kind, 'fix_readme_truth');
    assert.equal(next.chosen.kind, 'fix_english');
    assert.equal(next.explored, true);
    assert.equal(next.explore_reason, 'low_confidence', 'the budget resets after 24 hours');
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('3.53.0: exploration picks the least-tried fresh kind first', () => {
  const tmp = cleanCopy();
  try {
    const readmePath = path.join(tmp, 'README.md');
    const readme = fs.readFileSync(readmePath, 'utf8') + '\nThis line has pero in it.\n';
    fs.writeFileSync(readmePath, readme);
    fs.rmSync(path.join(tmp, 'docs', 'research', 'round-3.53.0.md'));
    fs.appendFileSync(path.join(tmp, 'docs', 'SAFETY.md'), '\n[dead](missing-3.52.md)\n');
    fs.writeFileSync(path.join(tmp, 'CHANGELOG.md'), '# Changelog\n## 3.53.0 - 2026-12-31\n\n- **Big.** ' + 'x'.repeat(20500) + '\n\n## 3.51.0 - 2026-12-30\n\n- **B.** small\n');
    const fe = fileEnv(tmp, { now: T0 });
    const agent = createRepoAgent(fe.env);
    const outcomes = [false, true, false, true, false, true];
    outcomes.forEach((ok) => agent.learn({ kind: 'fix_english', context: 'english', score: 0.5 }, { ok: ok, changed: ok, detail: ok ? 'fixed' : 'no' }));
    agent.learn({ kind: 'add_research_note', context: 'docs', score: 0.5 }, { ok: true, changed: true, detail: 'added' });
    const dry = agent.run_cycle({ dryRun: true, noTests: true, noNetwork: true });
    const byKind = {};
    dry.candidates.forEach((c) => { byKind[c.kind] = c; });
    assert.equal(dry.candidates[0].kind, 'fix_english', 'the well-known kind is on top');
    assert.ok(byKind.add_research_note, 'the one-try kind is a candidate');
    assert.ok(byKind.fix_links, 'the fresh links kind is a candidate');
    assert.ok(byKind.archive_changelog, 'the fresh changelog kind is a candidate');
    assert.ok(byKind.add_research_note.score > byKind.fix_links.score, 'the old first-by-score pick would choose add_research_note');
    assert.ok(byKind.fix_links.score > byKind.archive_changelog.score, 'the higher score wins between the fresh kinds');
    assert.equal(dry.chosen.kind, 'fix_links');
    assert.equal(dry.explored, true);
    assert.equal(dry.explore_reason, 'low_confidence');
    assert.deepEqual(dry.skipped_blocked, []);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('3.53.0: a retry after a cooldown is saved as a probe and counted in status', () => {
  const tmp = cleanCopy();
  try {
    const readmePath = path.join(tmp, 'README.md');
    const readme = fs.readFileSync(readmePath, 'utf8').replace('metadata 3.53.0', 'metadata 3.49.0');
    fs.writeFileSync(readmePath, readme);
    const fe = fileEnv(tmp, { now: T0 });
    const origWrite = fe.env.write;
    fe.env.write = (rel, text) => {
      if (rel === 'README.md') return { ok: false, changed: false, detail: 'disk full' };
      return origWrite(rel, text);
    };
    const agent = createRepoAgent(fe.env);
    const r1 = agent.run_cycle({ noTests: true, noNetwork: true });
    assert.equal(r1.chosen.kind, 'fix_readme_truth');
    assert.equal(r1.result.ok, false);
    assert.equal(r1.result.detail, 'disk full');
    assert.equal('probe' in agent.status().last, false);
    const r2 = agent.run_cycle({ noTests: true, noNetwork: true });
    assert.equal(r2.chosen.kind, 'fix_readme_truth');
    assert.equal(r2.result.ok, false);
    const st2 = agent.status();
    assert.equal(st2.blocked.length, 1);
    assert.equal(st2.blocked[0].kind, 'fix_readme_truth');
    assert.equal(st2.blocked[0].context, 'readme');
    assert.equal(st2.blocked[0].failures, 2);
    assert.equal(st2.blocked[0].until, new Date(T0 + 6 * H).toISOString());
    assert.deepEqual(st2.probes, { tries: 0, wins: 0, hit_rate: 0 });
    assert.equal('probe' in st2.last, false);
    const t3 = T0 + 6 * H + 60000;
    fe.setNow(t3);
    const r3 = agent.run_cycle({ noTests: true, noNetwork: true });
    assert.equal(r3.chosen.kind, 'fix_readme_truth');
    assert.equal(r3.result.ok, false);
    const st3 = agent.status();
    assert.equal(st3.last.probe, true);
    assert.equal(st3.last.ok, false);
    assert.deepEqual(st3.probes, { tries: 1, wins: 0, hit_rate: 0 });
    assert.equal(st3.blocked.length, 1);
    assert.equal(st3.blocked[0].failures, 3);
    assert.equal(st3.blocked[0].until, new Date(t3 + 12 * H).toISOString());
    fe.env.write = origWrite;
    const t4 = t3 + 12 * H + 60000;
    fe.setNow(t4);
    const r4 = agent.run_cycle({ noTests: true, noNetwork: true });
    assert.equal(r4.chosen.kind, 'fix_readme_truth');
    assert.equal(r4.result.ok, true);
    assert.equal(r4.result.changed, true);
    const st4 = agent.status();
    assert.equal(st4.last.probe, true);
    assert.equal(st4.last.ok, true);
    assert.deepEqual(st4.probes, { tries: 2, wins: 1, hit_rate: 0.5 });
    assert.deepEqual(st4.blocked, []);
    const r5 = agent.run_cycle({ noTests: true, noNetwork: true });
    assert.equal(r5.chosen.kind, 'memory_health');
    assert.equal(r5.result.ok, true);
    const st5 = agent.status();
    assert.equal('probe' in st5.last, false, 'a normal act is not a probe');
    assert.deepEqual(st5.probes, { tries: 2, wins: 1, hit_rate: 0.5 });
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('3.53.0: the CLI status text shows the probe hit rate', () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'ra-agent-352-status-'));
  try {
    const empty = runCli(['status', '--root', tmp]);
    assert.match(empty, /explored: none yet/);
    assert.match(empty, /probes: none yet/);
    const sj0 = JSON.parse(runCli(['status', '--json', '--root', tmp]));
    assert.deepEqual(sj0.probes, { tries: 0, wins: 0, hit_rate: 0 });
    assert.equal(sj0.last, null);
    const mem = {
      version: 1,
      stats: {
        fix_readme_truth: {
          wins: 1, losses: 3, tries: 4, streak: 0, win_streak: 1, last: '2026-12-30T12:00:00.000Z',
          contexts: { readme: { wins: 1, losses: 3, tries: 4, streak: 0, win_streak: 1, last: '2026-12-30T12:00:00.000Z' } }
        }
      },
      blocked: [],
      history: [
        { ts: '2026-12-30T12:00:00.000Z', kind: 'fix_readme_truth', context: 'readme', score: 0.4, ok: false, detail: 'disk full', probe: true },
        { ts: '2026-12-30T18:00:00.000Z', kind: 'fix_readme_truth', context: 'readme', score: 0.3, ok: true, detail: 'updated README.md', probe: true },
        { ts: '2026-12-30T18:05:00.000Z', kind: 'memory_health', context: 'memory', score: 0.125, ok: true, detail: 'memory is clean' }
      ]
    };
    fs.mkdirSync(path.join(tmp, '.agent'), { recursive: true });
    fs.writeFileSync(path.join(tmp, '.agent', 'memory.json'), JSON.stringify(mem, null, 2) + '\n');
    const sj = JSON.parse(runCli(['status', '--json', '--root', tmp]));
    assert.deepEqual(sj.probes, { tries: 2, wins: 1, hit_rate: 0.5 });
    assert.equal(sj.last.kind, 'memory_health');
    const text = runCli(['status', '--root', tmp]);
    assert.match(text, /probes: 1\/2 \(50%\)/);
    assert.match(text, /explored: none yet/);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('3.53.0: the observation reports the previous saved summary', () => {
  const tmp = cleanCopy();
  try {
    const fe = fileEnv(tmp, { now: T0 });
    let tick = T0;
    fe.env.now = () => (tick += 10);
    const obs1 = createRepoAgent(fe.env).observe({ noNetwork: true });
    assert.equal(obs1.previous, null, 'the first observation has no previous summary');
    assert.deepEqual(obs1.summary, { total: 18, ok: 18, failed: [] });
    assert.deepEqual(obs1.cache, { tests_files: TEST_FILES, tests_cached: 0, tests_read: TEST_FILES });
    assert.ok(obs1.elapsed_ms > 0, 'the clock ticked during the observation');
    const cachePath = path.join(tmp, '.agent', 'obs-cache.json');
    assert.ok(fs.existsSync(cachePath), '.agent/obs-cache.json is written');
    const cached = JSON.parse(fs.readFileSync(cachePath, 'utf8'));
    assert.equal(cached.version, 1);
    assert.equal(Object.keys(cached.tests).length, TEST_FILES);
    const expected = { at: obs1.timestamp, version: '3.53.0', total: 18, ok: 18, failed: [], elapsed_ms: obs1.elapsed_ms };
    assert.deepEqual(cached.previous, expected);
    const obs2 = createRepoAgent(fe.env).observe({ noNetwork: true });
    assert.deepEqual(obs2.previous, expected, 'the next observation reports the last saved summary');
    assert.deepEqual(obs2.cache, { tests_files: TEST_FILES, tests_cached: TEST_FILES, tests_read: 0 });
    fs.rmSync(cachePath);
    const dry = JSON.parse(runCli(['run', '--dry-run', '--no-tests', '--no-network', '--json', '--root', tmp]));
    assert.equal(dry.observation.previous, null);
    assert.equal(fs.existsSync(cachePath), false, 'a dry run does not write the observation cache');
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('3.53.0: the observation memory summary adds explored, probes and last', () => {
  const tmp = cleanCopy();
  try {
    const fe = fileEnv(tmp, { now: T0 });
    const obs1 = createRepoAgent(fe.env).observe({ noNetwork: true, saveCache: false });
    assert.deepEqual(obs1.memory.explored, { tries: 0, wins: 0, hit_rate: 0 });
    assert.deepEqual(obs1.memory.probes, { tries: 0, wins: 0, hit_rate: 0 });
    assert.equal(obs1.memory.last, null);
    const mem = {
      version: 1,
      stats: {},
      blocked: [],
      history: [
        { ts: '2026-12-30T10:00:00.000Z', kind: 'fix_english', context: 'english', score: 0.4, ok: true, detail: 'a', explored: true, explore_reason: 'low_confidence' },
        { ts: '2026-12-30T10:05:00.000Z', kind: 'fix_readme_truth', context: 'readme', score: 0.4, ok: false, detail: 'b', probe: true },
        { ts: '2026-12-30T10:10:00.000Z', kind: 'fix_readme_truth', context: 'readme', score: 0.4, ok: true, detail: 'c', probe: true }
      ]
    };
    fs.mkdirSync(path.join(tmp, '.agent'), { recursive: true });
    fs.writeFileSync(path.join(tmp, '.agent', 'memory.json'), JSON.stringify(mem, null, 2) + '\n');
    const obs2 = createRepoAgent(fe.env).observe({ noNetwork: true, saveCache: false });
    assert.deepEqual(obs2.memory.explored, { tries: 1, wins: 1, hit_rate: 1 });
    assert.deepEqual(obs2.memory.probes, { tries: 2, wins: 1, hit_rate: 0.5 });
    assert.equal(obs2.memory.last.kind, 'fix_readme_truth');
    assert.equal(obs2.memory.last.context, 'readme');
    assert.equal(obs2.memory.last.ok, true);
    assert.equal(obs2.memory.last.probe, true);
    assert.equal(obs2.memory.last.ts, '2026-12-30T10:10:00.000Z');
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('3.53.0: old memory without probes loads and probe flags are normalized', () => {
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
  assert.deepEqual(agent.status().probes, { tries: 0, wins: 0, hit_rate: 0 });
  assert.equal(agent.status().last.kind, 'memory_health');
  const cand = { kind: 'fix_readme_truth', context: 'readme', score: 0.4, probe: true };
  agent.learn(cand, { ok: true, changed: true, detail: 'fixed' });
  let saved = JSON.parse(m.raw());
  assert.deepEqual(saved.history[0], old.history[0], 'the old entry keeps its shape');
  let last = saved.history[saved.history.length - 1];
  assert.equal(last.probe, true);
  assert.deepEqual(Object.keys(last).sort(), ['context', 'detail', 'kind', 'ok', 'probe', 'score', 'ts']);
  assert.deepEqual(agent.status().probes, { tries: 1, wins: 1, hit_rate: 1 });
  agent.learn({ kind: 'fix_readme_truth', context: 'readme', score: 0.4, probe: 1 }, { ok: false, changed: false, detail: 'no' });
  saved = JSON.parse(m.raw());
  last = saved.history[saved.history.length - 1];
  assert.equal('probe' in last, false, 'only probe: true is saved');
  agent.learn({ kind: 'fix_readme_truth', context: 'readme', score: 0.4, probe: 'yes' }, { ok: false, changed: false, detail: 'no' });
  saved = JSON.parse(m.raw());
  last = saved.history[saved.history.length - 1];
  assert.equal('probe' in last, false);
  assert.deepEqual(agent.status().probes, { tries: 1, wins: 1, hit_rate: 1 });
  const raw = {
    version: 1, stats: {}, blocked: [],
    history: [
      { ts: '2026-12-29T20:00:00.000Z', kind: 'memory_health', context: 'memory', score: 0.1, ok: true, detail: 'a', probe: true },
      { ts: '2026-12-29T20:01:00.000Z', kind: 'memory_health', context: 'memory', score: 0.1, ok: true, detail: 'b', probe: 1 },
      { ts: '2026-12-29T20:02:00.000Z', kind: 'memory_health', context: 'memory', score: 0.1, ok: false, detail: 'c', probe: 'yes' },
      { ts: '2026-12-29T20:03:00.000Z', kind: 'memory_health', context: 'memory', score: 0.1, ok: true, detail: 'd', probe: false }
    ]
  };
  const m2 = memEnv({ memory: JSON.stringify(raw), now: T0 });
  const agent2 = createRepoAgent(m2.env);
  assert.deepEqual(agent2.status().probes, { tries: 1, wins: 1, hit_rate: 1 }, 'only probe: true counts');
  agent2.learn({ kind: 'memory_health', context: 'memory', score: 0.1 }, { ok: true, changed: false, detail: 'e' });
  const norm = JSON.parse(m2.raw());
  assert.equal(norm.history[0].probe, true);
  assert.equal('probe' in norm.history[1], false, 'a non-true probe flag is dropped on load');
  assert.equal('probe' in norm.history[2], false);
  assert.equal('probe' in norm.history[3], false);
});

test('3.53.0: the real run cycle with the CLI and the committed memory', () => {
  const tmp = cleanCopy();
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
    assert.deepEqual(report.memory.probes, { tries: 0, wins: 0, hit_rate: 0 });
    assert.deepEqual(report.observation.checks.map((c) => c.name), CHECK_NAMES);
    assert.deepEqual(report.observation.summary, { total: 18, ok: 18, failed: [] });
    assert.deepEqual(Object.keys(report.observation.timings), CHECK_NAMES);
    assert.deepEqual(report.observation.cache, { tests_files: TEST_FILES, tests_cached: 0, tests_read: TEST_FILES });
    assert.equal(report.observation.previous, null);
    const memPath = path.join(tmp, '.agent', 'memory.json');
    assert.ok(fs.existsSync(memPath), '.agent/memory.json is written');
    const mem = JSON.parse(fs.readFileSync(memPath, 'utf8'));
    assert.deepEqual(Object.keys(mem), ['version', 'stats', 'blocked', 'history']);
    assert.equal(mem.version, 1);
    assert.equal(mem.history.length, 1);
    assert.equal(mem.history[0].detail, 'memory is clean');
    assert.equal('explored' in mem.history[0], false, 'a normal act does not add explored');
    assert.equal('probe' in mem.history[0], false, 'a normal act does not add probe');
    const st = JSON.parse(runCli(['status', '--json', '--root', tmp]));
    assert.equal(st.hit_rate, 1);
    assert.equal(st.line, report.report_line);
    assert.deepEqual(st.explored, { tries: 0, wins: 0, hit_rate: 0 });
    assert.deepEqual(st.probes, { tries: 0, wins: 0, hit_rate: 0 });
    assert.equal(st.last.kind, 'memory_health');
    const stText = runCli(['status', '--root', tmp]);
    assert.match(stText, /explored: none yet/);
    assert.match(stText, /probes: none yet/);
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
    assert.equal(typeof realSt.probes.tries, 'number');
    assert.equal(typeof realSt.probes.wins, 'number');
    assert.equal(typeof realSt.probes.hit_rate, 'number');
    const realText = runCli(['status']);
    assert.match(realText, /explored: (\d+\/\d+ \(\d+%\)|none yet)/);
    assert.match(realText, /probes: (\d+\/\d+ \(\d+%\)|none yet)/);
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

test('3.53.0: the changelog and links checks on the real repo are clean', () => {
  const { createAgent } = require('../tools/agent-cli.mjs');
  const agent = createAgent({ root: root, noTests: true, noNetwork: true });
  const obs = agent.observe({ noNetwork: true, saveCache: false });
  assert.deepEqual(obs.checks.map((c) => c.name), CHECK_NAMES);
  const ck = obs.checks.find((c) => c.name === 'changelog');
  assert.equal(ck.ok, true, ck.detail);
  const cd = JSON.parse(ck.detail);
  assert.ok(cd.bytes <= 20000, 'CHANGELOG.md is ' + cd.bytes + ' bytes');
  assert.equal(cd.max, 20000);
  assert.ok(cd.sections >= 1);
  assert.equal(cd.newest, '3.53.0');
  const links = obs.checks.find((c) => c.name === 'links');
  assert.equal(links.ok, true, links.detail);
  const d = JSON.parse(links.detail);
  assert.ok(d.files >= 129, 'docs has ' + d.files + ' markdown files');
  assert.ok(d.links >= 14, 'docs has ' + d.links + ' local links');
  assert.deepEqual(d.broken, []);
  assert.deepEqual(obs.summary, { total: 18, ok: 18, failed: [] });
  const cands = agent.decide(obs);
  assert.equal(cands[0].kind, 'memory_health', 'only the idle action is open on a clean repo');
  assert.equal(cands.some((c) => c.kind === 'archive_changelog'), false);
  assert.equal(cands.some((c) => c.kind === 'fix_links'), false);
});

test('3.53.0: the panel, popup, docs and gates cover 3.53.0', () => {
  assert.match(source, /const CHANGELOG_MAX_BYTES = 20000;/);
  assert.match(source, /const CHANGELOG_TARGET_BYTES = 19000;/);
  assert.match(source, /const CHANGELOG_FILE = 'CHANGELOG\.md';/);
  assert.match(source, /const ARCHIVE_FILE = 'docs\/changelog-archive\.md';/);
  assert.match(source, /const EXPLORE_DAILY_MAX = 4;/);
  assert.match(source, /const EXPLORE_WINDOW_MS = 24 \* 3600 \* 1000;/);
  assert.match(source, /archive_changelog: 'archive old changelog rounds'/);
  assert.match(source, /function utf8Bytes\(text\) \{/);
  assert.match(source, /function checkChangelog\(\) \{/);
  assert.match(source, /function changelogParts\(text\) \{/);
  assert.match(source, /function archiveChangelogPlan\(\) \{/);
  assert.match(source, /function actArchiveChangelog\(dryRun\) \{/);
  assert.match(source, /function explorationsInWindow\(mem, atMs\) \{/);
  assert.match(source, /function explorationBudget\(mem, atMs\) \{/);
  assert.match(source, /if \(explorationBudget\(mem, nowMs\(\)\)\.left <= 0\) return \{ chosen: top, reason: null \};/);
  assert.match(source, /if \(!best \|\| tries < bestTries \|\| \(tries === bestTries && c\.score > best\.score\)\) \{ best = c; bestTries = tries; \}/);
  assert.match(source, /if \(failed\('changelog'\)\) add\('archive_changelog', 'changelog',/);
  assert.match(source, /if \(kind === 'archive_changelog'\) return actArchiveChangelog\(dryRun\);/);
  assert.match(source, /if \(c\.probe === true\) rec\.probe = true;/);
  assert.match(source, /if \(h\.probe === true\) item\.probe = true;/);
  assert.match(source, /probes: \{ tries: probeTries, wins: probeWins, hit_rate: probeTries > 0 \? round4\(probeWins \/ probeTries\) : 0 \},/);
  assert.match(source, /explored: st\.explored,\n\s*probes: st\.probes,\n\s*last: st\.last/);
  assert.match(source, /const probe = !!blockHit && !blockActive\(blockHit, now\);/);
  assert.match(source, /probe: probe \}\), result\);/);
  assert.match(source, /timed\('changelog', function \(\) \{ return checkChangelog\(\); \}\);/);
  assert.match(source, /previous: previous/);
  assert.match(source, /exploration_budget: function \(atMs\) \{ return explorationBudget\(loadMemory\(\), atMs\); \},/);
  const cliText = fs.readFileSync(cli, 'utf8');
  assert.match(cliText, /\/\/ 3\.53\.0: status shows the probe hit rate \(retries after a cooldown\) and the/);
  assert.match(cliText, /lines\.push\('probes: ' \+ \(st\.probes && st\.probes\.tries \? st\.probes\.wins \+ '\/' \+ st\.probes\.tries \+ ' \(' \+ Math\.round\(\(st\.probes\.hit_rate \|\| 0\) \* 100\) \+ '%\)' : 'none yet'\)\);/);
  const readme = fs.readFileSync(path.join(root, 'README.md'), 'utf8');
  const repoDoc = fs.readFileSync(path.join(root, 'docs', 'REPO-AGENT.md'), 'utf8');
  const features = fs.readFileSync(path.join(root, 'docs', 'features.md'), 'utf8');
  const changes = fs.readFileSync(path.join(root, 'docs', 'changes.md'), 'utf8');
  const changelog = fs.readFileSync(path.join(root, 'CHANGELOG.md'), 'utf8');
  const safety = fs.readFileSync(path.join(root, 'docs', 'SAFETY.md'), 'utf8');
  const agentDoc = fs.readFileSync(path.join(root, 'docs', 'AGENT.md'), 'utf8');
  const research = fs.readFileSync(path.join(root, 'docs', 'research', 'round-3.53.0.md'), 'utf8');
  assert.match(readme, /## Repo agent/);
  assert.match(readme, /archive_changelog/);
  assert.match(readme, /checkChangelog/);
  assert.match(readme, /CHANGELOG_MAX_BYTES/);
  assert.match(readme, /probes/);
  assert.match(readme, /exploration/);
  assert.match(readme, /previous/);
  assert.match(readme, /fix_links/);
  assert.match(readme, /RETRY_HALF_LIFE_MS/);
  assert.match(readme, /obs-cache\.json/);
  assert.match(readme, /links/);
  assert.match(readme, /1380 checks/);
  assert.match(readme, /The latest round is 3\.53\.0\./);
  assert.match(readme, /metadata 3\.53\.0/);
  assert.match(readme, /from 2\.40\.0 to 3\.53\.0/);
  assert.match(readme, /rewards-automator-extension-3\.53\.0\.zip/);
  assert.match(repoDoc, /checkChangelog/);
  assert.match(repoDoc, /archive_changelog/);
  assert.match(repoDoc, /CHANGELOG_MAX_BYTES/);
  assert.match(repoDoc, /EXPLORE_DAILY_MAX/);
  assert.match(repoDoc, /probes/);
  assert.match(repoDoc, /previous/);
  assert.match(repoDoc, /round3530\.test\.js/);
  assert.match(repoDoc, /checkLinks/);
  assert.match(repoDoc, /fix_links/);
  assert.match(repoDoc, /RETRY_HALF_LIFE_MS/);
  assert.match(repoDoc, /EXPLORE_REST_MS/);
  assert.match(repoDoc, /EXPLORE_FAIL_STREAK/);
  assert.match(repoDoc, /timings/);
  assert.match(repoDoc, /obs-cache\.json/);
  assert.match(repoDoc, /explored/);
  assert.match(features, /\*\*Repo agent changelog budget and probes\*\* \(3\.52\.0\)/);
  assert.match(features, /\*\*Repo agent doc links and fading retries\*\* \(3\.51\.0\)/);
  assert.match(features, /\*\*Repo agent package check\*\* \(3\.50\.0\)/);
  assert.match(changes, /## What 3\.53\.0 changes/);
  assert.match(changes, /archive_changelog/);
  assert.match(changes, /checkChangelog/);
  assert.match(changes, /CHANGELOG_MAX_BYTES/);
  assert.match(changes, /1380 checks/);
  assert.match(changes, /fix_links/);
  assert.match(changes, /checkLinks/);
  assert.match(changes, /RETRY_HALF_LIFE_MS/);
  assert.match(changelog, /## 3\.53\.0 - 2026-12-31/);
  assert.match(changelog, /1380 checks \(14 new in `tests\/round3530\.test\.js`\)/);
  assert.match(changelog, /archive_changelog/);
  assert.match(changelog, /fix_links/);
  assert.match(safety, /archive_changelog/);
  assert.match(safety, /probes/);
  assert.match(safety, /fix_links/);
  assert.match(safety, /observation cache/);
  assert.match(safety, /\.agent\/obs-cache\.json/);
  assert.match(agentDoc, /## Repo agent \(3\.53\.0\)/);
  assert.match(agentDoc, /archive_changelog/);
  assert.match(agentDoc, /checkLinks/);
  assert.match(agentDoc, /fix_links/);
  assert.match(research, /# Round 3\.53\.0/);
  assert.match(research, /no new web sources/);
  assert.match(research, /quota/);
  assert.match(research, /bandit/);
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
  assert.equal(fs.existsSync(path.join(root, '_rel', 'rewards-automator-extension-3.51.0.zip')), false, 'the old zip is gone');
  const sums = fs.readFileSync(path.join(root, 'SHA256SUMS.txt'), 'utf8');
  assert.match(sums, /rewards-automator-extension-3\.53\.0\.zip/);
  assert.equal(fs.readFileSync(path.join(root, '_rel', 'SHA256SUMS.txt'), 'utf8'), sums, '_rel sums match');
  assert.equal(fs.readFileSync(path.join(root, '_rel', 'rewards-automator.user.js'), 'utf8'), source, '_rel userscript is current');
  assert.equal(ext('rewards-automator.user.js'), source, 'the extension carries the same userscript');
  const note = 'New in 3.53.0: ' + whats().map((w) => w.text).join(' · ');
  assert.ok(note.length <= 160, 'the note is ' + note.length + ' characters');
  assert.equal(note, NOTE);
  const sha = createHash('sha256').update(fs.readFileSync(path.join(root, 'rewards-automator.user.js'))).digest('hex');
  assert.ok(sums.startsWith(sha + ' *rewards-automator.user.js'), 'SHA256SUMS matches the userscript');
});
