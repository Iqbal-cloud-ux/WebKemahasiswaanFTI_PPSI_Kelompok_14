// Uji beban dan uji stres SILMA dengan k6 (https://k6.io), alat pihak ketiga yang dipasang terpisah
// (Windows: winget install k6). Tidak menambah dependensi di package.json.
//
// Skenario (pilih lewat -e SKENARIO=...):
//   muatan   (bawaan) KNF-05.a: 50 pengguna bersamaan selama 2 menit; target P95 <= 3 detik, gagal < 1%.
//   stres    beban naik bertahap 10 -> 50 -> 100 -> 150 -> 200 pengguna untuk mencari titik patah server.
//   lonjakan 10 pengguna lalu tiba-tiba 150 (misalnya pengumuman wisuda), lalu turun lagi.
//   asap     2 pengguna selama 20 detik: memeriksa skrip dan akun sebelum uji sungguhan.
//
// Jalankan dari folder server/ saat server menyala (PowerShell):
//   $env:UJI_SANDI = '<kata sandi akun uji>'      # jangan ditulis di berkas atau di-commit
//   k6 run uji-kinerja/k6-beban.js
//   k6 run -e SKENARIO=stres -e API=https://alamat-server uji-kinerja/k6-beban.js
//
// Variabel: API (bawaan http://localhost:5000), UJI_IDENTIFIER (bawaan akun uji mahasiswa seed 2311529001),
// UJI_SANDI (wajib; bisa dari variabel lingkungan sistem), JEDA (detik jeda pengguna antarhalaman, bawaan 1-3).
// Jalankan di database UJI: setiap login tercatat di log_aktivitas. Matikan email (EMAIL_MODE kosong).
//
// Satu pengguna maya = satu mahasiswa yang login sekali, lalu berulang-ulang membuka beranda (daftar pengajuan,
// notifikasi, layanan) dan detail status pengajuan, dengan jeda seperti orang membaca. Token dipakai ulang
// sampai ditolak (401), lalu login lagi.
import http from 'k6/http';
import { check, group, sleep } from 'k6';
import { Counter, Trend } from 'k6/metrics';

const API = (__ENV.API || 'http://localhost:5000').replace(/\/$/, '');
const IDENTIFIER = __ENV.UJI_IDENTIFIER || '2311529001';
const SANDI = __ENV.UJI_SANDI || '';
const SKENARIO = (__ENV.SKENARIO || 'muatan').toLowerCase();
const [JEDA_MIN, JEDA_MAKS] = (__ENV.JEDA || '1-3').split('-').map(Number);

const POLA = {
  muatan: { executor: 'ramping-vus', startVUs: 0, stages: [
    { duration: '20s', target: 50 }, { duration: '2m', target: 50 }, { duration: '10s', target: 0 },
  ] },
  stres: { executor: 'ramping-vus', startVUs: 0, stages: [
    { duration: '30s', target: 10 }, { duration: '1m', target: 10 },
    { duration: '30s', target: 50 }, { duration: '1m', target: 50 },
    { duration: '30s', target: 100 }, { duration: '1m', target: 100 },
    { duration: '30s', target: 150 }, { duration: '1m', target: 150 },
    { duration: '30s', target: 200 }, { duration: '1m', target: 200 },
    { duration: '30s', target: 0 },
  ] },
  lonjakan: { executor: 'ramping-vus', startVUs: 0, stages: [
    { duration: '20s', target: 10 }, { duration: '30s', target: 10 },
    { duration: '10s', target: 150 }, { duration: '1m', target: 150 },
    { duration: '10s', target: 10 }, { duration: '30s', target: 10 }, { duration: '10s', target: 0 },
  ] },
  asap: { executor: 'constant-vus', vus: 2, duration: '20s' },
};
if (!POLA[SKENARIO]) throw new Error(`SKENARIO tidak dikenal: ${SKENARIO}. Pilih: ${Object.keys(POLA).join(', ')}`);

