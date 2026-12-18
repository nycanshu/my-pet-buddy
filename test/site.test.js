// Website checks. GitHub Pages serves only docs/, so the site keeps its own copy
// of the sprites in docs/pets/. These tests catch that copy drifting from pets/,
// a page pointing at a sprite that doesn't exist, and the home page's gait table
// drifting from the extension's.
//
//   node test/site.test.js
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..');
const DOCS = path.join(ROOT, 'docs');
const results = [];
const check = (pass, label) => { console.log(`${pass ? 'PASS' : 'FAIL'}  ${label}`); results.push(pass); };

// 1. docs/pets mirrors pets/ byte for byte
const sprites = fs.readdirSync(path.join(ROOT, 'pets')).filter(f => f.endsWith('.png'));
const stale = sprites.filter(f => {
  const copy = path.join(DOCS, 'pets', f);
  return !fs.existsSync(copy) || !fs.readFileSync(copy).equals(fs.readFileSync(path.join(ROOT, 'pets', f)));
});
check(stale.length === 0, `docs/pets/ matches pets/ (${sprites.length} sprites)${stale.length ? ' — stale: ' + stale.slice(0, 5).join(', ') : ''}`);

// 2. every pets/… path a page or script mentions exists
const sources = fs.readdirSync(DOCS).filter(f => /\.(html|js)$/.test(f));
const missing = [];
for (const f of sources) {
  const text = fs.readFileSync(path.join(DOCS, f), 'utf8');
  for (const m of text.matchAll(/pets\/([a-z]+-\d+(?:-walk)?\.png)/g)) {
    if (!fs.existsSync(path.join(DOCS, 'pets', m[1]))) missing.push(`${f}: ${m[1]}`);
  }
}
check(missing.length === 0, `every sprite referenced in docs/*.html|js exists${missing.length ? ' — ' + missing.join(', ') : ''}`);

// 3. the home page walks each pet at the extension's pace
const homeJs = path.join(DOCS, 'home.js');
if (fs.existsSync(homeJs)) {
  const { PetManager } = require(path.join(ROOT, 'pets.js'));
  global.window = {};
  global.document = undefined;            // home.js only defines the table when there's no DOM
  require(homeJs);
  const sitePace = global.window.MPB_PACE;
  const ids = ['cat', 'dog', 'bird', 'rabbit', 'hamster'].flatMap(s => [1, 2, 3, 4, 5, 6].map(i => `${s}-${i}`));
  const off = ids.filter(id => !sitePace || sitePace(id) !== PetManager.getPace(id));
  check(off.length === 0, `home.js pace matches pets.js for all 30 pets${off.length ? ' — ' + off.join(', ') : ''}`);
}

console.log(`\n${results.filter(Boolean).length}/${results.length} passed`);
process.exit(results.every(Boolean) ? 0 : 1);
