const { app, BrowserWindow, nativeTheme } = require('electron');
const { SettingsStore } = require('./src/store/SettingsStore');
const { createElectronStoreBackend } = require('./src/store/electronStoreBackend');
const { DEFAULTS } = require('./src/store/defaults');
const { OverlayWindowManager } = require('./src/windows/OverlayWindowManager');
const { SettingsWindowManager } = require('./src/windows/SettingsWindowManager');
const { IpcRouter } = require('./src/ipc/IpcRouter');
const { TrayController } = require('./src/tray/TrayController');
const { LaunchAgent } = require('./src/system/LaunchAgent');
const { UpdaterService } = require('./src/update/UpdaterService');
const { noticeFor } = require('./src/update/updateNotice');

class AppController {
  constructor() {
    this.store = new SettingsStore(createElectronStoreBackend(), DEFAULTS);
    this.overlay = new OverlayWindowManager();
    this.settingsWindow = new SettingsWindowManager();
    this.launchAgent = new LaunchAgent();
    this.updater = new UpdaterService();
  }

  start() {
    const gotLock = app.requestSingleInstanceLock();
    if (!gotLock) { app.quit(); return; }

    app.whenReady().then(() => {
      if (process.platform === 'darwin') {
        // Register as a menu-bar AGENT app: no Dock icon, and — crucially —
        // focusing our popover never "activates" the app onto its own Space,
        // so clicking the tray icon while in a fullscreen app no longer yanks
        // you back to the desktop. (Paired with LSUIElement in the Info.plist.)
        app.setActivationPolicy('accessory');
        if (app.dock) app.dock.hide();
      }

      this.overlay.create();
      this.settingsWindow.create(); // pre-create the popover so it opens instantly & flicker-free

      // Single source of truth for reacting to setting changes.
      this.store.on('change', (payload) => {
        const { key, value } = payload;
        // 1) forward every change to the overlay renderer
        if (this.overlay.win && !this.overlay.win.isDestroyed()) {
          this.overlay.win.webContents.send('settings:changed', payload);
        }
        // 2) 'enabled' consistently shows/hides the pet — no matter whether it
        //    was toggled from the tray menu or the popover's header switch.
        if (key === 'enabled') {
          value ? this.overlay.show() : this.overlay.hide();
        }
        // 3) launch-at-login reflects to the OS
        if (key === 'launchOnLogin') {
          this.launchAgent.set(value);
        }
        // 4) "Later" on the update card hides it
        if (key === 'dismissedUpdateVersion') this._sendUpdateNotice();
      });
      this.updater.on('change', () => this._sendUpdateNotice());

      const router = new IpcRouter({
        store: this.store,
        overlayManager: this.overlay,
        onOpenSettings: () => this.settingsWindow.toggle(),
        onTogglePet: () => this._togglePet(),
        getUpdateNotice: () => this._updateNotice(),
        onUpdateAction: (action) => this.updater.act(action),
      });
      router.register();

      this.tray = new TrayController({
        store: this.store,
        onToggle: () => this._togglePet(),
        onOpenPanel: (bounds) => this.settingsWindow.toggle(bounds),
        onToggleLaunch: (checked) => this.store.set('launchOnLogin', checked),
        onQuit: () => app.quit(),
        getUpdateNotice: () => this._updateNotice(),
        onUpdateAction: (action) => this.updater.act(action),
      });
      this.tray.build();

      // Reflect persisted enabled/launch state on startup.
      this.launchAgent.set(this.store.get('launchOnLogin'));
      if (this.store.get('enabled')) this.overlay.show(); else this.overlay.hide();

      if (app.isPackaged) this.updater.start();
    });

    app.on('window-all-closed', () => {}); // tray-resident; never auto-quit
  }

  // What the popover card and tray item should say about an update (or null).
  _updateNotice() {
    return noticeFor({
      platform: process.platform,
      ...this.updater.getState(),
      dismissedVersion: this.store.get('dismissedUpdateVersion'),
    });
  }

  _sendUpdateNotice() {
    const win = this.settingsWindow.win;
    if (win && !win.isDestroyed()) win.webContents.send('update:changed', this._updateNotice());
  }

  _togglePet() {
    // Just flip the flag — the store 'change' handler does the show/hide,
    // so tray and popover toggles behave identically.
    this.store.set('enabled', !this.store.get('enabled'));
  }
}

new AppController().start();
