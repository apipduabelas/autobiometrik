const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { ConfigManager, DEFAULT_CONFIG } = require('../src/main/config');

test('ConfigManager membuat config default saat file belum ada', () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'autobiometrik-cfg-'));
  const cfgPath = path.join(tmpDir, 'config.json');

  const manager = new ConfigManager({ configPath: cfgPath });
  const loaded = manager.load();

  assert.equal(fs.existsSync(cfgPath), true);
  assert.equal(loaded.port, DEFAULT_CONFIG.port);
  assert.equal(loaded.host, DEFAULT_CONFIG.host);
  assert.equal(loaded.path, DEFAULT_CONFIG.path);

  fs.rmSync(tmpDir, { recursive: true, force: true });
});

test('ConfigManager migrasi config.json format lama dari fallbackPath', () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'autobiometrik-legacy-'));
  const primaryPath = path.join(tmpDir, 'appdata', 'config.json');
  const legacyPath = path.join(tmpDir, 'legacy-config.json');

  fs.writeFileSync(
    legacyPath,
    JSON.stringify({
      path: 'D:\\Frista\\frista.exe',
      pathfinger: 'D:\\Finger\\After.exe',
      username: 'loket1',
      password: 'secret',
    })
  );

  const manager = new ConfigManager({
    configPath: primaryPath,
    fallbackPath: legacyPath,
  });
  const loaded = manager.load();

  assert.equal(loaded.path, 'D:\\Frista\\frista.exe');
  assert.equal(loaded.pathfinger, 'D:\\Finger\\After.exe');
  assert.equal(loaded.username, 'loket1');
  assert.equal(loaded.password, 'secret');
  assert.equal(loaded.port, 5000);
  assert.equal(fs.existsSync(primaryPath), true);

  fs.rmSync(tmpDir, { recursive: true, force: true });
});

test('ConfigManager memvalidasi rentang port dan delay saat save', () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'autobiometrik-val-'));
  const cfgPath = path.join(tmpDir, 'config.json');

  const manager = new ConfigManager({ configPath: cfgPath });
  manager.load();
  const saved = manager.save({
    port: 80, // di bawah 1024 -> di-clamp ke 1024
    delays: { keyIntervalMs: 5 }, // di bawah 30 -> di-clamp ke 30
  });

  assert.equal(saved.port, 1024);
  assert.equal(saved.delays.keyIntervalMs, 30);

  fs.rmSync(tmpDir, { recursive: true, force: true });
});
