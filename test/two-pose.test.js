// Two-pose sprite tests for the browser extension.
//
//   node test/two-pose.test.js
//
// There is no bundler or DOM here, so this stubs just enough of document,
// chrome.* and Image to run the REAL pets.js + content.js render path. The
// Image probe resolves against the actual pets/ folder, so these tests fail
// if an expected sprite is missing. chrome.storage.sync.get is deliberately
// async, matching Chrome — content.js defines helpers below that callback and
// relies on it not firing synchronously.
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..');

function mkEl(tag) {
  const el = {
    tagName: tag, _children: [], _html: '', id: '', className: '', dataset: {},
    style: { cssText: '', setProperty(k,v){ this[k]=v; } },
    classList: {
      _s: new Set(),
      add(...c){ c.forEach(x=>this._s.add(x)); },
      remove(...c){ c.forEach(x=>this._s.delete(x)); },
      contains(c){ return this._s.has(c); },
      toggle(c,f){ f ? this._s.add(c) : this._s.delete(c); }
    },
    appendChild(c){ this._children.push(c); c._parent = el; return c; },
    remove(){}, addEventListener(){}, removeEventListener(){},
    getBoundingClientRect: () => ({left:0,top:0,width:60,height:60,right:60,bottom:60}),
    set innerHTML(v){
      this._html = v;
      // only need <img class="pet-image">
      if (/class="pet-image"/.test(v)) { this._img = mkEl('img'); this._img.className='pet-image'; }
      if (/class="pet-image-container"/.test(v)) {
        this._cont = mkEl('div'); this._cont.className='pet-image-container';
        if (this._img) this._cont.appendChild(this._img);
      }
    },
    get innerHTML(){ return this._html; },
    querySelector(sel){
      if (sel === '.pet-image') return findDeep(el, e=>e.className && e.className.includes('pet-image') && e.tagName==='img');
      if (sel === '.pet-image-container') return findDeep(el, e=>e.className==='pet-image-container');
      if (sel === '.my-pet-animal') return findDeep(el, e=>e.className && e.className.includes('my-pet-animal'));
      return null;
    },
    querySelectorAll(sel){
      const out=[]; walk(el, e=>{ if (e.className && e.className.includes(sel.replace('.',''))) out.push(e); });
      return out;
    }
  };
  return el;
}
function walk(el, fn){ (el._children||[]).forEach(c=>{ fn(c); walk(c,fn); });
  if (el._cont){ fn(el._cont); walk(el._cont,fn); } if (el._img) fn(el._img); }
function findDeep(el, pred){ let r=null; walk(el,e=>{ if(!r&&pred(e)) r=e; }); return r; }

const head = mkEl('head'), body = mkEl('body');
global.document = {
  createElement: mkEl,
  getElementById: () => null,
  head, body,
  querySelector: (s) => body.querySelector(s),
  addEventListener(){}
};
global.window = {}; global.matchMedia = () => ({matches:false, addEventListener(){}});
global.requestAnimationFrame = () => 0;
global.setInterval = ()=>0;

let STATE = {};
global.chrome = {
  runtime: { getURL: (p) => 'chrome-extension://test/' + p },
  storage: { sync: { get: (keys, cb) => setImmediate(() => cb(STATE)), set(){} }, onChanged: { addListener(){} } }
};
// Image probe resolves against the real filesystem. HIDDEN simulates a missing
// sprite, so the static-pet path stays covered once every real pet is animated.
let HIDDEN = new Set();
global.Image = class {
  set src(u){
    const rel = u.replace('chrome-extension://test/','');
    const ok = !HIDDEN.has(rel) && fs.existsSync(path.join(ROOT, rel));
    process.nextTick(() => ok ? this.onload && this.onload() : this.onerror && this.onerror());
  }
};

function run(label, state, expect, hidden = []) {
  // fresh module state each run
  for (const k of Object.keys(require.cache)) delete require.cache[k];
  body._children = []; global.window = {};
  STATE = state; HIDDEN = new Set(hidden);
  const petsSrc = fs.readFileSync(path.join(ROOT,'pets.js'),'utf8');
  const contentSrc = fs.readFileSync(path.join(ROOT,'content.js'),'utf8');
  eval(petsSrc + '\nglobal.PetManager = PetManager;\n');
  eval(contentSrc);
  return new Promise(res => setTimeout(() => {
    const container = body._children[0];
    const pet = container && container._children[0];
    const img = pet && pet.querySelector('.pet-image');
    const got = {
      rendered: !!pet,
      src: img ? img.src.replace('chrome-extension://test/','') : null,
      animated: pet ? pet.classList.contains('my-pet-animated') : false,
      flipped: pet ? pet.classList.contains('my-pet-face-left') : false
    };
    const pass = Object.entries(expect).every(([k,v]) => got[k] === v);
    console.log(`${pass?'PASS':'FAIL'}  ${label}`);
    if (!pass) console.log(`        expected ${JSON.stringify(expect)}\n        got      ${JSON.stringify(got)}`);
    res(pass);
  // Settle after storage (setImmediate) and the walk probe (nextTick): a bare
  // setTimeout can fire before setImmediate in Node and catch the stay pose.
  }, 20));
}

