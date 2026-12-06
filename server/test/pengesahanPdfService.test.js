const assert = require('node:assert/strict');
const test = require('node:test');
const crypto = require('node:crypto');
const { PDFDocument, PDFDict, PDFName } = require('pdf-lib');
const QRCode = require('qrcode');
const {
  alamatVerifikasi, tautanVerifikasi, buatKodeVerifikasi, tempelLembarVerifikasi,
} = require('../src/services/pengesahanPdfService');
const { buatPdfSurat } = require('../src/services/pdfService');

const HASH = 'a'.repeat(64);

const buatBahanUji = async () => {
  const sumber = await PDFDocument.create();
  sumber.addPage([400, 600]);
  const pdfSumber = Buffer.from(await sumber.save());
  const qrPng = await QRCode.toBuffer(`PGJ-2026-00001:${HASH}`);
  return { pdfSumber, qrPng };
};

test('menghasilkan sidik jari PDF dan QR yang valid', async () => {
  const sumber = await PDFDocument.create();
  sumber.addPage();
  const pdfSumber = Buffer.from(await sumber.save());
  const { hashSha256, qrPng } = await buatKodeVerifikasi(pdfSumber, 'B/1/2026');

  assert.equal(hashSha256, crypto.createHash('sha256').update(pdfSumber).digest('hex'));
  assert.equal(qrPng.subarray(0, 8).toString('hex'), '89504e470d0a1a0a');
});

test('QR memuat tautan verifikasi dengan nomor dan hash yang terbaca kembali', () => {
  const tautan = tautanVerifikasi('B/12/UN.16.15/KM.00.00/2026', HASH, 'http://192.168.1.10:5173');
  const url = new URL(tautan);

  assert.equal(`${url.origin}${url.pathname}`, 'http://192.168.1.10:5173/verifikasi');
  assert.equal(url.searchParams.get('nomor'), 'B/12/UN.16.15/KM.00.00/2026');
  assert.equal(url.searchParams.get('hash'), HASH);
});

test('alamat verifikasi memakai bawaan localhost dan membuang garis miring di akhir', () => {
  assert.equal(alamatVerifikasi(''), 'http://localhost:5173');
  assert.equal(alamatVerifikasi(undefined), 'http://localhost:5173');
  assert.equal(alamatVerifikasi(' https://layanan.contoh.test/ '), 'https://layanan.contoh.test');
  assert.equal(alamatVerifikasi('https://contoh.test/portal/'), 'https://contoh.test/portal');
});

test('alamat verifikasi menolak nilai yang bukan alamat http atau https', () => {
  assert.throws(() => alamatVerifikasi('localhost:5173'), /ALAMAT_VERIFIKASI/);
  assert.throws(() => alamatVerifikasi('bukan alamat'), /ALAMAT_VERIFIKASI/);
  assert.throws(() => alamatVerifikasi('ftp://contoh.test'), /http:\/\/ atau https:\/\//);
});

test('menempelkan QR pada PDF surat template sebelum diterbitkan', async () => {
  const qrPng = await QRCode.toBuffer('{"nomor":"B/1/2026","hash":"contoh"}');
  const pdfHasil = await buatPdfSurat({
    header: '',
    isi: 'Surat uji penerbitan',
    footer: 'Dekan\nNama Pejabat',
    qr: { png: qrPng, keterangan: `SHA-256: ${HASH}` },
  });
  const dokumen = await PDFDocument.load(pdfHasil);
  const sumberGambar = dokumen.getPage(0).node.Resources()
    .lookup(PDFName.of('XObject'), PDFDict);

  assert.equal(sumberGambar.entries().length, 1);
});

test('menambahkan halaman verifikasi tanpa mengubah ukuran halaman pindai', async () => {
  const { pdfSumber, qrPng } = await buatBahanUji();
  const pdfHasil = await tempelLembarVerifikasi({
    pdfSumber,
    qrPng,
    noReferensi: 'PGJ-2026-00001',
    hashSha256: HASH,
  });
  const dokumen = await PDFDocument.load(pdfHasil);

  assert.equal(dokumen.getPageCount(), 2);
  assert.deepEqual(dokumen.getPage(0).getSize(), { width: 400, height: 600 });
  const sumberGambar = dokumen.getPage(1).node.Resources()
    .lookup(PDFName.of('XObject'), PDFDict);
  assert.equal(sumberGambar.entries().length, 1);
});

test('menolak sidik jari yang bukan SHA-256 heksadesimal', async () => {
  const { pdfSumber, qrPng } = await buatBahanUji();

  await assert.rejects(
    tempelLembarVerifikasi({
      pdfSumber,
      qrPng,
      noReferensi: 'PGJ-2026-00001',
      hashSha256: 'tidak-valid',
    }),
    { name: 'TypeError', message: /64 karakter heksadesimal/ }
  );
});

const { validasiPosisiQr, tempelQrDiPosisi, keteranganQr, POSISI_BAWAAN } = require('../src/services/pengesahanPdfService');

test('posisi QR divalidasi: halaman ada, angka, ukuran wajar, dan QR di dalam halaman', () => {
  assert.deepEqual(validasiPosisiQr({ halaman: '1', x: 0.123456, y: 0.7, ukuran: 0.13 }, 1), { halaman: 1, x: 0.1235, y: 0.7, ukuran: 0.13 });
  assert.throws(() => validasiPosisiQr({ halaman: 2, x: 0.1, y: 0.1, ukuran: 0.1 }, 1), { status: 400, message: /Halaman QR/ });
  assert.throws(() => validasiPosisiQr({ halaman: 1, x: 'a', y: 0.1, ukuran: 0.1 }, 1), { status: 400 });
  assert.throws(() => validasiPosisiQr({ halaman: 1, x: 0.1, y: 0.1, ukuran: 0.5 }, 1), { status: 400, message: /Ukuran/ });
  assert.throws(() => validasiPosisiQr({ halaman: 1, x: 0.95, y: 0.1, ukuran: 0.1 }, 1), { status: 400, message: /di dalam halaman/ });
  assert.throws(() => validasiPosisiQr(null, 1), { status: 400 });
  assert.ok(validasiPosisiQr(POSISI_BAWAAN.formulir, 1));
  assert.ok(validasiPosisiQr(POSISI_BAWAAN.template, 1));
});

test('QR ditempel di halaman yang dipilih tanpa menambah halaman', async () => {
  const sumber = await PDFDocument.create();
  sumber.addPage([595.28, 841.89]);
  sumber.addPage([595.28, 841.89]);
  const pdfSumber = Buffer.from(await sumber.save());
  const qrPng = await QRCode.toBuffer('uji');
  const hasil = await tempelQrDiPosisi({ pdfSumber, qrPng, posisi: { halaman: 2, x: 0.1, y: 0.7, ukuran: 0.13 }, keterangan: keteranganQr('mengetahui') });
  const dokumen = await PDFDocument.load(hasil);
  assert.equal(dokumen.getPageCount(), 2);
  assert.notEqual(Buffer.compare(hasil, pdfSumber), 0);
});

test('kalimat QR sesuai jenis tanda tangan dan tidak mengklaim tanda tangan tersertifikasi', () => {
  assert.match(keteranganQr('mengetahui'), /^Diketahui melalui persetujuan elektronik beserta kode verifikasi/);
  assert.match(keteranganQr('menandatangani'), /^Disahkan melalui persetujuan elektronik beserta kode verifikasi/);
  assert.doesNotMatch(keteranganQr('menandatangani') + keteranganQr('mengetahui'), /tersertifikasi|berkekuatan hukum/);
});
