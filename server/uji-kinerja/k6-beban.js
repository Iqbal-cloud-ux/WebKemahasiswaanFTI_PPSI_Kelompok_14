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

const waktuHalaman = {
  Login: new Trend('halaman_login', true),
  Beranda: new Trend('halaman_beranda', true),
  'Status pengajuan': new Trend('halaman_status', true),
};
const loginUlang = new Counter('login_ulang');

export const options = {
  scenarios: { [SKENARIO]: POLA[SKENARIO] },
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
