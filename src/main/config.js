const fs = require('fs');
const path = require('path');

const DEFAULT_CONFIG = {
  path: 'C:\\frista\\frista.exe',
  pathfinger:
    'C:\\Program Files (x86)\\BPJS Kesehatan\\Aplikasi Sidik Jari BPJS Kesehatan\\After.exe',
  username: '',
  password: '',
  host: '127.0.0.1',
  port: 5000,
  blockInput: true,
  autoStart: false,
  startMinimized: false,
  minimizeToTray: true,
  delays: {
    fristaLaunchMs: 4000,
    fristaAfterLoginMs: 3000,
    fingerLaunchMs: 3000,
    fingerAfterLoginMs: 2500,
    keyIntervalMs: 150,
    macroTimeoutMs: 25000,
  },
};

function clampNumber(value, fallback, min, max) {
  const num = Number(value);
  if (!Number.isFinite(num)) return fallback;
  return Math.min(max, Math.max(min, Math.round(num)));
}

function normalizeConfig(raw = {}) {
  const input = raw && typeof raw === 'object' ? raw : {};
  const delays = input.delays && typeof input.delays === 'object' ? input.delays : {};

  return {
    path: typeof input.path === 'string' ? input.path.trim() : DEFAULT_CONFIG.path,
    pathfinger:
      typeof input.pathfinger === 'string'
        ? input.pathfinger.trim()
        : DEFAULT_CONFIG.pathfinger,
    username: typeof input.username === 'string' ? input.username : DEFAULT_CONFIG.username,
    password: typeof input.password === 'string' ? input.password : DEFAULT_CONFIG.password,
    host:
      typeof input.host === 'string' && input.host.trim()
        ? input.host.trim()
        : DEFAULT_CONFIG.host,
    port: clampNumber(input.port, DEFAULT_CONFIG.port, 1024, 65535),
    blockInput:
      typeof input.blockInput === 'boolean' ? input.blockInput : DEFAULT_CONFIG.blockInput,
    autoStart:
      typeof input.autoStart === 'boolean' ? input.autoStart : DEFAULT_CONFIG.autoStart,
    startMinimized:
      typeof input.startMinimized === 'boolean'
        ? input.startMinimized
        : DEFAULT_CONFIG.startMinimized,
    minimizeToTray:
      typeof input.minimizeToTray === 'boolean'
        ? input.minimizeToTray
        : DEFAULT_CONFIG.minimizeToTray,
    delays: {
      fristaLaunchMs: clampNumber(
        delays.fristaLaunchMs,
        DEFAULT_CONFIG.delays.fristaLaunchMs,
        500,
        30000
      ),
      fristaAfterLoginMs: clampNumber(
        delays.fristaAfterLoginMs,
        DEFAULT_CONFIG.delays.fristaAfterLoginMs,
        500,
        30000
      ),
      fingerLaunchMs: clampNumber(
        delays.fingerLaunchMs,
        DEFAULT_CONFIG.delays.fingerLaunchMs,
        500,
        30000
      ),
      fingerAfterLoginMs: clampNumber(
        delays.fingerAfterLoginMs,
        DEFAULT_CONFIG.delays.fingerAfterLoginMs,
        500,
        30000
      ),
      keyIntervalMs: clampNumber(
        delays.keyIntervalMs,
        DEFAULT_CONFIG.delays.keyIntervalMs,
        30,
        2000
      ),
      macroTimeoutMs: clampNumber(
        delays.macroTimeoutMs,
        DEFAULT_CONFIG.delays.macroTimeoutMs,
        5000,
        60000
      ),
    },
  };
}

class ConfigManager {
  constructor(options = {}) {
    this.configPath = options.configPath || path.join(process.cwd(), 'config.json');
    this.fallbackPath = options.fallbackPath || null;
    this.config = normalizeConfig(DEFAULT_CONFIG);
  }

  getConfigPath() {
    return this.configPath;
  }

  load() {
    let sourcePath = null;
    if (fs.existsSync(this.configPath)) {
      sourcePath = this.configPath;
    } else if (this.fallbackPath && fs.existsSync(this.fallbackPath)) {
      sourcePath = this.fallbackPath;
    }

    if (sourcePath) {
      try {
        const rawText = fs.readFileSync(sourcePath, 'utf8');
        const parsed = JSON.parse(rawText);
        this.config = normalizeConfig(parsed);
        // If loaded from fallback (e.g. legacy config.json next to exe), persist to primary path
        if (sourcePath !== this.configPath) {
          this.save(this.config);
        }
        return this.get();
      } catch (err) {
        this.config = normalizeConfig(DEFAULT_CONFIG);
        return this.get();
      }
    }

    this.config = normalizeConfig(DEFAULT_CONFIG);
    this.save(this.config);
    return this.get();
  }

  get() {
    return JSON.parse(JSON.stringify(this.config));
  }

  save(partialOrFull) {
    const merged = {
      ...this.config,
      ...(partialOrFull || {}),
      delays: {
        ...this.config.delays,
        ...((partialOrFull && partialOrFull.delays) || {}),
      },
    };
    this.config = normalizeConfig(merged);

    const dir = path.dirname(this.configPath);
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(this.configPath, JSON.stringify(this.config, null, 2), 'utf8');
    return this.get();
  }

  checkPaths() {
    return {
      fristaExists: Boolean(this.config.path && fs.existsSync(this.config.path)),
      fingerExists: Boolean(
        this.config.pathfinger && fs.existsSync(this.config.pathfinger)
      ),
    };
  }
}

module.exports = {
  DEFAULT_CONFIG,
  normalizeConfig,
  ConfigManager,
};
