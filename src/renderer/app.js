const api = window.autobiometrik;

let currentConfig = null;
let toastTimer = null;

function showToast(message, type = 'info') {
  const el = document.getElementById('toast');
  el.textContent = message;
  el.className = `toast ${type}`;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    el.className = 'toast hidden';
  }, 3500);
}

function setupTabs() {
  const buttons = document.querySelectorAll('.nav-btn');
  const panels = document.querySelectorAll('.tab-panel');
  buttons.forEach((btn) => {
    btn.addEventListener('click', () => {
      buttons.forEach((b) => b.classList.remove('active'));
      panels.forEach((p) => p.classList.remove('active'));
      btn.classList.add('active');
      document.getElementById(`tab-${btn.dataset.tab}`).classList.add('active');
    });
  });
}

function renderEndpoints(host, port) {
  const base = `http://${host || '127.0.0.1'}:${port || 5000}`;
  const items = [
    { url: `${base}/run_exe?no_peserta=NOKA`, desc: 'Jalankan & isi otomatis Frista' },
    { url: `${base}/run_finger_exe?no_peserta=NOKA`, desc: 'Jalankan & isi otomatis Fingerprint' },
    { url: `${base}/stop_exe`, desc: 'Tutup aplikasi Frista' },
    { url: `${base}/stop_finger_exe`, desc: 'Tutup aplikasi Fingerprint' },
    { url: `${base}/status`, desc: 'Cek status server & proses biometrik' },
  ];

  const container = document.getElementById('endpointList');
  container.innerHTML = '';

  items.forEach((item) => {
    const row = document.createElement('div');
    row.className = 'endpoint-item';

    const left = document.createElement('div');
    const code = document.createElement('code');
    code.textContent = item.url;
    const desc = document.createElement('div');
    desc.className = 'endpoint-desc';
    desc.textContent = item.desc;
    left.appendChild(code);
    left.appendChild(desc);

    const copyBtn = document.createElement('button');
    copyBtn.className = 'btn btn-secondary btn-sm';
    copyBtn.innerHTML = '<i class="fa-solid fa-copy"></i><span>Salin</span>';
    copyBtn.addEventListener('click', () => {
      navigator.clipboard.writeText(item.url);
      showToast('URL disalin ke clipboard', 'success');
    });

    row.appendChild(left);
    row.appendChild(copyBtn);
    container.appendChild(row);
  });
}

function updatePathBadges(paths) {
  const fBadge = document.getElementById('badgeFristaExists');
  const gBadge = document.getElementById('badgeFingerExists');

  if (paths.fristaExists) {
    fBadge.textContent = 'File ditemukan';
    fBadge.className = 'badge ok';
  } else {
    fBadge.textContent = 'File tidak ditemukan';
    fBadge.className = 'badge missing';
  }

  if (paths.fingerExists) {
    gBadge.textContent = 'File ditemukan';
    gBadge.className = 'badge ok';
  } else {
    gBadge.textContent = 'File tidak ditemukan';
    gBadge.className = 'badge missing';
  }
}

async function loadConfig() {
  const data = await api.getConfig();
  currentConfig = data.config;

  document.getElementById('cfgPathFrista').value = currentConfig.path || '';
  document.getElementById('cfgPathFinger').value = currentConfig.pathfinger || '';
  document.getElementById('cfgUsername').value = currentConfig.username || '';
  document.getElementById('cfgPassword').value = currentConfig.password || '';
  document.getElementById('cfgHost').value = currentConfig.host || '127.0.0.1';
  document.getElementById('cfgPort').value = currentConfig.port || 5000;
  document.getElementById('cfgBlockInput').checked = Boolean(currentConfig.blockInput);
  document.getElementById('cfgAutoStart').checked = Boolean(currentConfig.autoStart);
  document.getElementById('cfgMinimizeToTray').checked = Boolean(currentConfig.minimizeToTray);
  document.getElementById('cfgStartMinimized').checked = Boolean(currentConfig.startMinimized);

  const d = currentConfig.delays || {};
  document.getElementById('cfgFristaLaunchMs').value = d.fristaLaunchMs || 4000;
  document.getElementById('cfgFristaAfterLoginMs').value = d.fristaAfterLoginMs || 3000;
  document.getElementById('cfgFingerLaunchMs').value = d.fingerLaunchMs || 3000;
  document.getElementById('cfgFingerAfterLoginMs').value = d.fingerAfterLoginMs || 2500;
  document.getElementById('cfgKeyIntervalMs').value = d.keyIntervalMs || 150;
  document.getElementById('cfgMacroTimeoutMs').value = d.macroTimeoutMs || 25000;

  document.getElementById('configPathLabel').textContent = `File: ${data.configPath}`;
  updatePathBadges(data.paths);
  renderEndpoints(currentConfig.host, currentConfig.port);
}

