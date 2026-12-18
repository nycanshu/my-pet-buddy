// Home page: hero parade, the Watch / Try it live stage, the pet picker and the
// v1.0 → v1.2 progression. Sprites are the extension's own APNGs in docs/pets/.
(function () {
  // Gait pace in body widths per second — mirrors pets.js (test/site.test.js keeps
  // them equal): a walk sprite animates in place, so the page must move the pet
  // exactly as far as its feet push or the feet slide.
  const GAIT_PACE = { walk: 0.4, waddle: 0.5, hop: 1.2, fly: 1.5, glide: 0.25 };
  const SPECIES_GAIT = { cat: 'walk', dog: 'walk', bird: 'fly', rabbit: 'hop', hamster: 'waddle' };
  const PET_GAIT = { 'cat-5': 'waddle', 'cat-6': 'waddle', 'hamster-3': 'walk', 'bird-5': 'glide' };
  const pace = (id) => GAIT_PACE[PET_GAIT[id] || SPECIES_GAIT[id.split('-')[0]] || 'walk'];
  window.MPB_PACE = pace;
  if (typeof document === 'undefined' || !document.getElementById) return;

  const SPECIES = [['cat', 'Cats'], ['dog', 'Dogs'], ['bird', 'Birds'], ['rabbit', 'Rabbits'], ['hamster', 'Hamsters']];
  const IDS = SPECIES.flatMap(([s]) => [1, 2, 3, 4, 5, 6].map((n) => `${s}-${n}`));
  const stay = (id) => `pets/${id}.png`;
  const walk = (id) => `pets/${id}-walk.png`;
  const QUOTES = ["You're doing great!", 'Take a deep breath. You got this!', 'Stay hydrated!', 'Small steps, big progress.',
    'One task at a time.', 'Be kind to yourself today.', 'Progress over perfection.'];
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const $ = (id) => document.getElementById(id);

  // Sizes an <img> to its sprite inside a w×h box; returns the fitted width.
  function fit(img, maxW, maxH) {
    const s = Math.min(maxW / img.naturalWidth, maxH / img.naturalHeight);
    img.style.width = Math.round(img.naturalWidth * s) + 'px';
    img.style.height = Math.round(img.naturalHeight * s) + 'px';
    return Math.round(img.naturalWidth * s);
  }

  // A pet that walks left to right across `lane` at its gait pace.
  function walker(lane, id, x, maxW, maxH, src) {
    const img = new Image();
    img.alt = '';
    img.decoding = 'async';
    const o = { id, img, x, w: maxW };
    img.onload = () => { o.w = fit(img, maxW, maxH); };
    img.src = src || walk(id);
    img.style.transform = `translateX(${x}px)`;
    lane.appendChild(img);
    return o;
  }

  // Only animate what's on screen.
  const visible = new Set();
  const io = new IntersectionObserver((entries) => entries.forEach((e) => {
    e.isIntersecting ? visible.add(e.target) : visible.delete(e.target);
  }));

  // ---- hero parade: one species at a time, single file ---------------------
  const parade = $('parade'), paradeLabel = $('parade-label');
  const GROUPS = [['cat', 'Cats', [1, 2, 3, 4, 5, 6]], ['dog', 'Dogs', [1, 2, 3, 4, 5, 6]],
    ['rabbit', 'Rabbits', [1, 2, 3, 4, 5, 6]], ['bird', 'Birds', [1, 2, 3, 4, 6]],   // the swan glides too slowly to keep up
    ['hamster', 'Hamsters', [1, 2, 3, 4, 5, 6]]];
  let group = 0, line = [];
  function nextGroup() {
    line.forEach((o) => o.img.remove());
    const [sp, label, ns] = GROUPS[group++ % GROUPS.length];
    paradeLabel.style.opacity = 0;
    setTimeout(() => { paradeLabel.textContent = still ? label : `${label} walking`; paradeLabel.style.opacity = 1; }, 200);
    if (still) {   // reduced motion: the group stands in a row, idling
      line = ns.map((n, i) => walker(parade, `${sp}-${n}`, 8 + i * 120, 100, 76, stay(`${sp}-${n}`)));
    } else {
      line = ns.map((n, i) => walker(parade, `${sp}-${n}`, -110 - i * 130, 100, 76));
    }
  }
  io.observe(parade);
  nextGroup();
  if (still) {
    paradeLabel.addEventListener('click', nextGroup);
    paradeLabel.style.cursor = 'pointer';
    paradeLabel.title = 'Show the next group';
  }

  // ---- stage: Watch it / Try it live ---------------------------------------
  const S = { tab: 'watch', where: 'browser', mode: 'parade', height: 0, bubble: 'light', cur: 'cat-1', species: 'cat' };
  const viewport = $('viewport'), scene = $('scene'), ground = $('ground'), bar = $('frame-bar');
  const video = $('video'), fallback = $('video-fallback'), panel = $('panel'), foot = $('frame-foot');
  const pet = document.createElement('div');
  pet.className = 'demo-pet';
  pet.setAttribute('role', 'button');
  pet.setAttribute('aria-label', 'Pet it');
  pet.tabIndex = 0;
  const flip = document.createElement('div');
  flip.className = 'flip';
  const petImg = document.createElement('img');
  petImg.alt = '';
  flip.appendChild(petImg);
  pet.appendChild(flip);
  ground.appendChild(pet);
  let x = -96, dir = 1, paused = false, bubble = null, quote = 0;

  petImg.onload = () => {
    const w = fit(petImg, 96, 72);
    pet.style.width = w + 'px';
    pet.style.height = petImg.style.height;
    place();
  };
  video.addEventListener('error', () => { video.hidden = true; fallback.hidden = false; viewport.classList.remove('watching'); });
  io.observe(viewport);

  const BROWSER_BAR = '<span class="dots"><i></i><i></i><i></i></span><span class="url">any-website-you-visit.com</span>';
  const VIDEO_BAR = '<span class="dots"><i></i><i></i><i></i></span><span class="url">My Pet Buddy in action</span>';
  function drawScene() {
    if (S.where === 'browser') {
      bar.className = 'frame-bar';
      bar.innerHTML = BROWSER_BAR;
      scene.innerHTML = '<div class="skel" style="width:42%;height:15px"></div><div class="skel" style="width:88%"></div>' +
        '<div class="skel" style="width:80%"></div><div class="skel" style="width:64%"></div><div class="skel" style="width:72%"></div>';
      $('panel-note').textContent = 'In the browser your pet walks along the bottom of every page you visit. Hover to pause it.';
    } else {
      bar.className = 'frame-bar menubar';
      bar.innerHTML = '<span>Finder&nbsp;&nbsp; File&nbsp;&nbsp; Edit&nbsp;&nbsp; View</span><span class="tray"><img src="logo.png" alt="">9:41</span>';
      scene.innerHTML = '<div class="win"></div><div class="dock"></div>';
      $('panel-note').textContent = 'On the desktop it walks over every app, turns around at the screen edges, and lives in your menu bar (Mac) or system tray (Windows).';
    }
  }

  function setTab(tab) {
    S.tab = tab;
    document.querySelectorAll('#stage-tabs button').forEach((b) => b.setAttribute('aria-selected', b.dataset.tab === tab));
    const watching = tab === 'watch';
    viewport.classList.toggle('watching', watching && !video.error);
    video.hidden = !watching || !!video.error;
    fallback.hidden = !(watching && video.error);
    scene.hidden = pet.hidden = !watching ? false : true;
    foot.hidden = !watching;
    panel.hidden = watching;
    if (bubble) { bubble.remove(); bubble = null; }
    if (watching) {
      bar.className = 'frame-bar';
      bar.innerHTML = VIDEO_BAR;
      video.play().catch(() => {});
    } else {
      video.pause();
      drawScene();
      show();
    }
  }

  function show() {
    petImg.src = S.mode === 'parade' && !still ? walk(S.cur) : stay(S.cur);
    place();
  }

  function place() {
    const W = viewport.clientWidth, w = pet.offsetWidth || 72;
    if (S.mode === 'left' || (S.mode === 'parade' && still)) { x = 24; dir = 1; }
    else if (S.mode === 'right') { x = W - w - 24; dir = -1; }
    render();
  }

  function render() {
    pet.style.transform = `translateX(${x}px)`;
    flip.style.transform = dir < 0 ? 'scaleX(-1)' : 'none';
  }

  function hearts() {
    const r = pet.getBoundingClientRect(), v = viewport.getBoundingClientRect();
    for (let i = 0; i < 5; i++) {
      const h = document.createElement('div');
      h.className = 'heart';
      h.textContent = '❤️';
      h.style.left = (r.left - v.left + r.width / 2 + (i - 2) * 12) + 'px';
      h.style.top = (r.top - v.top) + 'px';
      h.style.animationDelay = i * 70 + 'ms';
      viewport.appendChild(h);
      setTimeout(() => h.remove(), 1600);
    }
  }

  function placeBubble() {
    const r = pet.getBoundingClientRect(), v = viewport.getBoundingClientRect();
    const cx = Math.max(110, Math.min(v.width - 110, r.left - v.left + r.width / 2));
    bubble.style.left = cx + 'px';
    bubble.style.top = (r.top - v.top - 12) + 'px';
  }

  function say() {
    if (bubble) bubble.remove();
    bubble = document.createElement('div');
    bubble.className = 'bubble ' + S.bubble;
    bubble.textContent = QUOTES[quote++ % QUOTES.length];
    viewport.appendChild(bubble);
    placeBubble();
    const mine = bubble;
    setTimeout(() => { if (bubble === mine) { mine.remove(); bubble = null; } }, 3500);
  }

  pet.addEventListener('click', hearts);
  pet.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); hearts(); } });
  pet.addEventListener('mouseenter', () => { paused = true; });
  pet.addEventListener('mouseleave', () => { paused = false; });
  $('pet-it').addEventListener('click', hearts);
  $('say').addEventListener('click', say);
  $('next-pet').addEventListener('click', () => { select(IDS[(IDS.indexOf(S.cur) + 1) % IDS.length]); });
  $('go-try').addEventListener('click', () => setTab('try'));
  document.querySelectorAll('#stage-tabs button').forEach((b) => b.addEventListener('click', () => setTab(b.dataset.tab)));

  document.querySelectorAll('.chips[data-key]').forEach((chips) => chips.querySelectorAll('button').forEach((b) => {
    b.addEventListener('click', () => {
      const key = chips.dataset.key;
      S[key] = key === 'height' ? Number(b.dataset.value) : b.dataset.value;
      chips.querySelectorAll('button').forEach((o) => o.setAttribute('aria-pressed', o === b));
      if (key === 'height') ground.style.bottom = S.height + 'px';
      if (key === 'where') { drawScene(); if (S.mode === 'parade') { x = 0; dir = 1; } }
      if (key === 'bubble' && bubble) bubble.className = 'bubble ' + S.bubble;
      if (key === 'mode' && S.mode === 'parade') x = Math.min(x, 40);
      show();
    });
  }));

  // ---- picker ---------------------------------------------------------------
  const speciesRow = $('species'), tiles = $('tiles');
  function drawTiles() {
    tiles.innerHTML = '';
    for (let n = 1; n <= 6; n++) {
      const id = `${S.species}-${n}`;
      const t = document.createElement('button');
      t.className = 'tile';
      t.setAttribute('aria-pressed', id === S.cur);
      t.setAttribute('aria-label', `${S.species} ${n}`);
      const im = document.createElement('img');
      im.src = stay(id);
      im.alt = '';
      im.loading = 'lazy';
      t.appendChild(im);
      t.addEventListener('click', () => {
        select(id);
        if (S.tab !== 'try') setTab('try');
        $('stage').scrollIntoView({ behavior: still ? 'auto' : 'smooth', block: 'center' });
      });
      tiles.appendChild(t);
    }
  }
  function syncSpecies() { speciesRow.querySelectorAll('button').forEach((b) => b.setAttribute('aria-pressed', b.dataset.species === S.species)); }
  function select(id) { S.cur = id; S.species = id.split('-')[0]; syncSpecies(); drawTiles(); show(); }
  SPECIES.forEach(([key, label]) => {
    const b = document.createElement('button');
    b.textContent = label;
    b.dataset.species = key;
    b.addEventListener('click', () => { S.species = key; syncSpecies(); drawTiles(); });
    speciesRow.appendChild(b);
  });
  syncSpecies();
  drawTiles();

  // ---- progression: the v1.2 lane walks ------------------------------------
  const evoLane = $('evo-now');
  const evoCat = walker(evoLane, 'cat-1', still ? 40 : -60, 90, 66, still ? stay('cat-1') : walk('cat-1'));
  evoCat.img.className = 'walker';
  io.observe(evoLane);

  // ---- one frame loop for everything that walks ----------------------------
  let last = null;
  function tick(t) {
    const dt = last === null ? 0 : Math.min((t - last) / 1000, 0.1);   // a background tab never teleports a pet
    last = t;
    if (!still) {
      if (visible.has(parade)) {
        const W = parade.clientWidth;
        let gone = true;
        line.forEach((o) => {
          o.x += pace(o.id) * o.w * dt;
          if (o.x <= W) gone = false;
          o.img.style.transform = `translateX(${o.x}px)`;
        });
        if (gone) nextGroup();
      }
      if (visible.has(evoLane)) {
        evoCat.x += pace('cat-1') * evoCat.w * dt;
        if (evoCat.x > evoLane.clientWidth) evoCat.x = -evoCat.w;
        evoCat.img.style.transform = `translateX(${evoCat.x}px)`;
      }
      if (visible.has(viewport) && S.tab === 'try' && S.mode === 'parade' && !paused) {
        const W = viewport.clientWidth, w = pet.offsetWidth || 72, v = pace(S.cur) * w;
        if (S.where === 'browser') { dir = 1; x += v * dt; if (x > W) x = -w; }
        else { x += dir * v * dt; if (x > W - w) { x = W - w; dir = -1; } else if (x < 0) { x = 0; dir = 1; } }
        render();
        if (bubble) placeBubble();
      }
    }
    requestAnimationFrame(tick);
  }

  drawScene();
  setTab('watch');
  requestAnimationFrame(tick);
})();
