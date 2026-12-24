'use strict';

// 2.96.0 checks (no browser, no network):
// 1) a Daily set card link that matches the first selector and the extra
//    selector is one card, not two (the dashboard card href has rnoreward=1
//    and its text glues "10Completed" with no space);
// 2) a status word glued to the points badge still counts as done;
// 3) version pins.

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');
const source = fs.readFileSync(path.join(root, 'rewards-automator.user.js'), 'utf8').replace(/\r\n/g, '\n');

const extractFn = (name) => {
  const re = new RegExp('(?:async )?function ' + name + '\\([^)]*\\) \\{[\\s\\S]*?\\n    \\}');
  const m = source.match(re);
  assert.ok(m, 'function ' + name + ' is in the userscript');
  return m[0];
};

const fns = new Function(
  extractFn('dailySetTitleOf') + '\n' + extractFn('dailySetSlug') + '\n' + extractFn('inDailySetBox') + '\n' + extractFn('dailySetCardsFromLinks') +
  '\nreturn { dailySetTitleOf: dailySetTitleOf, dailySetCardsFromLinks: dailySetCardsFromLinks };'
)();

const mkCard = (title, desc, badge, href) => ({
  textContent: title + desc + badge + 'Completed',
  getAttribute: (k) => (k === 'href' ? href : null),
  closest: () => null,
  querySelector: (sel) => {
    if (/line-clamp|text-body1Strong|text-body2/.test(sel)) return { textContent: title };
    if (/caption1|text-metadata/.test(sel)) return { textContent: badge };
    return null;
  }
});

test('2.96.0: a Daily set card link that matches twice is one card', () => {
  const href = 'https://www.bing.com/search?q=Sport+Events+near+me&form=ML2X9F&OCID=ML2X9F&PUBL=RewardsDO&CREA=ML2X9F&rnoreward=1&filters=BTEPOKey%3A%22REWARDSQUIZ_DailySet_UrlOffer%22';
  const card = mkCard('Upcoming sporting events', 'Sports events to watch: live, loud, and legendary.', '10', href);
  const doc = { querySelectorAll: () => [card] };
  const cards = fns.dailySetCardsFromLinks(doc);
  assert.equal(cards.length, 1, 'one link is one card');
  assert.equal(cards[0].id, 'upcoming-sporting-events');
  assert.equal(cards[0].title, 'Upcoming sporting events');
  assert.equal(cards[0].points, 10);
  assert.equal(cards[0].done, true, 'the glued Completed mark counts as done');
  assert.equal(cards[0].href, href);
});

test('2.96.0: two different card links stay two cards', () => {
  const a = mkCard('Upcoming sporting events', 'Sports events to watch: live, loud, and legendary.', '10', 'https://www.bing.com/search?q=Sport+Events+near+me&rnoreward=1');
  const b = mkCard('Daily poll', 'Pick your preference and see how you compare', '10', 'https://www.bing.com/rewards/checkuser?rabruid=0&ru=%2Fsearch%3Fq%3Dspices%26rnoreward%3D1');
  const doc = { querySelectorAll: () => [a, b] };
  const cards = fns.dailySetCardsFromLinks(doc);
  assert.equal(cards.length, 2);
  assert.deepEqual(cards.map((c) => c.id), ['upcoming-sporting-events', 'daily-poll']);
  assert.ok(cards.every((c) => c.done === true));
});

test('2.96.0: dailySetTitleOf splits a glued points badge and status word', () => {
  const info = fns.dailySetTitleOf('Upcoming sporting eventsSports events to watch: live, loud, and legendary.10Completed');
  assert.ok(info, 'the glued card text is read');
  assert.equal(info.points, 10);
  assert.equal(info.title, 'Upcoming sporting eventsSports events to watch: live, loud, ');
  assert.equal(fns.dailySetTitleOf('Daily pollPick your preference and see how you compare10Completed').points, 10);
  assert.deepEqual(fns.dailySetTitleOf('Warpspeed quiz 3 answers 30 pts done'), { id: 'warpspeed-quiz', title: 'Warpspeed quiz', points: 30 });
});

test('2.96.0: the done mark reads a status word glued to the badge', () => {
  assert.match(source, /if \(out\.some\(function \(c\) \{ return c && c\.href === href; \}\)\) continue;/);
  assert.match(source, /const done = \/\(\?:\^\|\[\^a-z\]\)\(\?:completed\|done\)\(\?:\[\^a-z\]\|\$\)\/i\.test\(text\) \|\| \/\[\\u2713\\u2714\]\/\.test\(text\);/);
  assert.match(source, /done = \/\(\?:\^\|\[\^a-z\]\)\(\?:completed\|done\)\(\?:\[\^a-z\]\|\$\)\/i\.test\(String\(a\.textContent \|\| ''\)\) \|\| \/\[\\u2713\\u2714\]\/\.test\(String\(a\.textContent \|\| ''\)\);/);
});

test('2.96.0: version pins', () => {
  assert.match(source, /@version\s+2\.96\.0/);
  assert.match(source, /const VERSION = '2\.96\.0';/);
});