async function refreshStatus() {
  const status = await api.getStatus();
  const srv = status.server || {};

  const pill = document.getElementById('sidebarServerStatus');
  if (srv.running) {
    pill.innerHTML = `<span class="dot online"></span><span>API Online :${srv.port}</span>`;
    document.getElementById('dashServerState').textContent = 'Aktif (Online)';
    document.getElementById('dashServerUrl').textContent = `http://${srv.host}:${srv.port}`;
  } else {
    pill.innerHTML = `<span class="dot offline"></span><span>API Offline</span>`;
    document.getElementById('dashServerState').textContent = 'Nonaktif';
    document.getElementById('dashServerUrl').textContent = srv.error || 'Server berhenti';
  }

  document.getElementById('dashFristaState').textContent = status.processes?.frista
    ? 'Sedang Berjalan'
    : 'Tidak Aktif';
  document.getElementById('dashFristaPathCheck').textContent = status.paths?.fristaExists
    ? 'File exe valid'
    : 'Path exe belum ditemukan';

  document.getElementById('dashFingerState').textContent = status.processes?.fingerprint
    ? 'Sedang Berjalan'
    : 'Tidak Aktif';
  document.getElementById('dashFingerPathCheck').textContent = status.paths?.fingerExists
    ? 'File exe valid'
    : 'Path exe belum ditemukan';
}

function appendLogEntry(entry) {
  const container = document.getElementById('logContainer');
  const line = document.createElement('div');
  line.className = 'log-line';

  const time = document.createElement('span');
  time.className = 'log-time';
  time.textContent = new Date(entry.timestamp).toLocaleTimeString('id-ID');

  const level = document.createElement('span');
  level.className = `log-level ${entry.level}`;
  level.textContent = `[${entry.level.toUpperCase()}]`;

  const msg = document.createElement('span');
  msg.className = 'log-msg';
  msg.textContent = entry.message;

  line.appendChild(time);
  line.appendChild(level);
  line.appendChild(msg);
  container.appendChild(line);
  container.scrollTop = container.scrollHeight;
}

async function loadLogs() {
  const entries = await api.getLogs();
  const container = document.getElementById('logContainer');
  container.innerHTML = '';
  entries.forEach(appendLogEntry);
}

