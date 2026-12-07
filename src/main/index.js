const { app, BrowserWindow } = require('electron');
const path = require('path');
const { ConfigManager } = require('./config');
const { AppTray } = require('./tray');
const { registerIpcHandlers, applyAutoStart } = require('./ipc');
const { Logger } = require('../server/logger');
const { ApiServer } = require('../server/api');
const { MacroRunner } = require('../automation/macroRunner');

let mainWindow = null;
let appTray = null;
let apiServer = null;
let isQuitting = false;

const gotTheLock = app.requestSingleInstanceLock();

if (!gotTheLock) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (mainWindow) {
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.show();
      mainWindow.focus();
    }
  });

  app.whenReady().then(async () => {
    const userDataDir = app.getPath('userData');
    const exeDir = app.isPackaged ? path.dirname(process.execPath) : process.cwd();

    const logger = new Logger();
    logger.setLogDir(path.join(userDataDir, 'logs'));

    const configManager = new ConfigManager({
      configPath: path.join(userDataDir, 'config.json'),
      fallbackPath: path.join(exeDir, 'config.json'),
    });
    const cfg = configManager.load();
    applyAutoStart(cfg.autoStart);

    const macroRunner = new MacroRunner({ configManager, logger });
    apiServer = new ApiServer({ configManager, macroRunner, logger });

    const updateTrayStatus = () => {
      if (!appTray) return;
      const st = apiServer.getState();
      const label = st.running
        ? `API Aktif: http://${st.host}:${st.port}`
        : `API Nonaktif (${st.error || 'stopped'})`;
      appTray.updateMenu(label);
    };

    try {
      await apiServer.start();
    } catch (err) {
      logger.error(`Server gagal start otomatis: ${err.message}`);
    }

    createWindow(configManager, logger);

    appTray = new AppTray({
      onShow: () => {
        if (!mainWindow) {
          createWindow(configManager, logger);
        } else {
          mainWindow.show();
          mainWindow.focus();
        }
      },
      onRestartServer: async () => {
        try {
          await apiServer.restart();
          updateTrayStatus();
        } catch (err) {
          logger.error(`Restart server gagal: ${err.message}`);
        }
      },
      onStopFrista: async () => {
        try {
          await macroRunner.stopFrista();
        } catch (err) {
          logger.error(err.message);
        }
      },
      onStopFinger: async () => {
        try {
          await macroRunner.stopFingerprint();
        } catch (err) {
          logger.error(err.message);
        }
      },
      onQuit: async () => {
        isQuitting = true;
        if (apiServer) await apiServer.stop();
        if (appTray) appTray.destroy();
        app.quit();
      },
    });

    appTray.create();
    updateTrayStatus();

    registerIpcHandlers({
      getMainWindow: () => mainWindow,
      configManager,
      apiServer,
      macroRunner,
      logger,
      updateTrayStatus,
    });

    logger.on('log', (entry) => {
      if (mainWindow && !mainWindow.isDestroyed()) {
        mainWindow.webContents.send('logs:entry', entry);
      }
    });

    logger.on('clear', () => {
      if (mainWindow && !mainWindow.isDestroyed()) {
        mainWindow.webContents.send('logs:cleared');
      }
    });
  });

  app.on('before-quit', async () => {
    isQuitting = true;
    if (apiServer) {
      await apiServer.stop();
    }
  });

  app.on('window-all-closed', () => {
    // Tetap aktif di System Tray pada Windows
    if (process.platform !== 'win32' && process.platform !== 'darwin') {
      app.quit();
    }
  });
}

function createWindow(configManager, logger) {
  const cfg = configManager.get();
  mainWindow = new BrowserWindow({
    width: 960,
    height: 680,
    minWidth: 820,
    minHeight: 580,
    show: !cfg.startMinimized,
    title: 'AutoBiometrik Desktop',
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, '..', 'renderer', 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
    },
  });

  mainWindow.loadFile(path.join(__dirname, '..', 'renderer', 'index.html'));

  mainWindow.on('close', (event) => {
    const currentCfg = configManager.get();
    if (!isQuitting && currentCfg.minimizeToTray) {
      event.preventDefault();
      mainWindow.hide();
      logger.info('Jendela disembunyikan ke System Tray');
    }
  });

  mainWindow.on('closed', () => {
    mainWindow = null;
  });
}
