const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');

// Keadaan database tiruan untuk satu pengajuan (id 5).
const keadaan = { status: 'pending_kakor', surat: null, paraf: [], tte: null };
const kueri = [];
const conn = {
  query: async (sql, parameter) => {
    kueri.push({ sql, parameter });
    if (sql.includes('FROM pengajuan p') && sql.includes('FOR UPDATE')) {
      return [[{ id: 5, no_referensi: 'PGJ-2026-00005', mahasiswa_id: 3, status: keadaan.status, kode_layanan: 'AKTIF-PRIBADI', format_nomor: 'B/{urut}/UJI/{tahun}' }]];
    }
    if (sql.includes('FROM pengajuan WHERE id = ? FOR UPDATE')) {
      return [[{ id: 5, no_referensi: 'PGJ-2026-00005', mahasiswa_id: 3, status: keadaan.status }]];
    }
    if (sql.includes('LEFT JOIN surat_resmi s') && sql.includes('WHERE p.status IN (?)')) return [keadaan.antrean || []];
    if (sql.includes('FROM surat_resmi')) return [[keadaan.surat].filter(Boolean)];
    if (sql.includes('FROM config_tte WHERE user_id = ?')) return [[keadaan.tte].filter(Boolean)];
    // Pemeriksaan akses pejabat (services/aksesPimpinanService.js).
    if (sql.includes('AS pernah')) return [[{ status: keadaan.status, pernah: keadaan.paraf.includes(parameter[0]) ? 1 : 0 }]];
    if (sql.includes('FROM persetujuan')) return [keadaan.paraf.map((role_pimpinan) => ({ role_pimpinan }))];
    if (sql.includes('FROM delegasi_wewenang WHERE id = ?')) return [[{ id: parameter[0], pemberi_id: 4, induk_id: null }]];
    if (sql.includes('SELECT no_referensi FROM pengajuan')) return [[{ no_referensi: 'PGJ-2026-00005' }]];
    return [{ affectedRows: 1 }];
  },
  beginTransaction: async () => {},
  commit: async () => {},
  rollback: async () => {},
  release: () => {},
};
const pasangTiruan = (relatif, isi) => {
  const lokasi = require.resolve(relatif);
  require.cache[lokasi] = { id: lokasi, filename: lokasi, loaded: true, exports: isi };
};
pasangTiruan('../src/config/db', { query: conn.query, getConnection: async () => conn });
// Pembuatan PDF dan nomor surat diuji di tempat lain; di sini cukup tiruannya.
pasangTiruan('../src/services/drafService', {
  siapkanPdfPenerbitan: async () => {
    const { PDFDocument } = require('pdf-lib');
    const dokumen = await PDFDocument.create();
    dokumen.addPage([595.28, 841.89]);
    return { pdfSumber: Buffer.from(await dokumen.save()), formulir: false, buatPdfDenganQr: async () => Buffer.from('%PDF-final') };
  },
});
pasangTiruan('../src/utils/nomorSurat', { buatNomorSurat: async () => 'B/1/UJI/2026' });

const penerbitan = require('../src/services/penerbitanService');
const parafService = require('../src/services/parafService');
const dekanService = require('../src/services/dekanService');

const FOLDER_SURAT = path.resolve(__dirname, '../uploads/letters');
const fileAwal = new Set(fs.existsSync(FOLDER_SURAT) ? fs.readdirSync(FOLDER_SURAT) : []);
test.after(() => {
  // Hapus PDF dan QR yang dibuat tes penerbitan.
  for (const nama of fs.readdirSync(FOLDER_SURAT)) {
    if (!fileAwal.has(nama) && /^(terbit|qr)-/.test(nama)) fs.unlinkSync(path.join(FOLDER_SURAT, nama));
  }
});

const aktor = (role) => ({ id: 77, role });
const atur = ({ status, peran, jenisTtd, paraf = [], statusDraf = 'diteruskan' }) => {
  keadaan.status = status;
  keadaan.paraf = paraf;
  const salinan = peran === undefined ? { nama: 'Pejabat Uji' } : { nama: 'Pejabat Uji', peran, jenis_ttd: jenisTtd || 'menandatangani' };
  keadaan.surat = { status_draf: statusDraf, penanda_tangan: JSON.stringify(salinan) };
};
const statusTertulis = () => kueri.filter((k) => k.sql.startsWith('UPDATE pengajuan SET status')).map((k) => k.parameter[0]);

