const assert = require('node:assert/strict');
const test = require('node:test');

// Koneksi database tiruan agar tes tidak membuka koneksi MySQL sungguhan (dimuat lewat models/logModel).
const dbPath = require.resolve('../src/config/db');
require.cache[dbPath] = { id: dbPath, filename: dbPath, loaded: true, exports: { query: async () => [[]] } };

const { rantaiPersetujuan, RANTAI_LAMA } = require('../src/utils/rantaiPersetujuan');
const { ubahStatus, bolehPindah, TAHAP_PIMPINAN } = require('../src/services/statusService');

// Koneksi transaksi tiruan: SELECT ... FOR UPDATE mengembalikan pengajuan dengan status yang diatur tes.
const buatConn = (status) => {
  const kueri = [];
  return {
    kueri,
    query: async (sql, parameter) => {
      kueri.push({ sql, parameter });
      if (sql.includes('FOR UPDATE')) return [[{ id: 7, no_referensi: 'PGJ-2026-00007', mahasiswa_id: 3, status }]];
      return [{ affectedRows: 1 }];
    },
  };
};

const pindah = (status, statusBaru, role, rantai, catatan = '') => ubahStatus(buatConn(status), {
  pengajuanId: 7, statusBaru, aktor: { id: 99, role }, catatan, rantai,
});

const RANTAI = {
  kasi: rantaiPersetujuan('kasi'),
  kakor: rantaiPersetujuan('kakor'),
  wadek1: rantaiPersetujuan('wadek1'),
  wadek2: rantaiPersetujuan('wadek2'),
  dekan: rantaiPersetujuan('dekan'),
};

test('rantai berisi pemaraf di bawah penandatangan, lalu penandatangan', () => {
  assert.deepEqual(RANTAI.kasi, ['kasi']);
  assert.deepEqual(RANTAI.kakor, ['kakor']);
  assert.deepEqual(RANTAI.wadek1, ['kakor', 'wadek1']);
  assert.deepEqual(RANTAI.dekan, ['kakor', 'wadek1', 'dekan']);
  assert.deepEqual(RANTAI_LAMA, ['kakor', 'wadek1', 'dekan']);
});

test('penandatangan tanpa peran yang dikenal ditolak dengan pesan untuk staf', () => {
  assert.throws(() => rantaiPersetujuan(null), { status: 409, message: /belum punya peran persetujuan/ });
  assert.throws(() => rantaiPersetujuan('staf'), { status: 409 });
});

test('staf meneruskan ke pejabat pertama dalam rantai, bukan ke pejabat lain', async () => {
  assert.equal((await pindah('diverifikasi', 'pending_kasi', 'staf', RANTAI.kasi)).status, 'pending_kasi');
  assert.equal((await pindah('diverifikasi', 'pending_kakor', 'staf', RANTAI.wadek1)).status, 'pending_kakor');
  await assert.rejects(pindah('diverifikasi', 'pending_wadek1', 'staf', RANTAI.wadek1), { status: 409 });
  await assert.rejects(pindah('diverifikasi', 'pending_kakor', 'staf', RANTAI.kasi), { status: 409 });
});

test('pemaraf hanya meneruskan atau mengembalikan; tidak bisa menyetujui atau menolak', async () => {
  assert.equal((await pindah('pending_kakor', 'pending_wadek1', 'kakor', RANTAI.wadek1)).status, 'pending_wadek1');
  assert.equal((await pindah('pending_kakor', 'diverifikasi', 'kakor', RANTAI.wadek1, 'Perbaiki alamat')).status, 'diverifikasi');
  await assert.rejects(pindah('pending_kakor', 'disetujui', 'kakor', RANTAI.wadek1), { status: 409 });
  await assert.rejects(pindah('pending_kakor', 'ditolak', 'kakor', RANTAI.wadek1, 'Tidak sah'), { status: 409 });
});

test('penandatangan menyetujui, menolak, atau mengembalikan; rantai berhenti di penandatangan', async () => {
  assert.equal((await pindah('pending_wadek1', 'disetujui', 'wadek1', RANTAI.wadek1)).status, 'disetujui');
  assert.equal((await pindah('pending_kakor', 'disetujui', 'kakor', RANTAI.kakor)).status, 'disetujui');
  assert.equal((await pindah('pending_kasi', 'ditolak', 'kasi', RANTAI.kasi, 'Data tidak sesuai')).status, 'ditolak');
  assert.equal((await pindah('pending_dekan', 'diverifikasi', 'dekan', RANTAI.dekan, 'Revisi')).status, 'diverifikasi');
  await assert.rejects(pindah('pending_wadek1', 'pending_dekan', 'wadek1', RANTAI.wadek1), { status: 409 });
});

test('hanya peran yang sedang memegang draf yang boleh bertindak', async () => {
  await assert.rejects(pindah('pending_kasi', 'disetujui', 'kakor', RANTAI.kasi), { status: 403 });
  await assert.rejects(pindah('pending_wadek1', 'disetujui', 'dekan', RANTAI.wadek1), { status: 403 });
  // Status tunggu pejabat yang tidak ada dalam rantai surat ini tidak bisa diproses.
  await assert.rejects(pindah('pending_dekan', 'disetujui', 'dekan', RANTAI.wadek1), { status: 409 });
});

