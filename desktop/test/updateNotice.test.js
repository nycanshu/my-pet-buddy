const test = require('node:test');
const assert = require('node:assert');
const { noticeFor, releaseUrl } = require('../src/update/updateNotice');

test('no update -> no notice', () => {
  assert.strictEqual(noticeFor({ platform: 'darwin', status: 'none', version: null }), null);
});

test('macOS: an available update offers a download from the release page', () => {
  const n = noticeFor({ platform: 'darwin', status: 'available', version: '1.1.1' });
  assert.strictEqual(n.action, 'download');
  assert.strictEqual(n.title, 'Version 1.1.1 is available');
  assert.strictEqual(n.button, 'Download');
  assert.strictEqual(n.menuLabel, 'Download Update (1.1.1)…');
  assert.strictEqual(n.showCard, true);
});

test('Windows: nothing to show while the update is still downloading', () => {
  assert.strictEqual(noticeFor({ platform: 'win32', status: 'available', version: '1.1.1' }), null);
});

test('Windows: a downloaded update offers a restart', () => {
  const n = noticeFor({ platform: 'win32', status: 'downloaded', version: '1.1.1' });
  assert.strictEqual(n.action, 'install');
  assert.strictEqual(n.title, 'Update ready: version 1.1.1');
  assert.strictEqual(n.button, 'Restart to update');
  assert.strictEqual(n.menuLabel, 'Restart to Update (1.1.1)');
});

test('"Later" hides the card for that version only; the menu item stays', () => {
  const later = noticeFor({ platform: 'darwin', status: 'available', version: '1.1.1', dismissedVersion: '1.1.1' });
  assert.strictEqual(later.showCard, false);
  assert.strictEqual(later.menuLabel, 'Download Update (1.1.1)…');
  const next = noticeFor({ platform: 'darwin', status: 'available', version: '1.1.2', dismissedVersion: '1.1.1' });
  assert.strictEqual(next.showCard, true);
});

test('release page URL follows the v<version> tag convention', () => {
  assert.strictEqual(releaseUrl('1.1.1'), 'https://github.com/nycanshu/my-pet-buddy/releases/tag/v1.1.1');
});
