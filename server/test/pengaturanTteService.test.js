const assert = require('node:assert/strict');
const test = require('node:test');

const dbPath = require.resolve('../src/config/db');
const logPath = require.resolve('../src/models/logModel');
const transaksiPath = require.resolve('../src/utils/transaksi');
const catatanLog = [];
let konfigurasi = [];
let hitungKueri = 0;
const waktu = '2026-11-30 12:00:00';

const jawabKueri = async (sql, parameter = []) => {
  hitungKueri += 1;
  const query = sql.replace(/\s+/g, ' ').trim();
  if (query.startsWith('SELECT') && query.includes('FROM config_tte WHERE user_id = ? LIMIT 1')) {
    const baris = konfigurasi.find((item) => item.user_id === parameter[0]);
    return [baris ? [{ ...baris }] : [], []];
  }
  if (query.startsWith('SELECT') && query.includes('FROM config_tte WHERE id = ?')) {
    const baris = konfigurasi.find((item) => item.id === parameter[0]);
    return [baris ? [{ ...baris }] : [], []];
  }
  if (query.startsWith('UPDATE config_tte SET provider_name')) {
    const [provider_name, api_endpoint, encrypted_secret_key, is_active, id] = parameter;
    konfigurasi = konfigurasi.map((item) => item.id === id
      ? { ...item, provider_name, api_endpoint, encrypted_secret_key, is_active, updated_at: waktu }
      : item);
    return [{ affectedRows: 1 }, []];
  }
  if (query.startsWith('INSERT INTO config_tte')) {
    const [user_id, provider_name, api_endpoint, encrypted_secret_key, is_active] = parameter;
    if (konfigurasi.some((item) => item.user_id === user_id)) throw new Error('Duplikat user_id config_tte');
    const id = Math.max(0, ...konfigurasi.map((item) => item.id)) + 1;
    konfigurasi.push({ id, user_id, provider_name, api_endpoint, encrypted_secret_key, is_active, updated_at: waktu });
    return [{ insertId: id, affectedRows: 1 }, []];
  }
  throw new Error(`Kueri pengujian tidak dikenal: ${query}`);
};

const conn = {
  query: jawabKueri,
  beginTransaction: async () => {},
  commit: async () => {},
  rollback: async () => {},
  release: () => {},
};
const db = { query: jawabKueri, getConnection: async () => conn };
require.cache[dbPath] = { id: dbPath, filename: dbPath, loaded: true, exports: db };
require.cache[logPath] = {
  id: logPath,
  filename: logPath,
  loaded: true,
  exports: { LogAktivitas: { create: async (data) => { catatanLog.push(data); } } },
};
require.cache[transaksiPath] = {
  id: transaksiPath,
  filename: transaksiPath,
  loaded: true,
  exports: { denganTransaksi: async (fn) => fn(conn) },
};

const { ambilPengaturan, simpanPengaturan, validasiData } = require('../src/services/pengaturanTteService');
const DEKAN = { id: 8, role: 'dekan' };
const KASI = { id: 5, role: 'kasi' };
const DATA = {
  provider_name: 'External BSrE API',
  api_endpoint: 'https://bsre.contoh.test/api',
  is_active: true,
};

test.beforeEach(() => {
  konfigurasi = [];
  catatanLog.length = 0;
  hitungKueri = 0;
});

test('hanya pejabat penandatangan dapat membaca atau mengubah pengaturan', async () => {
  await assert.rejects(ambilPengaturan({ id: 2, role: 'staf' }), { status: 403 });
  await assert.rejects(simpanPengaturan({ data: DATA, aktor: { id: 3, role: 'mahasiswa' } }), { status: 403 });
  await assert.rejects(ambilPengaturan({ role: 'kakor' }), { status: 403 });
  assert.equal(hitungKueri, 0);
});

test('setiap pejabat hanya melihat dan mengubah konfigurasi miliknya', async () => {
  konfigurasi.push({
    id: 1,
    user_id: DEKAN.id,
    provider_name: 'Internal Engine FTI',
    api_endpoint: null,
    encrypted_secret_key: '',
    is_active: 1,
    updated_at: waktu,
  });

  const awalKasi = await ambilPengaturan(KASI);
  assert.equal(awalKasi.updated_at, null);
  assert.equal(awalKasi.is_active, false);

  const hasil = await simpanPengaturan({ data: DATA, aktor: KASI, ipAddress: null });
  assert.equal(hasil.provider_name, DATA.provider_name);
  assert.equal(konfigurasi.length, 2);
  assert.equal(konfigurasi.find((item) => item.user_id === KASI.id).provider_name, DATA.provider_name);
  const milikDekan = konfigurasi.find((item) => item.user_id === DEKAN.id);
  assert.equal(milikDekan.provider_name, 'Internal Engine FTI');
  assert.equal(milikDekan.is_active, 1);
  assert.equal((await ambilPengaturan(DEKAN)).provider_name, 'Internal Engine FTI');
  assert.match(catatanLog[0].description, /^Kepala Seksi Umum & Akademik memperbarui pengaturan TTE miliknya/);
  assert.equal(catatanLog[0].userId, KASI.id);
});

