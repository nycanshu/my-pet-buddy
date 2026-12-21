const test = require('node:test');
const assert = require('node:assert');
const { TrayController } = require('../src/tray/TrayController');
const { noticeFor } = require('../src/update/updateNotice');

const store = { get: (k) => ({ enabled: true, launchOnLogin: false })[k] };
const labels = (tpl) => tpl.map((i) => i.label || `-${i.type}-`);

test('no update: the menu is unchanged', () => {
  const t = new TrayController({ store, getUpdateNotice: () => null });
  assert.deepStrictEqual(labels(t._menuTemplate()),
    ['Hide Pet', 'Settings…', '-separator-', 'Launch at Login', '-separator-', 'Quit My Pet Buddy']);
});

test('an update goes first, and its click runs the notice action', () => {
  let ran = null;
  const notice = noticeFor({ platform: 'win32', status: 'downloaded', version: '1.1.1' });
  const t = new TrayController({ store, getUpdateNotice: () => notice, onUpdateAction: (a) => { ran = a; } });
  const tpl = t._menuTemplate();
  assert.deepStrictEqual(labels(tpl).slice(0, 3), ['Restart to Update (1.1.1)', '-separator-', 'Hide Pet']);
  tpl[0].click();
  assert.strictEqual(ran, 'install');
});

test('the menu item stays after "Later" hid the popover card', () => {
  const notice = noticeFor({ platform: 'darwin', status: 'available', version: '1.1.1', dismissedVersion: '1.1.1' });
  const t = new TrayController({ store, getUpdateNotice: () => notice });
  assert.strictEqual(t._menuTemplate()[0].label, 'Download Update (1.1.1)…');
});
