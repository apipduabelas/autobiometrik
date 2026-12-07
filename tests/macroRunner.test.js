const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { MacroRunner, buildLoginAndFillSteps } = require('../src/automation/macroRunner');
const { ConfigManager } = require('../src/main/config');
const { Logger } = require('../src/server/logger');

test('buildLoginAndFillSteps membangun urutan smartLogin dan smartFillNoka dengan benar', () => {
  const steps = buildLoginAndFillSteps({
    username: 'user_bpjs',
    password: 'pass+123{!}',
    noPeserta: '0001234567890',
    afterLoginMs: 2000,
  });

  assert.equal(steps[0].action, 'smartLogin');
  assert.equal(steps[0].username, 'user_bpjs');
  assert.equal(steps[0].password, 'pass+123{!}');
  assert.equal(steps[1].action, 'smartFillNoka');
  assert.equal(steps[1].noPeserta, '0001234567890');
  assert.equal(steps[1].loginUsername, 'user_bpjs');
  assert.equal(steps[1].waitMs, 2000);
});

test('MacroRunner mencegah dua makro berjalan bersamaan (BUSY lock)', async () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'autobiometrik-macro-'));
  const configManager = new ConfigManager({
    configPath: path.join(tmpDir, 'config.json'),
  });
  configManager.load();
  const logger = new Logger();

  let resolveMacro;
  const mockBridge = {
    runWinMacro: () =>
      new Promise((resolve) => {
        resolveMacro = () =>
          resolve({ ok: true, windowFound: true, inputBlocked: false, warnings: [] });
      }),
  };

  const mockProc = {
    isProcessRunning: async () => false,
    launchExecutable: () => ({ pid: 5555, exeName: 'frista.exe', processName: 'frista' }),
    killExecutable: async () => ({ stopped: true, message: 'ok' }),
  };

  const runner = new MacroRunner({
    configManager,
    logger,
    bridge: mockBridge,
    proc: mockProc,
  });

  const firstRun = runner.runFrista('0001112223334');

  // Tunggu sebentar agar firstRun masuk ke bridge
  await new Promise((r) => setTimeout(r, 20));

  await assert.rejects(() => runner.runFingerprint('0005556667778'), (err) => {
    assert.equal(err.code, 'BUSY');
    return true;
  });

  resolveMacro();
  const result = await firstRun;
  assert.equal(result.pid, 5555);
  assert.equal(runner.busy, false);

  fs.rmSync(tmpDir, { recursive: true, force: true });
});
