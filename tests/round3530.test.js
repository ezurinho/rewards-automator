'use strict';

// 3.53.0 checks (no browser, no network):
// 1) the version and the what's new list;
// 2) the gitignore check and the fix_gitignore rule;
// 3) fix_gitignore appends missing lines, creates the file and stays idempotent;
// 4) the archive check and the fix_archive_intro rule;
// 5) fix_archive_intro repairs the title and intro and fails honestly;
// 6) the observation delta against the previous summary;
// 7) a failure streak fades after 7 days;
// 8) old 3.52.0 memory loads and the new kinds are known;
// 9) the CLI status text shows the memory entries;
// 10) the real run cycle with the CLI and the committed memory;
// 11) the real repo checks are clean;
// 12) the CLI dry run reports the delta without writing the cache;
// 13) the panel, popup, docs and gates cover 3.53.0;
// 14) the real run cycle fixes the ignore file and the archive intro.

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
const REQUIRED = ['node_modules/', 'dist/', 'desktop/lib/', '.agent/tests.json', '.agent/ci.json', '.agent/obs-cache.json', '.agent/memory.archive-*.json'];
const T0 = Date.parse('2026-12-31T12:00:00.000Z');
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
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'ra-agent-353-'));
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

function changelogOldest() {
  const text = fs.readFileSync(path.join(root, 'CHANGELOG.md'), 'utf8');
  const versions = text.match(/^## ([0-9][0-9.]*) - /gm).map((l) => l.replace(/^## /, '').replace(/ - $/, ''));
  return versions[versions.length - 1];
}

test('3.53.0: the version and the what\'s new list', () => {
  assert.match(source, /\/\/ @version\s+3\.53\.0/);
  assert.match(source, /const VERSION = '3\.53\.0';/);
  assert.match(source, /\/\/ 3\.53\.0: the agent checks \.gitignore/);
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

test('3.53.0: the gitignore check lists missing lines and the rule adds fix_gitignore', () => {
  const full = REQUIRED.join('\n') + '\n';
  const m = memEnv({ files: { 'src/10-constants.js': "const VERSION = '3.53.0';", '.gitignore': full }, now: T0 });
  const obs = createRepoAgent(m.env).observe({ noNetwork: true, saveCache: false });
  assert.deepEqual(obs.checks.map((c) => c.name), CHECK_NAMES);
  assert.equal(obs.checks.findIndex((c) => c.name === 'gitignore'), 16);
  assert.equal(obs.checks.findIndex((c) => c.name === 'archive'), 17);
  const ck = obs.checks.find((c) => c.name === 'gitignore');
  assert.equal(ck.ok, true);
  assert.deepEqual(JSON.parse(ck.detail), { missing: [] });
  const partial = '.gitignore' in m.files ? 'node_modules/\ndist/\n' : '';
  const m2 = memEnv({ files: { 'src/10-constants.js': "const VERSION = '3.53.0';", '.gitignore': partial }, now: T0 });
  const agent2 = createRepoAgent(m2.env);
  const obs2 = agent2.observe({ noNetwork: true, saveCache: false });
  const ck2 = obs2.checks.find((c) => c.name === 'gitignore');
  assert.equal(ck2.ok, false);
  const d2 = JSON.parse(ck2.detail);
  assert.deepEqual(d2.missing, REQUIRED.slice(2));
  const cand = agent2.decide(obs2).find((c) => c.kind === 'fix_gitignore');
  assert.ok(cand, 'the rule adds fix_gitignore');
  assert.equal(cand.id, 'fix_gitignore:gitignore');
  assert.equal(cand.context, 'gitignore');
  assert.equal(cand.title, 'add missing ignore lines');
  assert.equal(cand.base, 0.7);
  assert.equal(cand.expected, '.gitignore ignores build output and agent caches');
  assert.match(cand.reason, /^\.gitignore is missing required lines: /);
  const m3 = memEnv({ files: { 'src/10-constants.js': "const VERSION = '3.53.0';" }, now: T0 });
  const obs3 = createRepoAgent(m3.env).observe({ noNetwork: true, saveCache: false });
  const ck3 = obs3.checks.find((c) => c.name === 'gitignore');
  assert.equal(ck3.ok, false);
  assert.deepEqual(JSON.parse(ck3.detail).issues, ['missing']);
  assert.deepEqual(JSON.parse(ck3.detail).missing, REQUIRED);
});

test('3.53.0: fix_gitignore appends missing lines, creates the file and stays idempotent', () => {
  const m = memEnv({ files: { '.gitignore': 'node_modules/\n' }, now: T0 });
  const agent = createRepoAgent(m.env);
  const dry = agent.act({ kind: 'fix_gitignore', context: 'gitignore' }, { dryRun: true });
  assert.equal(dry.ok, true);
  assert.equal(dry.changed, true);
  assert.equal(dry.detail, 'would add 6 lines: ' + REQUIRED.slice(1).join(', '));
  assert.equal(m.files['.gitignore'], 'node_modules/\n', 'dry-run leaves .gitignore alone');
  const real = agent.act({ kind: 'fix_gitignore', context: 'gitignore' }, {});
  assert.equal(real.ok, true);
  assert.equal(real.changed, true);
  assert.equal(real.detail, 'added 6 lines: ' + REQUIRED.slice(1).join(', '));
  assert.equal(m.files['.gitignore'], REQUIRED.join('\n') + '\n');
  const again = agent.act({ kind: 'fix_gitignore', context: 'gitignore' }, {});
  assert.deepEqual({ ok: again.ok, changed: again.changed, detail: again.detail }, { ok: true, changed: false, detail: '.gitignore has every required line' });
  const m2 = memEnv({ files: {}, now: T0 });
  const agent2 = createRepoAgent(m2.env);
  const dry2 = agent2.act({ kind: 'fix_gitignore', context: 'gitignore' }, { dryRun: true });
  assert.equal(dry2.ok, true);
  assert.equal(dry2.changed, true);
  assert.equal(dry2.detail, 'would create .gitignore with 7 lines: ' + REQUIRED.join(', '));
  assert.equal('.gitignore' in m2.files, false, 'dry-run does not create .gitignore');
  const real2 = agent2.act({ kind: 'fix_gitignore', context: 'gitignore' }, {});
  assert.equal(real2.ok, true);
  assert.equal(real2.changed, true);
  assert.equal(real2.detail, 'created .gitignore with 7 lines: ' + REQUIRED.join(', '));
  assert.equal(m2.files['.gitignore'], REQUIRED.join('\n') + '\n');
  const again2 = agent2.act({ kind: 'fix_gitignore', context: 'gitignore' }, {});
  assert.equal(again2.changed, false);
  const m3 = memEnv({ files: { '.gitignore': '# keep me\nnode_modules/\nnode_modules/\n' }, now: T0 });
  const agent3 = createRepoAgent(m3.env);
  const real3 = agent3.act({ kind: 'fix_gitignore', context: 'gitignore' }, {});
  assert.equal(real3.ok, true);
  assert.equal(real3.changed, true);
  assert.match(real3.detail, /^added 6 lines: /);
  assert.ok(m3.files['.gitignore'].startsWith('# keep me\nnode_modules/\nnode_modules/\n'), 'existing lines stay');
  REQUIRED.forEach((l) => assert.ok(m3.files['.gitignore'].split('\n').includes(l), l + ' is present'));
  const m4 = memEnv({ files: { '.gitignore': '# keep me\nnode_modules/' }, now: T0 });
  const r4 = createRepoAgent(m4.env).act({ kind: 'fix_gitignore', context: 'gitignore' }, {});
  assert.equal(r4.ok, true);
  assert.equal(r4.changed, true);
  assert.equal(m4.files['.gitignore'], '# keep me\nnode_modules/\n' + REQUIRED.slice(1).join('\n') + '\n');
});

test('3.53.0: the archive check validates the title, intro, order and overlap and the rule adds fix_archive_intro', () => {
  const changelog = '# Changelog\n## 3.53.0 - 2026-12-31\n\n- **New.** x\n\n## 3.52.0 - 2026-12-30\n\n- **Old.** y\n';
  const goodArchive = '# Changelog archive\n\nRounds before 3.52.0, newest first. The current rounds are in [CHANGELOG.md](../CHANGELOG.md).\n\n## 3.51.0 - 2026-12-30\n\n- **A.** a\n\n## 3.50.0 - 2026-12-29\n\n- **B.** b\n';
  const m = memEnv({ files: { 'src/10-constants.js': "const VERSION = '3.53.0';", 'CHANGELOG.md': changelog, 'docs/changelog-archive.md': goodArchive }, now: T0 });
  const agent = createRepoAgent(m.env);
  const obs = agent.observe({ noNetwork: true, saveCache: false });
  assert.deepEqual(obs.checks.map((c) => c.name), CHECK_NAMES);
  const ck = obs.checks.find((c) => c.name === 'archive');
  assert.equal(ck.ok, true, ck.detail);
  const d = JSON.parse(ck.detail);
  assert.deepEqual(d.issues, []);
  assert.equal(d.oldest_changelog, '3.52.0');
  assert.equal(d.intro, 'Rounds before 3.52.0, newest first. The current rounds are in [CHANGELOG.md](../CHANGELOG.md).');
  const m2 = memEnv({ files: { 'src/10-constants.js': "const VERSION = '3.53.0';", 'CHANGELOG.md': changelog }, now: T0 });
  const agent2 = createRepoAgent(m2.env);
  const obs2 = agent2.observe({ noNetwork: true, saveCache: false });
  const ck2 = obs2.checks.find((c) => c.name === 'archive');
  assert.equal(ck2.ok, false);
  const d2 = JSON.parse(ck2.detail);
  assert.deepEqual(d2.issues, ['missing']);
  assert.equal(d2.oldest_changelog, '3.52.0');
  assert.equal(d2.intro, '');
  const cand = agent2.decide(obs2).find((c) => c.kind === 'fix_archive_intro');
  assert.ok(cand, 'the rule adds fix_archive_intro');
  assert.equal(cand.id, 'fix_archive_intro:archive');
  assert.equal(cand.context, 'archive');
  assert.equal(cand.title, 'fix the changelog archive intro');
  assert.equal(cand.base, 0.68);
  assert.equal(cand.expected, 'docs/changelog-archive.md matches CHANGELOG.md');
  assert.match(cand.reason, /^docs\/changelog-archive\.md does not match CHANGELOG\.md: /);
  const stale = goodArchive.replace('Rounds before 3.52.0', 'Rounds before 3.51.0');
  const m3 = memEnv({ files: { 'CHANGELOG.md': changelog, 'docs/changelog-archive.md': stale }, now: T0 });
  const ck3 = createRepoAgent(m3.env).observe({ noNetwork: true, saveCache: false }).checks.find((c) => c.name === 'archive');
  assert.equal(ck3.ok, false);
  assert.deepEqual(JSON.parse(ck3.detail).issues, ['intro']);
  assert.equal(JSON.parse(ck3.detail).intro, 'Rounds before 3.51.0, newest first. The current rounds are in [CHANGELOG.md](../CHANGELOG.md).');
  const noTitle = goodArchive.replace('# Changelog archive\n\n', '');
  const m4 = memEnv({ files: { 'CHANGELOG.md': changelog, 'docs/changelog-archive.md': noTitle }, now: T0 });
  const ck4 = createRepoAgent(m4.env).observe({ noNetwork: true, saveCache: false }).checks.find((c) => c.name === 'archive');
  assert.equal(ck4.ok, false);
  assert.deepEqual(JSON.parse(ck4.detail).issues, ['header']);
  const swapped = goodArchive.replace('## 3.51.0 - 2026-12-30\n\n- **A.** a\n\n## 3.50.0 - 2026-12-29\n\n- **B.** b\n', '## 3.50.0 - 2026-12-29\n\n- **B.** b\n\n## 3.51.0 - 2026-12-30\n\n- **A.** a\n');
  const m5 = memEnv({ files: { 'CHANGELOG.md': changelog, 'docs/changelog-archive.md': swapped }, now: T0 });
  const ck5 = createRepoAgent(m5.env).observe({ noNetwork: true, saveCache: false }).checks.find((c) => c.name === 'archive');
  assert.equal(ck5.ok, false);
  assert.ok(JSON.parse(ck5.detail).issues.includes('order:3.51.0'));
  const overlap = goodArchive.replace('## 3.51.0 - 2026-12-30\n\n- **A.** a\n', '## 3.52.0 - 2026-12-30\n\n- **A.** a\n');
  const m6 = memEnv({ files: { 'CHANGELOG.md': changelog, 'docs/changelog-archive.md': overlap }, now: T0 });
  const ck6 = createRepoAgent(m6.env).observe({ noNetwork: true, saveCache: false }).checks.find((c) => c.name === 'archive');
  assert.equal(ck6.ok, false);
  assert.ok(JSON.parse(ck6.detail).issues.includes('overlap:3.52.0'));
  const emptyArchive = '# Changelog archive\n\nRounds before 3.52.0, newest first.\n';
  const m7 = memEnv({ files: { 'CHANGELOG.md': changelog, 'docs/changelog-archive.md': emptyArchive }, now: T0 });
  const ck7 = createRepoAgent(m7.env).observe({ noNetwork: true, saveCache: false }).checks.find((c) => c.name === 'archive');
  assert.equal(ck7.ok, false);
  assert.ok(JSON.parse(ck7.detail).issues.includes('empty'));
});

test('3.53.0: fix_archive_intro repairs the title and intro and fails honestly', () => {
  const changelog = '# Changelog\n## 3.53.0 - 2026-12-31\n\n- **New.** x\n\n## 3.52.0 - 2026-12-30\n\n- **Old.** y\n';
  const stale = '# Changelog archive\n\nRounds before 3.51.0, newest first. The current rounds are in [CHANGELOG.md](../CHANGELOG.md).\n\n## 3.50.0 - 2026-12-29\n\n- **B.** b\n';
  const m = memEnv({ files: { 'CHANGELOG.md': changelog, 'docs/changelog-archive.md': stale }, now: T0 });
  const agent = createRepoAgent(m.env);
  const dry = agent.act({ kind: 'fix_archive_intro', context: 'archive' }, { dryRun: true });
  assert.equal(dry.ok, true);
  assert.equal(dry.changed, true);
  assert.equal(dry.detail, 'would update the archive intro to Rounds before 3.52.0, newest first.');
  assert.equal(m.files['docs/changelog-archive.md'], stale, 'dry-run leaves the archive alone');
  const real = agent.act({ kind: 'fix_archive_intro', context: 'archive' }, {});
  assert.equal(real.ok, true);
  assert.equal(real.changed, true);
  assert.equal(real.detail, 'updated the archive intro to Rounds before 3.52.0, newest first.');
  assert.match(m.files['docs/changelog-archive.md'], /^# Changelog archive\n\nRounds before 3\.52\.0, newest first\. The current rounds are in \[CHANGELOG\.md\]\(\.\.\/CHANGELOG\.md\)\.\n\n## 3\.50\.0 - 2026-12-29/);
  const obs = agent.observe({ noNetwork: true, saveCache: false });
  assert.equal(obs.checks.find((c) => c.name === 'archive').ok, true);
  const again = agent.act({ kind: 'fix_archive_intro', context: 'archive' }, {});
  assert.deepEqual({ ok: again.ok, changed: again.changed, detail: again.detail }, { ok: true, changed: false, detail: 'the archive intro is current' });
  const noTitle = 'Rounds before 3.52.0, newest first.\n\n## 3.50.0 - 2026-12-29\n\n- **B.** b\n';
  const m2 = memEnv({ files: { 'CHANGELOG.md': changelog, 'docs/changelog-archive.md': noTitle }, now: T0 });
  const r2 = createRepoAgent(m2.env).act({ kind: 'fix_archive_intro', context: 'archive' }, {});
  assert.equal(r2.ok, true);
  assert.equal(r2.changed, true);
  assert.match(m2.files['docs/changelog-archive.md'], /^# Changelog archive\n\nRounds before 3\.52\.0, newest first\.\n\n## 3\.50\.0 - 2026-12-29/);
  const noIntro = '# Changelog archive\n\n## 3.50.0 - 2026-12-29\n\n- **B.** b\n';
  const m3 = memEnv({ files: { 'CHANGELOG.md': changelog, 'docs/changelog-archive.md': noIntro }, now: T0 });
  const r3 = createRepoAgent(m3.env).act({ kind: 'fix_archive_intro', context: 'archive' }, {});
  assert.equal(r3.ok, true);
  assert.equal(r3.changed, true);
  assert.match(m3.files['docs/changelog-archive.md'], /^# Changelog archive\n\nRounds before 3\.52\.0, newest first\.\n\n## 3\.50\.0 - 2026-12-29/);
  assert.equal(createRepoAgent(m3.env).observe({ noNetwork: true, saveCache: false }).checks.find((c) => c.name === 'archive').ok, true);
  const m4 = memEnv({ files: { 'CHANGELOG.md': changelog }, now: T0 });
  const r4 = createRepoAgent(m4.env).act({ kind: 'fix_archive_intro', context: 'archive' }, {});
  assert.deepEqual({ ok: r4.ok, changed: r4.changed, detail: r4.detail }, { ok: false, changed: false, detail: 'docs/changelog-archive.md is missing' });
  const m5 = memEnv({ files: { 'docs/changelog-archive.md': stale }, now: T0 });
  const r5 = createRepoAgent(m5.env).act({ kind: 'fix_archive_intro', context: 'archive' }, {});
  assert.deepEqual({ ok: r5.ok, changed: r5.changed, detail: r5.detail }, { ok: false, changed: false, detail: 'CHANGELOG.md is missing' });
  const m6 = memEnv({ files: { 'CHANGELOG.md': '# Changelog\n', 'docs/changelog-archive.md': stale }, now: T0 });
  const r6 = createRepoAgent(m6.env).act({ kind: 'fix_archive_intro', context: 'archive' }, {});
  assert.deepEqual({ ok: r6.ok, changed: r6.changed, detail: r6.detail }, { ok: false, changed: false, detail: 'CHANGELOG.md has no rounds' });
  const swapped = '# Changelog archive\n\nRounds before 3.52.0, newest first.\n\n## 3.50.0 - 2026-12-29\n\n- **B.** b\n\n## 3.51.0 - 2026-12-30\n\n- **A.** a\n';
  const m7 = memEnv({ files: { 'CHANGELOG.md': changelog, 'docs/changelog-archive.md': swapped }, now: T0 });
  const r7 = createRepoAgent(m7.env).act({ kind: 'fix_archive_intro', context: 'archive' }, {});
  assert.deepEqual({ ok: r7.ok, changed: r7.changed, detail: r7.detail }, { ok: false, changed: false, detail: 'the archive order or duplicate rounds need a manual fix' });
  const overlap = '# Changelog archive\n\nRounds before 3.52.0, newest first.\n\n## 3.52.0 - 2026-12-30\n\n- **A.** a\n';
  const m8 = memEnv({ files: { 'CHANGELOG.md': changelog, 'docs/changelog-archive.md': overlap }, now: T0 });
  const r8 = createRepoAgent(m8.env).act({ kind: 'fix_archive_intro', context: 'archive' }, {});
  assert.deepEqual({ ok: r8.ok, changed: r8.changed, detail: r8.detail }, { ok: false, changed: false, detail: 'the archive order or duplicate rounds need a manual fix' });
  const good = '# Changelog archive\n\nRounds before 3.52.0, newest first.\n\n## 3.50.0 - 2026-12-29\n\n- **B.** b\n';
  const m9 = memEnv({ files: { 'CHANGELOG.md': changelog, 'docs/changelog-archive.md': good }, now: T0 });
  const r9 = createRepoAgent(m9.env).act({ kind: 'fix_archive_intro', context: 'archive' }, {});
  assert.deepEqual({ ok: r9.ok, changed: r9.changed, detail: r9.detail }, { ok: true, changed: false, detail: 'the archive intro is current' });
});

test('3.53.0: the observation delta compares with the previous summary', () => {
  const tmp = cleanCopy();
  try {
    const fe = fileEnv(tmp, { now: T0 });
    let tick = T0;
    fe.env.now = () => (tick += 10);
    const agent = createRepoAgent(fe.env);
    const obs1 = agent.observe({ noNetwork: true });
    assert.equal(obs1.previous, null);
    assert.equal(obs1.delta, null);
    assert.deepEqual(obs1.summary, { total: 18, ok: 18, failed: [] });
    const obs2 = agent.observe({ noNetwork: true });
    assert.deepEqual(obs2.previous, { at: obs1.timestamp, version: '3.53.0', total: 18, ok: 18, failed: [], elapsed_ms: obs1.elapsed_ms });
    assert.deepEqual(obs2.delta, {
      ok: 0,
      total: 0,
      failed_added: [],
      failed_fixed: [],
      elapsed_ms: obs2.elapsed_ms - obs1.elapsed_ms
    });
    const big = '# Changelog\n## 3.53.0 - 2026-12-31\n\n- **Big.** ' + 'x'.repeat(20500) + '\n\n## 3.51.0 - 2026-12-30\n\n- **Old.** small\n';
    fs.writeFileSync(path.join(tmp, 'CHANGELOG.md'), big);
    const obs3 = agent.observe({ noNetwork: true });
    assert.deepEqual(obs3.summary.failed, ['changelog']);
    assert.equal(obs3.previous.ok, 18);
    assert.equal(obs3.previous.failed.length, 0);
    assert.deepEqual(obs3.delta, {
      ok: -1,
      total: 0,
      failed_added: ['changelog'],
      failed_fixed: [],
      elapsed_ms: obs3.elapsed_ms - obs2.elapsed_ms
    });
    fs.writeFileSync(path.join(tmp, 'CHANGELOG.md'), '# Changelog\n## 3.53.0 - 2026-12-31\n\n- **Small.** ok\n\n## 3.51.0 - 2026-12-30\n\n- **Old.** small\n');
    const obs4 = agent.observe({ noNetwork: true });
    assert.deepEqual(obs4.summary, { total: 18, ok: 18, failed: [] });
    assert.deepEqual(obs4.previous.failed, ['changelog']);
    assert.deepEqual(obs4.delta, {
      ok: 1,
      total: 0,
      failed_added: [],
      failed_fixed: ['changelog'],
      elapsed_ms: obs4.elapsed_ms - obs3.elapsed_ms
    });
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('3.53.0: a failure streak fades after 7 days', () => {
  const m = memEnv({ now: T0 });
  const agent = createRepoAgent(m.env);
  const cand = { kind: 'fix_readme_truth', context: 'readme', score: 0.5 };
  agent.learn(cand, { ok: false, changed: false, detail: 'disk full' });
  let st = agent.status();
  assert.equal(st.blocked.length, 0);
  assert.equal(st.last.ok, false);
  let mem = JSON.parse(m.raw());
  assert.equal(mem.stats.fix_readme_truth.streak, 1);
  assert.equal(mem.stats.fix_readme_truth.contexts.readme.streak, 1);
  m.setNow(T0 + 8 * D);
  agent.learn(cand, { ok: false, changed: false, detail: 'disk full' });
  st = agent.status();
  mem = JSON.parse(m.raw());
  assert.equal(st.blocked.length, 0, 'two failures 8 days apart do not block');
  assert.equal(mem.stats.fix_readme_truth.streak, 1, 'the old failure streak faded');
  assert.equal(mem.stats.fix_readme_truth.contexts.readme.streak, 1);
  m.setNow(T0 + 8 * D + 60000);
  agent.learn(cand, { ok: false, changed: false, detail: 'disk full' });
  st = agent.status();
  mem = JSON.parse(m.raw());
  assert.equal(st.blocked.length, 1, 'two failures close together block');
  assert.equal(st.blocked[0].kind, 'fix_readme_truth');
  assert.equal(st.blocked[0].context, 'readme');
  assert.equal(st.blocked[0].failures, 2);
  assert.equal(st.blocked[0].until, new Date(T0 + 8 * D + 60000 + 6 * H).toISOString());
  assert.equal(mem.stats.fix_readme_truth.streak, 2);
  const m2 = memEnv({ now: T0 });
  const agent2 = createRepoAgent(m2.env);
  agent2.learn(cand, { ok: false, changed: false, detail: 'disk full' });
  m2.setNow(T0 + 6 * D);
  agent2.learn(cand, { ok: false, changed: false, detail: 'disk full' });
  assert.equal(agent2.status().blocked.length, 1, 'two failures 6 days apart still block');
  assert.equal(agent2.status().blocked[0].failures, 2);
  const oldTs = new Date(T0 - 8 * D).toISOString();
  const oldMemory = {
    version: 1,
    stats: {
      fix_readme_truth: {
        wins: 0, losses: 1, tries: 1, streak: 1, win_streak: 0, last: oldTs,
        contexts: { readme: { wins: 0, losses: 1, tries: 1, streak: 1, win_streak: 0, last: oldTs } }
      }
    },
    blocked: [],
    history: [{ ts: oldTs, kind: 'fix_readme_truth', context: 'readme', score: 0.5, ok: false, detail: 'old failure' }]
  };
  const m3 = memEnv({ memory: JSON.stringify(oldMemory), now: T0 });
  const agent3 = createRepoAgent(m3.env);
  assert.equal(agent3.failure_streak('fix_readme_truth', 'readme'), 1);
  agent3.learn(cand, { ok: false, changed: false, detail: 'new failure' });
  const mem3 = JSON.parse(m3.raw());
  assert.equal(mem3.stats.fix_readme_truth.contexts.readme.streak, 1, 'the old failure is not counted in the trailing streak');
  assert.equal(agent3.status().blocked.length, 0);
  assert.equal(mem3.history.length, 2);
});

test('3.53.0: old 3.52.0 memory loads and the new kinds are known', () => {
  const old = {
    version: 1,
    stats: {
      memory_health: {
        wins: 1, losses: 0, tries: 1, streak: 0, win_streak: 1, last: '2026-12-30T18:33:27.550Z',
        contexts: { memory: { wins: 1, losses: 0, tries: 1, streak: 0, win_streak: 1, last: '2026-12-30T18:33:27.550Z' } }
      }
    },
    blocked: [],
    history: [
      { ts: '2026-12-30T18:24:18.752Z', kind: 'refresh_tests', context: 'tests', score: 0.4183, ok: true, detail: 'ran 1366 tests: 1366 passed, 0 failed' },
      { ts: '2026-12-30T18:33:27.550Z', kind: 'memory_health', context: 'memory', score: 0.1708, ok: true, detail: 'memory is clean', probe: true }
    ]
  };
  const m = memEnv({ memory: JSON.stringify(old), now: T0 });
  const agent = createRepoAgent(m.env);
  const st = agent.status();
  assert.equal(st.last.kind, 'memory_health');
  assert.deepEqual(st.probes, { tries: 1, wins: 1, hit_rate: 1 });
  assert.deepEqual(st.explored, { tries: 0, wins: 0, hit_rate: 0 });
  assert.equal(agent.kinds.fix_gitignore, 'add missing ignore lines');
  assert.equal(agent.kinds.fix_archive_intro, 'fix the changelog archive intro');
  assert.equal(agent.kinds.archive_changelog, 'archive old changelog rounds');
  assert.equal(typeof agent.exploration_budget, 'function');
  assert.equal(typeof agent.retry_dampen, 'function');
  agent.learn({ kind: 'fix_gitignore', context: 'gitignore', score: 0.4 }, { ok: false, changed: false, detail: 'disk full' });
  let saved = JSON.parse(m.raw());
  assert.deepEqual(saved.history.slice(0, 2), old.history, 'the old entries keep their shape');
  const last = saved.history[saved.history.length - 1];
  assert.equal(last.kind, 'fix_gitignore');
  assert.equal(last.context, 'gitignore');
  assert.equal(last.ok, false);
  assert.equal(saved.stats.fix_gitignore.contexts.gitignore.streak, 1);
  assert.equal(saved.stats.memory_health.wins, 1);
  const m2 = memEnv({ files: { 'src/10-constants.js': "const VERSION = '3.53.0';" }, memory: JSON.stringify(old), now: T0 });
  const obs = createRepoAgent(m2.env).observe({ noNetwork: true, saveCache: false });
  assert.equal(obs.checks.find((c) => c.name === 'memory').ok, true, obs.checks.find((c) => c.name === 'memory').detail);
  assert.equal(obs.memory.last.kind, 'memory_health');
  assert.deepEqual(obs.memory.probes, { tries: 1, wins: 1, hit_rate: 1 });
});

test('3.53.0: the CLI status text shows the memory entries', () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'ra-agent-353-status-'));
  try {
    const empty = runCli(['status', '--root', tmp]);
    assert.match(empty, /explored: none yet/);
    assert.match(empty, /probes: none yet/);
    assert.match(empty, /blocked: none/);
    assert.match(empty, /last: none yet/);
    const sj0 = JSON.parse(runCli(['status', '--json', '--root', tmp]));
    assert.deepEqual(sj0.probes, { tries: 0, wins: 0, hit_rate: 0 });
    assert.equal(sj0.last, null);
    const mem = {
      version: 1,
      stats: {
        fix_gitignore: {
          wins: 1, losses: 1, tries: 2, streak: 0, win_streak: 1, last: '2026-12-30T18:00:00.000Z',
          contexts: { gitignore: { wins: 1, losses: 1, tries: 2, streak: 0, win_streak: 1, last: '2026-12-30T18:00:00.000Z' } }
        }
      },
      blocked: [],
      history: [
        { ts: '2026-12-30T17:00:00.000Z', kind: 'fix_gitignore', context: 'gitignore', score: 0.4, ok: false, detail: 'disk full' },
        { ts: '2026-12-30T18:00:00.000Z', kind: 'fix_gitignore', context: 'gitignore', score: 0.4, ok: true, detail: 'added 1 line: dist/' }
      ]
    };
    fs.mkdirSync(path.join(tmp, '.agent'), { recursive: true });
    fs.writeFileSync(path.join(tmp, '.agent', 'memory.json'), JSON.stringify(mem, null, 2) + '\n');
    const sj = JSON.parse(runCli(['status', '--json', '--root', tmp]));
    assert.equal(sj.hit_rate, 0.5);
    assert.equal(sj.last.kind, 'fix_gitignore');
    assert.equal(sj.last.ok, true);
    assert.equal(sj.last.detail, 'added 1 line: dist/');
    assert.deepEqual(sj.blocked, []);
    const text = runCli(['status', '--root', tmp]);
    assert.match(text, /kinds: fix_gitignore 1\/2/);
    assert.match(text, /blocked: none/);
    assert.match(text, /last: 2026-12-30T18:00:00\.000Z fix_gitignore ok — added 1 line: dist\//);
    const realText = runCli(['status']);
    assert.match(realText, /explored: (\d+\/\d+ \(\d+%\)|none yet)/);
    assert.match(realText, /probes: (\d+\/\d+ \(\d+%\)|none yet)/);
    assert.match(realText, /blocked: /);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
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
    assert.equal(report.observation.delta, null);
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

test('3.53.0: the real repo checks are clean', () => {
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
  const gi = obs.checks.find((c) => c.name === 'gitignore');
  assert.equal(gi.ok, true, gi.detail);
  assert.deepEqual(JSON.parse(gi.detail).missing, []);
  const ar = obs.checks.find((c) => c.name === 'archive');
  assert.equal(ar.ok, true, ar.detail);
  const ad = JSON.parse(ar.detail);
  assert.deepEqual(ad.issues, []);
  const oldest = changelogOldest();
  assert.equal(ad.oldest_changelog, oldest);
  assert.match(ad.intro, new RegExp('^Rounds before ' + oldest.replace(/\./g, '\\.') + ', newest first\\.'));
  assert.match(fs.readFileSync(path.join(root, 'docs', 'changelog-archive.md'), 'utf8'), new RegExp('^# Changelog archive\\n\\nRounds before ' + oldest.replace(/\./g, '\\.') + ', newest first\\.'));
  const links = obs.checks.find((c) => c.name === 'links');
  assert.equal(links.ok, true, links.detail);
  const d = JSON.parse(links.detail);
  assert.ok(d.files >= 129, 'docs has ' + d.files + ' markdown files');
  assert.ok(d.links >= 14, 'docs has ' + d.links + ' local links');
  assert.deepEqual(d.broken, []);
  const en = obs.checks.find((c) => c.name === 'english');
  assert.equal(en.ok, true, en.detail);
  assert.deepEqual(obs.summary, { total: 18, ok: 18, failed: [] });
  const cands = agent.decide(obs);
  assert.equal(cands[0].kind, 'memory_health', 'only the idle action is open on a clean repo');
  assert.equal(cands.some((c) => c.kind === 'archive_changelog'), false);
  assert.equal(cands.some((c) => c.kind === 'fix_links'), false);
  assert.equal(cands.some((c) => c.kind === 'fix_gitignore'), false);
  assert.equal(cands.some((c) => c.kind === 'fix_archive_intro'), false);
});

test('3.53.0: the CLI dry run reports the delta without writing the cache', () => {
  const tmp = cleanCopy();
  try {
    const cachePath = path.join(tmp, '.agent', 'obs-cache.json');
    const dry1 = JSON.parse(runCli(['run', '--dry-run', '--no-tests', '--no-network', '--json', '--root', tmp]));
    assert.equal(dry1.observation.previous, null);
    assert.equal(dry1.observation.delta, null);
    assert.equal(fs.existsSync(cachePath), false, 'a dry run writes no observation cache');
    const real = JSON.parse(runCli(['run', '--no-tests', '--no-network', '--json', '--root', tmp]));
    assert.equal(real.chosen.kind, 'memory_health');
    assert.equal(real.observation.previous, null);
    assert.equal(real.observation.delta, null);
    assert.ok(fs.existsSync(cachePath), '.agent/obs-cache.json is written');
    const cachedBefore = fs.readFileSync(cachePath, 'utf8');
    const cached = JSON.parse(cachedBefore);
    assert.equal(cached.previous.total, 18);
    assert.equal(cached.previous.ok, 18);
    const dry2 = JSON.parse(runCli(['run', '--dry-run', '--no-tests', '--no-network', '--json', '--root', tmp]));
    assert.deepEqual(dry2.observation.previous, cached.previous);
    assert.deepEqual(dry2.observation.delta, {
      ok: 0,
      total: 0,
      failed_added: [],
      failed_fixed: [],
      elapsed_ms: dry2.observation.elapsed_ms - cached.previous.elapsed_ms
    });
    assert.equal(fs.readFileSync(cachePath, 'utf8'), cachedBefore, 'a dry run leaves the observation cache alone');
    fs.writeFileSync(path.join(tmp, 'CHANGELOG.md'), '# Changelog\n## 3.53.0 - 2026-12-31\n\n- **Big.** ' + 'x'.repeat(20500) + '\n\n## 3.51.0 - 2026-12-30\n\n- **Old.** small\n');
    const dry3 = JSON.parse(runCli(['run', '--dry-run', '--no-tests', '--no-network', '--json', '--root', tmp]));
    assert.equal(dry3.observation.summary.failed[0], 'changelog');
    assert.equal(dry3.observation.delta.ok, -1);
    assert.equal(dry3.observation.delta.total, 0);
    assert.deepEqual(dry3.observation.delta.failed_added, ['changelog']);
    assert.deepEqual(dry3.observation.delta.failed_fixed, []);
    assert.equal(fs.readFileSync(cachePath, 'utf8'), cachedBefore, 'a dry run with a broken repo still writes nothing');
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('3.53.0: the panel, popup, docs and gates cover 3.53.0', () => {
  assert.match(source, /const STREAK_FADE_MS = 7 \* 24 \* 3600 \* 1000;/);
  assert.match(source, /const GITIGNORE_FILE = '\.gitignore';/);
  assert.match(source, /const GITIGNORE_REQUIRED = \['node_modules\/', 'dist\/', 'desktop\/lib\/', '\.agent\/tests\.json', '\.agent\/ci\.json', '\.agent\/obs-cache\.json', '\.agent\/memory\.archive-\*\.json'\];/);
  assert.match(source, /fix_gitignore: 'add missing ignore lines'/);
  assert.match(source, /fix_archive_intro: 'fix the changelog archive intro'/);
  assert.match(source, /function gitignoreMissing\(text\) \{/);
  assert.match(source, /function checkGitignore\(\) \{/);
  assert.match(source, /function actFixGitignore\(dryRun\) \{/);
  assert.match(source, /function archiveState\(archiveText, changelogText\) \{/);
  assert.match(source, /function checkChangelogArchive\(\) \{/);
  assert.match(source, /function actFixArchiveIntro\(dryRun\) \{/);
  assert.match(source, /if \(failed\('gitignore'\)\) add\('fix_gitignore', 'gitignore',/);
  assert.match(source, /if \(failed\('archive'\)\) add\('fix_archive_intro', 'archive',/);
  assert.match(source, /if \(kind === 'fix_gitignore'\) return actFixGitignore\(dryRun\);/);
  assert.match(source, /if \(kind === 'fix_archive_intro'\) return actFixArchiveIntro\(dryRun\);/);
  assert.match(source, /timed\('gitignore', function \(\) \{ return checkGitignore\(\); \}\);/);
  assert.match(source, /timed\('archive', function \(\) \{ return checkChangelogArchive\(\); \}\);/);
  assert.match(source, /if \(Number\.isFinite\(t\) && \(at - t\) > STREAK_FADE_MS\) break;/);
  assert.match(source, /if \(\(Number\(st\.streak\) \|\| 0\) > 0 && Number\.isFinite\(stLast\) && \(ms - stLast\) > STREAK_FADE_MS\) st\.streak = 0;/);
  assert.match(source, /failed_added: summary\.failed\.filter\(function \(n\) \{ return prevFailed\.indexOf\(n\) < 0; \}\),/);
  assert.match(source, /failed_fixed: prevFailed\.filter\(function \(n\) \{ return summary\.failed\.indexOf\(n\) < 0; \}\),/);
  assert.match(source, /delta: delta/);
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
  assert.match(readme, /checkGitignore/);
  assert.match(readme, /fix_gitignore/);
  assert.match(readme, /gitignore/);
  assert.match(readme, /checkChangelogArchive/);
  assert.match(readme, /fix_archive_intro/);
  assert.match(readme, /STREAK_FADE_MS/);
  assert.match(readme, /delta/);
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
  assert.match(repoDoc, /checkGitignore/);
  assert.match(repoDoc, /fix_gitignore/);
  assert.match(repoDoc, /checkChangelogArchive/);
  assert.match(repoDoc, /fix_archive_intro/);
  assert.match(repoDoc, /STREAK_FADE_MS/);
  assert.match(repoDoc, /delta/);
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
  assert.match(features, /\*\*Repo agent gitignore, archive check and streak fade\*\* \(3\.53\.0\)/);
  assert.match(features, /\*\*Repo agent changelog budget and probes\*\* \(3\.52\.0\)/);
  assert.match(features, /\*\*Repo agent doc links and fading retries\*\* \(3\.51\.0\)/);
  assert.match(features, /\*\*Repo agent package check\*\* \(3\.50\.0\)/);
  assert.match(changes, /## What 3\.53\.0 changes/);
  assert.match(changes, /checkGitignore/);
  assert.match(changes, /fix_gitignore/);
  assert.match(changes, /checkChangelogArchive/);
  assert.match(changes, /fix_archive_intro/);
  assert.match(changes, /STREAK_FADE_MS/);
  assert.match(changes, /delta/);
  assert.match(changes, /1380 checks/);
  assert.match(changelog, /## 3\.53\.0 - 2026-12-31/);
  assert.match(changelog, /1380 checks \(14 new in `tests\/round3530\.test\.js`\)/);
  assert.match(changelog, /fix_gitignore/);
  assert.match(changelog, /fix_archive_intro/);
  assert.match(changelog, /STREAK_FADE_MS/);
  assert.match(safety, /fix_gitignore/);
  assert.match(safety, /fix_archive_intro/);
  assert.match(safety, /STREAK_FADE_MS/);
  assert.match(safety, /delta/);
  assert.match(safety, /archive_changelog/);
  assert.match(safety, /probes/);
  assert.match(safety, /fix_links/);
  assert.match(safety, /observation cache/);
  assert.match(safety, /\.agent\/obs-cache\.json/);
  assert.match(agentDoc, /## Repo agent \(3\.53\.0\)/);
  assert.match(agentDoc, /fix_gitignore/);
  assert.match(agentDoc, /fix_archive_intro/);
  assert.match(agentDoc, /STREAK_FADE_MS/);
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
  assert.equal(fs.existsSync(path.join(root, '_rel', 'rewards-automator-extension-3.52.0.zip')), false, 'the old zip is gone');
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

test('3.53.0: the real run cycle fixes the ignore file and the archive intro', () => {
  const tmp = cleanCopy();
  try {
    fs.writeFileSync(path.join(tmp, '.gitignore'), 'node_modules/\n');
    fs.writeFileSync(path.join(tmp, 'docs', 'changelog-archive.md'), '# Changelog archive\n\nRounds before 3.40.0, newest first. The current rounds are in [CHANGELOG.md](../CHANGELOG.md).\n\n## 3.40.0 - 2026-12-20\n\n- **Older note.** A short archive note.\n');
    const r1 = JSON.parse(runCli(['run', '--no-tests', '--no-network', '--json', '--root', tmp]));
    assert.equal(r1.chosen.kind, 'fix_gitignore');
    assert.equal(r1.chosen.context, 'gitignore');
    assert.equal(r1.result.ok, true);
    assert.equal(r1.result.changed, true);
    assert.equal(r1.result.detail, 'added 6 lines: ' + REQUIRED.slice(1).join(', '));
    assert.deepEqual(r1.observation.summary.failed, ['gitignore', 'archive']);
    assert.equal(r1.observation.delta, null);
    assert.equal(r1.report_line, 'agent: add missing ignore lines · hit rate 100% (1/1) · 0 blocked');
    assert.equal(fs.readFileSync(path.join(tmp, '.gitignore'), 'utf8'), REQUIRED.join('\n') + '\n');
    const r2 = JSON.parse(runCli(['run', '--no-tests', '--no-network', '--json', '--root', tmp]));
    assert.equal(r2.chosen.kind, 'fix_archive_intro');
    assert.equal(r2.chosen.context, 'archive');
    assert.equal(r2.result.ok, true);
    assert.equal(r2.result.changed, true);
    assert.equal(r2.result.detail, 'updated the archive intro to Rounds before 3.51.0, newest first.');
    assert.deepEqual(r2.observation.summary.failed, ['archive']);
    assert.equal(r2.observation.delta.ok, 1);
    assert.deepEqual(r2.observation.delta.failed_fixed, ['gitignore']);
    assert.match(fs.readFileSync(path.join(tmp, 'docs', 'changelog-archive.md'), 'utf8'), /^# Changelog archive\n\nRounds before 3\.51\.0, newest first\. The current rounds are in \[CHANGELOG\.md\]\(\.\.\/CHANGELOG\.md\)\.\n\n## 3\.40\.0 - 2026-12-20/);
    const r3 = JSON.parse(runCli(['run', '--no-tests', '--no-network', '--json', '--root', tmp]));
    assert.equal(r3.chosen.kind, 'memory_health');
    assert.equal(r3.result.ok, true);
    assert.equal(r3.result.changed, false);
    assert.deepEqual(r3.observation.summary, { total: 18, ok: 18, failed: [] });
    assert.equal(r3.observation.delta.ok, 1);
    assert.deepEqual(r3.observation.delta.failed_fixed, ['archive']);
    assert.equal(r3.report_line, 'agent: check memory health · hit rate 100% (3/3) · 0 blocked');
    const mem = JSON.parse(fs.readFileSync(path.join(tmp, '.agent', 'memory.json'), 'utf8'));
    assert.equal(mem.history.length, 3);
    assert.deepEqual(mem.history.map((h) => h.kind), ['fix_gitignore', 'fix_archive_intro', 'memory_health']);
    assert.ok(mem.history.every((h) => h.ok === true));
    assert.deepEqual(mem.blocked, []);
    const again = JSON.parse(runCli(['run', '--dry-run', '--no-tests', '--no-network', '--json', '--root', tmp]));
    assert.equal(again.chosen.kind, 'memory_health');
    assert.equal(again.explored, false);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});
