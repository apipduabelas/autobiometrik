const { ipcMain, dialog, shell, app } = require('electron');
const path = require('path');

function applyAutoStart(enabled) {
  try {
    if (app.isPackaged) {
      app.setLoginItemSettings({
        openAtLogin: Boolean(enabled),
        path: process.execPath,
      });
    }
  } catch (_) {
    // Ignore on unsupported environments
  }
}

function registerIpcHandlers({
  getMainWindow,
  configManager,
  apiServer,
  macroRunner,
  logger,
  updateTrayStatus,
}) {
  ipcMain.handle('config:get', () => {
    return {
      config: configManager.get(),
      configPath: configManager.getConfigPath(),
      paths: configManager.checkPaths(),
    };
  });

  ipcMain.handle('config:save', async (_event, newConfig) => {
    const prev = configManager.get();
    const saved = configManager.save(newConfig);
    applyAutoStart(saved.autoStart);
    logger.info('Konfigurasi disimpan');

    const networkChanged = prev.host !== saved.host || prev.port !== saved.port;
    if (networkChanged) {
      try {
        await apiServer.restart();
        if (updateTrayStatus) updateTrayStatus();
      } catch (err) {
        logger.error(`Gagal restart server setelah ubah konfigurasi: ${err.message}`);
      }
    }

    return {
      ok: true,
      config: saved,
      configPath: configManager.getConfigPath(),
      paths: configManager.checkPaths(),
      server: apiServer.getState(),
    };
  });

  ipcMain.handle('dialog:browseExe', async (_event, defaultPath) => {
    const win = getMainWindow();
    const result = await dialog.showOpenDialog(win, {
      title: 'Pilih file aplikasi (.exe)',
      defaultPath: defaultPath || undefined,
      properties: ['openFile'],
      filters: [
        { name: 'Aplikasi Windows (*.exe)', extensions: ['exe'] },
        { name: 'Semua File (*.*)', extensions: ['*'] },
      ],
    });

    if (result.canceled || !result.filePaths || result.filePaths.length === 0) {
      return null;
    }
    return result.filePaths[0];
  });

  ipcMain.handle('server:status', async () => {
    const runnerStatus = await macroRunner.getStatus();
    return {
      server: apiServer.getState(),
      paths: configManager.checkPaths(),
      ...runnerStatus,
    };
  });

  ipcMain.handle('server:restart', async () => {
    try {
      const state = await apiServer.restart();
      if (updateTrayStatus) updateTrayStatus();
      return { ok: true, server: state };
    } catch (err) {
      return { ok: false, message: err.message, server: apiServer.getState() };
    }
  });

  ipcMain.handle('macro:runFrista', async (_event, noPeserta) => {
    const noka = String(noPeserta || '').trim();
    if (!noka) {
      return { ok: false, message: 'Nomor peserta (NOKA) wajib diisi' };
    }
    try {
      const res = await macroRunner.runFrista(noka);
      return { ok: true, ...res };
    } catch (err) {
      return { ok: false, message: err.message };
    }
  });

  ipcMain.handle('macro:runFinger', async (_event, noPeserta) => {
    const noka = String(noPeserta || '').trim();
    if (!noka) {
      return { ok: false, message: 'Nomor peserta (NOKA) wajib diisi' };
    }
    try {
      const res = await macroRunner.runFingerprint(noka);
      return { ok: true, ...res };
    } catch (err) {
      return { ok: false, message: err.message };
    }
  });

  ipcMain.handle('macro:stopFrista', async () => {
    try {
      const res = await macroRunner.stopFrista();
      return { ok: true, ...res };
    } catch (err) {
      return { ok: false, message: err.message };
    }
  });

  ipcMain.handle('macro:stopFinger', async () => {
    try {
      const res = await macroRunner.stopFingerprint();
      return { ok: true, ...res };
    } catch (err) {
      return { ok: false, message: err.message };
    }
  });

  ipcMain.handle('logs:get', () => {
    return logger.getEntries();
  });

  ipcMain.handle('logs:clear', () => {
    logger.clear();
    return { ok: true };
  });

  ipcMain.handle('shell:openConfigFolder', () => {
    const dir = path.dirname(configManager.getConfigPath());
    shell.openPath(dir);
    return { ok: true, dir };
  });
}

module.exports = {
  registerIpcHandlers,
  applyAutoStart,
};