test.beforeEach(() => { kueri.length = 0; keadaan.tte = null; });

test('Kepala Kantor memaraf surat yang ditandatangani Wakil Dekan I; draf pindah ke Wakil Dekan I', async () => {
  atur({ status: 'pending_kakor', peran: 'wadek1' });
  const hasil = await parafService.setujui({ pengajuanId: 5, aktor: aktor('kakor'), catatan: '' });
  assert.equal(hasil.tindakan, 'paraf');
  assert.equal(hasil.status, 'pending_wadek1');
  assert.ok(kueri.some((k) => k.sql.includes('INSERT INTO persetujuan') && k.parameter[3] === 'approved'));
});

test('Kepala Kantor sebagai penandatangan langsung menerbitkan surat', async () => {
  atur({ status: 'pending_kakor', peran: 'kakor' });
  const hasil = await parafService.setujui({ pengajuanId: 5, aktor: aktor('kakor'), catatan: '' });
  assert.equal(hasil.tindakan, 'terbit');
  assert.equal(hasil.status, 'disetujui');
  assert.equal(hasil.no_surat, 'B/1/UJI/2026');
  assert.match(hasil.hash_sha256, /^[a-f0-9]{64}$/);
  assert.deepEqual(statusTertulis(), ['disetujui']);
  const log = kueri.find((k) => k.sql.includes('INSERT INTO log_aktivitas') && k.parameter[1] === 'terbitkan_surat');
  assert.match(log.parameter[2], /^Kepala Kantor menyetujui dan menerbitkan/);
  assert.match(log.parameter[2], /pengesahan: Internal Engine FTI \(hash SHA-256 dan QR\); pengaturan TTE penandatangan: belum diatur\)$/);
});

test('log penerbitan mencatat pengaturan TTE milik penandatangan tanpa menolak penerbitan', async () => {
  atur({ status: 'pending_kakor', peran: 'kakor' });
  keadaan.tte = { provider_name: 'External BSrE API', is_active: 0 };
  const hasil = await parafService.setujui({ pengajuanId: 5, aktor: aktor('kakor'), catatan: '' });
  assert.equal(hasil.status, 'disetujui');
  assert.deepEqual(kueri.find((k) => k.sql.includes('FROM config_tte')).parameter, [77]);
  const log = kueri.find((k) => k.parameter?.[1] === 'terbitkan_surat');
  assert.match(log.parameter[2], /pengesahan: Internal Engine FTI \(hash SHA-256 dan QR\); pengaturan TTE penandatangan: External BSrE API \(nonaktif; integrasi belum berjalan\)\)$/);

  kueri.length = 0;
  atur({ status: 'pending_kakor', peran: 'kakor' });
  keadaan.tte = { provider_name: 'Internal Engine FTI', is_active: 1 };
  await parafService.setujui({ pengajuanId: 5, aktor: aktor('kakor'), catatan: '' });
  assert.match(kueri.find((k) => k.parameter?.[1] === 'terbitkan_surat').parameter[2], /penandatangan: Internal Engine FTI \(aktif\)\)$/);
});

test('Wakil Dekan I "Mengetahui" Pernyataan Beasiswa setelah paraf Kepala Kantor', async () => {
  atur({ status: 'pending_wadek1', peran: 'wadek1', jenisTtd: 'mengetahui', paraf: ['kakor'] });
  const hasil = await parafService.setujui({ pengajuanId: 5, aktor: aktor('wadek1') });
  assert.equal(hasil.status, 'disetujui');
  const log = kueri.find((k) => k.parameter?.[1] === 'terbitkan_surat');
  assert.match(log.parameter[2], /^Wakil Dekan I mengetahui dan menerbitkan/);
});

test('Kepala Seksi menandatangani tanpa paraf', async () => {
  atur({ status: 'pending_kasi', peran: 'kasi' });
  assert.equal((await parafService.setujui({ pengajuanId: 5, aktor: aktor('kasi') })).status, 'disetujui');
});

