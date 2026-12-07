const { spawn, execFile } = require('child_process');
const fs = require('fs');
const path = require('path');

function execFileAsync(command, args, options = {}) {
  return new Promise((resolve, reject) => {
    execFile(command, args, { windowsHide: true, ...options }, (err, stdout, stderr) => {
      if (err) {
        err.stdout = stdout;
        err.stderr = stderr;
        return reject(err);
      }
      resolve({ stdout: stdout || '', stderr: stderr || '' });
    });
  });
}

function getExeName(exePath) {
  if (!exePath) return '';
  return path.basename(exePath);
}

function getProcessBaseName(exePath) {
  const base = getExeName(exePath);
  return base.replace(/\.exe$/i, '');
}

async function isProcessRunning(exePath) {
  const exeName = getExeName(exePath);
  if (!exeName) return false;

  try {
    const { stdout } = await execFileAsync('tasklist', [
      '/FI',
      `IMAGENAME eq ${exeName}`,
      '/FO',
      'CSV',
      '/NH',
    ]);
    return stdout.toLowerCase().includes(`"${exeName.toLowerCase()}"`);
  } catch (_) {
    return false;
  }
}

function launchExecutable(exePath) {
  if (!exePath || !fs.existsSync(exePath)) {
    const err = new Error(`File aplikasi tidak ditemukan: ${exePath || '(kosong)'}`);
    err.code = 'CONFIG_ERROR';
    throw err;
  }

  const cwd = path.dirname(exePath);
  const child = spawn(exePath, [], {
    cwd,
    detached: true,
    stdio: 'ignore',
    windowsHide: false,
  });
  child.unref();

  return {
    pid: child.pid,
    exeName: getExeName(exePath),
    processName: getProcessBaseName(exePath),
  };
}

async function killExecutable(exePath) {
  const exeName = getExeName(exePath);
  if (!exeName) {
    return { stopped: false, message: 'Path aplikasi belum dikonfigurasi' };
  }

  const running = await isProcessRunning(exePath);
  if (!running) {
    return { stopped: false, message: `${exeName} tidak sedang berjalan` };
  }

  try {
    await execFileAsync('taskkill', ['/F', '/IM', exeName, '/T']);
    return { stopped: true, message: `${exeName} berhasil ditutup` };
  } catch (err) {
    const combined = `${err.stdout || ''} ${err.stderr || ''} ${err.message || ''}`;
    if (/not found/i.test(combined)) {
      return { stopped: false, message: `${exeName} sudah tidak berjalan` };
    }
    throw new Error(`Gagal menutup ${exeName}: ${err.message}`);
  }
}

module.exports = {
  getExeName,
  getProcessBaseName,
  isProcessRunning,
  launchExecutable,
  killExecutable,
};
