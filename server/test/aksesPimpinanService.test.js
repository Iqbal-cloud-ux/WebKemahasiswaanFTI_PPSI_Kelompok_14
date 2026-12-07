const assert = require('node:assert/strict');
const test = require('node:test');

// Database tiruan: satu pengajuan dengan status tertentu dan peran yang pernah memberi persetujuan.
let pengajuan;
const dbPath = require.resolve('../src/config/db');
require.cache[dbPath] = {
  id: dbPath, filename: dbPath, loaded: true,
  exports: {
    query: async (sql, [role]) => [[pengajuan && { status: pengajuan.status, pernah: pengajuan.pernah.includes(role) ? 1 : 0 }].filter(Boolean)],
  },
};

const { pastikanAksesPimpinan } = require('../src/services/aksesPimpinanService');
const aktor = (role) => ({ id: 1, role });

// Keputusan 7 Desember 2026: pejabat hanya membuka surat di antrean atau riwayat persetujuannya.
test('pejabat boleh membuka surat yang sedang menunggu perannya', async () => {
  pengajuan = { status: 'pending_wadek1', pernah: [] };
  await pastikanAksesPimpinan(5, aktor('wadek1'));
});

test('pemaraf tetap boleh membuka surat yang sudah ia paraf, termasuk setelah terbit', async () => {
  pengajuan = { status: 'disetujui', pernah: ['kakor', 'wadek1'] };
  await pastikanAksesPimpinan(5, aktor('kakor'));
});

test('surat yang belum sampai, masih di staf, atau di luar rantai ditolak 403', async () => {
  pengajuan = { status: 'pending_kakor', pernah: [] };
  await assert.rejects(pastikanAksesPimpinan(5, aktor('dekan')), { status: 403 });
  pengajuan = { status: 'diajukan', pernah: [] };
  await assert.rejects(pastikanAksesPimpinan(5, aktor('kakor')), { status: 403 });
  pengajuan = { status: 'disetujui', pernah: ['kakor', 'wadek1'] };
  await assert.rejects(pastikanAksesPimpinan(5, aktor('kasi')), { status: 403 });
});

test('pengajuan yang tidak ada dijawab 404; staf dan mahasiswa tidak diperiksa di sini', async () => {
  pengajuan = null;
  await assert.rejects(pastikanAksesPimpinan(5, aktor('kakor')), { status: 404 });
  await pastikanAksesPimpinan(5, aktor('staf'));
  await pastikanAksesPimpinan(5, aktor('mahasiswa'));
});
