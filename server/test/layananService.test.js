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
const TEMPLATE = { header_surat: 'KOP SURAT', body_template: 'Isi surat {{nama}}', footer_surat: '{{ttd_nama}}', format_nomor: '' };
const penunjukanTersimpan = () => kueri.find((k) => k.sql.startsWith('UPDATE jenis_layanan SET penanda_tangan_id'))?.parameter;

test.beforeEach(() => { kueri.length = 0; pejabat = undefined; });

// Keputusan 7 Desember 2026: template baru boleh disimpan setelah semua bagian lengkap; format nomor boleh kosong.
test('template tanpa kepala, kaki, atau penanda tangan ditolak dengan daftar yang kurang', () => {
  assert.throws(
    () => simpanTemplate(4, { ...TEMPLATE, header_surat: ' ', footer_surat: '' }, STAF),
    { status: 400, message: /kepala surat, kaki surat, penanda tangan surat/ }
  );
  assert.throws(
    () => simpanTemplate(4, { ...TEMPLATE, penandatangan: { penanda_tangan_id: null, atas_nama: '', jenis_ttd: 'menandatangani' } }, STAF),
    { status: 400, message: /penanda tangan surat/ }
  );
  assert.equal(kueri.length, 0);
});

test('format nomor dan tulisan a.n. boleh kosong', async () => {
  pejabat = { id: 5, jabatan: 'Dekan', peran: 'dekan' };
  await simpanTemplate(4, { ...TEMPLATE, format_nomor: '', penandatangan: { penanda_tangan_id: 5, atas_nama: '', jenis_ttd: 'menandatangani' } }, STAF);
  assert.deepEqual(penunjukanTersimpan(), [5, null, 'menandatangani', 4]);
  assert.ok(kueri.some((k) => k.sql.includes('is_diatur = 1')));
});

test('staf menunjuk penanda tangan, tulisan a.n., dan jenis tanda tangan', async () => {
  pejabat = { id: 3, jabatan: 'Wakil Dekan I', peran: 'wadek1' };
  await simpanTemplate(4, { ...TEMPLATE, penandatangan: { penanda_tangan_id: '3', atas_nama: ' a.n. Dekan ', jenis_ttd: 'mengetahui' } }, STAF);
  assert.deepEqual(penunjukanTersimpan(), [3, 'a.n. Dekan', 'mengetahui', 4]);
  assert.ok(kueri.some((k) => k.parameter?.[1] === 'ubah_penanda_tangan'));
});

test('penanda tangan tanpa peran, nonaktif, atau jenis tidak dikenal ditolak', async () => {
  pejabat = { id: 9, jabatan: 'Jabatan Uji', peran: null };
  await assert.rejects(simpanTemplate(4, { ...TEMPLATE, penandatangan: { penanda_tangan_id: 9 } }, STAF), { status: 400, message: /belum punya peran persetujuan/ });
  pejabat = undefined;
  await assert.rejects(simpanTemplate(4, { ...TEMPLATE, penandatangan: { penanda_tangan_id: 9 } }, STAF), { status: 404 });
  assert.throws(() => simpanTemplate(4, { ...TEMPLATE, penandatangan: { penanda_tangan_id: 3, jenis_ttd: 'paraf' } }, STAF), { status: 400 });
  assert.equal(penunjukanTersimpan(), undefined);
});

// Keputusan 7 Desember 2026: {{no_surat}} butuh format nomor; isian milik layanan lain ditolak.
test('template yang memakai {{no_surat}} tanpa format nomor ditolak', async () => {
  pejabat = { id: 5, jabatan: 'Dekan', peran: 'dekan' };
  await assert.rejects(
    simpanTemplate(4, { ...TEMPLATE, body_template: 'Nomor: {{no_surat}}', penandatangan: { penanda_tangan_id: 5 } }, STAF),
    { status: 400, message: /format nomor surat wajib diisi/ }
  );
  assert.ok(!kueri.some((k) => k.sql.includes('INSERT INTO template_surat')));
});

test('variabel isian milik layanan lain ditolak', async () => {
  pejabat = { id: 5, jabatan: 'Dekan', peran: 'dekan' };
  await assert.rejects(
    simpanTemplate(4, { ...TEMPLATE, body_template: 'Orang tua {{ortu_nama}}', penandatangan: { penanda_tangan_id: 5 } }, STAF),
    { status: 400, message: /\{\{ortu_nama\}\} milik isian layanan lain/ }
  );
});
