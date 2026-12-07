const processManager = require('./processManager');
const { runWinMacro } = require('./winBridge');

function buildLoginAndFillSteps({ username, password, noPeserta, afterLoginMs, keyIntervalMs }) {
  const steps = [];
  const interval = keyIntervalMs || 150;

  if (username) {
    steps.push({ action: 'focus' });
    steps.push({ action: 'keys', keys: '^a{BACKSPACE}' });
    steps.push({ action: 'wait', ms: interval });
    steps.push({ action: 'type', text: username });
    steps.push({ action: 'wait', ms: interval });
    steps.push({ action: 'keys', keys: '{TAB}' });
    steps.push({ action: 'wait', ms: interval });

    if (password) {
      steps.push({ action: 'keys', keys: '^a{BACKSPACE}' });
      steps.push({ action: 'wait', ms: interval });
      steps.push({ action: 'type', text: password });
      steps.push({ action: 'wait', ms: interval });
    }

    steps.push({ action: 'keys', keys: '{ENTER}' });
    steps.push({ action: 'wait', ms: afterLoginMs || 2500 });
  }

  // Isi nomor peserta BPJS (NOKA)
  steps.push({ action: 'focus' });
  steps.push({ action: 'wait', ms: interval });
  steps.push({ action: 'keys', keys: '^a{BACKSPACE}' });
  steps.push({ action: 'wait', ms: interval });
  steps.push({ action: 'type', text: noPeserta });
  steps.push({ action: 'wait', ms: interval });
  steps.push({ action: 'keys', keys: '{ENTER}' });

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

  async _runBiometricApp({ appType, exePath, launchDelayMs, afterLoginMs, noPeserta }) {
    this._acquireLock(`${appType}:${noPeserta}`);
    const cfg = this.configManager.get();

    try {
      this.logger.info(`Memulai makro ${appType} untuk NOKA ${noPeserta}`);

      // Pastikan instance lama ditutup terlebih dahulu agar posisi layar konsisten (mulai dari login)
      const alreadyRunning = await this.proc.isProcessRunning(exePath);
      if (alreadyRunning) {
        this.logger.info(`Menutup instance ${appType} sebelumnya...`);
        await this.proc.killExecutable(exePath);
      }

      const launched = this.proc.launchExecutable(exePath);
      this.logger.info(
        `Aplikasi ${appType} dijalankan (PID: ${launched.pid}, exe: ${launched.exeName})`
      );

      const steps = [
        { action: 'wait', ms: launchDelayMs },
        ...buildLoginAndFillSteps({
          username: cfg.username,
          password: cfg.password,
          noPeserta,
          afterLoginMs,
          keyIntervalMs: cfg.delays.keyIntervalMs,
        }),
      ];

      const macroResult = await this.bridge.runWinMacro(
        {
          pid: launched.pid,
          processName: launched.processName,
          waitWindowMs: Math.max(launchDelayMs + 4000, 8000),
          blockInput: Boolean(cfg.blockInput),
          steps,
        },
        {
          timeoutMs: cfg.delays.macroTimeoutMs || 25000,
        }
      );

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
