'use strict';

// 3.53.0 checks (no browser, no network):
// 1) the version and the what's new list;
// 2) the extension check: manifest fields, referenced files, icons and zip CRC;
// 3) the workflow check and fix_workflow (dry-run, restore, idempotent);
// 4) fix_docs_links unlinks broken local README links;
// 5) retry dampening lowers the score after one failure;
// 6) the time-faded recency rate;
// 7) near-tie exploration picks a little-used kind;
// 8) win streaks are tracked and reset on failure;
// 9) per-scope confidence in status and the CLI text;
// 10) memory_health prunes stale blocks and empty scopes;
// 11) the observation adds the memory summary and the two new checks;
// 12) the real actions fix a repo copy with the new checks and stay idempotent;
// 13) the real run cycle with the CLI and the committed memory;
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
const T0 = Date.parse('2026-12-29T21:00:00.000Z');
const H = 3600 * 1000;
const D = 24 * H;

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
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'ra-agent-350-'));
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
    ci: {}, errors: [], deps: {}, timestamp: '2026-12-29T21:00:00.000Z'
  };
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

test('3.53.0: the extension check: manifest, files and zip CRC', async () => {
  const { createAgent } = await import('../tools/agent-cli.mjs');
  const real = createAgent({ root: root, noTests: true, noNetwork: true });
  const obs0 = real.observe({ noNetwork: true });
  const e0 = obs0.checks.find((c) => c.name === 'extension');
  assert.equal(e0.ok, true, e0.detail);
  const d0 = JSON.parse(e0.detail);
  assert.equal(d0.files, 14, '14 files in extension/');
  assert.equal(d0.zip.checked, true, 'the CLI env reads the zip bytes');
  assert.equal(d0.zip.entries, 14, 'the zip has the same 14 entries');
  assert.deepEqual(d0.zip.missing, []);
  assert.deepEqual(d0.zip.extra, []);
  assert.deepEqual(d0.zip.stale, []);
  assert.deepEqual(d0.issues, []);

  const m = memEnv({
    version: () => '3.53.0',
    files: {
      'extension/manifest.json': JSON.stringify({
        manifest_version: 2,
        name: '',
        author: 'someone',
        description: 'La función de prueba',
        version: '3.53.0',
        icons: {}
      })
    }
  });
  const bad = createRepoAgent(m.env).observe();
  const eb = bad.checks.find((c) => c.name === 'extension');
  assert.equal(eb.ok, false);
  const issues = JSON.parse(eb.detail).issues;
  for (const want of ['manifest_version:2', 'name', 'author:someone', 'description_language', 'background', 'popup', 'content_scripts', 'icon:16', 'icon:128']) {
    assert.ok(issues.includes(want), want + ' in ' + JSON.stringify(issues));
  }
  const cands = createRepoAgent(m.env).decide(bad);
  const rc = cands.find((c) => c.kind === 'refresh_extension' && c.context === 'extension');
  assert.ok(rc, 'refresh_extension is a candidate for the extension check');
  assert.equal(rc.base, 0.87);
  assert.equal(rc.title, 'refresh extension package');
  assert.equal(rc.expected, 'the extension manifest, files and zip match 3.53.0');

  const tmp = copyRepo();
  try {
    fs.appendFileSync(path.join(tmp, 'extension', 'popup.css'), '\n/* stale zip test */\n');
    const agent = createAgent({ root: tmp, noTests: true, noNetwork: true });
    const o1 = agent.observe({ noNetwork: true });
    const e1 = o1.checks.find((c) => c.name === 'extension');
    assert.equal(e1.ok, false, 'a stale zip fails the extension check');
    const d1 = JSON.parse(e1.detail);
    assert.deepEqual(d1.zip.stale, ['popup.css']);
    assert.equal(o1.checks.find((c) => c.name === 'version').ok, true, 'the version check still passes');
    assert.equal(o1.checks.find((c) => c.name === 'checksums').ok, true, 'the sums check still passes');
    assert.equal(o1.checks.find((c) => c.name === 'build').ok, true, 'the build check still passes');
    const c1 = agent.decide(o1)[0];
    assert.equal(c1.kind, 'refresh_extension');
    assert.equal(c1.context, 'extension');
    const dry = agent.act(c1, { dryRun: true });
    assert.equal(dry.ok, true);
    assert.equal(dry.changed, true);
    assert.equal(JSON.parse(agent.observe({ noNetwork: true }).checks.find((c) => c.name === 'extension').detail).zip.stale.length, 1, 'dry-run did not rebuild the zip');
    const fixed = agent.act(c1, {});
    assert.equal(fixed.ok, true, fixed.detail);
    assert.equal(fixed.changed, true);
    assert.equal(agent.observe({ noNetwork: true }).checks.find((c) => c.name === 'extension').ok, true, 'the rebuilt zip matches the extension folder');
    const again = agent.act(c1, {});
    assert.equal(again.ok, true);
    assert.equal(again.changed, false);
    assert.match(again.detail, /already current/);

    fs.rmSync(path.join(tmp, 'extension', 'icons', 'icon48.png'));
    const o2 = agent.observe({ noNetwork: true });
    const e2 = o2.checks.find((c) => c.name === 'extension');
    assert.equal(e2.ok, false, 'a missing icon fails the extension check');
    const issues2 = JSON.parse(e2.detail).issues;
    assert.ok(issues2.includes('missing_file:icons/icon48.png'), JSON.stringify(issues2));
    const fixed2 = agent.act({ kind: 'refresh_extension', context: 'extension' }, {});
    assert.equal(fixed2.ok, true, fixed2.detail);
    assert.equal(agent.observe({ noNetwork: true }).checks.find((c) => c.name === 'extension').ok, true, 'refresh_extension redraws the icons');
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('3.53.0: the workflow check and fix_workflow (dry-run, restore, idempotent)', () => {
  const m = memEnv();
  const agent = createRepoAgent(m.env);
  const obs0 = agent.observe();
  const w0 = obs0.checks.find((c) => c.name === 'workflow');
  assert.equal(w0.ok, false);
  assert.deepEqual(JSON.parse(w0.detail).issues, ['missing']);
  const cands = agent.decide(obs0);
  const wc = cands.find((c) => c.kind === 'fix_workflow');
  assert.ok(wc, 'fix_workflow is a candidate');
  assert.equal(wc.context, 'workflow');
  assert.equal(wc.base, 0.8);
  assert.equal(wc.title, 'fix CI workflow');
  assert.equal(wc.expected, '.github/workflows/check.yml has every required step');
  const dry = agent.act(wc, { dryRun: true });
  assert.equal(dry.ok, true);
  assert.equal(dry.changed, true);
  assert.equal(dry.detail, 'would restore .github/workflows/check.yml');
  assert.equal(m.files['.github/workflows/check.yml'], undefined, 'dry-run did not write the workflow');
  const real = agent.act(wc, {});
  assert.equal(real.ok, true);
  assert.equal(real.changed, true);
  assert.equal(real.detail, 'restored .github/workflows/check.yml');
  assert.equal(m.files['.github/workflows/check.yml'], fs.readFileSync(path.join(root, '.github', 'workflows', 'check.yml'), 'utf8').replace(/\r\n/g, '\n'), 'the template matches the repo workflow');
  assert.equal(agent.observe().checks.find((c) => c.name === 'workflow').ok, true);
  const again = agent.act(wc, {});
  assert.equal(again.ok, true);
  assert.equal(again.changed, false);
  assert.equal(again.detail, 'the CI workflow is complete');

  const partial = fs.readFileSync(path.join(root, '.github', 'workflows', 'check.yml'), 'utf8').replace(/\r\n/g, '\n').replace('node --test tests/*.test.js', 'echo skip');
  const mp = memEnv({ files: { '.github/workflows/check.yml': partial } });
  const ap = createRepoAgent(mp.env);
  const wp = ap.observe().checks.find((c) => c.name === 'workflow');
  assert.equal(wp.ok, false);
  assert.deepEqual(JSON.parse(wp.detail).issues, ['tests']);
  const fixed = ap.act({ kind: 'fix_workflow', context: 'workflow' }, {});
  assert.equal(fixed.ok, true);
  assert.equal(fixed.changed, true);
  assert.equal(ap.observe().checks.find((c) => c.name === 'workflow').ok, true);
  assert.equal(mp.files['.github/workflows/check.yml'], fs.readFileSync(path.join(root, '.github', 'workflows', 'check.yml'), 'utf8').replace(/\r\n/g, '\n'));

  const tmp = copyRepo();
  try {
    const wf = path.join(tmp, '.github', 'workflows', 'check.yml');
    const original = fs.readFileSync(wf, 'utf8');
    fs.rmSync(wf);
    const fileAgent = createRepoAgent({
      mode: 'node',
      read: (rel) => { try { return fs.readFileSync(path.join(tmp, rel), 'utf8').replace(/\r\n/g, '\n'); } catch (e) { return null; } },
      write: (rel, text) => {
        try { fs.mkdirSync(path.dirname(path.join(tmp, rel)), { recursive: true }); fs.writeFileSync(path.join(tmp, rel), text); return { ok: true, changed: true }; } catch (e) { return { ok: false, changed: false }; }
      },
      exists: (rel) => fs.existsSync(path.join(tmp, rel)),
      list: (rel) => { try { return fs.readdirSync(path.join(tmp, rel)); } catch (e) { return []; } },
      sha256: () => 'a'.repeat(64),
      readMemoryRaw: () => null,
      writeMemoryRaw: () => true,
      now: () => T0,
      noTests: true
    });
    const o = fileAgent.observe({ noNetwork: true });
    assert.equal(o.checks.find((c) => c.name === 'workflow').ok, false);
    const res = fileAgent.act({ kind: 'fix_workflow', context: 'workflow' }, {});
    assert.equal(res.ok, true);
    assert.equal(res.changed, true);
    assert.equal(fs.readFileSync(wf, 'utf8').replace(/\r\n/g, '\n'), original.replace(/\r\n/g, '\n'));
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('3.53.0: fix_docs_links unlinks broken local README links', () => {
  const readme = [
    '# Rewards Automator',
    '',
    '## Repo agent',
    '',
    'Run `node tools/agent-cli.mjs run`.',
    '',
    'See [Guide](docs/missing.md), [Site](https://example.com) and ![Pic](docs/nope.png).',
    ''
  ].join('\n');
  const m = memEnv({ files: { 'README.md': readme } });
  const agent = createRepoAgent(m.env);
  const obs = obsOf([{ name: 'docs', ok: false, detail: JSON.stringify({ missing: ['links:docs/missing.md'] }) }]);
  const cands = agent.decide(obs);
  const lc = cands.find((c) => c.kind === 'fix_docs_links');
  assert.ok(lc, 'fix_docs_links is a candidate');
  assert.equal(lc.context, 'docs_links');
  assert.equal(lc.base, 0.7);
  assert.equal(lc.title, 'fix docs links');
  assert.equal(lc.expected, 'every local README link exists');
  const dry = agent.act(lc, { dryRun: true });
  assert.equal(dry.ok, true);
  assert.equal(dry.changed, true);
  assert.equal(dry.detail, 'would unlink docs/missing.md in README.md');
  assert.ok(m.files['README.md'].includes('[Guide](docs/missing.md)'), 'dry-run did not edit README');
  const real = agent.act(lc, {});
  assert.equal(real.ok, true);
  assert.equal(real.changed, true);
  assert.equal(real.detail, 'unlinked docs/missing.md in README.md');
  assert.equal(m.files['README.md'], readme.replace('[Guide](docs/missing.md)', 'Guide'));
  assert.ok(m.files['README.md'].includes('[Site](https://example.com)'), 'external links stay');
  assert.ok(m.files['README.md'].includes('![Pic](docs/nope.png)'), 'images stay');
  const again = agent.act(lc, {});
  assert.equal(again.ok, true);
  assert.equal(again.changed, false);
  assert.equal(again.detail, 'README links are fine');
  assert.equal(agent.decide(obsOf([{ name: 'docs', ok: false, detail: JSON.stringify({ missing: ['research'] }) }])).some((c) => c.kind === 'fix_docs_links'), false, 'no link candidate when no link is broken');

  const tmp = copyRepo();
  try {
    const readmePath = path.join(tmp, 'README.md');
    const text = fs.readFileSync(readmePath, 'utf8');
    const broken = text.replace('(docs/REPO-AGENT.md)', '(docs/REPO-AGENT-OLD.md)');
    assert.notEqual(broken, text);
    fs.writeFileSync(readmePath, broken);
    const { createAgent } = require('../tools/agent-cli.mjs');
    const a = createAgent({ root: tmp, noTests: true, noNetwork: true });
    const o = a.observe({ noNetwork: true });
    const docs = o.checks.find((c) => c.name === 'docs');
    assert.equal(docs.ok, false);
    assert.ok(JSON.parse(docs.detail).missing.some((x) => x.indexOf('links:') === 0));
    const c = a.decide(o).find((x) => x.kind === 'fix_docs_links');
    assert.ok(c, 'fix_docs_links is a candidate on the repo copy');
    const res = a.act(c, {});
    assert.equal(res.ok, true, res.detail);
    assert.equal(a.observe({ noNetwork: true }).checks.find((x) => x.name === 'docs').ok, true);
    assert.ok(fs.readFileSync(readmePath, 'utf8').includes('Full notes: docs/REPO-AGENT.md.'), 'the link label text stays');
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('3.53.0: retry dampening lowers the score after one failure', () => {
  const m = memEnv();
  const agent = createRepoAgent(m.env);
  const obs = obsOf([
    { name: 'version', ok: false, detail: '{}' },
    { name: 'readme', ok: false, detail: '{}' }
  ]);
  const fresh = agent.decide(obs);
  assert.equal(fresh[0].kind, 'fix_version');
  assert.equal(fresh[0].score, 0.5938, '0.95 * (0.25 + 0.75 * 0.5)');
  assert.equal(fresh[1].kind, 'fix_readme_truth');
  assert.equal(fresh[1].score, 0.5375);

  agent.learn(fresh[0], { ok: false, changed: false, detail: 'missing files' });
  const damped = agent.decide(obs);
  const fv = damped.find((c) => c.kind === 'fix_version');
  assert.equal(agent.effective_rate('fix_version', 'version'), 0.3333, 'one loss gives a rate of 1/3');
  assert.equal(fv.score, 0.4038, '0.95 * (0.25 + 0.75 / 3) * 0.85 = 0.40375 rounds up');
  assert.equal(damped[0].kind, 'fix_readme_truth', 'the healthy action moves ahead of the just-failed one');
  assert.equal(damped[0].score, 0.5375, 'the healthy action is not damped');

  agent.learn(fresh[0], { ok: true, changed: true, detail: 'updated extension/shim.js' });
  const after = agent.decide(obs);
  const fv2 = after.find((c) => c.kind === 'fix_version');
  assert.equal(fv2.score, 0.6031, 'a success clears the dampening');

  const m2 = memEnv();
  const a2 = createRepoAgent(m2.env);
  a2.learn({ kind: 'fix_version', context: 'ext_version', score: 0.5 }, { ok: false, changed: false, detail: 'x' });
  const other = a2.decide(obs).find((c) => c.kind === 'fix_version');
  assert.equal(a2.effective_rate('fix_version', 'version'), 0.3333, 'the kind rate sees the loss');
  assert.equal(other.score, 0.475, 'a failure in another scope does not dampen this scope');
});

test('3.53.0: the time-faded recency rate', () => {
  const m = memEnv({ now: T0 });
  const agent = createRepoAgent(m.env);
  const c = { kind: 'memory_health', context: 'memory', score: 0.1 };
  for (let i = 0; i < 3; i += 1) agent.learn(c, { ok: true, changed: false, detail: 'ok' });
  assert.equal(agent.recent_rate('memory_health'), 0.7748, '(2.44 + 1) / (2.44 + 2) at age 0');
  assert.equal(agent.effective_rate('memory_health', 'memory'), 0.7874, '0.5 * 0.8 + 0.5 * 0.7748');
  m.setNow(T0 + 14 * D);
  assert.equal(agent.recent_rate('memory_health'), 0.6894, 'one half-life halves every weight: (1.22 + 1) / (1.22 + 2)');
  assert.equal(agent.rate('memory_health'), 0.8, 'the Laplace rate does not fade');
  assert.equal(agent.effective_rate('memory_health', 'memory'), 0.7447, '0.5 * 0.8 + 0.5 * 0.6894');
  assert.ok(agent.recent_rate('memory_health') < 0.7748, 'the old wins fade');
  m.setNow(T0 + 28 * D);
  assert.equal(agent.recent_rate('memory_health'), 0.6169, 'two half-lives quarter the weights: (0.61 + 1) / (0.61 + 2)');
  const fresh = createRepoAgent(memEnv().env);
  assert.equal(fresh.recent_rate('memory_health'), 0.5, 'no history stays at 0.5');
});

test('3.53.0: near-tie exploration picks a little-used kind', () => {
  const tmp = copyRepo();
  try {
    const shimPath = path.join(tmp, 'extension', 'shim.js');
    fs.writeFileSync(shimPath, fs.readFileSync(shimPath, 'utf8').replace("globalThis.__RA_EXT__ = '3.53.0';", "globalThis.__RA_EXT__ = '3.40.0';"));
    fs.rmSync(path.join(tmp, 'README.md'));
    const { createAgent } = require('../tools/agent-cli.mjs');
    const agent = createAgent({ root: tmp, noTests: true, noNetwork: true });
    for (let i = 0; i < 6; i += 1) agent.learn({ kind: 'fix_version', context: 'version', score: 0.5 }, { ok: i >= 3, changed: i >= 3, detail: i >= 3 ? 'ok' : 'no' });
    assert.equal(agent.status().per_kind.fix_version.tries, 6, 'the top kind is well known');
    const r1 = agent.run_cycle({ noNetwork: true });
    assert.equal(r1.candidates[0].kind, 'fix_version', 'fix_version is still the top score');
    assert.equal(r1.candidates[0].score, 0.631);
    assert.equal(r1.candidates[1].kind, 'refresh_extension');
    assert.equal(r1.candidates[1].score, 0.5438);
    assert.equal(r1.chosen.kind, 'refresh_extension', 'the little-used kind is explored');
    assert.equal(r1.chosen.context, 'extension');
    assert.equal(r1.explored, true);
    assert.equal(r1.explore_reason, 'low_confidence');
    assert.equal(r1.result.ok, true, r1.result.detail);
    assert.match(r1.result.detail, /rebuilt rewards-automator-extension-3\.53\.0\.zip/);
    const r2 = agent.run_cycle({ noNetwork: true });
    assert.equal(r2.candidates[0].kind, 'fix_version');
    assert.equal(r2.chosen.kind, 'fix_readme_truth', 'the next fresh kind is explored');
    assert.equal(r2.explored, true);
    assert.equal(r2.explore_reason, 'low_confidence');
    assert.equal(r2.result.ok, false, 'README.md is missing, so the explored action fails honestly');
    assert.equal(r2.memory.per_kind.fix_readme_truth.tries, 1);
    const r3 = agent.run_cycle({ noNetwork: true });
    assert.equal(r3.chosen.kind, 'fix_version', 'after the fresh kind failed it is not explored again');
    assert.equal(r3.explored, false);
    assert.equal(r3.explore_reason, null);
    assert.equal(r3.result.ok, true, r3.result.detail);
    assert.match(fs.readFileSync(shimPath, 'utf8'), /__RA_EXT__ = '3\.53\.0'/);
    const r4 = agent.run_cycle({ noNetwork: true });
    assert.equal(r4.candidates[0].kind, 'refresh_extension', 'the zip is stale again after the version fix');
    assert.equal(r4.chosen.kind, 'refresh_extension');
    assert.equal(r4.explored, false);
    assert.equal(r4.result.ok, true, r4.result.detail);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
  const tmp2 = copyRepo();
  try {
    const shimPath = path.join(tmp2, 'extension', 'shim.js');
    fs.writeFileSync(shimPath, fs.readFileSync(shimPath, 'utf8').replace("globalThis.__RA_EXT__ = '3.53.0';", "globalThis.__RA_EXT__ = '3.40.0';"));
    const { createAgent } = require('../tools/agent-cli.mjs');
    const strong = createAgent({ root: tmp2, noTests: true, noNetwork: true });
    for (let i = 0; i < 6; i += 1) strong.learn({ kind: 'fix_version', context: 'version', score: 0.5 }, { ok: true, changed: true, detail: 'ok' });
    const r5 = strong.run_cycle({ noNetwork: true });
    assert.equal(r5.candidates[0].kind, 'fix_version');
    assert.equal(r5.candidates[0].score, 0.8429);
    assert.equal(r5.chosen.kind, 'fix_version', 'a strong well-known action is not swapped');
    assert.equal(r5.explored, false);
    assert.equal(r5.explore_reason, null);
    assert.equal(r5.result.ok, true, r5.result.detail);
  } finally {
    fs.rmSync(tmp2, { recursive: true, force: true });
  }
  const tmp3 = copyRepo();
  try {
    const shimPath = path.join(tmp3, 'extension', 'shim.js');
    fs.writeFileSync(shimPath, fs.readFileSync(shimPath, 'utf8').replace("globalThis.__RA_EXT__ = '3.53.0';", "globalThis.__RA_EXT__ = '3.40.0';"));
    const { createAgent } = require('../tools/agent-cli.mjs');
    const fresh = createAgent({ root: tmp3, noTests: true, noNetwork: true });
    const r6 = fresh.run_cycle({ noNetwork: true });
    assert.equal(r6.candidates[0].kind, 'fix_version');
    assert.equal(r6.candidates[0].score, 0.5938);
    assert.equal(r6.chosen.kind, 'fix_version', 'a fresh top kind is not swapped');
    assert.equal(r6.explored, false);
    assert.equal(r6.explore_reason, null);
    assert.equal(r6.result.ok, true, r6.result.detail);
  } finally {
    fs.rmSync(tmp3, { recursive: true, force: true });
  }
});

test('3.53.0: win streaks are tracked and reset on failure', () => {
  const m = memEnv();
  const agent = createRepoAgent(m.env);
  const cv = { kind: 'fix_version', context: 'version', score: 0.5 };
  const ce = { kind: 'fix_version', context: 'ext_version', score: 0.5 };
  agent.learn(cv, { ok: true, changed: true, detail: 'ok' });
  agent.learn(cv, { ok: true, changed: true, detail: 'ok' });
  assert.equal(agent.win_streak('fix_version'), 2);
  assert.equal(agent.win_streak('fix_version', 'version'), 2);
  assert.equal(agent.status().per_kind.fix_version.win_streak, 2);
  assert.equal(agent.status().per_kind.fix_version.contexts_detail.version.win_streak, 2);
  agent.learn(ce, { ok: false, changed: false, detail: 'no' });
  assert.equal(agent.win_streak('fix_version'), 0, 'a failure in another scope resets the kind win streak');
  assert.equal(agent.win_streak('fix_version', 'version'), 2, 'the version scope keeps its win streak');
  assert.equal(agent.win_streak('fix_version', 'ext_version'), 0);
  agent.learn(cv, { ok: true, changed: true, detail: 'ok' });
  assert.equal(agent.win_streak('fix_version'), 1);
  assert.equal(agent.win_streak('fix_version', 'version'), 3);
  agent.learn(cv, { ok: false, changed: false, detail: 'no' });
  assert.equal(agent.win_streak('fix_version'), 0);
  assert.equal(agent.win_streak('fix_version', 'version'), 0);
  assert.equal(agent.failure_streak('fix_version', 'version'), 1);
  const saved = JSON.parse(m.raw());
  assert.equal(saved.stats.fix_version.win_streak, 0);
  assert.equal(saved.stats.fix_version.contexts.version.win_streak, 0);
  assert.equal(agent.win_streak('unknown_kind'), 0);
});

test('3.53.0: per-scope confidence in status and the CLI text', () => {
  const m = memEnv();
  const agent = createRepoAgent(m.env);
  const cv = { kind: 'fix_version', context: 'version', score: 0.5 };
  const ce = { kind: 'fix_version', context: 'ext_version', score: 0.5 };
  for (let i = 0; i < 4; i += 1) agent.learn(cv, { ok: true, changed: true, detail: 'ok' });
  agent.learn(ce, { ok: false, changed: false, detail: 'no' });
  const st = agent.status();
  assert.equal(st.per_kind.fix_version.contexts, 2);
  const v = st.per_kind.fix_version.contexts_detail.version;
  const x = st.per_kind.fix_version.contexts_detail.ext_version;
  assert.equal(v.wins, 4);
  assert.equal(v.tries, 4);
  assert.equal(v.rate, 0.8333, '(4 + 1) / (4 + 0 + 2)');
  assert.equal(v.confidence, 0.5, '4 / (4 + 4)');
  assert.equal(v.streak, 0);
  assert.equal(v.win_streak, 4);
  assert.ok(v.recent_rate > 0.75);
  assert.equal(x.wins, 0);
  assert.equal(x.tries, 1);
  assert.equal(x.rate, 0.3333, '(0 + 1) / (0 + 1 + 2)');
  assert.equal(x.confidence, 0.2, '1 / (1 + 4)');
  assert.equal(x.streak, 1);
  assert.equal(x.win_streak, 0);
  assert.equal(st.per_kind.fix_version.confidence, 0.5556, '5 / (5 + 4)');

  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'ra-agent-350-status-'));
  try {
    fs.mkdirSync(path.join(tmp, '.agent'), { recursive: true });
    fs.writeFileSync(path.join(tmp, '.agent', 'memory.json'), m.raw());
    const sj = JSON.parse(runCli(['status', '--json', '--root', tmp]));
    assert.equal(sj.per_kind.fix_version.contexts_detail.version.confidence, 0.5);
    assert.equal(sj.per_kind.fix_version.contexts_detail.ext_version.confidence, 0.2);
    assert.equal(sj.per_kind.fix_version.win_streak, 0);
    const stText = runCli(['status', '--root', tmp]);
    assert.match(stText, /fix_version 4\/5 \(71% · conf 56% · recent \d+% · streak 1\)/);
    assert.match(stText, /\[version 4\/4 \(conf 50%\) · ext_version 0\/1 \(conf 20%\)\]/);
    assert.match(stText, /hit rate 80% \(4\/5\)/);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('3.53.0: memory_health prunes stale blocks and empty scopes', () => {
  const old = {
    version: 1,
    stats: {
      fix_version: {
        wins: 1, losses: 0, tries: 1, streak: 0, win_streak: 1, last: '2026-12-29T20:00:00.000Z',
        contexts: {
          version: { wins: 1, losses: 0, tries: 1, streak: 0, win_streak: 1, last: '2026-12-29T20:00:00.000Z' },
          ghost: { wins: 0, losses: 0, tries: 0, streak: 0, win_streak: 0, last: '' }
        }
      }
    },
    blocked: [
      { kind: 'fix_whats_new', context: 'whats_new', failures: 2, since: '2026-12-20T00:00:00.000Z', until: new Date(T0 - 8 * D).toISOString() },
      { kind: 'refresh_tests', context: 'tests', failures: 2, since: '2026-12-28T00:00:00.000Z', until: new Date(T0 - 1 * D).toISOString() },
      { kind: 'refresh_gates', context: 'gates', failures: 2, since: '2026-12-29T20:00:00.000Z', until: new Date(T0 + 1 * H).toISOString() }
    ],
    history: []
  };
  const m = memEnv({ memory: JSON.stringify(old), now: T0 });
  const agent = createRepoAgent(m.env);
  const dry = agent.act({ kind: 'memory_health', context: 'memory' }, { dryRun: true });
  assert.equal(dry.ok, true);
  assert.equal(dry.changed, true);
  assert.equal(dry.detail, 'would clean the memory file');
  assert.equal(JSON.parse(m.raw()).blocked.length, 3, 'dry-run did not change the memory');
  const res = agent.act({ kind: 'memory_health', context: 'memory' }, {});
  assert.equal(res.ok, true);
  assert.equal(res.changed, true);
  assert.equal(res.detail, 'cleaned the memory file: pruned 1 stale block');
  const saved = JSON.parse(m.raw());
  assert.deepEqual(saved.blocked.map((b) => b.kind), ['refresh_tests', 'refresh_gates'], 'only the block expired more than 7 days ago is dropped');
  assert.deepEqual(Object.keys(saved.stats.fix_version.contexts), ['version'], 'the empty scope is dropped');
  assert.equal(saved.stats.fix_version.win_streak, 1, 'the stats stay');
  const again = agent.act({ kind: 'memory_health', context: 'memory' }, {});
  assert.equal(again.ok, true);
  assert.equal(again.changed, false);
  assert.equal(again.detail, 'memory is clean');
  const fresh = createRepoAgent(memEnv().env);
  const clean = fresh.act({ kind: 'memory_health', context: 'memory' }, {});
  assert.equal(clean.ok, true);
  assert.equal(clean.changed, false);
  assert.equal(clean.detail, 'memory is clean');
});

test('3.53.0: the observation adds the memory summary and the two new checks', () => {
  const NOW = Date.now();
  const mem = {
    version: 1,
    stats: { memory_health: { wins: 1, losses: 0, tries: 1, streak: 0, win_streak: 1, last: new Date(NOW - 1 * H).toISOString(), contexts: {} } },
    blocked: [
      { kind: 'refresh_tests', context: 'tests', failures: 2, since: new Date(NOW - 30 * H).toISOString(), until: new Date(NOW - 1 * H).toISOString() },
      { kind: 'refresh_gates', context: 'gates', failures: 2, since: new Date(NOW - 1 * H).toISOString(), until: new Date(NOW + 2 * H).toISOString() }
    ],
    history: []
  };
  const tmp = copyRepo();
  try {
    fs.mkdirSync(path.join(tmp, '.agent'), { recursive: true });
    fs.writeFileSync(path.join(tmp, '.agent', 'memory.json'), JSON.stringify(mem, null, 2) + '\n');
    const { createAgent } = require('../tools/agent-cli.mjs');
    const agent = createAgent({ root: tmp, noTests: true, noNetwork: true });
    const obs = agent.observe({ noNetwork: true });
    assert.deepEqual(obs.checks.map((c) => c.name), CHECK_NAMES);
    assert.deepEqual(obs.summary, { total: 18, ok: 18, failed: [] });
    assert.equal(typeof obs.elapsed_ms, 'number');
    assert.equal(obs.memory.hit_rate, 1);
    assert.equal(obs.memory.confidence, 0.2);
    assert.equal(obs.memory.blocked, 2);
    assert.equal(obs.memory.active_blocks, 1);
    assert.equal(obs.memory.probes_due, 1);
    assert.equal(obs.memory.next_probe, mem.blocked[1].until);
    assert.match(obs.checks.find((c) => c.name === 'extension').detail, /"checked":true/);
    assert.equal(obs.checks.find((c) => c.name === 'workflow').ok, true);
    const cands = agent.decide(obs);
    assert.equal(cands[0].kind, 'memory_health', 'only the idle action is open on a clean repo');
    assert.equal(cands[0].context, 'memory');
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('3.53.0: the real actions fix a repo copy with the new checks and stay idempotent', async () => {
  const tmp = copyRepo();
  try {
    const { createAgent } = await import('../tools/agent-cli.mjs');
    const read = (rel) => fs.readFileSync(path.join(tmp, rel), 'utf8');
    const write = (rel, text) => fs.writeFileSync(path.join(tmp, rel), text);
    fs.rmSync(path.join(tmp, '.github', 'workflows', 'check.yml'));
    write('README.md', read('README.md').replace('(docs/REPO-AGENT.md)', '(docs/REPO-AGENT-OLD.md)'));
    fs.rmSync(path.join(tmp, 'extension', 'icons', 'icon16.png'));
    fs.appendFileSync(path.join(tmp, 'extension', 'popup.css'), '\n/* repo-agent-stale */\n');
    const agent = createAgent({ root: tmp, noTests: true, noNetwork: true });
    const obs0 = agent.observe({ noNetwork: true });
    const failing = obs0.checks.filter((c) => !c.ok).map((c) => c.name);
    for (const name of ['extension', 'workflow', 'docs']) {
      assert.ok(failing.includes(name), name + ' fails before the fixes');
    }
    const done = [];
    let report = null;
    for (let i = 0; i < 12; i += 1) {
      report = agent.run_cycle({ noNetwork: true });
      assert.ok(report.chosen, 'cycle ' + i + ' has a chosen action');
      assert.equal(report.result.ok, true, report.chosen.kind + ' should succeed: ' + report.result.detail);
      done.push(report.chosen.kind + ':' + report.chosen.context);
      if (report.chosen.kind === 'memory_health' && report.result.changed === false) break;
    }
    for (const want of ['fix_workflow:workflow', 'fix_docs_links:docs_links', 'refresh_extension:extension']) {
      assert.ok(done.includes(want), want + ' ran in the loop: ' + done.join(', '));
    }
    assert.equal(done[done.length - 1], 'memory_health:memory');
    assert.equal(fs.readFileSync(path.join(tmp, '.github', 'workflows', 'check.yml'), 'utf8').replace(/\r\n/g, '\n'), fs.readFileSync(path.join(root, '.github', 'workflows', 'check.yml'), 'utf8').replace(/\r\n/g, '\n'), 'the workflow is restored');
    assert.ok(fs.existsSync(path.join(tmp, 'extension', 'icons', 'icon16.png')), 'the icon is redrawn');
    assert.ok(read('README.md').includes('Full notes: docs/REPO-AGENT.md.'), 'the broken link is unlinked and the label stays');
    assert.ok(!read('README.md').includes('REPO-AGENT-OLD'), 'the broken link target is gone');
    const obs1 = agent.observe({ noNetwork: true });
    assert.deepEqual(obs1.checks.filter((c) => !c.ok).map((c) => c.name), [], 'every check passes after the fixes: ' + JSON.stringify(obs1.checks.filter((c) => !c.ok)));
    for (const c of [
      { kind: 'fix_workflow', context: 'workflow' },
      { kind: 'fix_docs_links', context: 'docs_links' },
      { kind: 'refresh_extension', context: 'extension' },
      { kind: 'memory_health', context: 'memory' }
    ]) {
      const again = agent.act(c, {});
      assert.equal(again.ok, true, c.kind + ' ok');
      assert.equal(again.changed, false, c.kind + ' is idempotent: ' + again.detail);
    }
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('3.53.0: the real run cycle with the CLI and the committed memory', () => {
  const tmp = copyRepo();
  try {
    const out = runCli(['run', '--no-tests', '--no-network', '--json', '--root', tmp]);
    const report = JSON.parse(out);
    assert.equal(report.chosen.kind, 'memory_health');
    assert.equal(report.explored, false);
    assert.equal(report.explore_reason, null);
    assert.deepEqual(report.skipped_blocked, []);
    assert.equal(report.result.ok, true);
    assert.equal(report.result.changed, false);
    assert.equal(report.report_line, 'agent: check memory health · hit rate 100% (1/1) · 0 blocked');
    assert.equal(report.memory.confidence, 0.2);
    assert.equal(report.memory.per_kind.memory_health.confidence, 0.2);
    assert.equal(report.memory.per_kind.memory_health.win_streak, 1);
    assert.equal(report.memory.per_kind.memory_health.contexts_detail.memory.confidence, 0.2);
    assert.equal(report.memory.per_kind.memory_health.contexts_detail.memory.win_streak, 1);
    assert.equal(report.observation.memory.active_blocks, 0);
    assert.equal(report.observation.memory.probes_due, 0);
    assert.deepEqual(report.observation.checks.map((c) => c.name), CHECK_NAMES);
    assert.equal(report.observation.summary.total, 18);
    assert.deepEqual(report.observation.summary.failed, []);
    const memPath = path.join(tmp, '.agent', 'memory.json');
    assert.ok(fs.existsSync(memPath), '.agent/memory.json is written');
    const mem = JSON.parse(fs.readFileSync(memPath, 'utf8'));
    assert.deepEqual(Object.keys(mem), ['version', 'stats', 'blocked', 'history']);
    assert.equal(mem.version, 1);
    assert.equal(mem.stats.memory_health.wins, 1);
    assert.equal(mem.stats.memory_health.win_streak, 1);
    assert.equal(mem.stats.memory_health.contexts.memory.win_streak, 1);
    assert.equal(mem.history.length, 1);
    assert.equal(mem.history[0].detail, 'memory is clean');
    const st = JSON.parse(runCli(['status', '--json', '--root', tmp]));
    assert.equal(st.hit_rate, 1);
    assert.equal(st.line, report.report_line);
    assert.equal(st.per_kind.memory_health.win_streak, 1);
    assert.equal(st.per_kind.memory_health.contexts_detail.memory.confidence, 0.2);
    const stText = runCli(['status', '--root', tmp]);
    assert.match(stText, /memory_health 1\/1 \(67% · conf 20% · recent 67% · wins 1\) \[memory 1\/1 \(conf 20%\)\]/);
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
    assert.ok(committed.stats && typeof committed.stats === 'object');
    assert.ok(Array.isArray(committed.blocked) && Array.isArray(committed.history));
    assert.ok(committed.history.length >= 1);
    const realSt = JSON.parse(runCli(['status', '--json']));
    assert.match(realSt.line, /^agent: .+ · hit rate \d+% \(\d+\/\d+\) · \d+ blocked$/);
    for (const k of Object.keys(realSt.per_kind)) {
      assert.equal(typeof realSt.per_kind[k].win_streak, 'number', k + ' shows a win streak');
      assert.equal(typeof realSt.per_kind[k].contexts_detail, 'object', k + ' shows the scopes');
    }
    const realDry = JSON.parse(runCli(['run', '--dry-run', '--json', '--no-network']));
    assert.deepEqual(realDry.observation.checks.map((c) => c.name), CHECK_NAMES);
    assert.equal(realDry.observation.checks.filter((c) => !c.ok).length, 0, 'the real repo passes every check');
    assert.equal(fs.readFileSync(realMem, 'utf8'), JSON.stringify(committed, null, 2) + '\n', 'dry-run does not change the repo memory');
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('3.53.0: the panel, popup, docs and gates cover 3.53.0', () => {
  assert.match(source, /const RETRY_DAMPEN = 0\.85;/);
  assert.match(source, /const RECENT_HALF_LIFE_MS = 14 \* 24 \* 3600 \* 1000;/);
  assert.match(source, /const EXPLORE_TRIES = 6;/);
  assert.match(source, /const EXPLORE_MAX_TRIES = 1;/);
  assert.match(source, /const EXPLORE_RATIO = 0\.85;/);
  assert.match(source, /const STALE_BLOCK_MS = 7 \* 24 \* 3600 \* 1000;/);
  assert.match(source, /const WORKFLOW_FILE = '\.github\/workflows\/check\.yml';/);
  assert.match(source, /function crc32\(buf\) \{/);
  assert.match(source, /function zipEntries\(buf\) \{/);
  assert.match(source, /function checkExtension\(version\) \{/);
  assert.match(source, /function checkWorkflow\(\) \{/);
  assert.match(source, /function actFixDocsLinks\(dryRun\) \{/);
  assert.match(source, /function actFixWorkflow\(dryRun\) \{/);
  assert.match(source, /function chooseOpen\(open, mem, blockedTop\) \{/);
  assert.match(source, /function lastOutcome\(mem, kind, context\) \{/);
  assert.match(source, /function pruneMemory\(mem, atMs\) \{/);
  assert.match(source, /function memoryInfo\(parsed, atMs\) \{/);
  assert.match(source, /contexts_detail: ctxDetail/);
  assert.match(source, /win_streak: Math\.max\(0, Math\.floor\(Number\(s\.win_streak\) \|\| 0\)\),/);
  assert.match(source, /explore_reason: exploreReason,/);
  assert.match(source, /if \(failed\('extension'\)\) add\('refresh_extension', 'extension',/);
  assert.match(source, /if \(failed\('workflow'\)\) add\('fix_workflow', 'workflow',/);
  assert.match(source, /add\('fix_docs_links', 'docs_links',/);
  assert.match(source, /const dampen = last && last\.ok === false \? retryDampen\(last, now\) : 1;/);
  assert.match(source, /if \(explorationBudget\(mem, nowMs\(\)\)\.left <= 0\) return \{ chosen: top, reason: null \};/);
  assert.match(source, /if \(c\.score < round4\(top\.score \* EXPLORE_RATIO\)\) continue;/);
  assert.match(source, /if \(!best \|\| tries < bestTries \|\| \(tries === bestTries && c\.score > best\.score\)\) \{ best = c; bestTries = tries; \}/);
  assert.match(source, /memory: memInfo,/);
  assert.match(source, /readBytes\(rel\) \{/);
  assert.match(source, /win_streak: function \(kind, context\) \{/);
  const aiAgent = fs.readFileSync(path.join(root, 'src', '30-agent.js'), 'utf8');
  assert.match(aiAgent, /\/\/ ---- 3\.1\.0: the AI agent/);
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
  assert.match(readme, /fix_workflow/);
  assert.match(readme, /fix_docs_links/);
  assert.match(readme, /contexts_detail/);
  assert.match(readme, /half-life 14 days/);
  assert.match(readme, /low_confidence/);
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
  assert.match(repoDoc, /checkExtension/);
  assert.match(repoDoc, /checkWorkflow/);
  assert.match(repoDoc, /fix_docs_links/);
  assert.match(repoDoc, /fix_workflow/);
  assert.match(repoDoc, /RETRY_DAMPEN/);
  assert.match(repoDoc, /EXPLORE_TRIES/);
  assert.match(repoDoc, /RECENT_HALF_LIFE_MS/);
  assert.match(repoDoc, /STALE_BLOCK_MS/);
  assert.match(repoDoc, /contexts_detail/);
  assert.match(repoDoc, /win_streak/);
  assert.match(repoDoc, /explore_reason/);
  assert.match(repoDoc, /probes_due/);
  assert.match(features, /\*\*Repo agent\*\* \(3\.48\.0\)/);
  assert.match(features, /\*\*Repo agent learning\*\* \(3\.49\.0\)/);
  assert.match(features, /\*\*Repo agent package check\*\* \(3\.50\.0\)/);
  assert.match(features, /fix_workflow/);
  assert.match(features, /checkExtension/);
  assert.match(changes, /## What 3\.53\.0 changes/);
  assert.match(changes, /tools\/agent-cli\.mjs/);
  assert.match(changes, /checkExtension/);
  assert.match(changes, /fix_workflow/);
  assert.match(changelog, /## 3\.53\.0 - 2026-12-31/);
  assert.match(changelog, /1380 checks \(14 new in `tests\/round3530\.test\.js`\)/);
  assert.match(safety, /## Repo agent/);
  assert.match(safety, /windowsHide: true/);
  assert.match(safety, /cooldown/);
  assert.match(safety, /fix_workflow/);
  assert.match(safety, /fix_docs_links/);
  assert.match(safety, /Retries are damped/);
  assert.match(agentDoc, /## Repo agent \(3\.53\.0\)/);
  assert.match(agentDoc, /3\.53\.0/);
  assert.match(agentDoc, /REPO-AGENT\.md/);
  assert.match(agentDoc, /checkExtension/);
  assert.match(agentDoc, /fix_workflow/);
  assert.match(research, /# Round 3\.53\.0/);
  assert.match(research, /bandit/);
  assert.match(research, /no new web sources/);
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
  assert.equal(fs.existsSync(path.join(root, '_rel', 'rewards-automator-extension-3.49.0.zip')), false, 'the old zip is gone');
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