test('penerbitan ditolak bila bukan penandatangan, bukan gilirannya, atau paraf belum lengkap', async () => {
  atur({ status: 'pending_dekan', peran: 'dekan', paraf: ['kakor', 'wadek1'] });
  await assert.rejects(penerbitan.terbitkan({ pengajuanId: 5, aktor: aktor('wadek1') }), { status: 403 });

  atur({ status: 'pending_wadek1', peran: 'dekan', paraf: ['kakor'] });
  await assert.rejects(penerbitan.terbitkan({ pengajuanId: 5, aktor: aktor('dekan') }), { status: 409 });

  atur({ status: 'pending_dekan', peran: 'dekan', paraf: ['kakor'] });
  await assert.rejects(penerbitan.terbitkan({ pengajuanId: 5, aktor: aktor('dekan') }), { status: 409, message: /paraf Wakil Dekan I/ });

  atur({ status: 'pending_kasi', peran: 'kasi', statusDraf: 'dibuat' });
  await assert.rejects(penerbitan.terbitkan({ pengajuanId: 5, aktor: aktor('kasi') }), { status: 409 });
  assert.deepEqual(statusTertulis(), []);
});

test('Dekan tetap menerbitkan Surat Lulus setelah paraf Kepala Kantor dan Wakil Dekan I', async () => {
  atur({ status: 'pending_dekan', peran: 'dekan', paraf: ['kakor', 'wadek1'] });
  assert.equal((await dekanService.setujui({ pengajuanId: 5, aktor: aktor('dekan') })).status, 'disetujui');
  await assert.rejects(dekanService.setujui({ pengajuanId: 5, aktor: aktor('wadek1') }), { status: 403 });
});

test('hanya penandatangan yang boleh menolak; pemaraf hanya mengembalikan', async () => {
  atur({ status: 'pending_kakor', peran: 'wadek1' });
  await assert.rejects(parafService.tolak({ pengajuanId: 5, aktor: aktor('kakor'), catatan: 'Tidak sah' }), { status: 403 });
  const kembali = await parafService.kembalikan({ pengajuanId: 5, aktor: aktor('kakor'), catatan: 'Perbaiki alamat' });
  assert.equal(kembali.status, 'diverifikasi');
  assert.ok(kueri.some((k) => k.sql.includes("status_draf = 'dikembalikan'")));

  kueri.length = 0;
  atur({ status: 'pending_kasi', peran: 'kasi' });
  const ditolak = await parafService.tolak({ pengajuanId: 5, aktor: aktor('kasi'), catatan: 'Data orang tua tidak sesuai' });
  assert.equal(ditolak.status, 'ditolak');
  assert.ok(kueri.some((k) => k.sql.includes('INSERT INTO persetujuan') && k.parameter[3] === 'rejected'));
});

test('surat yang diteruskan dengan alur lama (salinan tanpa peran) diselesaikan dengan alur lama', async () => {
  atur({ status: 'pending_kakor', peran: undefined });
  const hasil = await parafService.setujui({ pengajuanId: 5, aktor: aktor('kakor') });
  assert.equal(hasil.status, 'pending_wadek1');
});

test('Dekan tidak bisa memakai portal pimpinan', async () => {
  atur({ status: 'pending_dekan', peran: 'dekan', paraf: ['kakor', 'wadek1'] });
  await assert.rejects(parafService.setujui({ pengajuanId: 5, aktor: aktor('dekan') }), { status: 403 });
});

test('antrean pimpinan menyebut tindakan peran pada tiap surat', async () => {
  const baris = (no, peran, jenis, status = 'pending_kakor') => ({
    id: no, no_referensi: `PGJ-2026-0000${no}`, status, nama_layanan: 'Uji', mahasiswa_nama: 'Mahasiswa Uji', mahasiswa_nim: '2311599001',
    penanda_tangan: peran === undefined ? null : JSON.stringify({ peran, jenis_ttd: jenis || 'menandatangani' }),
  });
  keadaan.antrean = [baris(1, 'kakor'), baris(2, 'wadek1'), baris(3, 'dekan'), baris(4, undefined)];
  const hasil = await parafService.antrean('kakor');
  assert.deepEqual(hasil.map((d) => d.tindakan), ['tanda_tangan', 'paraf', 'paraf', 'paraf']);

  keadaan.antrean = [baris(5, 'wadek1', 'mengetahui', 'pending_wadek1')];
  assert.equal((await parafService.antrean('wadek1'))[0].tindakan, 'mengetahui');
  keadaan.antrean = [];
});

test('posisi QR pilihan penandatangan disimpan bersama surat terbit', async () => {
  atur({ status: 'pending_kakor', peran: 'kakor' });
  const posisi = { halaman: 1, x: 0.5, y: 0.6, ukuran: 0.12 };
  await parafService.setujui({ pengajuanId: 5, aktor: aktor('kakor'), posisiQr: posisi });
  const simpan = kueri.find((k) => k.sql.includes("SET status_draf = 'terbit'"));
  assert.deepEqual(JSON.parse(simpan.parameter[5]), posisi);
});

