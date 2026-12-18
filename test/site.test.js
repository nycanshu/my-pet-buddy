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

// 4. every page is in sync: sitemap, canonical, social tags, analytics, navbar
const SITE = 'https://nycanshu.github.io/my-pet-buddy/';
const read = (f) => fs.readFileSync(path.join(DOCS, f), 'utf8');
const pages = fs.readdirSync(DOCS).filter(f => f.endsWith('.html') && f !== '404.html' && !/^google[0-9a-f]+\.html$/.test(f));
const sitemap = read('sitemap.xml');
const locs = [...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map(m => m[1]);
const urlOf = (f) => SITE + (f === 'index.html' ? '' : f);
check(pages.every(f => locs.includes(urlOf(f))) && locs.length === pages.length,
  `sitemap lists exactly the ${pages.length} pages (${pages.join(', ')})`);
check(/^Sitemap: https:\/\/nycanshu\.github\.io\/my-pet-buddy\/sitemap\.xml$/m.test(read('robots.txt')), 'robots.txt points at the sitemap');
for (const f of pages) {
  const h = read(f), url = urlOf(f);
  const meta = (attr, key) => (h.match(new RegExp(`<meta ${attr}="${key}" content="([^"]*)"`)) || [])[1];
  const problems = [];
  if (!/<title>[^<]+<\/title>/.test(h)) problems.push('title');
  if (!meta('name', 'description')) problems.push('description');
  if (!h.includes(`<link rel="canonical" href="${url}">`)) problems.push('canonical');
  if (meta('property', 'og:url') !== url) problems.push('og:url');
  if (meta('property', 'og:image') !== SITE + 'og-image.png') problems.push('og:image');
  for (const k of ['og:title', 'og:description', 'og:site_name']) if (!meta('property', k)) problems.push(k);
  for (const k of ['twitter:card', 'twitter:title', 'twitter:image']) if (!meta('name', k)) problems.push(k);
  if (!h.includes('G-56LY3LNFKC')) problems.push('analytics');
  if (!h.includes('href="site.css"')) problems.push('site.css');
  for (const link of ['href="./"', 'href="changelog.html"', 'href="privacy-policy.html"', 'github.com/nycanshu/my-pet-buddy"'])
    if (!h.slice(h.indexOf('class="nav-links"'), h.indexOf('</nav>')).includes(link)) problems.push('nav ' + link);
  check(problems.length === 0, `${f}: head + navbar in sync${problems.length ? ' — missing ' + problems.join(', ') : ''}`);
}
const nf = read('404.html');
check(/name="robots" content="noindex"/.test(nf) && !/(href|src)="(?!\/my-pet-buddy\/|https?:|#)/.test(nf), '404.html: noindex, absolute links only');

// 5. nothing internal gets published, and every local link resolves
const walk = (d) => fs.readdirSync(d, { withFileTypes: true }).flatMap(e => e.isDirectory() ? walk(path.join(d, e.name)) : [path.join(d, e.name)]);
const published = walk(DOCS).filter(f => !f.includes(`${path.sep}superpowers${path.sep}`));   // superpowers/ is gitignored
const internal = published.filter(f => /\.(md)$|\.DS_Store$/.test(f)).map(f => path.relative(DOCS, f));
check(internal.length === 0, `no internal files published${internal.length ? ' — ' + internal.join(', ') : ''}`);
const broken = [];
for (const f of [...pages, '404.html']) {
  for (const m of read(f).matchAll(/(?:href|src)="([^"#?]+)"/g)) {
    const ref = m[1];
    if (/^(https?:|mailto:)/.test(ref)) continue;
    const local = ref.replace(/^\/my-pet-buddy\//, '').replace(/^\.\/?$/, 'index.html').replace(/^\.\//, '') || 'index.html';
    if (!fs.existsSync(path.join(DOCS, local))) broken.push(`${f}: ${ref}`);
  }
}
check(broken.length === 0, `every local link and image resolves${broken.length ? ' — ' + broken.join(', ') : ''}`);

console.log(`\n${results.filter(Boolean).length}/${results.length} passed`);
process.exit(results.every(Boolean) ? 0 : 1);