test('pembacaan tidak mengembalikan ciphertext atau nilai rahasia', async () => {
  konfigurasi.push({
    id: 1,
    user_id: DEKAN.id,
    provider_name: DATA.provider_name,
    api_endpoint: DATA.api_endpoint,
    encrypted_secret_key: 'v1:ciphertext',
    is_active: 1,
    updated_at: waktu,
  });
  const hasil = await ambilPengaturan(DEKAN);
  assert.deepEqual(hasil, {
    provider_name: DATA.provider_name,
    api_endpoint: DATA.api_endpoint,
    is_active: true,
    has_secret_key: true,
    updated_at: waktu,
  });
});

test('data konfigurasi divalidasi sebelum disimpan', () => {
  assert.throws(() => validasiData({ ...DATA, provider_name: 'provider tidak dikenal' }), { status: 400 });
  assert.throws(() => validasiData({ ...DATA, api_endpoint: 'javascript:alert(1)' }), { status: 400 });
  assert.throws(() => validasiData({ ...DATA, is_active: 'ya' }), { status: 400 });
});

test('menyimpan provider, mengenkripsi rahasia, dan mencatat audit tanpa endpoint atau rahasia', async () => {
  const lama = process.env.TTE_SECRET_ENCRYPTION_KEY;
  process.env.TTE_SECRET_ENCRYPTION_KEY = 'b'.repeat(64);
  try {
    const rahasia = 'rahasia-bsr-e-uji';
    const hasil = await simpanPengaturan({
      data: { ...DATA, secret_key: rahasia },
      aktor: DEKAN,
      ipAddress: '127.0.0.1',
    });

    assert.equal(hasil.provider_name, DATA.provider_name);
    assert.equal(hasil.is_active, true);
    assert.equal(hasil.has_secret_key, true);
    assert.equal(Object.hasOwn(hasil, 'encrypted_secret_key'), false);
    assert.equal(Object.hasOwn(hasil, 'secret_key'), false);
    assert.equal(konfigurasi[0].encrypted_secret_key.includes(rahasia), false);
    assert.equal(catatanLog.length, 1);
    assert.equal(catatanLog[0].action, 'ubah_pengaturan_tte');
    assert.equal(catatanLog[0].description.includes(rahasia), false);
    assert.equal(catatanLog[0].description.includes(DATA.api_endpoint), false);
    assert.equal(catatanLog[0].description.includes('kunci rahasia diganti'), true);
  } finally {
    if (lama === undefined) delete process.env.TTE_SECRET_ENCRYPTION_KEY;
    else process.env.TTE_SECRET_ENCRYPTION_KEY = lama;
  }
});

test('kunci kosong mempertahankan nilai tersimpan dan pilihan hapus menghapusnya', async () => {
  const lama = process.env.TTE_SECRET_ENCRYPTION_KEY;
  process.env.TTE_SECRET_ENCRYPTION_KEY = 'c'.repeat(64);
  try {
    await simpanPengaturan({
      data: { ...DATA, secret_key: 'rahasia-lama' },
      aktor: DEKAN,
      ipAddress: null,
    });
    const ciphertext = konfigurasi[0].encrypted_secret_key;

    await simpanPengaturan({ data: { ...DATA, api_endpoint: '', secret_key: '' }, aktor: DEKAN });
    assert.equal(konfigurasi[0].encrypted_secret_key, ciphertext);
    assert.equal(konfigurasi[0].api_endpoint, null);

    const hasil = await simpanPengaturan({
      data: { ...DATA, secret_key: '', hapus_kunci_rahasia: true },
      aktor: DEKAN,
    });
    assert.equal(konfigurasi[0].encrypted_secret_key, '');
    assert.equal(hasil.has_secret_key, false);
    assert.match(catatanLog[2].description, /kunci rahasia dihapus/);
  } finally {
    if (lama === undefined) delete process.env.TTE_SECRET_ENCRYPTION_KEY;
    else process.env.TTE_SECRET_ENCRYPTION_KEY = lama;
  }
});
