// Temuan uji T1 (9 Desember 2026): pas foto rusak tidak boleh membuat simpan draf gagal dengan galat 500 umum.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const QRCode = require('qrcode');

const { buatPdfSurat } = require('../src/services/pdfService');
const { gambarBisaDibaca } = require('../src/middlewares/unggahBerkas');
const { GalatAplikasi } = require('../src/utils/galat');

// Kepala JPG benar, tetapi isinya bukan gambar.
const JPG_RUSAK = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.from('bukan isi gambar')]);

const simpanSementara = (nama, isi) => {
  const lokasi = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'silma-uji-')), nama);
  fs.writeFileSync(lokasi, isi);
  return lokasi;
};

test('pas foto rusak menghasilkan pesan jelas (422), bukan galat server', async () => {
  await assert.rejects(
    buatPdfSurat({ header: '', isi: 'Surat uji', footer: '[[foto]]\nNama Pejabat', foto: JPG_RUSAK }),
    (galat) => galat instanceof GalatAplikasi && galat.status === 422 && /Pas foto mahasiswa/.test(galat.message),
  );
});

test('pas foto yang benar tetap tercetak', async () => {
  const foto = await QRCode.toBuffer('foto uji');
  const pdf = await buatPdfSurat({ header: '', isi: 'Surat uji', footer: '[[foto]]\nNama Pejabat', foto });
  assert.equal(pdf.subarray(0, 5).toString('latin1'), '%PDF-');
});

test('pemeriksa unggahan menolak gambar rusak dan menerima gambar yang benar', async () => {
  assert.equal(await gambarBisaDibaca(simpanSementara('rusak.jpg', JPG_RUSAK)), false);
  assert.equal(await gambarBisaDibaca(simpanSementara('benar.png', await QRCode.toBuffer('uji'))), true);
});
