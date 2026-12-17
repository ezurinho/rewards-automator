'use strict';

// Headless checks for the Rewards Automator userscript (no browser, no network):
// 1) the file parses and carries the 2.3.0 metadata;
// 2) the panel is a Shadow DOM card in the ink and brass palette (dark, no
//    gradient or glow), with the update button and a short changelog slot;
// 3) one dedicated work tab: Start opens ONE Bing tab with ?ra=work, the
//    dashboard tab never navigates, and the loop runs only in that tab;
// 4) the RGB-free card respects reduced motion.

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');
const source = fs.readFileSync(path.join(root, 'rewards-automator.user.js'), 'utf8');

test('the userscript parses and its metadata is 2.4.0', () => {
  assert.doesNotThrow(() => new Function(source));
  assert.match(source, /@version\s+2\.4\.0/);
  assert.match(source, /const VERSION = '2\.4\.0';/);
  assert.match(source, /@grant\s+GM_openInTab/);
  assert.match(source, /@match\s+https:\/\/www\.bing\.com\/\*/);
  assert.match(source, /@match\s+https:\/\/rewards\.bing\.com\/\*/);
});

test('the panel is a dark ink and brass card, not a violet gradient', () => {
  assert.match(source, /--bg:#16150f/);
  assert.match(source, /--brass:#d8a33c/);
  assert.doesNotMatch(source, /#5768f5|#7460f7|#8b5cf6/, 'the old violet gradient is gone');
  assert.doesNotMatch(source, /filter:drop-shadow\(0 4px 10px/);
  assert.match(source, /prefers-reduced-motion:reduce/);
  assert.match(source, /transition:opacity \.18s ease,transform \.18s ease/);
});

test('the card shows one meter, two phase chips and a 390px media query', () => {
  assert.match(source, /class: 'meter'/);
  assert.match(source, /class: 'phase'/);
  assert.match(source, /@media \(max-width:460px\)/);
  assert.match(source, /class: 'rail', role: 'progressbar'/);
});

test('the update button checks the GitHub release and shows one short line', () => {
  assert.match(source, /releases\/latest/);
  assert.match(source, /function shortNotes/);
  assert.match(source, /shortNotes\(data\.body\)/);
  assert.match(source, /text\.length > 150 \? text\.slice\(0, 147\)/);
  assert.match(source, /class: 'upd'/);
  assert.match(source, /class: 'changelog'/);
});

test('Start opens ONE dedicated Bing tab that is reused, never the dashboard', () => {
  assert.match(source, /const url = 'https:\/\/www\.bing\.com\/\?ra=work';/);
  assert.match(source, /GM_openInTab\(url, \{ active: false, insert: true, setParent: true \}\)/);
  assert.match(source, /function isWorkTab\(\)/);
  assert.match(source, /function adoptWorkTab\(\)/);
  // The loop only navigates the work tab; the dashboard tab leaves the page alone.
  assert.match(source, /if \(state\.workTab\) location\.assign\(buildSearchUrl\(query\)\);/);
  assert.doesNotMatch(source, /^\s*location\.assign\(buildSearchUrl\(query\)\);$/m);
  // Start in the dashboard tab returns after opening the work tab.
  assert.match(source, /if \(!state\.workTab\) \{\s*const opened = openWorkTab\(\);/);
  // The engine only advances while this tab is the work tab.
  assert.match(source, /if \(state\.running && !state\.paused && state\.workTab\) \{/);
  assert.match(source, /state\.running && state\.workTab && state\.nextAt && now >= state\.nextAt/);
  // Stopping and finishing drop the work tab flag.
  assert.match(source, /function stopRun\(\) \{\s*state\.running = false;\s*state\.workTab = false;/);
  assert.match(source, /function finishRun\(\) \{\s*state\.running = false;\s*state\.workTab = false;/);
});

test('the update button is visible, shows a short changelog and downloads the release', () => {
  assert.match(source, /class: 'upd'/);
  assert.match(source, /upd-dot/);
  assert.match(source, /role: 'status'/);
  assert.match(source, /changelog-link/);
  assert.match(source, /rewards-automator[.]user[.]js/);
  assert.match(source, /function shortNoteOf[(]/);
  assert.match(source, /setAttribute[(]'data-state', s[)]/);
});

test('the work tab handle is reused and closed on stop and finish', () => {
  assert.match(source, /let workTabHandle = null;/);
  assert.match(source, /function closeWorkTab[(]/);
  assert.match(source, /workTabHandle = GM_openInTab[(]url/);
  const n = source.split('closeWorkTab();').length - 1;
  assert.equal(n, 2, 'closeWorkTab is called on stop and on finish');
  assert.match(source, /workTabHandle && typeof workTabHandle[.]close/);
});

test('the dashboard tab hears the work tab through the ping key and channel', () => {
  assert.match(source, /ROOT_KEY \+ '_ping'/);
  assert.match(source, /new BroadcastChannel\('rewards-automator'\)/);
  assert.match(source, /function tickPing\(\)/);
  assert.match(source, /state\.workTabPing/);
});
