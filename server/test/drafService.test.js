const assert = require('node:assert/strict');
const test = require('node:test');

// Database tiruan: transaksi memakai satu koneksi yang mencatat kueri. surat = baris surat_resmi yang
// dikembalikan untuk draf; pengajuan berstatus diverifikasi.
let surat = null;
const kueri = [];
const conn = {
  query: async (sql, parameter) => {
    kueri.push({ sql, parameter });
    if (sql.includes('FROM surat_resmi')) return [[surat].filter(Boolean)];
    if (sql.includes('FROM berkas_pengajuan')) return [[{ id: 21, nama_syarat: 'Pas Foto' }, { id: 22, nama_syarat: 'KTM' }]];
    if (sql.includes('FROM pengajuan') && sql.includes('FOR UPDATE')) {
      return [[{ id: 5, no_referensi: 'PGJ-2026-00005', mahasiswa_id: 3, status: 'diverifikasi' }]];
    }
    return [{ affectedRows: 1 }];
  },
  beginTransaction: async () => {},
  commit: async () => {},
  rollback: async () => {},
  release: () => {},
};
const dbPath = require.resolve('../src/config/db');
require.cache[dbPath] = { id: dbPath, filename: dbPath, loaded: true, exports: { query: conn.query, getConnection: async () => conn } };

const { teruskanDraf, penerusanDraf, mintaPerbaikan } = require('../src/services/drafService');

const STAF = { id: 1, ip: '127.0.0.1' };
const salinan = (data) => JSON.stringify({ nama: 'Pejabat Uji', nip: '990000000000000999', jabatan: 'Jabatan Uji', atas_nama: null, ...data });
const draf = (penandaTangan, isi = 'Isi surat') => ({ id: 11, status_draf: 'dibuat', isi_draf: isi, file_draf_path: 'letters/draf.pdf', penanda_tangan: penandaTangan });
const statusBaru = () => kueri.find((k) => k.sql.startsWith('UPDATE pengajuan SET status'))?.parameter[0];

test.beforeEach(() => { kueri.length = 0; surat = null; });

test('draf diteruskan ke pejabat pertama dalam rantai penandatangan', async () => {
  surat = draf(salinan({ peran: 'kasi', jenis_ttd: 'menandatangani' }));
  assert.equal((await teruskanDraf(5, STAF)).status, 'pending_kasi');

  kueri.length = 0;
  surat = draf(salinan({ peran: 'kakor' }));
  assert.equal((await teruskanDraf(5, STAF)).status, 'pending_kakor');

  // Penandatangan Wakil Dekan I atau Dekan: diparaf Kepala Kantor lebih dulu.
  for (const peran of ['wadek1', 'dekan']) {
    kueri.length = 0;
    surat = draf(salinan({ peran }));
    const hasil = await teruskanDraf(5, STAF);
    assert.equal(hasil.status, 'pending_kakor');
    assert.equal(hasil.status_draf, 'diteruskan');
    assert.equal(statusBaru(), 'pending_kakor');
  }
});

test('draf tanpa penanda tangan atau tanpa peran tidak bisa diteruskan', async () => {
  surat = draf(null);
  await assert.rejects(teruskanDraf(5, STAF), { status: 409, message: /belum punya penanda tangan aktif/ });

  surat = draf(salinan({ peran: null }));
  await assert.rejects(teruskanDraf(5, STAF), { status: 409, message: /belum punya peran persetujuan/ });

  // Draf lama (disimpan sebelum migrasi 009) tidak punya kolom peran di salinannya.
  surat = draf(salinan({}));
  await assert.rejects(teruskanDraf(5, STAF), { status: 409, message: /simpan ulang draf/ });
  assert.equal(statusBaru(), undefined);
});

test('pemeriksaan draf yang sudah ada tetap berlaku', async () => {
  await assert.rejects(teruskanDraf(5, STAF), { status: 400, message: /Simpan draf terlebih dahulu/ });
  surat = draf(salinan({ peran: 'dekan' }), 'Wisuda [ISI OLEH STAF: Periode wisuda]');
  await assert.rejects(teruskanDraf(5, STAF), { status: 400, message: /ISI OLEH STAF/ });
});

test('tombol Teruskan menyebut pejabat pertama dalam rantai surat', () => {
  assert.deepEqual(penerusanDraf(salinan({ peran: 'kasi' }), null), { ke: 'kasi', nama: 'Kepala Seksi Umum & Akademik', tindakan: 'tanda_tangan', penandatangan: 'Kepala Seksi Umum & Akademik' });
  const lulus = penerusanDraf(salinan({ peran: 'dekan' }), null);
  assert.equal(lulus.ke, 'kakor');
  assert.equal(lulus.tindakan, 'paraf');
  assert.equal(lulus.penandatangan, 'Dekan');
  // Draf belum disimpan atau draf lama tanpa peran: memakai penanda tangan layanan saat ini.
  assert.equal(penerusanDraf(null, { peran: 'kakor', jenis_ttd: 'menandatangani' }).ke, 'kakor');
  assert.equal(penerusanDraf(salinan({}), { peran: 'kasi' }).ke, 'kasi');
  assert.equal(penerusanDraf(null, null).ke, null);
});

// Temuan uji T2 (9 Desember 2026): pengajuan diverifikasi bisa dikembalikan ke mahasiswa dari halaman draf.
test('minta perbaikan dari draf: status perlu_perbaikan, berkas terpilih Tidak Sesuai, draf dihapus', async () => {
  surat = draf(salinan({ peran: 'dekan' }));
  const hasil = await mintaPerbaikan(5, { catatan: 'Pas foto rusak, unggah ulang', berkas: [21] }, STAF);
  assert.equal(hasil.status, 'perlu_perbaikan');
  assert.equal(statusBaru(), 'perlu_perbaikan');
  const tandai = kueri.filter((k) => k.sql.startsWith('UPDATE berkas_pengajuan'));
  assert.deepEqual(tandai.map((k) => k.parameter), [['tidak_sesuai', 'Pas foto rusak, unggah ulang', 21]]);
  assert.ok(kueri.some((k) => k.sql.startsWith('DELETE FROM surat_resmi') && k.parameter[0] === 11));
});

test('minta perbaikan dari draf wajib catatan dan hanya untuk berkas pengajuan itu', async () => {
  await assert.rejects(mintaPerbaikan(5, { catatan: '  ' }, STAF), { status: 400, message: /Catatan wajib/ });
  await assert.rejects(mintaPerbaikan(5, { catatan: 'Ganti berkas', berkas: [99] }, STAF), { status: 400, message: /bukan milik/ });
});
