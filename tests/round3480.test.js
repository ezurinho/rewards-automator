'use strict';

// 3.51.0 checks (no browser, no network):
// 1) the version and the what's new list;
// 2) the repo agent core exposes the contract and starts at rate 0.5;
// 3) a success raises the rate and the score;
// 4) two failures block the pair and run_cycle skips it;
// 5) a success clears a block and the failure streak resets;
// 6) memory persists across runs and stays on the schema;
// 7) dry-run does not write files and does not change memory;
// 8) the real actions fix a repo copy and are idempotent;
// 9) the real run cycle works with the CLI and writes .agent/memory.json;
// 10) the panel, popup, docs and gates cover 3.51.0.

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

const root = path.join(__dirname, '..');
const source = fs.readFileSync(path.join(root, 'rewards-automator.user.js'), 'utf8').replace(/\r\n/g, '\n');
const ext = (f) => fs.readFileSync(path.join(root, 'extension', f), 'utf8');
const cli = path.join(root, 'tools', 'agent-cli.mjs');
const { createRepoAgent } = require('../src/35-repo-agent.js');

const NOTE = 'New in 3.51.0: repo agent: links, fading retry, explore · repo agent: zip check, workflow, explore · repo agent: header fix, cooldown, context rates, explore';

function whats() {
  const start = source.indexOf('    const WHATS_NEW = [');
  const end = source.indexOf('];', start);
  return new Function(source.slice(start, end + 2) + '\nreturn WHATS_NEW;')();
}

function memEnv(over) {
  const o = over || {};
  const files = Object.assign({}, o.files || {});
  let memRaw = o.memory == null ? null : o.memory;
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
    now: () => (o.now || Date.parse('2026-12-29T21:00:00.000Z')),
    noTests: true
  };
  return { env: env, files: files, raw: () => memRaw };
}

function copyRepo() {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'ra-repo-agent-'));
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

test('3.51.0: the version and the what\'s new list', () => {
  assert.match(source, /\/\/ @version\s+3\.51\.0/);
  assert.match(source, /const VERSION = '3\.51\.0';/);
  const w = whats();
  assert.equal(w.length, 3);
  assert.deepEqual(w.map((x) => x.v), ['3.51.0', '3.50.0', '3.49.0']);
  assert.equal(w[0].text, 'repo agent: links, fading retry, explore');
  assert.equal(w[1].text, 'repo agent: zip check, workflow, explore');
  assert.equal(w[2].text, 'repo agent: header fix, cooldown, context rates, explore');
  const note = 'New in 3.51.0: ' + w.map((x) => x.text).join(' · ');
  assert.ok(note.length <= 160, 'the note is ' + note.length + ' chars');
  assert.equal(note, NOTE);
  assert.equal(JSON.parse(ext('manifest.json')).version, '3.51.0');
  assert.match(ext('shim.js'), /globalThis\.__RA_EXT__ = '3\.51\.0';/);
  assert.match(ext('popup.html'), /<span class="sub" id="ver">v3\.51\.0<\/span>/);
  assert.match(ext('popup.js'), /let version = '3\.51\.0';/);
  assert.match(ext('popup.js'), /\{ v: '3\.51\.0', text: 'repo agent: links, fading retry, explore' \},\n  \{ v: '3\.50\.0', text: 'repo agent: zip check, workflow, explore' \},\n  \{ v: '3\.49\.0', text: 'repo agent: header fix, cooldown, context rates, explore' \}/);
  assert.match(ext('update.js'), /let version = '3\.51\.0';/);
  assert.match(ext('background.js'), /Rewards Automator 3\.51\.0 - Edge extension background/);
  assert.match(ext('bridge.js'), /Rewards Automator 3\.51\.0 - Edge extension content script/);
  assert.match(fs.readFileSync(path.join(root, 'README.md'), 'utf8'), /rewards-automator-extension-3\.51\.0\.zip/);
});

