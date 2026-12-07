const processManager = require('./processManager');
const { runWinMacro } = require('./winBridge');

function buildLoginAndFillSteps({ username, password, noPeserta, afterLoginMs }) {
  const steps = [];

  if (username || password) {
    steps.push({
      action: 'smartLogin',
      username: username || '',
      password: password || '',
    });
    steps.push({
      action: 'wait',
      ms: afterLoginMs || 2500,
    });
  }

  steps.push({
    action: 'smartFillNoka',
    noPeserta: String(noPeserta || ''),
  });

  return steps;
}

class MacroRunner {
  constructor({ configManager, logger, bridge = { runWinMacro }, proc = processManager }) {
    this.configManager = configManager;
    this.logger = logger;
    this.bridge = bridge;
    this.proc = proc;
    this.busy = false;
    this.currentTask = null;
  }

  _acquireLock(taskName) {
    if (this.busy) {
      const err = new Error(
        `Sedang menjalankan proses lain (${this.currentTask}). Tunggu hingga selesai.`
      );
      err.code = 'BUSY';
      throw err;
    }
    this.busy = true;
    this.currentTask = taskName;
  }

  _releaseLock() {
    this.busy = false;
    this.currentTask = null;
  }

  async _runBiometricApp({
    appType,
    exePath,
    titlePattern,
    launchDelayMs,
    afterLoginMs,
    noPeserta,
  }) {
    this._acquireLock(`${appType}:${noPeserta}`);
    const cfg = this.configManager.get();

    try {
      this.logger.info(`Memulai makro ${appType} untuk NOKA ${noPeserta}`);

      // Tutup instance lama agar layar selalu mulai dari awal secara konsisten
      const alreadyRunning = await this.proc.isProcessRunning(exePath);
      if (alreadyRunning) {
        this.logger.info(`Menutup instance ${appType} sebelumnya...`);
        await this.proc.killExecutable(exePath);
      }

      const launched = this.proc.launchExecutable(exePath);
      this.logger.info(
        `Aplikasi ${appType} dijalankan (PID: ${launched.pid}, exe: ${launched.exeName})`
      );

      // Tunggu awal agar jendela aplikasi sempat muncul sebelum UIAutomation mencari elemennya
      const steps = [
        { action: 'wait', ms: launchDelayMs },
        ...buildLoginAndFillSteps({
          username: cfg.username,
          password: cfg.password,
          noPeserta,
          afterLoginMs,
        }),
      ];

      const macroResult = await this.bridge.runWinMacro(
        {
          pid: launched.pid,
          processName: launched.processName,
          titlePattern,
          waitWindowMs: Math.max(launchDelayMs + 5000, 10000),
          blockInput: Boolean(cfg.blockInput),
          keyIntervalMs: cfg.delays.keyIntervalMs || 150,
          steps,
        },
        {
          timeoutMs: Math.max(
            cfg.delays.macroTimeoutMs || 30000,
            launchDelayMs + afterLoginMs + 15000
          ),
        }
      );

      if (macroResult.details && macroResult.details.length > 0) {
        this.logger.info(`[${appType}] Detail: ${macroResult.details.join(', ')}`);
      }

      if (macroResult.warnings && macroResult.warnings.length > 0) {
        for (const w of macroResult.warnings) {
          this.logger.warn(`[${appType}] ${w}`);
        }
      }

      this.logger.success(`Makro ${appType} selesai untuk NOKA ${noPeserta}`);
      return {
        pid: launched.pid,
        exeName: launched.exeName,
        windowFound: Boolean(macroResult.windowFound),
        inputBlocked: Boolean(macroResult.inputBlocked),
        details: macroResult.details || [],
        warnings: macroResult.warnings || [],
      };
    } finally {
      this._releaseLock();
    }
  }

  async runFrista(noPeserta) {
    const cfg = this.configManager.get();
    return this._runBiometricApp({
      appType: 'frista',
      exePath: cfg.path,
      titlePattern: '(?i)(frista|face|bpjs)',
      launchDelayMs: cfg.delays.fristaLaunchMs,
      afterLoginMs: cfg.delays.fristaAfterLoginMs,
      noPeserta,
    });
  }

  async runFingerprint(noPeserta) {
    const cfg = this.configManager.get();
    return this._runBiometricApp({
      appType: 'fingerprint',
      exePath: cfg.pathfinger,
      titlePattern: '(?i)(sidik|finger|bpjs|after)',
      launchDelayMs: cfg.delays.fingerLaunchMs,
      afterLoginMs: cfg.delays.fingerAfterLoginMs,
      noPeserta,
    });
  }

  async stopFrista() {
    const cfg = this.configManager.get();
    this.logger.info('Menutup aplikasi Frista...');
    const res = await this.proc.killExecutable(cfg.path);
    this.logger.success(res.message);
    return res;
  }

  async stopFingerprint() {
    const cfg = this.configManager.get();
    this.logger.info('Menutup aplikasi Fingerprint...');
    const res = await this.proc.killExecutable(cfg.pathfinger);
    this.logger.success(res.message);
    return res;
  }

  async getStatus() {
    const cfg = this.configManager.get();
    const [fristaRunning, fingerRunning] = await Promise.all([
      this.proc.isProcessRunning(cfg.path),
      this.proc.isProcessRunning(cfg.pathfinger),
    ]);

    return {
      busy: this.busy,
      currentTask: this.currentTask,
      processes: {
        frista: fristaRunning,
        fingerprint: fingerRunning,
      },
    };
  }
}

module.exports = {
  MacroRunner,
  buildLoginAndFillSteps,
};
