const { execFile } = require('child_process');
const fs = require('fs');
const path = require('path');

function resolveScriptPath(customScriptPath) {
  if (customScriptPath && fs.existsSync(customScriptPath)) {
    return customScriptPath;
  }

  // Packaged Electron app (extraResources)
  if (process.resourcesPath) {
    const packagedPath = path.join(process.resourcesPath, 'scripts', 'win-macro.ps1');
    if (fs.existsSync(packagedPath)) {
      return packagedPath;
    }
  }

  // Development path
  return path.join(__dirname, '..', '..', 'scripts', 'win-macro.ps1');
}

function runWinMacro(payload, options = {}) {
  const scriptPath = resolveScriptPath(options.scriptPath);
  const timeoutMs = options.timeoutMs || 25000;

  if (!fs.existsSync(scriptPath)) {
    return Promise.reject(new Error(`Script makro tidak ditemukan: ${scriptPath}`));
  }

  const payloadBase64 = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64');

  return new Promise((resolve, reject) => {
    execFile(
      'powershell.exe',
      [
        '-NoProfile',
        '-NonInteractive',
        '-STA',
        '-ExecutionPolicy',
        'Bypass',
        '-File',
        scriptPath,
        '-PayloadBase64',
        payloadBase64,
      ],
      {
        windowsHide: true,
        timeout: timeoutMs,
        maxBuffer: 1024 * 1024,
      },
      (err, stdout, stderr) => {
        const rawOut = (stdout || '').trim();
        let parsed = null;
        if (rawOut) {
          const lines = rawOut.split(/\r?\n/).filter(Boolean);
          const lastLine = lines[lines.length - 1];
          try {
            parsed = JSON.parse(lastLine);
          } catch (_) {
            parsed = null;
          }
        }

        if (err) {
          const msg =
            (parsed && parsed.error) ||
            (stderr && stderr.trim()) ||
            err.message ||
            'Eksekusi makro Windows gagal';
          return reject(new Error(msg));
        }

        if (parsed && parsed.ok === false) {
          return reject(new Error(parsed.error || 'Makro gagal dijalankan'));
        }

        resolve(
          parsed || {
            ok: true,
            windowFound: false,
            inputBlocked: false,
            warnings: [],
          }
        );
      }
    );
  });
}

module.exports = {
  resolveScriptPath,
  runWinMacro,
};
