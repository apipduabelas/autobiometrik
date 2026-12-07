const express = require('express');
const cors = require('cors');
const pkg = require('../../package.json');

function extractNoPeserta(req) {
  const fromQuery = req.query && req.query.no_peserta;
  const fromBody = req.body && req.body.no_peserta;
  const raw = fromQuery !== undefined ? fromQuery : fromBody;
  if (raw === undefined || raw === null) return '';
  return String(raw).trim();
}

function createApiApp({ configManager, macroRunner, logger }) {
  const app = express();
  app.use(cors());
  app.use(express.json());
  app.use(express.urlencoded({ extended: false }));

  app.use((req, _res, next) => {
    logger.info(`HTTP ${req.method} ${req.originalUrl}`);
    next();
  });

  app.get('/health', (_req, res) => {
    res.json({
      ok: true,
      service: 'autobiometrik-desktop',
      version: pkg.version,
      timestamp: new Date().toISOString(),
    });
  });

  app.get('/status', async (_req, res) => {
    try {
      const cfg = configManager.get();
      const runnerStatus = await macroRunner.getStatus();
      res.json({
        ok: true,
        server: {
          host: cfg.host,
          port: cfg.port,
        },
        paths: configManager.checkPaths(),
        ...runnerStatus,
      });
    } catch (err) {
      logger.error(`Gagal mengambil status: ${err.message}`);
      res.status(500).json({ ok: false, message: err.message });
    }
  });

  async function handleRunFrista(req, res) {
    const noPeserta = extractNoPeserta(req);
    if (!noPeserta) {
      logger.warn('Permintaan /run_exe ditolak: parameter no_peserta kosong');
      return res.status(400).json({
        ok: false,
        status: 'error',
        message: 'Parameter no_peserta wajib diisi. Contoh: /run_exe?no_peserta=0001234567890',
      });
    }

    try {
      const result = await macroRunner.runFrista(noPeserta);
      return res.json({
        ok: true,
        status: 'success',
        app: 'frista',
        no_peserta: noPeserta,
        ...result,
      });
    } catch (err) {
      const statusCode = err.code === 'BUSY' ? 409 : err.code === 'CONFIG_ERROR' ? 400 : 500;
      logger.error(`Gagal menjalankan Frista: ${err.message}`);
      return res.status(statusCode).json({
        ok: false,
        status: 'error',
        app: 'frista',
        message: err.message,
      });
    }
  }

  async function handleRunFinger(req, res) {
    const noPeserta = extractNoPeserta(req);
    if (!noPeserta) {
      logger.warn('Permintaan /run_finger_exe ditolak: parameter no_peserta kosong');
      return res.status(400).json({
        ok: false,
        status: 'error',
        message:
          'Parameter no_peserta wajib diisi. Contoh: /run_finger_exe?no_peserta=0001234567890',
      });
    }

    try {
      const result = await macroRunner.runFingerprint(noPeserta);
      return res.json({
        ok: true,
        status: 'success',
        app: 'fingerprint',
        no_peserta: noPeserta,
        ...result,
      });
    } catch (err) {
      const statusCode = err.code === 'BUSY' ? 409 : err.code === 'CONFIG_ERROR' ? 400 : 500;
      logger.error(`Gagal menjalankan Fingerprint: ${err.message}`);
      return res.status(statusCode).json({
        ok: false,
        status: 'error',
        app: 'fingerprint',
        message: err.message,
      });
    }
  }

  async function handleStopFrista(_req, res) {
    try {
      const result = await macroRunner.stopFrista();
      return res.json({
        ok: true,
        status: 'success',
        app: 'frista',
        ...result,
      });
    } catch (err) {
      logger.error(`Gagal menutup Frista: ${err.message}`);
      return res.status(500).json({
        ok: false,
        status: 'error',
        app: 'frista',
        message: err.message,
      });
    }
  }

  async function handleStopFinger(_req, res) {
    try {
      const result = await macroRunner.stopFingerprint();
      return res.json({
        ok: true,
        status: 'success',
        app: 'fingerprint',
        ...result,
      });
    } catch (err) {
      logger.error(`Gagal menutup Fingerprint: ${err.message}`);
      return res.status(500).json({
        ok: false,
        status: 'error',
        app: 'fingerprint',
        message: err.message,
      });
    }
  }

  app.get('/run_exe', handleRunFrista);
  app.post('/run_exe', handleRunFrista);

  app.get('/run_finger_exe', handleRunFinger);
  app.post('/run_finger_exe', handleRunFinger);

  app.get('/stop_exe', handleStopFrista);
  app.post('/stop_exe', handleStopFrista);

  app.get('/stop_finger_exe', handleStopFinger);
  app.post('/stop_finger_exe', handleStopFinger);

  app.use((_req, res) => {
    res.status(404).json({
      ok: false,
      status: 'error',
      message: 'Endpoint tidak ditemukan',
    });
  });

  return app;
}

class ApiServer {
  constructor({ configManager, macroRunner, logger }) {
    this.configManager = configManager;
    this.macroRunner = macroRunner;
    this.logger = logger;
    this.server = null;
    this.state = {
      running: false,
      host: null,
      port: null,
      error: null,
    };
  }

  start() {
    return new Promise((resolve, reject) => {
      if (this.server) {
        return resolve(this.getState());
      }

      const cfg = this.configManager.get();
      const app = createApiApp({
        configManager: this.configManager,
        macroRunner: this.macroRunner,
        logger: this.logger,
      });

      const server = app.listen(cfg.port, cfg.host, () => {
        this.server = server;
        this.state = {
          running: true,
          host: cfg.host,
          port: cfg.port,
          error: null,
        };
        this.logger.success(`API Server berjalan di http://${cfg.host}:${cfg.port}`);
        resolve(this.getState());
      });

      server.on('error', (err) => {
        this.state = {
          running: false,
          host: cfg.host,
          port: cfg.port,
          error: err.message,
        };
        this.logger.error(`API Server gagal berjalan di ${cfg.host}:${cfg.port}: ${err.message}`);
        reject(err);
      });
    });
  }

  stop() {
    return new Promise((resolve) => {
      if (!this.server) {
        this.state.running = false;
        return resolve(this.getState());
      }

      const srv = this.server;
      this.server = null;
      srv.close(() => {
        this.state.running = false;
        this.logger.info('API Server dihentikan');
        resolve(this.getState());
      });
    });
  }

  async restart() {
    await this.stop();
    return this.start();
  }

  getState() {
    return { ...this.state };
  }
}

module.exports = {
  createApiApp,
  ApiServer,
};
