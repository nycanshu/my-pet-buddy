const { EventEmitter } = require('node:events');
const { releaseUrl } = require('./updateNotice');

// Wraps electron-updater (GitHub Releases) and turns its events into a small
// state the tray and popover can show: { status: 'none'|'available'|'downloaded', version }.
// Failures are logged and swallowed — updates must never block the pet.
//
// Dependencies are injected so the logic is testable; main.js passes the real
// electron-updater autoUpdater and Electron's shell.
class UpdaterService extends EventEmitter {
  constructor({ autoUpdater, shell, platform = process.platform, log = console.error } = {}) {
    super();
    this.autoUpdater = autoUpdater || require('electron-updater').autoUpdater;
    this.shell = shell || require('electron').shell;
    this.platform = platform;
    this.log = log;
    this.state = { status: 'none', version: null };
    this._interval = null;
    this.CHECK_EVERY_MS = 6 * 60 * 60 * 1000; // every 6 hours

    // Listen from the start, independent of start(), so state is always current.
    this.autoUpdater.on('update-available', (info) => this._set('available', info));
    this.autoUpdater.on('update-downloaded', (info) => this._set('downloaded', info));
    this.autoUpdater.on('error', (err) => this.log('[updater]', err && err.message ? err.message : err));
  }

  start() {
    // macOS can't install an unsigned update (and we ship no .zip), so don't
    // download — the user is offered the release page instead. Windows keeps
    // downloading in the background and installing on quit.
    this.autoUpdater.autoDownload = this.platform !== 'darwin';
    this.autoUpdater.autoInstallOnAppQuit = true;
    this._check();
    this._interval = setInterval(() => this._check(), this.CHECK_EVERY_MS);
  }

  stop() {
    clearInterval(this._interval);
    this._interval = null;
  }

  getState() {
    return { ...this.state };
  }

  // 'download' opens the release page; 'install' restarts into the downloaded update.
  act(action) {
    const { status, version } = this.state;
    if (action === 'download' && version) {
      this.shell.openExternal(releaseUrl(version)).catch((err) => this.log('[updater] open failed', err && err.message));
    } else if (action === 'install' && status === 'downloaded') {
      this.autoUpdater.quitAndInstall(true, true);   // silent installer, relaunch afterwards
    }
  }

  _set(status, info) {
    const version = info && info.version;
    if (!version) return;
    // Never step back from 'downloaded' to 'available' for the same version.
    if (this.state.status === 'downloaded' && this.state.version === version && status === 'available') return;
    this.state = { status, version };
    this.emit('change', this.getState());
  }

  _check() {
    try {
      const p = this.autoUpdater.checkForUpdates();
      if (p && typeof p.catch === 'function') p.catch((err) => this.log('[updater] check failed', err && err.message));
    } catch (err) {
      this.log('[updater] check failed', err && err.message);
    }
  }
}

module.exports = { UpdaterService };
