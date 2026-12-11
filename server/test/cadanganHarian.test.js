const assert = require('node:assert/strict');
const test = require('node:test');
const fs = require('fs');
const os = require('os');
const path = require('path');

// Folder cadangan sementara khusus tes; tidak menyentuh database atau server/cadangan.
const folderUji = fs.mkdtempSync(path.join(os.tmpdir(), 'silma-cadangan-uji-'));
process.env.CADANGAN_DIR = folderUji;
const {
  hapusCadanganHarianLama, waktuCadanganHarianTerakhir, cadangkanUploads, sumberBerkasCadangan, periksaBerkasCadangan, bersihkanGudang,
} = require('../database/cadangan');
const { bacaJam, bacaSimpan, jedaBerikutnya } = require('../src/services/cadanganHarianService');

test.after(() => fs.rmSync(folderUji, { recursive: true, force: true }));

test('jam cadangan dibaca dari HH:MM; kosong atau salah berarti mati', () => {
  assert.deepEqual(bacaJam('02:00'), { jam: 2, menit: 0 });
  assert.deepEqual(bacaJam(' 23:59 '), { jam: 23, menit: 59 });
  assert.deepEqual(bacaJam('00.40'), { jam: 0, menit: 40 });
  for (const salah of ['', null, '24:00', '2', '02:60', 'jam dua']) assert.equal(bacaJam(salah), null, String(salah));
  assert.equal(bacaSimpan(''), 7);
  assert.equal(bacaSimpan('0'), 7);
  assert.equal(bacaSimpan('14'), 14);
});

test('jadwal berikutnya: hari ini bila jamnya belum lewat, besok bila sudah', () => {
  const sekarang = new Date(2026, 11, 9, 1, 30, 0);
  assert.equal(jedaBerikutnya({ jam: 2, menit: 0 }, sekarang), 30 * 60 * 1000);
  assert.equal(jedaBerikutnya({ jam: 1, menit: 30 }, sekarang), 24 * 60 * 60 * 1000);
});

test('hanya cadangan harian yang dihapus bila melebihi batas; manual dan sebelum-pulih aman', () => {
  const nama = [
    'cadangan-20261201-020000-harian', 'cadangan-20261202-020000-harian', 'cadangan-20261203-020000-harian',
    'cadangan-20261204-020000-harian', 'cadangan-20261202-101500', 'cadangan-20261201-090000-sebelum-pulih',
  ];
  for (const n of nama) fs.mkdirSync(path.join(folderUji, n));

  const dihapus = hapusCadanganHarianLama(2);
  assert.deepEqual(dihapus, ['cadangan-20261201-020000-harian', 'cadangan-20261202-020000-harian']);
  assert.deepEqual(fs.readdirSync(folderUji).sort(), [
    'cadangan-20261201-090000-sebelum-pulih', 'cadangan-20261202-101500',
    'cadangan-20261203-020000-harian', 'cadangan-20261204-020000-harian',
  ]);
  assert.deepEqual(waktuCadanganHarianTerakhir(), new Date(2026, 11, 4, 2, 0, 0));
});

// ---- Cadangan uploads bertahap (12 Desember 2026): gudang berkas bersama, tanpa salinan penuh tiap hari ----
const folderBaru = (awalan) => fs.mkdtempSync(path.join(os.tmpdir(), awalan));
const tulisBerkas = (dasar, relatif, isi) => {
  fs.mkdirSync(path.dirname(path.join(dasar, relatif)), { recursive: true });
  fs.writeFileSync(path.join(dasar, relatif), isi);
};
const simpanManifest = (folderCadangan, nama, berkas) => {
  fs.mkdirSync(path.join(folderCadangan, nama), { recursive: true });
  fs.writeFileSync(path.join(folderCadangan, nama, 'manifest.json'), JSON.stringify({ nama, berkas_uploads: berkas }));
};
const isiGudang = (folderCadangan) => {
  const gudang = path.join(folderCadangan, 'berkas');
  return fs.existsSync(gudang) ? fs.readdirSync(gudang, { recursive: true }).filter((n) => /[0-9a-f]{64}$/.test(n)).length : 0;
};