// Waktu muat per "halaman" (semua permintaan satu halaman, paralel seperti browser).
const waktuHalaman = {
  Login: new Trend('halaman_login', true),
  Beranda: new Trend('halaman_beranda', true),
  'Status pengajuan': new Trend('halaman_status', true),
};
const loginUlang = new Counter('login_ulang');

export const options = {
  scenarios: { [SKENARIO]: POLA[SKENARIO] },
  // Target KNF-05.a. Pada skenario stres dan lonjakan, GAGAL di sini justru menunjukkan titik patah server.
  thresholds: {
    http_req_failed: ['rate<0.01'],
    http_req_duration: ['p(95)<3000'],
    halaman_login: ['p(95)<3000'],
    halaman_beranda: ['p(95)<3000'],
    halaman_status: ['p(95)<3000'],
    checks: ['rate>0.99'],
  },
  summaryTrendStats: ['avg', 'med', 'p(90)', 'p(95)', 'max'],
};

export function setup() {
  if (!SANDI) throw new Error('UJI_SANDI belum diisi. Contoh PowerShell: $env:UJI_SANDI = \'...\'');
  const sehat = http.get(`${API}/api/kesehatan`);
  if (sehat.status !== 200) throw new Error(`Server tidak siap di ${API} (HTTP ${sehat.status}). Nyalakan server dulu.`);
  // Satu login percobaan agar salah kata sandi ketahuan sebelum ratusan pengguna maya menabrak pembatas login.
  const coba = http.post(`${API}/api/auth/login`, JSON.stringify({ identifier: IDENTIFIER, password: SANDI }),
    { headers: { 'Content-Type': 'application/json' } });
  if (coba.status !== 200) throw new Error(`Login akun uji ${IDENTIFIER} gagal (HTTP ${coba.status}). Periksa UJI_IDENTIFIER dan UJI_SANDI.`);
}

const ukur = (nama, kerja) => {
  const mulai = Date.now();
  const hasil = kerja();
  waktuHalaman[nama].add(Date.now() - mulai);
  return hasil;
};

// Token per pengguna maya (variabel modul = milik satu VU).
let token = null;

const login = () => group('Login', () => ukur('Login', () => {
  const res = http.post(`${API}/api/auth/login`, JSON.stringify({ identifier: IDENTIFIER, password: SANDI }), {
    headers: { 'Content-Type': 'application/json' }, tags: { halaman: 'Login' },
  });
  const ok = check(res, { 'login 200': (r) => r.status === 200 && !!r.json('data.token') });
  token = ok ? res.json('data.token') : null;
  return ok;
}));

const jeda = () => sleep(JEDA_MIN + Math.random() * (JEDA_MAKS - JEDA_MIN));

export default function () {
  if (!token && !login()) { sleep(1); return; }
  const params = (halaman) => ({ headers: { Authorization: `Bearer ${token}` }, tags: { halaman } });

  const daftar = group('Beranda', () => ukur('Beranda', () => {
    const [pengajuan, notifikasi, layanan] = http.batch([
      ['GET', `${API}/api/pengajuan/saya`, null, params('Beranda')],
      ['GET', `${API}/api/notifikasi`, null, params('Beranda')],
      ['GET', `${API}/api/layanan`, null, params('Beranda')],
    ]);
    if ([pengajuan, notifikasi, layanan].some((r) => r.status === 401)) { token = null; loginUlang.add(1); return null; }
    check(pengajuan, { 'daftar pengajuan 200': (r) => r.status === 200 });
    check(notifikasi, { 'notifikasi 200': (r) => r.status === 200 });
    check(layanan, { 'layanan 200': (r) => r.status === 200 });
    return pengajuan.status === 200 ? (pengajuan.json('data') || []) : [];
  }));
  if (!daftar) return;
  jeda();

  if (daftar.length) {
    const pilihan = daftar[Math.floor(Math.random() * daftar.length)];
    group('Status pengajuan', () => ukur('Status pengajuan', () => {
      const res = http.get(`${API}/api/pengajuan/${pilihan.id}`, params('Status pengajuan'));
      if (res.status === 401) { token = null; loginUlang.add(1); return; }
      check(res, { 'detail pengajuan 200': (r) => r.status === 200 });
    }));
    jeda();
  }
}
