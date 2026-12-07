# AutoBiometrik Desktop (Node.js `.exe`)

**AutoBiometrik Desktop** adalah aplikasi desktop Windows berbasis **Node.js + Electron** untuk mengotomatisasi validasi biometrik BPJS Kesehatan (**Frista / Face Recognition** & **Aplikasi Sidik Jari / Fingerprint**) yang terintegrasi dengan **SIMRS** maupun **APM (Anjungan Pendaftaran Mandiri)**.

Aplikasi ini dibangun ulang menggunakan Node.js & Electron dengan **installer `.exe`**, **antarmuka grafis (GUI)**, serta **System Tray**, dan tetap **100% kompatibel** dengan endpoint API dari repositori referensi [`dimasnurpanca/autobiometrik`](https://github.com/dimasnurpanca/autobiometrik).

---

## Download Aplikasi (Windows x64)

[![Download Installer (.exe)](https://img.shields.io/badge/Download_Installer-AutoBiometrik--Setup--1.0.0.exe-faae2b?style=for-the-badge&logo=windows&logoColor=18181b)](https://drive.google.com/file/d/1XDGErz82u2h9zH2yG5uXlqx3ldO3AGqo/view?usp=sharing)
[![Download Portable (.exe)](https://img.shields.io/badge/Download_Portable-AutoBiometrik--Portable--1.0.0.exe-2dd4bf?style=for-the-badge&logo=windows&logoColor=18181b)](https://drive.google.com/file/d/1SrRGXS4MdfLaYUZUMvwWOumTZ0ZT_GnS/view?usp=sharing)

- **Installer (`.exe`)**: Cocok untuk komputer loket/APM — otomatis membuat shortcut Desktop & Start Menu ([Unduh di sini](https://drive.google.com/file/d/1XDGErz82u2h9zH2yG5uXlqx3ldO3AGqo/view?usp=sharing)).
- **Portable (`.exe`)**: Langsung klik dan jalankan tanpa proses instalasi ([Unduh di sini](https://drive.google.com/file/d/1SrRGXS4MdfLaYUZUMvwWOumTZ0ZT_GnS/view?usp=sharing)).

---

## Daftar Isi

- [Download Aplikasi (Windows x64)](#download-aplikasi-windows-x64)
- [Fitur Utama](#fitur-utama)
- [Persyaratan Sistem](#persyaratan-sistem)
- [Cara Instalasi & Penggunaan](#cara-instalasi--penggunaan)
- [Dokumentasi API Endpoint](#dokumentasi-api-endpoint)
- [Contoh Integrasi SIMRS / APM](#contoh-integrasi-simrs--apm)
- [Konfigurasi `config.json`](#konfigurasi-configjson)
- [Tips Auto-Close dengan vClaim](#tips-auto-close-dengan-vclaim)
- [Pengembangan & Build `.exe`](#pengembangan--build-exe)
- [Struktur Proyek](#struktur-proyek)
- [Troubleshooting](#troubleshooting)
- [Lisensi](#lisensi)


---

## Download Aplikasi (Windows x64)

[![Download Installer (.exe)](https://img.shields.io/badge/Download_Installer-AutoBiometrik--Setup--1.0.0.exe-faae2b?style=for-the-badge&logo=windows&logoColor=18181b)](https://drive.google.com/file/d/1XDGErz82u2h9zH2yG5uXlqx3ldO3AGqo/view?usp=sharing)
[![Download Portable (.exe)](https://img.shields.io/badge/Download_Portable-AutoBiometrik--Portable--1.0.0.exe-2dd4bf?style=for-the-badge&logo=windows&logoColor=18181b)](https://drive.google.com/file/d/1SrRGXS4MdfLaYUZUMvwWOumTZ0ZT_GnS/view?usp=sharing)

- **Installer (`.exe`)**: Cocok untuk komputer loket/APM — otomatis membuat shortcut Desktop & Start Menu ([Unduh di sini](https://drive.google.com/file/d/1XDGErz82u2h9zH2yG5uXlqx3ldO3AGqo/view?usp=sharing)).
- **Portable (`.exe`)**: Langsung klik dan jalankan tanpa proses instalasi ([Unduh di sini](https://drive.google.com/file/d/1SrRGXS4MdfLaYUZUMvwWOumTZ0ZT_GnS/view?usp=sharing)).

---

## Fitur Utama

- **Instalasi Mudah (`.exe` Installer & Portable)**
  Tersedia installer Windows (NSIS) dengan wizard *Next–Next–Finish*, shortcut Desktop & Start Menu, serta versi Portable tanpa instalasi.
- **Antarmuka GUI Modern & System Tray**
  Tidak perlu mengedit `config.json` secara manual. Pilih file `frista.exe` dan `After.exe` lewat tombol *Browse*, atur kredensial, ubah port/delay, dan pantau status dari System Tray.
- **API Lokal (`127.0.0.1:5000`) + CORS Aktif**
  Dapat dipanggil langsung dari aplikasi web (browser) SIMRS/APM maupun aplikasi desktop tanpa kendala CORS.
- **Login & Isi Nomor BPJS (NOKA) Otomatis**
  Membuka aplikasi Frista atau Fingerprint, melakukan login otomatis, dan langsung mengisi nomor peserta BPJS pasien.
- **Auto Block Input Aman**
  Opsi memblokir input mouse/keyboard selama makro berjalan agar pasien/petugas tidak mengganggu proses pengetikan, dilengkapi pengaman `try/finally` + timeout agar input pasti kembali normal.
- **Anti-Tabrakan Request (Lock/Queue)**
  Mencegah dua makro berjalan bersamaan jika ada klik ganda dari APM/SIMRS.
- **Log Aktivitas Real-time & File Log Harian**
  Memudahkan tim IT rumah sakit melakukan pemantauan dan troubleshooting.
- **Auto-Start Windows**
  Opsi agar aplikasi berjalan otomatis saat komputer loket/APM dinyalakan.

---

## Persyaratan Sistem

- **Sistem Operasi**: Windows 10 / Windows 11 (64-bit / x64).
- **Aplikasi Biometrik BPJS** sudah terinstal di komputer target:
  - **Frista** (`frista.exe`, umumnya di `C:\frista\frista.exe`).
  - **Aplikasi Sidik Jari BPJS Kesehatan** (`After.exe`, umumnya di `C:\Program Files (x86)\BPJS Kesehatan\Aplikasi Sidik Jari BPJS Kesehatan\After.exe`).
- **Node.js v18+** *(hanya diperlukan jika ingin menjalankan dari source code atau melakukan build `.exe` sendiri)*.

---

## Cara Instalasi & Penggunaan

### 1. Instalasi untuk Pengguna Akhir (Komputer Loket / APM)

1. Unduh dan jalankan file [**`AutoBiometrik-Setup-1.0.0.exe`**](https://drive.google.com/file/d/1XDGErz82u2h9zH2yG5uXlqx3ldO3AGqo/view?usp=sharing) (atau gunakan versi portable [**`AutoBiometrik-Portable-1.0.0.exe`**](https://drive.google.com/file/d/1SrRGXS4MdfLaYUZUMvwWOumTZ0ZT_GnS/view?usp=sharing) tanpa instalasi).
2. Ikuti langkah instalasi hingga selesai, lalu buka **AutoBiometrik** dari Desktop / Start Menu.
3. Buka tab **Pengaturan**:
   - Klik **Browse...** pada **Path Frista** dan arahkan ke `frista.exe`.
   - Klik **Browse...** pada **Path Fingerprint** dan arahkan ke `After.exe`.
   - Isi **Username** dan **Password** akun biometrik BPJS.
   - *(Opsional)* Sesuaikan **Port API** (default `5000`), centang **Jalankan otomatis saat Windows menyala**, dan sesuaikan **Delay Makro** sesuai kecepatan komputer.
4. Klik **Simpan Pengaturan**.
5. Buka tab **Dashboard**, masukkan nomor kartu BPJS uji coba di bagian **Uji Coba Cepat (Quick Test)**, lalu klik **Jalankan Frista** atau **Jalankan Fingerprint** untuk memastikan otomatisasi berjalan lancar.

> **Catatan Hak Akses Administrator:**
> Jika Anda mengaktifkan opsi **Blokir input mouse/keyboard saat makro berjalan (`BlockInput`)** atau aplikasi `After.exe` berjalan sebagai Administrator, jalankan AutoBiometrik dengan klik kanan → **Run as administrator** (atau atur di *Properties → Compatibility → Run this program as an administrator*).

---

## Dokumentasi API Endpoint

Secara default, server API lokal berjalan di **`http://127.0.0.1:5000`**. Semua endpoint mendukung metode **`GET`** maupun **`POST`** dan sudah mengaktifkan header **CORS (`*`)**.

| Method | Endpoint | Parameter | Deskripsi |
|---|---|---|---|
| `GET` / `POST` | `/run_exe?no_peserta=NOKA` | `no_peserta` *(wajib)* | Menjalankan Frista, login otomatis, dan mengisi NOKA |
| `GET` / `POST` | `/run_finger_exe?no_peserta=NOKA` | `no_peserta` *(wajib)* | Menjalankan Fingerprint (`After.exe`), login otomatis, dan mengisi NOKA |
| `GET` / `POST` | `/stop_exe` | - | Menutup proses aplikasi Frista |
| `GET` / `POST` | `/stop_finger_exe` | - | Menutup proses aplikasi Fingerprint |
| `GET` | `/status` | - | Mengecek status server, lock makro, validitas path, dan status proses Frista/Fingerprint |
| `GET` | `/health` | - | Health check layanan AutoBiometrik |

### Contoh Response

**Sukses (`200 OK`) — `GET /run_exe?no_peserta=0001234567890`:**
```json
{
  "ok": true,
  "status": "success",
  "app": "frista",
  "no_peserta": "0001234567890",
  "pid": 12456,
  "exeName": "frista.exe",
  "windowFound": true,
  "inputBlocked": true,
  "warnings": []
}
```

**Parameter Kosong (`400 Bad Request`):**
```json
{
  "ok": false,
  "status": "error",
  "message": "Parameter no_peserta wajib diisi. Contoh: /run_exe?no_peserta=0001234567890"
}
```

**Sedang Sibuk (`409 Conflict`):**
```json
{
  "ok": false,
  "status": "error",
  "app": "frista",
  "message": "Sedang menjalankan proses lain (frista:0001234567890). Tunggu hingga selesai."
}
```

---

## Contoh Integrasi SIMRS / APM

### JavaScript (Frontend Web SIMRS / APM)

```javascript
async function bukaFrista(noPeserta) {
  const res = await fetch(
    `http://127.0.0.1:5000/run_exe?no_peserta=${encodeURIComponent(noPeserta)}`
  );
  const data = await res.json();
  if (!data.ok) {
    alert(`Gagal menjalankan Frista: ${data.message}`);
  }
}

async function tutupFrista() {
  await fetch('http://127.0.0.1:5000/stop_exe');
}

async function bukaFingerprint(noPeserta) {
  const res = await fetch(
    `http://127.0.0.1:5000/run_finger_exe?no_peserta=${encodeURIComponent(noPeserta)}`
  );
  return res.json();
}

async function tutupFingerprint() {
  await fetch('http://127.0.0.1:5000/stop_finger_exe');
}
```

### cURL / Command Line

```bash
curl "http://127.0.0.1:5000/run_exe?no_peserta=0001234567890"
curl "http://127.0.0.1:5000/stop_exe"
curl "http://127.0.0.1:5000/run_finger_exe?no_peserta=0001234567890"
curl "http://127.0.0.1:5000/stop_finger_exe"
curl "http://127.0.0.1:5000/status"
```

---

## Konfigurasi `config.json`

File konfigurasi tersimpan otomatis di:
- `%APPDATA%\autobiometrik-desktop\config.json` *(dapat dibuka langsung dari tombol **Buka Folder Config** di tab Pengaturan)*.
- **Migrasi Otomatis**: Jika Anda sudah memiliki file `config.json` dari versi lama di folder yang sama dengan file `.exe`, aplikasi akan membacanya otomatis saat pertama kali dijalankan.

Contoh isi `config.json`:

```json
{
  "path": "C:\\frista\\frista.exe",
  "pathfinger": "C:\\Program Files (x86)\\BPJS Kesehatan\\Aplikasi Sidik Jari BPJS Kesehatan\\After.exe",
  "username": "username_bpjs",
  "password": "password_bpjs",
  "host": "127.0.0.1",
  "port": 5000,
  "blockInput": true,
  "autoStart": false,
  "startMinimized": false,
  "minimizeToTray": true,
  "delays": {
    "fristaLaunchMs": 4000,
    "fristaAfterLoginMs": 3000,
    "fingerLaunchMs": 3000,
    "fingerAfterLoginMs": 2500,
    "keyIntervalMs": 150,
    "macroTimeoutMs": 25000
  }
}
```

---

## Tips Auto-Close dengan vClaim

Agar memori komputer loket/APM tetap ringan setelah pasien selesai melakukan validasi wajah atau sidik jari:

1. Setelah memanggil `/run_exe` atau `/run_finger_exe`, lakukan polling berkala (misal setiap 3–5 detik) dari SIMRS/APM ke endpoint **Cek Status Fingerprint vClaim BPJS**.
2. Begitu status validasi pasien berubah menjadi **valid / sudah rekam**, panggil otomatis:
   - `http://127.0.0.1:5000/stop_exe` untuk menutup Frista.
   - `http://127.0.0.1:5000/stop_finger_exe` untuk menutup Fingerprint.

---

## Pengembangan & Build `.exe`

```powershell
# 1. Clone repositori
git clone https://github.com/apipduabelas/autobiometrik.git
cd autobiometrik

# 2. Install dependensi
npm install

# 3. (Jika postinstall electron dilewati oleh npm) unduh binary Electron
node node_modules/electron/install.js

# 4. Jalankan dalam mode development
npm start

# 5. Jalankan unit test
npm test

# 6. Build installer .exe (NSIS) dan versi Portable ke folder dist/
npm run build
```

Hasil build akan dibuat di folder `dist/`:
- `dist/AutoBiometrik-Setup-1.0.0.exe` — Installer Windows (NSIS)
- `dist/AutoBiometrik-Portable-1.0.0.exe` — Versi Portable (tanpa instalasi)

---

## Struktur Proyek

```text
autobiometrik/
├── assets/
│   ├── icon.ico                  # Ikon aplikasi Windows & System Tray
│   └── icon.png
├── scripts/
│   ├── generate-icon.js          # Generator ikon aplikasi
│   └── win-macro.ps1             # Helper Win32/PowerShell (Focus, BlockInput, SendKeys)
├── src/
│   ├── automation/
│   │   ├── macroRunner.js        # Orkestrasi makro & mekanisme lock antrean
│   │   ├── processManager.js     # Manajemen proses (spawn, tasklist, taskkill)
│   │   └── winBridge.js          # Eksekutor aman scripts/win-macro.ps1
│   ├── main/
│   │   ├── config.js             # Baca/tulis/validasi & migrasi config.json
│   │   ├── index.js              # Entry point Electron & single-instance lock
│   │   ├── ipc.js                # Bridge komunikasi IPC antara GUI & backend
│   │   └── tray.js               # System Tray & menu klik kanan
│   ├── renderer/
│   │   ├── app.js                # Logic antarmuka pengguna
│   │   ├── index.html            # Halaman Dashboard, Pengaturan, dan Log Aktivitas
│   │   ├── preload.js            # ContextBridge aman
│   │   └── styles.css            # Tampilan UI desktop
│   └── server/
│       ├── api.js                # Server HTTP Express + CORS
│       └── logger.js             # Logger real-time + file log harian
├── tests/
│   ├── api.test.js               # Unit test endpoint API
│   ├── config.test.js            # Unit test konfigurasi & migrasi
│   └── macroRunner.test.js       # Unit test makro & BUSY lock
├── electron-builder.yml          # Konfigurasi packaging NSIS & Portable .exe
└── package.json
```

---

## Troubleshooting

- **Peringatan `BlockInput tidak aktif (butuh hak akses Administrator)`**
  Jalankan AutoBiometrik sebagai Administrator (*Run as administrator*), atau matikan centang *Blokir input* di tab Pengaturan jika tidak dibutuhkan.
- **Username/NOKA belum sempat terketik karena aplikasi Frista/Fingerprint lambat terbuka**
  Naikkan nilai **Tunggu Buka Frista (ms)** / **Tunggu Buka Finger (ms)** dan **Tunggu Login (ms)** di tab **Pengaturan** lalu simpan.
- **API gagal berjalan (`EADDRINUSE`)**
  Port `5000` sedang dipakai aplikasi lain (misalnya versi AutoBiometrik lama). Tutup aplikasi lama atau ubah **Port API** di tab Pengaturan.
- **File `frista.exe` atau `After.exe` tidak ditemukan**
  Pastikan indikator hijau **File ditemukan** muncul di tab Pengaturan setelah memilih file melalui tombol **Browse...**.

---

## Lisensi

Proyek ini dirilis di bawah lisensi [MIT](package.json).
Terinspirasi dari konsep & spesifikasi API [`dimasnurpanca/autobiometrik`](https://github.com/dimasnurpanca/autobiometrik).