test('cadangan kedua hanya menyalin berkas baru; berkas sama isi disimpan sekali', async (t) => {
  const uploads = folderBaru('silma-uploads-uji-');
  const cadangan = folderBaru('silma-gudang-uji-');
  t.after(() => { fs.rmSync(uploads, { recursive: true, force: true }); fs.rmSync(cadangan, { recursive: true, force: true }); });
  tulisBerkas(uploads, 'letters/surat-1.pdf', '%PDF surat satu');
  tulisBerkas(uploads, 'requirements/ktm.jpg', 'gambar ktm');
  tulisBerkas(uploads, 'requirements/ktm-salinan.jpg', 'gambar ktm'); // isi sama
  fs.writeFileSync(path.join(uploads, 'letters', '.gitkeep'), '');

  const pertama = await cadangkanUploads(uploads, cadangan);
  assert.equal(Object.keys(pertama.berkas).length, 3);
  assert.equal(pertama.baru, 2);
  assert.equal(isiGudang(cadangan), 2);
  assert.ok(pertama.berkas['letters/surat-1.pdf'].sha256.match(/^[0-9a-f]{64}$/));
  simpanManifest(cadangan, 'cadangan-20261210-020000-harian', pertama.berkas);

  tulisBerkas(uploads, 'letters/surat-2.pdf', '%PDF surat dua');
  const kedua = await cadangkanUploads(uploads, cadangan);
  assert.equal(Object.keys(kedua.berkas).length, 4);
  assert.equal(kedua.baru, 1); // hanya surat-2
  assert.equal(kedua.ukuranBaru, Buffer.byteLength('%PDF surat dua'));
  assert.equal(isiGudang(cadangan), 3);
});

test('pemulihan memeriksa berkas gudang lebih dulu: hilang atau rusak dibatalkan; format lama tetap terbaca', async (t) => {
  const uploads = folderBaru('silma-uploads-uji-');
  const cadangan = folderBaru('silma-gudang-uji-');
  t.after(() => { fs.rmSync(uploads, { recursive: true, force: true }); fs.rmSync(cadangan, { recursive: true, force: true }); });
  tulisBerkas(uploads, 'letters/a.pdf', 'isi a');
  tulisBerkas(uploads, 'letters/b.pdf', 'isi b');
  const { berkas } = await cadangkanUploads(uploads, cadangan);
  const daftar = sumberBerkasCadangan(cadangan, path.join(cadangan, 'cadangan-x'), { berkas_uploads: berkas });
  assert.deepEqual(daftar.map((d) => d.relatif).sort(), ['letters/a.pdf', 'letters/b.pdf']);
  assert.deepEqual(await periksaBerkasCadangan(daftar), []);

  const a = daftar.find((d) => d.relatif === 'letters/a.pdf');
  fs.writeFileSync(a.sumber, 'diubah orang');
  fs.rmSync(daftar.find((d) => d.relatif === 'letters/b.pdf').sumber);
  assert.deepEqual((await periksaBerkasCadangan(daftar)).sort(), ['letters/a.pdf (isi tidak cocok)', 'letters/b.pdf (hilang dari cadangan)']);

  // Format lama: folder uploads/ di dalam folder cadangan.
  const lama = path.join(cadangan, 'cadangan-20261209-010000');
  tulisBerkas(path.join(lama, 'uploads'), path.join('requirements', 'x.pdf'), 'lama');
  const daftarLama = sumberBerkasCadangan(cadangan, lama, { jumlah_berkas_uploads: 1 });
  assert.equal(daftarLama.length, 1);
  assert.equal(daftarLama[0].sha256, null);
  assert.deepEqual(await periksaBerkasCadangan(daftarLama), []);
});

test('pembersihan gudang menghapus berkas yang tidak dirujuk cadangan mana pun, kecuali yang baru dipakai', async (t) => {
  const uploads = folderBaru('silma-uploads-uji-');
  const cadangan = folderBaru('silma-gudang-uji-');
  t.after(() => { fs.rmSync(uploads, { recursive: true, force: true }); fs.rmSync(cadangan, { recursive: true, force: true }); });
  tulisBerkas(uploads, 'letters/lama.pdf', 'surat lama');
  tulisBerkas(uploads, 'letters/tetap.pdf', 'surat tetap');
  const pertama = await cadangkanUploads(uploads, cadangan);
  simpanManifest(cadangan, 'cadangan-20261201-020000-harian', pertama.berkas);
  fs.rmSync(path.join(uploads, 'letters', 'lama.pdf'));
  const kedua = await cadangkanUploads(uploads, cadangan);
  simpanManifest(cadangan, 'cadangan-20261202-020000-harian', kedua.berkas);

  const duaJamLagi = Date.now() + 2 * 60 * 60 * 1000;
  assert.deepEqual(bersihkanGudang(cadangan, { sekarang: duaJamLagi }), { jumlah: 0, ukuran: 0 }); // masih dirujuk cadangan 1

  fs.rmSync(path.join(cadangan, 'cadangan-20261201-020000-harian'), { recursive: true });
  assert.deepEqual(bersihkanGudang(cadangan), { jumlah: 0, ukuran: 0 }); // baru dipakai: belum dihapus
  assert.deepEqual(bersihkanGudang(cadangan, { sekarang: duaJamLagi }), { jumlah: 1, ukuran: Buffer.byteLength('surat lama') });
  assert.equal(isiGudang(cadangan), 1);
  const tetap = sumberBerkasCadangan(cadangan, '', { berkas_uploads: kedua.berkas });
  assert.deepEqual(await periksaBerkasCadangan(tetap), []);

});
