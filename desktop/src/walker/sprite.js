// Pure sprite helpers shared by the overlay and the tests.
// UMD-style export: works under Node require() (tests) AND as a browser <script>.

// Largest on-screen size of the pet. Each pose keeps its own aspect: a sitting
// cat is tall and narrow, a flying bird or a lying rabbit is wide. Fitting both
// into one square shrank the wide ones and floated them above the ground.
const SPRITE_BOX = { width: 120, height: 90 };

// Pixel size of a sprite with natural size w×h, fitted into box.
function fitSprite(w, h, box = SPRITE_BOX) {
  if (!w || !h) return null;
  const scale = Math.min(box.width / w, box.height / h);
  return { width: Math.round(w * scale), height: Math.round(h * scale) };
}

// Which file a pet shows. A pet ships `<id>.png` (the stay pose, also the
// picker thumbnail) and may ship `<id>-walk.png`, used only while parading.
function poseSrc(base, petId, motionMode, hasWalk) {
  return motionMode === 'parade' && hasWalk ? `${base}/${petId}-walk.png` : `${base}/${petId}.png`;
}

if (typeof module !== 'undefined' && module.exports) { module.exports = { SPRITE_BOX, fitSprite, poseSrc }; }
if (typeof window !== 'undefined') { Object.assign(window, { SPRITE_BOX, fitSprite, poseSrc }); }
