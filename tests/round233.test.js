'use strict';

// 2.33.0 checks (no browser, no network): "Puzzle it" daily card.
// Research (dwgx/bing-rewards-auto): the puzzle lives at spotlight/imagepuzzle
// and credits when the user clicks "Skip puzzle"; the solver now does that.

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');
const source = fs.readFileSync(path.join(root, 'rewards-automator.user.js'), 'utf8').replace(/\r\n/g, '\n');

const extractFn = (name) => {
  const re = new RegExp('function ' + name + '\\([^)]*\\) \\{[\\s\\S]*?\\n    \\}');
  const m = source.match(re);
  assert.ok(m, 'function ' + name + ' is in the userscript');
  return m[0];
};

function fakeDoc(html, href) {
  // Minimal DOM: just enough for querySelectorAll on button, a, [role="button"].
  const nodes = [];
  const re = /<(button|a)\b([^>]*)>([\s\S]*?)<\/\1>/gi;
  let m;
  while ((m = re.exec(html))) {
    const attrs = m[2];
    const text = m[3].replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
    const al = /aria-label="([^"]*)"/i.exec(attrs);
    nodes.push({
      textContent: text,
      getAttribute: (k) => (k === 'aria-label' ? (al ? al[1] : '') : null),
      closest: () => null,
      clicked: 0,
      click() { this.clicked += 1; },
    });
  }
  return {
    nodes,
    querySelectorAll(sel) {
      if (/button|role="button"/.test(sel) || /\ba\b/.test(sel)) return nodes;
      return [];
    },
    querySelector() { return null; },
  };
}

test('2.33.0: puzzleSkip finds the Skip puzzle button, ignores other buttons', () => {
  const fn = new Function('window', extractFn('puzzleSkip') + '\nreturn puzzleSkip;')({});
  const doc = fakeDoc('<button>Play</button><button aria-label="Skip puzzle">Skip</button><a href="/x">Next</a>');
  const skip = fn(doc, {});
  assert.ok(skip, 'finds the skip button');
  assert.equal(skip.clicked, 0);
  skip.click();
  assert.equal(skip.clicked, 1);
  const none = fn(fakeDoc('<button>Submit</button><a>Back</a>'), {});
  assert.equal(none, null);
});

test('2.33.0: isActivityPage treats a puzzle page with a Skip button as an activity', () => {
  const puzzle = fakeDoc('<button>Skip puzzle</button>');
  const src = extractFn('puzzleSkip') + '\n' + extractFn('isPuzzlePage') + '\n' + extractFn('isActivityPage');
  const fn = new Function('window', 'location', 'activityOptions', 'isPuzzlePage', 'puzzleSkip',
    src + '\nreturn isActivityPage;')({}, { href: 'https://www.bing.com/spotlight/imagepuzzle?x=1', pathname: '/spotlight/imagepuzzle' }, () => [], (d) => true, (d) => puzzle.nodes[0]);
  // isPuzzlePage uses location.href; provide it via closure
  const fn2 = new Function('location', 'doc',
    'function activityOptions(){return [];}' + extractFn('puzzleSkip') + extractFn('isPuzzlePage') + extractFn('isActivityPage') + '\nreturn isActivityPage(doc);')({ href: 'https://www.bing.com/spotlight/imagepuzzle?x=1', pathname: '/spotlight/imagepuzzle' }, puzzle);
  assert.equal(fn2, true);
  const plain = new Function('location', 'doc',
    'function activityOptions(){return [];}' + extractFn('puzzleSkip') + extractFn('isPuzzlePage') + extractFn('isActivityPage') + '\nreturn isActivityPage(doc);')({ href: 'https://www.bing.com/search?q=x', pathname: '/search' }, fakeDoc('<button>Search</button>'));
  assert.equal(plain, false);
});

test('2.33.0: solver clicks Skip puzzle once per gate and gives up after 6 tries', () => {
  const skipMt = extractFn('solveDailyActivity');
  assert.match(skipMt, /if \(isPuzzlePage\(doc\)\) \{/);
  assert.match(skipMt, /cur\.pzN <= 6/);
  assert.match(skipMt, /now - cur\.pzAt > 6000/);
  assert.match(source, /function puzzleSkip\(doc\)/);
  assert.match(source, /function isPuzzlePage\(doc\)/);
});
