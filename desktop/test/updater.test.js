const test = require('node:test');
const assert = require('node:assert');
const { EventEmitter } = require('node:events');
const { UpdaterService } = require('../src/update/UpdaterService');

function fakeUpdater() {
  const u = new EventEmitter();
  u.checks = 0;
  u.installs = [];
  u.checkForUpdates = () => { u.checks++; return Promise.resolve(); };
  u.quitAndInstall = (...args) => { u.installs.push(args); };
  return u;
}
const opened = [];
const fakeShell = { openExternal: (url) => { opened.push(url); return Promise.resolve(); } };

test('macOS: never auto-downloads (an unsigned app cannot install it) but still checks', () => {
  const u = fakeUpdater();
  const s = new UpdaterService({ autoUpdater: u, shell: fakeShell, platform: 'darwin' });
  s.start();
  assert.strictEqual(u.autoDownload, false);
  assert.strictEqual(u.checks, 1);
  s.stop();
});

test('Windows: downloads in the background and installs on quit, as before', () => {
  const u = fakeUpdater();
  const s = new UpdaterService({ autoUpdater: u, shell: fakeShell, platform: 'win32' });
  s.start();
  assert.strictEqual(u.autoDownload, true);
  assert.strictEqual(u.autoInstallOnAppQuit, true);
  s.stop();
});

test('update events become state and are announced', () => {
  const u = fakeUpdater();
  const s = new UpdaterService({ autoUpdater: u, shell: fakeShell, platform: 'win32' });
  const seen = [];
  s.on('change', (st) => seen.push(st));
  assert.deepStrictEqual(s.getState(), { status: 'none', version: null });
  u.emit('update-available', { version: '1.1.1' });
  u.emit('update-downloaded', { version: '1.1.1' });
  assert.deepStrictEqual(seen, [{ status: 'available', version: '1.1.1' }, { status: 'downloaded', version: '1.1.1' }]);
  assert.deepStrictEqual(s.getState(), { status: 'downloaded', version: '1.1.1' });
});

test('an updater error never breaks the app or the state', () => {
  const u = fakeUpdater();
  const s = new UpdaterService({ autoUpdater: u, shell: fakeShell, platform: 'darwin', log: () => {} });
  u.emit('update-available', { version: '1.1.1' });
  u.emit('error', new Error('ZIP file not provided'));
  assert.deepStrictEqual(s.getState(), { status: 'available', version: '1.1.1' });
});

test('act(): download opens the release page, install quits and installs silently, then relaunches', () => {
  const u = fakeUpdater();
  const mac = new UpdaterService({ autoUpdater: u, shell: fakeShell, platform: 'darwin' });
  u.emit('update-available', { version: '1.1.1' });
  mac.act('download');
  assert.strictEqual(opened.at(-1), 'https://github.com/nycanshu/my-pet-buddy/releases/tag/v1.1.1');

  const w = fakeUpdater();
  const win = new UpdaterService({ autoUpdater: w, shell: fakeShell, platform: 'win32' });
  win.act('install');                               // nothing downloaded yet: ignored
  assert.deepStrictEqual(w.installs, []);
  w.emit('update-downloaded', { version: '1.1.1' });
  win.act('install');
  assert.deepStrictEqual(w.installs, [[true, true]]);
});
