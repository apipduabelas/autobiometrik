const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('http');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { createApiApp } = require('../src/server/api');
const { ConfigManager } = require('../src/main/config');
const { Logger } = require('../src/server/logger');

function requestJson(baseUrl, reqPath) {
  return new Promise((resolve, reject) => {
    http
      .get(`${baseUrl}${reqPath}`, (res) => {
        let data = '';
        res.on('data', (chunk) => (data += chunk));
        res.on('end', () => {
          resolve({
            status: res.statusCode,
            headers: res.headers,
            body: JSON.parse(data),
          });
        });
      })
      .on('error', reject);
  });
}

test('API endpoints kompatibel dengan dimasnurpanca/autobiometrik', async () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'autobiometrik-api-'));
  const configManager = new ConfigManager({
    configPath: path.join(tmpDir, 'config.json'),
  });
  configManager.load();

  const logger = new Logger();
  const calls = [];
  const mockRunner = {
    async runFrista(noka) {
      calls.push(['runFrista', noka]);
      return { pid: 1001, exeName: 'frista.exe' };
    },
    async runFingerprint(noka) {
      calls.push(['runFingerprint', noka]);
      return { pid: 1002, exeName: 'After.exe' };
    },
    async stopFrista() {
      calls.push(['stopFrista']);
      return { stopped: true, message: 'frista.exe berhasil ditutup' };
    },
    async stopFingerprint() {
      calls.push(['stopFingerprint']);
      return { stopped: true, message: 'After.exe berhasil ditutup' };
    },
    async getStatus() {
      return { busy: false, currentTask: null, processes: { frista: false, fingerprint: false } };
    },
  };

  const app = createApiApp({ configManager, macroRunner: mockRunner, logger });
  const server = await new Promise((resolve) => {
    const s = app.listen(0, '127.0.0.1', () => resolve(s));
  });

  const { port } = server.address();
  const baseUrl = `http://127.0.0.1:${port}`;

  try {
    const health = await requestJson(baseUrl, '/health');
    assert.equal(health.status, 200);
    assert.equal(health.body.ok, true);
    assert.equal(health.headers['access-control-allow-origin'], '*');

    const missingParam = await requestJson(baseUrl, '/run_exe');
    assert.equal(missingParam.status, 400);
    assert.equal(missingParam.body.ok, false);

    const runFrista = await requestJson(baseUrl, '/run_exe?no_peserta=0001234567890');
    assert.equal(runFrista.status, 200);
    assert.equal(runFrista.body.ok, true);
    assert.equal(runFrista.body.no_peserta, '0001234567890');

    const runFinger = await requestJson(baseUrl, '/run_finger_exe?no_peserta=0009876543210');
    assert.equal(runFinger.status, 200);
    assert.equal(runFinger.body.ok, true);
    assert.equal(runFinger.body.app, 'fingerprint');

    const stopFrista = await requestJson(baseUrl, '/stop_exe');
    assert.equal(stopFrista.status, 200);
    assert.equal(stopFrista.body.stopped, true);

    const stopFinger = await requestJson(baseUrl, '/stop_finger_exe');
    assert.equal(stopFinger.status, 200);
    assert.equal(stopFinger.body.stopped, true);

    assert.deepEqual(calls, [
      ['runFrista', '0001234567890'],
      ['runFingerprint', '0009876543210'],
      ['stopFrista'],
      ['stopFingerprint'],
    ]);
  } finally {
    await new Promise((resolve) => server.close(resolve));
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});
