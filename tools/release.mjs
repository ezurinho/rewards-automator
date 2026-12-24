#!/usr/bin/env node
// Publish a release to GitHub: tag vX.Y.Z plus the userscript and
// SHA256SUMS.txt as release assets. No dependencies. Uses the GitHub CLI (gh).
//
// Usage:
//   node tools/release.mjs --dry-run   # check the files and print the plan
//   node tools/release.mjs             # run tests, tag, push the tag, release
//   node tools/release.mjs --skip-tests
//
// The release notes come from the matching CHANGELOG.md section.

import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const args = new Set(process.argv.slice(2));
const dryRun = args.has('--dry-run');
const skipTests = args.has('--skip-tests') || dryRun;

const read = (name) => fs.readFileSync(path.join(root, name), 'utf8').replace(/\r\n/g, '\n');
const fail = (msg) => { console.error('release: ' + msg); process.exit(1); };

const script = read('rewards-automator.user.js');
const header = script.match(/^\/\/ ==UserScript==[\s\S]*?\/\/ ==\/UserScript==/);
if (!header) fail('userscript header not found');
const metaVersion = (header[0].match(/@version\s+([0-9][0-9.]*)/) || [])[1] || '';
const constVersion = (script.match(/const VERSION = '([0-9][0-9.]*)';/) || [])[1] || '';
if (!metaVersion || metaVersion !== constVersion) fail('version mismatch: header ' + metaVersion + ' vs VERSION ' + constVersion);
const version = metaVersion;
const tag = 'v' + version;

const sha = createHash('sha256').update(fs.readFileSync(path.join(root, 'rewards-automator.user.js'))).digest('hex');
const wantLine = sha + ' *rewards-automator.user.js';
if (read('SHA256SUMS.txt').trim() !== wantLine) fail('SHA256SUMS.txt is stale');
if (read('_rel/rewards-automator.user.js') !== script) fail('_rel/rewards-automator.user.js is stale');
if (read('_rel/SHA256SUMS.txt').trim() !== wantLine) fail('_rel/SHA256SUMS.txt is stale');

const changelog = read('CHANGELOG.md');
const start = changelog.indexOf('## ' + version + ' ');
if (start < 0) fail('CHANGELOG.md has no "## ' + version + '" section');
const next = changelog.indexOf('\n## ', start + 1);
const notes = changelog.slice(start, next < 0 ? changelog.length : next).trim() + '\n';
const title = 'rewards-automator ' + version;

const head = execFileSync('git', ['rev-parse', 'HEAD'], { cwd: root, encoding: 'utf8' }).trim();
const status = execFileSync('git', ['status', '--porcelain'], { cwd: root, encoding: 'utf8' }).trim();
if (status && !dryRun) fail('working tree is not clean; commit first');

const exePath = path.join(root, 'dist', 'RewardsAutomator.exe');
const hasExe = fs.existsSync(exePath);
const exeSha = hasExe ? createHash('sha256').update(fs.readFileSync(exePath)).digest('hex') : '';
const assets = ['rewards-automator.user.js', 'SHA256SUMS.txt'];
if (hasExe) assets.push('RewardsAutomator.exe');

const plan = {
  version: version,
  tag: tag,
  title: title,
  commit: head,
  assets: assets,
  sha256: sha,
  exeSha256: exeSha,
  notes: notes.split('\n')[0],
  dryRun: dryRun
};
if (dryRun) {
  console.log(JSON.stringify(plan, null, 2));
  process.exit(0);
}

if (!skipTests) {
  const tests = fs.readdirSync(path.join(root, 'tests')).filter((f) => f.endsWith('.test.js')).map((f) => path.join('tests', f));
  execFileSync(process.execPath, ['--test', ...tests], { cwd: root, stdio: 'inherit' });
}

let tagExists = false;
try {
  execFileSync('git', ['rev-parse', '-q', '--verify', 'refs/tags/' + tag], { cwd: root, stdio: 'ignore' });
  tagExists = true;
} catch (e) { tagExists = false; }
if (!tagExists) execFileSync('git', ['tag', '-a', tag, '-m', title], { cwd: root, stdio: 'inherit' });
execFileSync('git', ['push', 'origin', 'refs/tags/' + tag], { cwd: root, stdio: 'inherit' });

const notesFile = path.join(root, '.release-notes.tmp.md');
fs.writeFileSync(notesFile, notes);
try {
  const files = ['rewards-automator.user.js', 'SHA256SUMS.txt'];
  if (hasExe) files.push('dist/RewardsAutomator.exe');
  execFileSync('gh', ['release', 'create', tag, ...files, '--title', title, '--notes-file', notesFile, '--latest'], { cwd: root, stdio: 'inherit' });
} finally {
  fs.rmSync(notesFile, { force: true });
}
console.log('release: published ' + tag);