(async () => {
  const base = {'my-pet-enabled':true,'my-pet-selections':['dog'],'my-pet-y-position':0,'my-pet-speed':10};
  const results = [];
  results.push(await run('dog + dog-8 + parade  -> walk asset, animated, not flipped',
    {...base,'my-pet-selected-cat':'dog-8','my-pet-motion-mode':'parade'},
    {rendered:true, src:'pets/dog-8-walk.png', animated:true, flipped:false}));
  results.push(await run('dog + dog-8 + left    -> stay asset, animated, not flipped',
    {...base,'my-pet-selected-cat':'dog-8','my-pet-motion-mode':'left'},
    {rendered:true, src:'pets/dog-8.png', animated:true, flipped:false}));
  results.push(await run('dog + dog-8 + right   -> stay asset, animated, FLIPPED',
    {...base,'my-pet-selected-cat':'dog-8','my-pet-motion-mode':'right'},
    {rendered:true, src:'pets/dog-8.png', animated:true, flipped:true}));
  results.push(await run('pet without -walk.png -> static pet, NOT animated (keeps CSS bob)',
    {...base,'my-pet-selected-cat':'dog-2','my-pet-motion-mode':'parade'},
    {rendered:true, src:'pets/dog-2.png', animated:false, flipped:false},
    ['pets/dog-2-walk.png']));
  results.push(await run('dog + dog-1 + parade  -> walk asset (sleeping pet wakes to trot)',
    {...base,'my-pet-selected-cat':'dog-1','my-pet-motion-mode':'parade'},
    {rendered:true, src:'pets/dog-1-walk.png', animated:true, flipped:false}));
  results.push(await run('dog + dog-1 + right   -> sleeping stay pose, FLIPPED',
    {...base,'my-pet-selected-cat':'dog-1','my-pet-motion-mode':'right'},
    {rendered:true, src:'pets/dog-1.png', animated:true, flipped:true}));
  results.push(await run('hamster type renders  -> previously undefined, must not bail',
    {...base,'my-pet-selections':['hamster'],'my-pet-selected-cat':'hamster-2','my-pet-motion-mode':'left'},
    {rendered:true, src:'pets/hamster-2.png', flipped:false}));
  // Every pet in the picker ships both poses: walk while parading.
  for (const type of ['cat','dog','bird','rabbit','hamster']) {
    for (let i = 1; i <= 6; i++) {
      const id = `${type}-${i}`;
      results.push(await run(`${id.padEnd(10)} + parade -> walk asset`,
        {...base,'my-pet-selections':[type],'my-pet-selected-cat':id,'my-pet-motion-mode':'parade'},
        {rendered:true, src:`pets/${id}-walk.png`, animated:true}));
    }
  }
  // The stay pose is set without a probe, so a missing file would only show as
  // a broken image on the page. Check every pet ships one, and that it animates.
  for (const type of ['cat','dog','bird','rabbit','hamster']) {
    for (let i = 1; i <= 6; i++) {
      const file = path.join(ROOT, 'pets', `${type}-${i}.png`);
      const buf = fs.existsSync(file) ? fs.readFileSync(file) : null;
      const pass = !!buf && buf.includes('acTL');      // APNG animation control chunk
      console.log(`${pass?'PASS':'FAIL'}  ${`${type}-${i}`.padEnd(10)} stay     -> pets/${type}-${i}.png exists and is animated`);
      results.push(pass);
    }
  }
  // Parade pace follows the gait each pet was drawn with.
  const { PetManager: PM, GAIT_PACE } = require(path.join(ROOT, 'pets.js'));
  for (const [id, gait] of [['cat-1','walk'],['cat-5','waddle'],['dog-8','walk'],['bird-2','fly'],
                            ['bird-5','glide'],['rabbit-5','hop'],['hamster-3','walk'],['hamster-4','waddle']]) {
    const pass = PM.getPace(id) === GAIT_PACE[gait];
    console.log(`${pass?'PASS':'FAIL'}  ${id.padEnd(10)} pace     -> ${gait} (${GAIT_PACE[gait]} widths/s)`);
    results.push(pass);
  }
  console.log(`\n${results.filter(Boolean).length}/${results.length} passed`);
  process.exit(results.every(Boolean) ? 0 : 1);
})();