test('3.51.0: the repo agent core exposes the contract and starts at rate 0.5', () => {
  const m = memEnv();
  const agent = createRepoAgent(m.env);
  for (const name of ['observe', 'decide', 'act', 'learn', 'run_cycle', 'status']) {
    assert.equal(typeof agent[name], 'function', name + ' is a function');
  }
  assert.equal(agent.rate('fix_version'), 0.5, 'the Laplace prior starts at 0.5');
  const st = agent.status();
  assert.equal(st.hit_rate, 0);
  assert.equal(st.wins, 0);
  assert.equal(st.tries, 0);
  assert.deepEqual(st.blocked, []);
  assert.equal(st.last, null);
  assert.equal(agent.line(), 'agent: nothing to do · hit rate 0% (0/0) · 0 blocked');
  const obs = {
    version: '3.51.0',
    tests: { total: 1352, passed: 1352, failed: 0, skipped: 0, command: 'node --test tests/*.test.js' },
    checks: [
      { name: 'version', ok: false, detail: '{"bad":[{"file":"extension/shim.js","found":"3.47.0","want":"3.51.0"}]}' },
      { name: 'readme', ok: false, detail: '{"bad":["zip"]}' },
      { name: 'memory', ok: true, detail: '{"issues":[]}' },
      { name: 'docs', ok: true, detail: '{"missing":[]}' }
    ],
    ci: { state: 'success', available: true, workflows: ['check.yml'], testStep: true, browserStep: true, last: null },
    errors: [],
    deps: { manifest: false, missing: 0, outdated: 0, pinned: 0 },
    timestamp: '2026-12-29T21:00:00.000Z'
  };
  const cands = agent.decide(obs);
  assert.equal(cands.length, 3, 'fix_version, fix_readme_truth and the idle memory_health');
  assert.deepEqual(Object.keys(cands[0]).sort(), ['base', 'context', 'expected', 'id', 'kind', 'reason', 'score', 'title']);
  assert.equal(cands[0].id, 'fix_version:version');
  assert.equal(cands[0].kind, 'fix_version');
  assert.equal(cands[0].context, 'version');
  assert.equal(cands[0].title, 'fix version copy');
  assert.equal(cands[0].base, 0.95);
  assert.equal(cands[0].score, 0.5938, '0.95 * (0.25 + 0.75 * 0.5)');
  assert.equal(cands[1].id, 'fix_readme_truth:readme');
  assert.equal(cands[1].score, 0.5375, '0.86 * 0.625');
  assert.equal(cands[2].id, 'memory_health:memory');
  assert.equal(cands[2].score, 0.125, '0.2 * 0.625');
  assert.ok(cands[0].score > cands[1].score && cands[1].score > cands[2].score, 'sorted by score');
  assert.match(cands[0].reason, /version copies differ/);
  assert.equal(cands[0].expected, 'all version copies match 3.51.0');
});

test('3.51.0: a success raises the rate and the score', () => {
  const m = memEnv();
  const agent = createRepoAgent(m.env);
  const obs = {
    version: '3.51.0',
    tests: { total: 0, passed: 0, failed: 0, skipped: 0, command: 'node --test tests/*.test.js' },
    checks: [{ name: 'version', ok: false, detail: '{"bad":[]}' }],
    ci: {}, errors: [], deps: {}, timestamp: '2026-12-29T21:00:00.000Z'
  };
  const before = agent.decide(obs)[0];
  assert.equal(before.kind, 'fix_version');
  assert.equal(before.score, 0.5938);
  const st1 = agent.learn(before, { ok: true, changed: true, detail: 'updated extension/shim.js' });
  assert.equal(st1.hit_rate, 1);
  assert.equal(st1.wins, 1);
  assert.equal(st1.tries, 1);
  assert.equal(st1.per_kind.fix_version.rate, 0.6667, '(1 + 1) / (1 + 0 + 2)');
  assert.equal(st1.per_kind.fix_version.hit_rate, 1);
  assert.equal(st1.last.kind, 'fix_version');
  assert.equal(st1.last.ok, true);
  assert.equal(st1.last.detail, 'updated extension/shim.js');
  assert.equal(agent.rate('fix_version'), 0.6667);
  const after = agent.decide(obs)[0];
  assert.equal(after.kind, 'fix_version');
  assert.equal(after.score, 0.7125, '0.95 * (0.25 + 0.75 * 2/3)');
  assert.ok(after.score > before.score, 'the score goes up after a win');
  const st2 = agent.learn(after, { ok: true, changed: false, detail: 'already current' });
  assert.equal(st2.per_kind.fix_version.rate, 0.75, '(2 + 1) / (2 + 0 + 2)');
  const loss = agent.learn({ kind: 'fix_readme_truth', context: 'readme', score: 0.5375 }, { ok: false, changed: false, detail: 'could not write README.md' });
  assert.equal(loss.wins, 2);
  assert.equal(loss.tries, 3);
  assert.equal(loss.hit_rate, 0.6667);
  assert.equal(loss.per_kind.fix_readme_truth.rate, 0.3333, '(0 + 1) / (0 + 1 + 2)');
  assert.equal(loss.per_kind.fix_readme_truth.hit_rate, 0);
});

