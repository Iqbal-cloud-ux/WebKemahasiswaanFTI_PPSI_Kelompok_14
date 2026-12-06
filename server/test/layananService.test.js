const assert = require('node:assert/strict');
const test = require('node:test');

// Database tiruan: pejabat = baris penanda_tangan yang ditemukan (atau undefined).
let pejabat;
const kueri = [];
const conn = {
  query: async (sql, parameter) => {
    kueri.push({ sql, parameter });
    if (sql.includes('SELECT kode_layanan FROM jenis_layanan')) return [[{ kode_layanan: 'PENYESUAIAN-UKT' }]];
    if (sql.includes('FROM penanda_tangan')) return [[pejabat].filter(Boolean)];
    return [{ affectedRows: 1 }];
  },
  beginTransaction: async () => {},
  commit: async () => {},
  rollback: async () => {},
  release: () => {},
};
const dbPath = require.resolve('../src/config/db');
require.cache[dbPath] = { id: dbPath, filename: dbPath, loaded: true, exports: { query: conn.query, getConnection: async () => conn } };

const { simpanTemplate } = require('../src/services/layananService');

const STAF = { id: 1, ip: '127.0.0.1' };
const TEMPLATE = { header_surat: '', body_template: 'Isi surat {{nama}}', footer_surat: '', format_nomor: '' };
const penunjukanTersimpan = () => kueri.find((k) => k.sql.startsWith('UPDATE jenis_layanan SET penanda_tangan_id'))?.parameter;

test.beforeEach(() => { kueri.length = 0; pejabat = undefined; });

test('template tanpa data penanda tangan tidak mengubah penunjukan', async () => {
  await simpanTemplate(4, TEMPLATE, STAF);
  assert.equal(penunjukanTersimpan(), undefined);
});

test('staf menunjuk penanda tangan, tulisan a.n., dan jenis tanda tangan', async () => {
  pejabat = { id: 3, jabatan: 'Wakil Dekan I', peran: 'wadek1' };
  await simpanTemplate(4, { ...TEMPLATE, penandatangan: { penanda_tangan_id: '3', atas_nama: ' a.n. Dekan ', jenis_ttd: 'mengetahui' } }, STAF);
  assert.deepEqual(penunjukanTersimpan(), [3, 'a.n. Dekan', 'mengetahui', 4]);
  assert.ok(kueri.some((k) => k.parameter?.[1] === 'ubah_penanda_tangan'));
});

test('penunjukan boleh dikosongkan', async () => {
  await simpanTemplate(4, { ...TEMPLATE, penandatangan: { penanda_tangan_id: null, atas_nama: '', jenis_ttd: 'menandatangani' } }, STAF);
  assert.deepEqual(penunjukanTersimpan(), [null, null, 'menandatangani', 4]);
});

test('penanda tangan tanpa peran, nonaktif, atau jenis tidak dikenal ditolak', async () => {
  pejabat = { id: 9, jabatan: 'Jabatan Uji', peran: null };
  await assert.rejects(simpanTemplate(4, { ...TEMPLATE, penandatangan: { penanda_tangan_id: 9 } }, STAF), { status: 400, message: /belum punya peran persetujuan/ });
  pejabat = undefined;
  await assert.rejects(simpanTemplate(4, { ...TEMPLATE, penandatangan: { penanda_tangan_id: 9 } }, STAF), { status: 404 });
  assert.throws(() => simpanTemplate(4, { ...TEMPLATE, penandatangan: { penanda_tangan_id: 3, jenis_ttd: 'paraf' } }, STAF), { status: 400 });
  assert.equal(penunjukanTersimpan(), undefined);
});
