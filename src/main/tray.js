const { Tray, Menu, nativeImage } = require('electron');
const fs = require('fs');
const path = require('path');

function resolveIconPath() {
  const candidates = [
    path.join(__dirname, '..', '..', 'assets', 'icon.ico'),
    path.join(__dirname, '..', '..', 'assets', 'icon.png'),
    process.resourcesPath ? path.join(process.resourcesPath, 'assets', 'icon.ico') : null,
  ].filter(Boolean);

  for (const p of candidates) {
    if (fs.existsSync(p)) return p;
  }
  return null;
}

class AppTray {
  constructor({ onShow, onRestartServer, onStopFrista, onStopFinger, onQuit }) {
    this.onShow = onShow;
    this.onRestartServer = onRestartServer;
    this.onStopFrista = onStopFrista;
    this.onStopFinger = onStopFinger;
    this.onQuit = onQuit;
    this.tray = null;
  }

  create(serverLabel = 'API: 127.0.0.1:5000') {
    const iconPath = resolveIconPath();
    const image = iconPath
      ? nativeImage.createFromPath(iconPath)
      : nativeImage.createEmpty();

    this.tray = new Tray(image);
    this.tray.setToolTip('AutoBiometrik Desktop');
    this.tray.on('double-click', () => {
      if (this.onShow) this.onShow();
    });

    this.updateMenu(serverLabel);
    return this.tray;
  }

  updateMenu(serverLabel) {
    if (!this.tray) return;

    const menu = Menu.buildFromTemplate([
      {
        label: 'Buka AutoBiometrik',
        click: () => this.onShow && this.onShow(),
      },
      {
        label: serverLabel,
        enabled: false,
      },
      { type: 'separator' },
      {
        label: 'Restart API Server',
        click: () => this.onRestartServer && this.onRestartServer(),
      },
      {
        label: 'Tutup Frista',
        click: () => this.onStopFrista && this.onStopFrista(),
      },
      {
        label: 'Tutup Fingerprint',
        click: () => this.onStopFinger && this.onStopFinger(),
      },
      { type: 'separator' },
      {
        label: 'Keluar',
        click: () => this.onQuit && this.onQuit(),
      },
    ]);

    this.tray.setContextMenu(menu);
  }

  destroy() {
    if (this.tray) {
      this.tray.destroy();
      this.tray = null;
    }
  }
}

module.exports = { AppTray };