test('tanpa rantai, pemanggil lama tetap memakai alur lama Kepala Kantor, Wakil Dekan 1, Dekan', async () => {
  assert.equal(bolehPindah('diverifikasi', 'pending_kakor', 'staf'), true);
  assert.equal(bolehPindah('pending_wadek1', 'pending_dekan', 'wadek1'), true);
  assert.equal(bolehPindah('pending_dekan', 'disetujui', 'dekan'), true);
  assert.equal(bolehPindah('pending_wadek1', 'disetujui', 'wadek1'), false);
  const hasil = await ubahStatus(buatConn('pending_kakor'), { pengajuanId: 7, statusBaru: 'pending_wadek1', aktor: { id: 99, role: 'kakor' } });
  assert.equal(hasil.status, 'pending_wadek1');
});

test('perpindahan sebelum draf diteruskan tidak berubah', () => {
  assert.equal(bolehPindah('diajukan', 'diverifikasi', 'staf', RANTAI.kasi), true);
  assert.equal(bolehPindah('perlu_perbaikan', 'diajukan', 'mahasiswa', RANTAI.kasi), true);
  assert.equal(bolehPindah('diajukan', 'ditolak', 'kasi', RANTAI.kasi), false);
});

test('mengembalikan dan menolak wajib catatan', async () => {
  await assert.rejects(pindah('pending_kasi', 'diverifikasi', 'kasi', RANTAI.kasi), { status: 400 });
  await assert.rejects(pindah('pending_kasi', 'ditolak', 'kasi', RANTAI.kasi), { status: 400, message: 'Alasan penolakan wajib diisi' });
});

test('setiap perpindahan menulis status, riwayat, notifikasi, dan log', async () => {
  const conn = buatConn('pending_kasi');
  await ubahStatus(conn, { pengajuanId: 7, statusBaru: 'disetujui', aktor: { id: 99, role: 'kasi' }, rantai: RANTAI.kasi });
  const sql = conn.kueri.map((k) => k.sql);
  assert.ok(sql.some((s) => s.startsWith('UPDATE pengajuan SET status')));
  assert.ok(sql.some((s) => s.includes('INSERT INTO riwayat_status')));
  assert.ok(sql.some((s) => s.includes('INSERT INTO notifikasi')));
  assert.ok(sql.some((s) => s.includes('INSERT INTO log_aktivitas')));
});

test('rantai yang rusak ditolak sebelum menyentuh database', async () => {
  const conn = buatConn('pending_kakor');
  await assert.rejects(ubahStatus(conn, { pengajuanId: 7, statusBaru: 'disetujui', aktor: { id: 99, role: 'kakor' }, rantai: [] }));
  await assert.rejects(ubahStatus(conn, { pengajuanId: 7, statusBaru: 'disetujui', aktor: { id: 99, role: 'kakor' }, rantai: ['staf'] }));
  assert.equal(conn.kueri.length, 0);
});

test('status tunggu Kepala Seksi dan Wakil Dekan II termasuk tahap pimpinan', () => {
  assert.ok(TAHAP_PIMPINAN.includes('pending_kasi'));
  assert.ok(TAHAP_PIMPINAN.includes('pending_wadek2'));
  assert.equal(TAHAP_PIMPINAN.length, 5);
});

// Wakil Dekan II (migrasi 015): setara Wakil Dekan I, diparaf Kepala Kantor lalu menandatangani.
test('surat Wakil Dekan II diparaf Kepala Kantor lalu ditandatangani Wakil Dekan II', async () => {
  assert.deepEqual(RANTAI.wadek2, ['kakor', 'wadek2']);
  assert.equal((await pindah('diverifikasi', 'pending_kakor', 'staf', RANTAI.wadek2)).status, 'pending_kakor');
  assert.equal((await pindah('pending_kakor', 'pending_wadek2', 'kakor', RANTAI.wadek2)).status, 'pending_wadek2');
  await assert.rejects(pindah('pending_kakor', 'pending_wadek1', 'kakor', RANTAI.wadek2), { status: 409 });
  assert.equal((await pindah('pending_wadek2', 'disetujui', 'wadek2', RANTAI.wadek2)).status, 'disetujui');
  assert.equal((await pindah('pending_wadek2', 'ditolak', 'wadek2', RANTAI.wadek2, 'Tidak sesuai')).status, 'ditolak');
  await assert.rejects(pindah('pending_wadek2', 'disetujui', 'wadek1', RANTAI.wadek2), { status: 403 });
});

test('Wakil Dekan II tidak ikut memaraf surat Dekan atau Wakil Dekan I', () => {
  assert.ok(!RANTAI.dekan.includes('wadek2'));
  assert.ok(!RANTAI.wadek1.includes('wadek2'));
});

test('mahasiswa lain ditolak 403 sebelum status diperiksa, agar status pengajuan orang lain tidak terbaca', async () => {
  const conn = { query: async () => [[{ id: 1, no_referensi: 'X', mahasiswa_id: 7, status: 'diajukan' }]] };
  await assert.rejects(
    ubahStatus(conn, { pengajuanId: 1, statusBaru: 'diajukan', aktor: { id: 8, role: 'mahasiswa' } }),
    { status: 403 }
  );
});

test('staf bisa mengembalikan pengajuan diverifikasi ke mahasiswa selama draf belum diteruskan', async () => {
  assert.equal((await pindah('diverifikasi', 'perlu_perbaikan', 'staf', RANTAI.dekan, 'Pas foto rusak')).status, 'perlu_perbaikan');
  await assert.rejects(pindah('diverifikasi', 'perlu_perbaikan', 'staf', RANTAI.dekan), { status: 400 });
  await assert.rejects(pindah('diverifikasi', 'perlu_perbaikan', 'kakor', RANTAI.dekan, 'Catatan'), { status: 403 });
  await assert.rejects(pindah('pending_kakor', 'perlu_perbaikan', 'staf', RANTAI.dekan, 'Catatan'), { status: 409 });
});
