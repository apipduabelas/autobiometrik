const { spawn } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { WIN_MACRO_PS1 } = require('./winMacroScript');

function runWinMacro(payload, options = {}) {
  const timeoutMs = options.timeoutMs || 30000;
  const payloadBase64 = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64');

  const tmpFile = path.join(
    os.tmpdir(),
    `autobiometrik-macro-${process.pid}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}.ps1`
  );

  try {
    fs.writeFileSync(tmpFile, WIN_MACRO_PS1, 'utf8');
  } catch (err) {
    return Promise.reject(new Error(`Gagal menyiapkan script makro sementara: ${err.message}`));
  }

  const cleanup = () => {
    try {
      if (fs.existsSync(tmpFile)) fs.unlinkSync(tmpFile);
    } catch (_) {}
  };

  return new Promise((resolve, reject) => {
    const child = spawn(
      'powershell.exe',
      [
        '-NoProfile',
        '-NonInteractive',
        '-STA',
        '-ExecutionPolicy',
        'Bypass',
        '-File',
        tmpFile,
      ],
      {
        windowsHide: true,
        stdio: ['ignore', 'pipe', 'pipe'],
        env: {
          ...process.env,
          AUTOBIOMETRIK_PAYLOAD_B64: payloadBase64,
        },
      }
    );

    let stdout = '';
    let stderr = '';
    let settled = false;

    const timer = setTimeout(() => {
      if (settled) return;
      settled = true;
      try {
        child.kill('SIGKILL');
      } catch (_) {}
      cleanup();
      reject(new Error(`Eksekusi makro melewati batas waktu (${timeoutMs}ms)`));
    }, timeoutMs);

    child.stdout.on('data', (chunk) => {
      stdout += chunk.toString('utf8');
    });

    child.stderr.on('data', (chunk) => {
      stderr += chunk.toString('utf8');
    });

    child.on('error', (err) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      cleanup();
      reject(new Error(`Gagal menjalankan PowerShell: ${err.message}`));
    });

    child.on('close', (code) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      cleanup();

      const rawOut = stdout.trim();
      let parsed = null;
      if (rawOut) {
        const lines = rawOut.split(/\r?\n/).filter(Boolean);
        for (let i = lines.length - 1; i >= 0; i--) {
          try {
            parsed = JSON.parse(lines[i]);
            break;
          } catch (_) {}
        }
      }

      if (code !== 0) {
        const msg =
          (parsed && parsed.error) ||
          (stderr && stderr.trim()) ||
          `Eksekusi makro Windows gagal (exit code ${code})`;
        return reject(new Error(msg));
      }

      if (!parsed) {
        const errInfo = stderr && stderr.trim() ? `: ${stderr.trim()}` : '';
        return reject(new Error(`Script makro tidak mengembalikan output JSON${errInfo}`));
      }

      if (parsed.ok === false) {
        return reject(new Error(parsed.error || 'Makro gagal dijalankan'));
      }

      resolve(parsed);
    });
  });
}

module.exports = {
  runWinMacro,
};