test('posisi QR yang tidak valid menggagalkan penerbitan tanpa mengubah status', async () => {
  atur({ status: 'pending_kakor', peran: 'kakor' });
  await assert.rejects(parafService.setujui({ pengajuanId: 5, aktor: aktor('kakor'), posisiQr: { halaman: 3, x: 0.5, y: 0.6, ukuran: 0.12 } }), { status: 400 });
  assert.deepEqual(statusTertulis(), []);
});

test('tanpa posisi, surat template memakai ruang tanda tangan dan posisi_qr kosong', async () => {
  atur({ status: 'pending_kakor', peran: 'kakor' });
  await parafService.setujui({ pengajuanId: 5, aktor: aktor('kakor') });
  const simpan = kueri.find((k) => k.sql.includes("SET status_draf = 'terbit'"));
  assert.equal(simpan.parameter[5], null);
});

test('hanya penandatangan surat yang boleh melihat pratinjau posisi QR', async () => {
  atur({ status: 'pending_kakor', peran: 'wadek1' });
  await assert.rejects(parafService.pratinjauQr({ pengajuanId: 5, aktor: aktor('kakor') }), { status: 403 });
});

// ---- Delegasi wewenang (migrasi 016): pengganti bertindak sebagai jabatan yang diwakili ----
const PLH_KAKOR = { id: 88, role: 'kakor', peranAsli: 'kasi', nama: 'Kepala Seksi Uji', delegasiId: 9 };

test('Plh. Kepala Kantor memaraf: alur sama, persetujuan mencatat akun pengganti dan ID delegasi, log menyebut Plh.', async () => {
  atur({ status: 'pending_kakor', peran: 'wadek1' });
  const hasil = await parafService.setujui({ pengajuanId: 5, aktor: PLH_KAKOR, catatan: '' });
  assert.equal(hasil.status, 'pending_wadek1');
  const insert = kueri.find((k) => k.sql.includes('INSERT INTO persetujuan'));
  assert.deepEqual(insert.parameter, [5, 88, 'kakor', 'approved', null, 9]);
  const riwayat = kueri.find((k) => k.sql.includes('INSERT INTO riwayat_status'));
  assert.ok(riwayat.parameter.includes(88)); // pelaku riwayat status = akun pengganti
  const log = kueri.find((k) => k.sql.includes('INSERT INTO log_aktivitas') && k.parameter[1] === 'paraf');
  assert.match(log.parameter[2], /^Kepala Seksi Umum & Akademik Kepala Seksi Uji sebagai Plh\. Kepala Kantor memaraf draf/);
  const notif = kueri.filter((k) => k.sql.includes('INSERT INTO notifikasi') && k.parameter[0] === 4);
  assert.equal(notif.length, 1); // pejabat asli diberi tahu
  assert.equal(notif[0].parameter[1], 5);
  assert.match(notif[0].parameter[3], /sebagai Plh\. Kepala Kantor menyetujui surat pengajuan PGJ-2026-00005/);
});

test('Plh. penandatangan menerbitkan surat seperti penandatangan aslinya', async () => {
  atur({ status: 'pending_kakor', peran: 'kakor' });
  const hasil = await parafService.setujui({ pengajuanId: 5, aktor: PLH_KAKOR, catatan: '' });
  assert.equal(hasil.tindakan, 'terbit');
  const insert = kueri.find((k) => k.sql.includes('INSERT INTO persetujuan'));
  assert.equal(insert.parameter[5], 9);
  const log = kueri.find((k) => k.parameter?.[1] === 'terbitkan_surat');
  assert.match(log.parameter[2], /^Kepala Seksi Umum & Akademik Kepala Seksi Uji sebagai Plh\. Kepala Kantor menyetujui dan menerbitkan/);
});

test('Staf Akademik tanpa delegasi tidak bisa memproses surat lewat portal pimpinan', async () => {
  atur({ status: 'pending_kasi', peran: 'kasi' });
  await assert.rejects(parafService.setujui({ pengajuanId: 5, aktor: aktor('staf') }), { status: 403 });
  await assert.rejects(parafService.kembalikan({ pengajuanId: 5, aktor: aktor('staf'), catatan: 'x' }), { status: 403 });
  assert.ok(!kueri.some((k) => k.sql.includes('INSERT INTO persetujuan')));
});
