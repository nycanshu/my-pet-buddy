const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const { SPRITE_BOX, fitSprite, poseSrc } = require('../src/walker/sprite');
const { PetManager, GAIT_PACE } = require('../../pets.js');

test('a tall sprite fills the box height', () => {
  assert.deepStrictEqual(fitSprite(149, 192), { width: 70, height: 90 });
});

test('a wide sprite fills the box width instead of shrinking to a square', () => {
  assert.deepStrictEqual(fitSprite(192, 114), { width: 120, height: 71 });
});

test('fitSprite never exceeds the box', () => {
  for (const [w, h] of [[10, 10], [500, 20], [20, 500], [192, 192]]) {
    const s = fitSprite(w, h);
    assert.ok(s.width <= SPRITE_BOX.width && s.height <= SPRITE_BOX.height, `${w}x${h}`);
  }
});

test('fitSprite returns null before the image has loaded', () => {
  assert.strictEqual(fitSprite(0, 0), null);
});

test('parade shows the walk file when the pet has one', () => {
  assert.strictEqual(poseSrc('a', 'cat-1', 'parade', true), 'a/cat-1-walk.png');
});

test('parade falls back to the stay pose for a pet without a walk file', () => {
  assert.strictEqual(poseSrc('a', 'cat-1', 'parade', false), 'a/cat-1.png');
});

test('left and right always show the stay pose', () => {
  assert.strictEqual(poseSrc('a', 'cat-1', 'left', true), 'a/cat-1.png');
  assert.strictEqual(poseSrc('a', 'cat-1', 'right', true), 'a/cat-1.png');
});

test('every pet the settings window offers ships both poses', () => {
  const pets = path.join(__dirname, '..', '..', 'pets');
  for (const s of ['cat', 'dog', 'bird', 'rabbit', 'hamster']) {
    for (let i = 1; i <= 6; i++) {
      assert.ok(fs.existsSync(path.join(pets, `${s}-${i}.png`)), `${s}-${i}.png`);
      assert.ok(fs.existsSync(path.join(pets, `${s}-${i}-walk.png`)), `${s}-${i}-walk.png`);
    }
  }
});

test('the shared gait table gives every pet a pace', () => {
  assert.strictEqual(PetManager.getPace('rabbit-2'), GAIT_PACE.hop);
  assert.strictEqual(PetManager.getPace('bird-5'), GAIT_PACE.glide);
});
