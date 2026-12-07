const { EventEmitter } = require('events');
const fs = require('fs');
const path = require('path');

class Logger extends EventEmitter {
  constructor(options = {}) {
    super();
    this.maxEntries = options.maxEntries || 300;
    this.entries = [];
    this.logDir = options.logDir || null;
  }

  setLogDir(dir) {
    this.logDir = dir;
    if (this.logDir) {
      try {
        fs.mkdirSync(this.logDir, { recursive: true });
      } catch (_) {
        // Ignore directory creation errors
      }
    }
  }

  _writeFile(entry) {
    if (!this.logDir) return;
    try {
      const dateStr = entry.timestamp.slice(0, 10);
      const filePath = path.join(this.logDir, `autobiometrik-${dateStr}.log`);
      const line = `[${entry.timestamp}] [${entry.level.toUpperCase()}] ${entry.message}${
        entry.meta ? ' ' + JSON.stringify(entry.meta) : ''
      }\n`;
      fs.appendFileSync(filePath, line, 'utf8');
    } catch (_) {
      // Avoid crashing app if log file write fails
    }
  }

  log(level, message, meta = null) {
    const entry = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      timestamp: new Date().toISOString(),
      level,
      message: String(message),
      meta: meta || undefined,
    };

    this.entries.push(entry);
    if (this.entries.length > this.maxEntries) {
      this.entries.shift();
    }

    this._writeFile(entry);
    this.emit('log', entry);
    return entry;
  }

  info(message, meta) {
    return this.log('info', message, meta);
  }

  success(message, meta) {
    return this.log('success', message, meta);
  }

  warn(message, meta) {
    return this.log('warn', message, meta);
  }

  error(message, meta) {
    return this.log('error', message, meta);
  }

  getEntries() {
    return [...this.entries];
  }

  clear() {
    this.entries = [];
    this.emit('clear');
  }
}

module.exports = { Logger };