test('3.51.0: two failures block the pair and run_cycle skips it', () => {
  const tmp = copyRepo();
  try {
    const popupPath = path.join(tmp, 'extension', 'popup.js');
    const popup = fs.readFileSync(popupPath, 'utf8');
    const broken = popup.replace(/const FALLBACK_WHATS_NEW = \[[\s\S]*?\];\n/, '');
    assert.notEqual(broken, popup, 'the fallback block was removed');
    fs.writeFileSync(popupPath, broken);
    const pack = spawnSync(process.execPath, [path.join(tmp, 'tools', 'build-extension.mjs')], { cwd: tmp, encoding: 'utf8', windowsHide: true, timeout: 120000 });
    assert.equal(pack.status, 0, 'the copy rebuilds its extension package: ' + String(pack.stderr || '').slice(0, 200));
    const r1 = JSON.parse(runCli(['run', '--no-tests', '--json', '--root', tmp]));
    assert.equal(r1.chosen.kind, 'fix_whats_new');
    assert.equal(r1.result.ok, false);
    assert.match(r1.result.detail, /FALLBACK_WHATS_NEW was not found/);
    assert.equal(r1.memory.blocked.length, 0, 'one failure does not block yet');
    const r2 = JSON.parse(runCli(['run', '--no-tests', '--json', '--root', tmp]));
    assert.equal(r2.chosen.kind, 'fix_whats_new');
    assert.equal(r2.result.ok, false);
    assert.equal(r2.memory.blocked.length, 1);
    assert.deepEqual({ kind: r2.memory.blocked[0].kind, context: r2.memory.blocked[0].context, failures: r2.memory.blocked[0].failures }, { kind: 'fix_whats_new', context: 'whats_new', failures: 2 });
    const r3 = JSON.parse(runCli(['run', '--no-tests', '--json', '--root', tmp]));
    assert.equal(r3.chosen.kind, 'memory_health', 'the blocked action is skipped and the next open one runs');
    assert.equal(r3.result.ok, true);
    assert.ok(r3.candidates.some((c) => c.kind === 'fix_whats_new' && c.context === 'whats_new'), 'the blocked candidate is still in the list');
    assert.equal(r3.memory.blocked.length, 1);
    assert.equal(r3.report_line, 'agent: check memory health · hit rate 33% (1/3) · 1 blocked');
    const mem = JSON.parse(fs.readFileSync(path.join(tmp, '.agent', 'memory.json'), 'utf8'));
    assert.equal(mem.blocked.length, 1);
    assert.equal(mem.blocked[0].kind, 'fix_whats_new');
    assert.ok(mem.blocked[0].failures >= 2);
    assert.ok(mem.blocked[0].since);
    assert.equal(mem.stats.fix_whats_new.losses, 2);
    assert.equal(mem.stats.fix_whats_new.tries, 2);
    assert.equal(mem.stats.memory_health.wins, 1);
    assert.equal(mem.history.length, 3);
    assert.deepEqual(mem.history.map((h) => h.ok), [false, false, true]);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('3.51.0: a success clears a block and the failure streak resets', () => {
  const m = memEnv();
  const agent = createRepoAgent(m.env);
  const cand = { id: 'fix_version:version', kind: 'fix_version', context: 'version', title: 'fix version copy', score: 0.5938 };
  agent.learn(cand, { ok: false, changed: false, detail: 'missing files' });
  assert.equal(agent.failure_streak('fix_version', 'version'), 1);
  assert.equal(agent.status().blocked.length, 0, 'one failure is not a block');
  agent.learn(cand, { ok: false, changed: false, detail: 'missing files' });
  assert.equal(agent.failure_streak('fix_version', 'version'), 2);
  assert.equal(agent.status().blocked.length, 1);
  assert.equal(agent.status().blocked[0].failures, 2);
  const cleared = agent.learn(cand, { ok: true, changed: true, detail: 'updated src/00-header.js' });
  assert.equal(cleared.blocked.length, 0, 'a success clears the block');
  assert.equal(agent.failure_streak('fix_version', 'version'), 0);
  assert.equal(cleared.per_kind.fix_version.wins, 1);
  assert.equal(cleared.per_kind.fix_version.losses, 2);
  assert.equal(cleared.per_kind.fix_version.tries, 3);
  assert.equal(cleared.per_kind.fix_version.rate, 0.4, '(1 + 1) / (1 + 2 + 2)');
  agent.learn(cand, { ok: false, changed: false, detail: 'missing files' });
  assert.equal(agent.failure_streak('fix_version', 'version'), 1, 'the streak restarts after the success');
  assert.equal(agent.status().blocked.length, 0, 'one new failure after a success does not block');
  const other = { id: 'fix_version:ext_version', kind: 'fix_version', context: 'ext_version', title: 'fix version copy', score: 0.5938 };
  agent.learn(other, { ok: false, changed: false, detail: 'x' });
  agent.learn(other, { ok: false, changed: false, detail: 'x' });
  assert.equal(agent.status().blocked.length, 1);
  assert.equal(agent.status().blocked[0].context, 'ext_version', 'the block is per kind and context');
});

test('3.51.0: memory persists across runs and stays on the schema', async () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'ra-agent-mem-'));
  try {
    const { createAgent } = await import('../tools/agent-cli.mjs');
    const memoryFile = path.join(tmp, '.agent', 'memory.json');
    const a1 = createAgent({ root: tmp, memory: memoryFile, noTests: true });
    const c1 = { id: 'fix_version:version', kind: 'fix_version', context: 'version', title: 'fix version copy', score: 0.5938 };
    const c2 = { id: 'memory_health:memory', kind: 'memory_health', context: 'memory', title: 'check memory health', score: 0.125 };
    a1.learn(c1, { ok: true, changed: true, detail: 'updated src/00-header.js' });
    a1.learn(c2, { ok: true, changed: false, detail: 'memory is clean' });
    assert.ok(fs.existsSync(memoryFile), 'the memory file is written');
    const raw = fs.readFileSync(memoryFile, 'utf8');
    assert.ok(raw.endsWith('\n'));
    const saved = JSON.parse(raw);
    assert.deepEqual(Object.keys(saved), ['version', 'stats', 'blocked', 'history']);
    assert.equal(saved.version, 1);
    assert.deepEqual(Object.keys(saved.history[0]).sort(), ['context', 'detail', 'kind', 'ok', 'score', 'ts']);
    assert.equal(fs.readdirSync(path.join(tmp, '.agent')).filter((f) => f.includes('.tmp')).length, 0, 'no temp file is left');
    const a2 = createAgent({ root: tmp, memory: memoryFile, noTests: true });
    const st = a2.status();
    assert.equal(st.wins, 2);
    assert.equal(st.tries, 2);
    assert.equal(st.hit_rate, 1);
    assert.equal(st.per_kind.fix_version.wins, 1);
    assert.equal(st.per_kind.memory_health.tries, 1);
    assert.equal(st.last.kind, 'memory_health');
    assert.equal(st.last.detail, 'memory is clean');
    assert.equal(a2.line(), 'agent: check memory health · hit rate 100% (2/2) · 0 blocked');
    const a3 = createAgent({ root: tmp, memory: memoryFile, noTests: true });
    for (let i = 0; i < 205; i += 1) a3.learn({ kind: 'memory_health', context: 'memory', score: 0.125 }, { ok: true, changed: false, detail: 'run ' + i });
    const capped = JSON.parse(fs.readFileSync(memoryFile, 'utf8'));
    assert.equal(capped.history.length, 200, 'the history keeps the newest 200 entries');
    assert.equal(capped.history[199].detail, 'run 204');
    assert.equal(capped.history[0].detail, 'run 5');
    assert.equal(capped.stats.memory_health.tries, 206);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('3.51.0: dry-run does not write files and does not change memory', () => {
  const tmp = copyRepo();
  try {
    const shimPath = path.join(tmp, 'extension', 'shim.js');
    const before = fs.readFileSync(shimPath, 'utf8');
    fs.writeFileSync(shimPath, before.replace("globalThis.__RA_EXT__ = '3.51.0';", "globalThis.__RA_EXT__ = '3.47.0';"));
    const dry = JSON.parse(runCli(['run', '--dry-run', '--json', '--no-tests', '--root', tmp]));
    assert.equal(dry.chosen.kind, 'fix_version');
    assert.equal(dry.chosen.context, 'version');
    assert.equal(dry.result, null);
    assert.equal(dry.report_line, 'agent: fix version copy · hit rate 0% (0/0) · 0 blocked');
    assert.match(fs.readFileSync(shimPath, 'utf8'), /__RA_EXT__ = '3\.47\.0'/, 'dry-run did not edit the file');
    assert.equal(fs.existsSync(path.join(tmp, '.agent', 'memory.json')), false, 'dry-run did not write the memory file');
    assert.equal(dry.memory.hit_rate, 0);
    assert.equal(dry.memory.blocked.length, 0);
    const real = JSON.parse(runCli(['run', '--json', '--no-tests', '--root', tmp]));
    assert.equal(real.chosen.kind, 'fix_version');
    assert.equal(real.result.ok, true);
    assert.equal(real.result.changed, true);
    assert.match(fs.readFileSync(shimPath, 'utf8'), /__RA_EXT__ = '3\.51\.0'/, 'the real run fixed the file');
    const mem = JSON.parse(fs.readFileSync(path.join(tmp, '.agent', 'memory.json'), 'utf8'));
    assert.equal(mem.history.length, 1);
    assert.equal(mem.history[0].kind, 'fix_version');
    assert.equal(mem.history[0].ok, true);
    assert.equal(mem.stats.fix_version.wins, 1);
    assert.equal(real.report_line, 'agent: fix version copy · hit rate 100% (1/1) · 0 blocked');
    const dry2 = JSON.parse(runCli(['run', '--dry-run', '--json', '--no-tests', '--root', tmp]));
    assert.equal(dry2.chosen.kind, 'memory_health', 'dry-run sees the fixed repo and picks the idle action');
    assert.equal(dry2.memory.hit_rate, 1);
    assert.equal(dry2.report_line, 'agent: check memory health · hit rate 100% (1/1) · 0 blocked');
    assert.equal(JSON.parse(fs.readFileSync(path.join(tmp, '.agent', 'memory.json'), 'utf8')).history.length, 1, 'dry-run did not learn');
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('3.51.0: the real actions fix a repo copy and are idempotent', async () => {
  const tmp = copyRepo();
  try {
    const { createAgent } = await import('../tools/agent-cli.mjs');
    const read = (rel) => fs.readFileSync(path.join(tmp, rel), 'utf8');
    const write = (rel, text) => fs.writeFileSync(path.join(tmp, rel), text);
    write('extension/shim.js', read('extension/shim.js').replace("globalThis.__RA_EXT__ = '3.51.0';", "globalThis.__RA_EXT__ = '3.40.0';"));
    write('extension/popup.js', read('extension/popup.js').replace("text: 'repo agent: header fix, cooldown, context rates, explore'", "text: 'old note'"));
    write('README.md', read('README.md')
      .replace('rewards-automator-extension-3.51.0.zip', 'rewards-automator-extension-3.40.0.zip')
      .replace('The latest round is 3.51.0.', 'The latest round is 3.40.0.')
      .replace('metadata 3.51.0', 'metadata 3.40.0')
      .replace('1352 checks across', '1000 checks across')
      .replace('from 2.40.0 to 3.51.0', 'from 2.40.0 to 3.40.0'));
    fs.rmSync(path.join(tmp, 'docs', 'research', 'round-3.51.0.md'));
    write('docs/SAFETY.md', '- La función de prueba.\n' + read('docs/SAFETY.md'));
    write('rewards-automator.user.js', read('rewards-automator.user.js') + '// repo-agent-stale\n');
    write('_rel/rewards-automator.user.js', read('_rel/rewards-automator.user.js') + '// repo-agent-stale\n');
    fs.mkdirSync(path.join(tmp, '.agent'), { recursive: true });
    write('.agent/memory.json', '{bad');
    const agent = createAgent({ root: tmp, noTests: true });
    const obs0 = agent.observe();
    const failing = obs0.checks.filter((c) => !c.ok).map((c) => c.name);
    for (const name of ['version', 'whats_new', 'build', 'checksums', 'readme', 'docs', 'english', 'memory']) {
      assert.ok(failing.includes(name), name + ' fails before the fixes');
    }
    const done = [];
    let report = null;
    for (let i = 0; i < 14; i += 1) {
      report = agent.run_cycle({});
      assert.ok(report.chosen, 'cycle ' + i + ' has a chosen action');
      assert.equal(report.result.ok, true, report.chosen.kind + ' should succeed: ' + report.result.detail);
      done.push(report.chosen.kind);
      if (report.chosen.kind === 'memory_health' && report.result.changed === false) break;
    }
    for (const kind of ['fix_version', 'rebuild_userscript', 'refresh_extension', 'fix_readme_truth', 'fix_whats_new', 'fix_english', 'add_research_note']) {
      assert.ok(done.includes(kind), kind + ' ran in the loop: ' + done.join(', '));
    }
    assert.equal(done[done.length - 1], 'memory_health');
    assert.match(read('extension/shim.js'), /__RA_EXT__ = '3\.51\.0'/);
    assert.match(read('extension/popup.js'), /const FALLBACK_WHATS_NEW = \[\n  \{ v: '3\.51\.0', text: 'repo agent: links, fading retry, explore' \},\n  \{ v: '3\.50\.0', text: 'repo agent: zip check, workflow, explore' \},\n  \{ v: '3\.49\.0', text: 'repo agent: header fix, cooldown, context rates, explore' \}\n\];/);
    const readme = read('README.md');
    assert.ok(readme.includes('rewards-automator-extension-3.51.0.zip'));
    assert.ok(readme.includes('The latest round is 3.51.0.'));
    assert.ok(readme.includes('metadata 3.51.0'));
    assert.ok(readme.includes('1352 checks across'));
    assert.ok(readme.includes('from 2.40.0 to 3.51.0'));
    const note = read('docs/research/round-3.51.0.md');
    assert.match(note, /^# Round 3\.51\.0 — repo agent/);
    assert.match(note, /Written by the repo agent because the round research note was missing\./);
    assert.match(note, /- Version: 3\.51\.0/);
    assert.match(note, /- Command: `node --test tests\/\*\.test\.js`/);
    assert.ok(!/función|La /.test(read('docs/SAFETY.md')), 'the Spanish words are replaced');
    assert.ok(!read('rewards-automator.user.js').includes('// repo-agent-stale'));
    const obs1 = agent.observe();
    const left = obs1.checks.filter((c) => !c.ok).map((c) => c.name);
    assert.deepEqual(left, [], 'every check passes after the fixes: ' + JSON.stringify(obs1.checks.filter((c) => !c.ok)));
    const pack = agent.act({ kind: 'refresh_extension', context: '' }, { dryRun: false });
    assert.equal(pack.ok, true);
    assert.equal(pack.changed, false, 'fix_whats_new already rebuilt the zip with the fixed popup');
    const again = {};
    for (const kind of ['fix_version', 'rebuild_userscript', 'refresh_extension', 'fix_readme_truth', 'fix_whats_new', 'fix_english', 'add_research_note', 'memory_health']) {
      again[kind] = agent.act({ kind: kind, context: kind === 'fix_version' ? 'version' : '' }, { dryRun: false });
      assert.equal(again[kind].ok, true, kind + ' ok');
      assert.equal(again[kind].changed, false, kind + ' is idempotent: ' + again[kind].detail);
    }
    const st = agent.status();
    assert.ok(st.tries >= 8);
    assert.ok(st.blocked.length === 0, 'no action is blocked on the clean repo');
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('3.51.0: the real run cycle works with the CLI and writes .agent/memory.json', () => {
  const tmp = copyRepo();
  try {
    const out = runCli(['run', '--no-tests', '--json', '--root', tmp]);
    const report = JSON.parse(out);
    assert.equal(report.chosen.kind, 'memory_health');
    assert.equal(report.result.ok, true);
    assert.equal(report.result.changed, false);
    assert.equal(report.report_line, 'agent: check memory health · hit rate 100% (1/1) · 0 blocked');
    const memPath = path.join(tmp, '.agent', 'memory.json');
    assert.ok(fs.existsSync(memPath), '.agent/memory.json is written');
    const mem = JSON.parse(fs.readFileSync(memPath, 'utf8'));
    assert.equal(mem.version, 1);
    assert.equal(mem.stats.memory_health.wins, 1);
    assert.equal(mem.stats.memory_health.tries, 1);
    assert.equal(mem.history.length, 1);
    assert.equal(mem.history[0].ok, true);
    assert.equal(mem.history[0].detail, 'memory is clean');
    assert.ok(report.observation.checks.length >= 9);
    assert.ok(report.observation.checks.every((c) => c.ok), 'all checks pass on the repo copy');
    assert.equal(report.observation.version, '3.51.0');
    const st = JSON.parse(runCli(['status', '--json', '--root', tmp]));
    assert.equal(st.hit_rate, 1);
    assert.equal(st.wins, 1);
    assert.equal(st.tries, 1);
    assert.equal(st.line, report.report_line);
    assert.equal(st.memory_file, '.agent/memory.json');
    assert.equal(st.last.kind, 'memory_health');
    const reset = JSON.parse(runCli(['reset-memory', '--json', '--root', tmp]));
    assert.equal(reset.ok, true);
    assert.match(reset.archived, /^\.agent\/memory\.archive-[0-9TZ-]+\.json$/);
    assert.ok(fs.existsSync(path.join(tmp, reset.archived)), 'the old memory is archived');
    const fresh = JSON.parse(fs.readFileSync(memPath, 'utf8'));
    assert.deepEqual(fresh, { version: 1, stats: {}, blocked: [], history: [] });
    const dry = JSON.parse(runCli(['run', '--dry-run', '--json', '--no-tests', '--root', tmp]));
    assert.equal(dry.report_line, 'agent: check memory health · hit rate 0% (0/0) · 0 blocked');
    assert.deepEqual(JSON.parse(fs.readFileSync(memPath, 'utf8')), fresh, 'dry-run leaves the fresh memory alone');
    const realMem = path.join(root, '.agent', 'memory.json');
    assert.ok(fs.existsSync(realMem), 'the repo ships .agent/memory.json');
    const committed = JSON.parse(fs.readFileSync(realMem, 'utf8'));
    assert.equal(committed.version, 1);
    assert.ok(committed.stats && typeof committed.stats === 'object');
    assert.ok(Array.isArray(committed.blocked) && Array.isArray(committed.history));
    assert.ok(committed.history.length >= 1);
    const realSt = JSON.parse(runCli(['status', '--json']));
    assert.match(realSt.line, /^agent: .+ · hit rate \d+% \(\d+\/\d+\) · \d+ blocked$/);
    const realDry = JSON.parse(runCli(['run', '--dry-run', '--json', '--no-tests']));
    assert.ok(realDry.observation.checks.length >= 9);
    assert.equal(realDry.observation.checks.filter((c) => !c.ok).length, 0, 'the real repo passes every check');
    assert.equal(fs.readFileSync(realMem, 'utf8'), JSON.stringify(committed, null, 2) + '\n', 'dry-run does not change the repo memory');
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('3.51.0: the panel, popup, docs and gates cover 3.51.0', () => {
  assert.match(source, /function createRepoAgent\(env\) \{/);
  assert.match(source, /const RepoAgent = \(typeof window !== 'undefined' && typeof GM_getValue === 'function'\) \? createRepoAgent\(\{/);
  assert.match(source, /ra_repo_agent_mem_v1/);
  assert.match(source, /'\.repoline\{margin:8px 14px 0;[^']*background:var\(--ink\);color:var\(--brass-ink\)/);
  assert.match(source, /'\.card\[data-ui="simple"\] \.repoline\{display:block\}'/);
  assert.match(source, /const repoLine = el\('p', \{ class: 'repoline', id: 'repoAgentLine', text: 'agent: nothing to do · hit rate 0% \(0\/0\) · 0 blocked' \}\);/);
  assert.match(source, /function paintRepoAgent\(\) \{/);
  assert.match(source, /paintWeekRecap\(\);\n        paintRepoAgent\(\);/);
  assert.match(source, /RepoAgent\.maybe_run\(\)/);
  assert.match(source, /repoAgent: \(typeof RepoAgent !== 'undefined' && RepoAgent\) \? \(function \(\) \{/);
  assert.match(source, /repoAgent: RepoAgent,/);
  assert.match(ext('popup.html'), /<p class="repoline" id="repoLine" aria-label="Repo agent">agent: nothing to do · hit rate 0% \(0\/0\) · 0 blocked<\/p>/);
  assert.match(ext('popup.css'), /\.repoline \{[^}]*background: var\(--ink\); color: var\(--brass-ink\)/);
  assert.match(ext('popup.js'), /const ra = st && st\.repoAgent \? st\.repoAgent : null;\n  const repoLine = \$\('repoLine'\);/);
  const readme = fs.readFileSync(path.join(root, 'README.md'), 'utf8');
  const repoDoc = fs.readFileSync(path.join(root, 'docs', 'REPO-AGENT.md'), 'utf8');
  const features = fs.readFileSync(path.join(root, 'docs', 'features.md'), 'utf8');
  const changes = fs.readFileSync(path.join(root, 'docs', 'changes.md'), 'utf8');
  const changelog = fs.readFileSync(path.join(root, 'CHANGELOG.md'), 'utf8');
  const safety = fs.readFileSync(path.join(root, 'docs', 'SAFETY.md'), 'utf8');
  const agentDoc = fs.readFileSync(path.join(root, 'docs', 'AGENT.md'), 'utf8');
  const research = fs.readFileSync(path.join(root, 'docs', 'research', 'round-3.51.0.md'), 'utf8');
  assert.match(readme, /## Repo agent/);
  assert.match(readme, /node tools\/agent-cli\.mjs run/);
  assert.match(readme, /node tools\/agent-cli\.mjs run --dry-run --json/);
  assert.match(readme, /node tools\/agent-cli\.mjs status/);
  assert.match(readme, /node tools\/agent-cli\.mjs reset-memory/);
  assert.match(readme, /\.agent\/memory\.json/);
  assert.match(readme, /agent: check memory health · hit rate 100% \(1\/1\) · 0 blocked/);
  assert.match(readme, /docs\/REPO-AGENT\.md/);
  assert.match(repoDoc, /OBSERVE/);
  assert.match(repoDoc, /DECIDE/);
  assert.match(repoDoc, /ACT/);
  assert.match(repoDoc, /LEARN/);
  assert.match(repoDoc, /\(wins \+ 1\) \/ \(wins \+ losses \+ 2\)/);
  assert.match(repoDoc, /base \* \(0\.25 \+ 0\.75 \* rate\(kind\)\)/);
  assert.match(repoDoc, /node tools\/agent-cli\.mjs run/);
  assert.match(repoDoc, /\.agent\/memory\.json/);
  assert.match(repoDoc, /failed twice/);
  assert.match(features, /\*\*Repo agent\*\* \(3\.48\.0\)/);
  assert.match(features, /ra_repo_agent_mem_v1/);
  assert.match(changes, /## What 3\.51\.0 changes/);
  assert.match(changes, /tools\/agent-cli\.mjs/);
  assert.match(changelog, /## 3\.51\.0 - 2026-12-30/);
  assert.match(changelog, /1352 checks \(14 new in `tests\/round3510\.test\.js`\)/);
  assert.match(safety, /## Repo agent/);
  assert.match(safety, /windowsHide: true/);
  assert.match(agentDoc, /## Repo agent \(3\.51\.0\)/);
  assert.match(agentDoc, /REPO-AGENT\.md/);
  assert.match(research, /# Round 3\.51\.0/);
  assert.match(research, /no new web sources/);
  assert.match(research, /quota/);
  assert.match(readme, /rewards-automator-extension-3\.51\.0\.zip/);
  assert.match(readme, /The latest round is 3\.51\.0\./);
  assert.match(readme, /1352 checks/);
  assert.match(readme, /metadata 3\.51\.0/);
  assert.match(readme, /from 2\.40\.0 to 3\.51\.0/);
  const agentGate = fs.readFileSync(path.join(root, 'tools', 'agent-gate.mjs'), 'utf8');
  const popupGate = fs.readFileSync(path.join(root, 'tools', 'popup-gate.mjs'), 'utf8');
  const render = fs.readFileSync(path.join(root, 'tools', 'render.mjs'), 'utf8');
  assert.match(agentGate, /A\.version === '3\.51\.0'/);
  assert.match(agentGate, /wWhats === '3\.51\.0:repo agent: links, fading retry, explore\|3\.50\.0:repo agent: zip check, workflow, explore\|3\.49\.0:repo agent: header fix, cooldown, context rates, explore'/);
  assert.match(agentGate, /add\('repoAgentLine'/);
  assert.match(popupGate, /payload\.version === '3\.51\.0'/);
  assert.match(popupGate, /payload\.whatsNew\[0\]\.v === '3\.51\.0' && payload\.whatsNew\[0\]\.text === 'repo agent: links, fading retry, explore'/);
  assert.match(popupGate, /add\('popupRepoAgent'/);
  assert.match(render, /ra_whatsnew_v1: JSON\.stringify\('3\.51\.0'\)/);
  assert.match(render, /New in 3\.51\.0: repo agent: links, fading retry, explore · repo agent: zip check, workflow, explore · repo agent: header fix, cooldown, context rates, explore/);
  const ag = JSON.parse(fs.readFileSync(path.join(root, 'agent-gate.json'), 'utf8'));
  const pg = JSON.parse(fs.readFileSync(path.join(root, 'popup-gate.json'), 'utf8'));
  assert.equal(ag.version, '3.51.0');
  assert.equal(ag.ok, true);
  assert.equal(ag.checks.find((c) => c.name === 'repoAgentLine').ok, true);
  assert.equal(pg.version, '3.51.0');
  assert.equal(pg.ok, true);
  assert.equal(pg.checks.find((c) => c.name === 'popupRepoAgent').ok, true);
  const zip = path.join(root, '_rel', 'rewards-automator-extension-3.51.0.zip');
  assert.ok(fs.existsSync(zip), '_rel has the 3.51.0 extension zip');
  assert.equal(fs.existsSync(path.join(root, '_rel', 'rewards-automator-extension-3.48.0.zip')), false, 'the old zip is gone');
  const sums = fs.readFileSync(path.join(root, 'SHA256SUMS.txt'), 'utf8');
  assert.match(sums, /rewards-automator-extension-3\.51\.0\.zip/);
  assert.equal(fs.readFileSync(path.join(root, '_rel', 'SHA256SUMS.txt'), 'utf8'), sums, '_rel sums match');
  assert.equal(fs.readFileSync(path.join(root, '_rel', 'rewards-automator.user.js'), 'utf8'), source, '_rel userscript is current');
  assert.equal(ext('rewards-automator.user.js'), source, 'the extension carries the same userscript');
  const note = 'New in 3.51.0: ' + whats().map((w) => w.text).join(' · ');
  assert.ok(note.length <= 160, 'the note is ' + note.length + ' characters (3 lines at 270px)');
  assert.equal(note, NOTE);
});
