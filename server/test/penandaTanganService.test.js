const assert = require('node:assert/strict');
const test = require('node:test');

// Database tiruan. layananPejabat = layanan yang masih menunjuk pejabat; galatInsert = galat yang dilempar INSERT/UPDATE.
const keadaan = { layananPejabat: [], galatTulis: null, ada: true };
const kueri = [];
const conn = {
  query: async (sql, parameter) => {
    kueri.push({ sql, parameter });
    if (sql.includes('SELECT id FROM penanda_tangan WHERE id = ? FOR UPDATE')) return [[keadaan.ada ? { id: parameter[0] } : null].filter(Boolean)];
    if (sql.includes('SELECT id, jabatan FROM penanda_tangan')) return [[keadaan.ada ? { id: parameter[0], jabatan: 'Wakil Dekan I' } : null].filter(Boolean)];
    if (sql.includes('SELECT nama_layanan FROM jenis_layanan')) return [keadaan.layananPejabat];
    if ((sql.startsWith('INSERT INTO penanda_tangan') || sql.startsWith('UPDATE penanda_tangan SET nama')) && keadaan.galatTulis) throw keadaan.galatTulis;
    if (sql.startsWith('INSERT INTO penanda_tangan')) return [{ insertId: 12, affectedRows: 1 }];
    return [{ affectedRows: 1 }];
  },
  beginTransaction: async () => {},
  commit: async () => {},
  rollback: async () => {},
  release: () => {},
};
const dbPath = require.resolve('../src/config/db');
require.cache[dbPath] = { id: dbPath, filename: dbPath, loaded: true, exports: { query: conn.query, getConnection: async () => conn } };

const { tambah, ubah, ubahStatus } = require('../src/services/penandaTanganService');

const STAF = { id: 1, role: 'staf', ip: '127.0.0.1' };
const DATA = { nama: 'Pejabat Uji Baru, M.T.', nip: '990000000000000199', pangkat_golongan: '', jabatan: 'Wakil Dekan I', peran: 'wadek1' };

test.beforeEach(() => {
  kueri.length = 0;
  Object.assign(keadaan, { layananPejabat: [], galatTulis: null, ada: true });
});

test('staf menambah penanda tangan; data dirapikan dan dicatat di log', async () => {
  assert.deepEqual(await tambah({ ...DATA, nama: '  Pejabat  Uji Baru, M.T. ', nip: '9900 0000 0000 0001 99' }, STAF), { id: 12 });
  const insert = kueri.find((k) => k.sql.startsWith('INSERT INTO penanda_tangan'));
  assert.deepEqual(insert.parameter, ['Pejabat Uji Baru, M.T.', '990000000000000199', null, 'Wakil Dekan I', 'wadek1']);
  assert.ok(kueri.some((k) => k.parameter?.[1] === 'tambah_penanda_tangan'));
});

test('data tidak valid ditolak dengan pesan yang menyebut kolomnya', async () => {
  assert.throws(() => tambah({ ...DATA, nip: '12ab' }, STAF), { status: 400, message: /NIP/ });
  assert.throws(() => tambah({ ...DATA, peran: 'staf' }, STAF), { status: 400, message: /peran persetujuan/ });
  assert.throws(() => tambah({ ...DATA, jabatan: '' }, STAF), { status: 400, message: /Jabatan/ });
  assert.throws(() => tambah(DATA, { id: 2, role: 'dekan' }), { status: 403 });
});

test('NIP kembar dan pejabat yang tidak ada ditolak', async () => {
  keadaan.galatTulis = Object.assign(new Error('dup'), { code: 'ER_DUP_ENTRY' });
  await assert.rejects(tambah(DATA, STAF), { status: 409, message: /NIP ini sudah dipakai/ });
  keadaan.galatTulis = null;
  keadaan.ada = false;
  await assert.rejects(ubah(5, DATA, STAF), { status: 404 });
});

test('pejabat yang masih ditunjuk layanan tidak bisa dinonaktifkan', async () => {
  keadaan.layananPejabat = [{ nama_layanan: 'Pengunduran Diri atau Pindah Mahasiswa' }];
  await assert.rejects(ubahStatus(3, false, STAF), { status: 409, message: /Pengunduran Diri/ });
  assert.ok(!kueri.some((k) => k.sql.startsWith('UPDATE penanda_tangan SET is_active')));

  keadaan.layananPejabat = [];
  assert.deepEqual(await ubahStatus(3, false, STAF), { id: 3, is_active: false });
  assert.deepEqual(await ubahStatus(3, true, STAF), { id: 3, is_active: true });
});