function bindEvents() {
  document.getElementById('btnRefreshStatus').addEventListener('click', async () => {
    await refreshStatus();
    showToast('Status diperbarui');
  });

  document.getElementById('btnRestartServer').addEventListener('click', async () => {
    const res = await api.restartServer();
    await refreshStatus();
    if (res.ok) {
      showToast('API Server berhasil di-restart', 'success');
    } else {
      showToast(res.message || 'Gagal restart server', 'error');
    }
  });

  document.getElementById('btnTestFrista').addEventListener('click', async () => {
    const noka = document.getElementById('testNoka').value.trim();
    if (!noka) return showToast('Masukkan nomor peserta (NOKA) terlebih dahulu', 'error');
    showToast(`Menjalankan Frista untuk ${noka}...`);
    const res = await api.runFrista(noka);
    await refreshStatus();
    showToast(res.ok ? 'Makro Frista selesai' : res.message, res.ok ? 'success' : 'error');
  });

  document.getElementById('btnTestFinger').addEventListener('click', async () => {
    const noka = document.getElementById('testNoka').value.trim();
    if (!noka) return showToast('Masukkan nomor peserta (NOKA) terlebih dahulu', 'error');
    showToast(`Menjalankan Fingerprint untuk ${noka}...`);
    const res = await api.runFinger(noka);
    await refreshStatus();
    showToast(res.ok ? 'Makro Fingerprint selesai' : res.message, res.ok ? 'success' : 'error');
  });

  document.getElementById('btnStopFrista').addEventListener('click', async () => {
    const res = await api.stopFrista();
    await refreshStatus();
    showToast(res.message || 'Frista ditutup', res.ok ? 'success' : 'error');
  });

  document.getElementById('btnStopFinger').addEventListener('click', async () => {
    const res = await api.stopFinger();
    await refreshStatus();
    showToast(res.message || 'Fingerprint ditutup', res.ok ? 'success' : 'error');
  });

  document.getElementById('btnBrowseFrista').addEventListener('click', async () => {
    const chosen = await api.browseExe(document.getElementById('cfgPathFrista').value);
    if (chosen) document.getElementById('cfgPathFrista').value = chosen;
  });

  document.getElementById('btnBrowseFinger').addEventListener('click', async () => {
    const chosen = await api.browseExe(document.getElementById('cfgPathFinger').value);
    if (chosen) document.getElementById('cfgPathFinger').value = chosen;
  });

  document.getElementById('btnTogglePassword').addEventListener('click', (e) => {
    const input = document.getElementById('cfgPassword');
    const btn = e.currentTarget;
    const isPass = input.type === 'password';
    input.type = isPass ? 'text' : 'password';
    btn.innerHTML = isPass
      ? '<i class="fa-solid fa-eye-slash"></i><span>Sembunyi</span>'
      : '<i class="fa-solid fa-eye"></i><span>Lihat</span>';
  });

  document.getElementById('btnOpenConfigDir').addEventListener('click', () => {
    api.openConfigFolder();
  });

  document.getElementById('settingsForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const payload = {
      path: document.getElementById('cfgPathFrista').value.trim(),
      pathfinger: document.getElementById('cfgPathFinger').value.trim(),
      username: document.getElementById('cfgUsername').value,
      password: document.getElementById('cfgPassword').value,
      host: document.getElementById('cfgHost').value.trim(),
      port: Number(document.getElementById('cfgPort').value),
      blockInput: document.getElementById('cfgBlockInput').checked,
      autoStart: document.getElementById('cfgAutoStart').checked,
      minimizeToTray: document.getElementById('cfgMinimizeToTray').checked,
      startMinimized: document.getElementById('cfgStartMinimized').checked,
      delays: {
        fristaLaunchMs: Number(document.getElementById('cfgFristaLaunchMs').value),
        fristaAfterLoginMs: Number(document.getElementById('cfgFristaAfterLoginMs').value),
        fingerLaunchMs: Number(document.getElementById('cfgFingerLaunchMs').value),
        fingerAfterLoginMs: Number(document.getElementById('cfgFingerAfterLoginMs').value),
        keyIntervalMs: Number(document.getElementById('cfgKeyIntervalMs').value),
        macroTimeoutMs: Number(document.getElementById('cfgMacroTimeoutMs').value),
      },
    };

    const res = await api.saveConfig(payload);
    if (res.ok) {
      currentConfig = res.config;
      updatePathBadges(res.paths);
      renderEndpoints(res.config.host, res.config.port);
      await refreshStatus();
      showToast('Pengaturan berhasil disimpan', 'success');
    } else {
      showToast('Gagal menyimpan pengaturan', 'error');
    }
  });

  document.getElementById('btnClearLogs').addEventListener('click', async () => {
    await api.clearLogs();
    showToast('Log dibersihkan');
  });

  document.getElementById('btnCopyLogs').addEventListener('click', () => {
    const text = document.getElementById('logContainer').innerText;
    navigator.clipboard.writeText(text);
    showToast('Log disalin ke clipboard', 'success');
  });

  api.onLogEntry((entry) => appendLogEntry(entry));
  api.onLogsCleared(() => {
    document.getElementById('logContainer').innerHTML = '';
  });
}

(async function init() {
  setupTabs();
  bindEvents();
  await loadConfig();
  await refreshStatus();
  await loadLogs();
  setInterval(refreshStatus, 5000);
})();
