const assert = require('node:assert/strict');
const test = require('node:test');
const { PDFDocument } = require('pdf-lib');

const { gabungPdf } = require('../src/utils/gabungPdf');
const { FORMULIR_LAMPIRAN, TEMPLATE_FORMULIR, nilaiTambahanFormulir } = require('../src/utils/formulirLampiran');
const { ISIAN_LAYANAN, variabelTidakDikenal } = require('../src/utils/templateSurat');

const pdfDengan = async (jumlah) => {
  const dokumen = await PDFDocument.create();
  for (let i = 0; i < jumlah; i += 1) dokumen.addPage();
  return Buffer.from(await dokumen.save());
};

test('surat dan lampiran digabung berurutan menjadi satu PDF', async () => {
  const hasil = await PDFDocument.load(await gabungPdf(await pdfDengan(1), await pdfDengan(2)));
  assert.equal(hasil.getPageCount(), 3);
});

test('lampiran yang bukan PDF ditolak dengan pesan untuk staf', async () => {
  await assert.rejects(gabungPdf(await pdfDengan(1), Buffer.from('bukan pdf')), { status: 409, message: /lampiran PDF rusak/ });
});

test('centang alasan di formulir mengikuti pilihan mahasiswa, dan keterangan dibersihkan dari tanda tata letak', () => {
  assert.deepEqual(nilaiTambahanFormulir('UNDUR-DIRI', { alasan_pengunduran_diri: 'Pindah ke Universitas/Akademi lain', keterangan_alasan: 'Universitas **Uji**' }), {
    centang_pindah: '[ X ]', centang_lain: '[    ]', sebutan_pindah: 'Universitas Uji', sebutan_lain: '....................',
  });
  const lain = nilaiTambahanFormulir('UNDUR-DIRI', { alasan_pengunduran_diri: 'Lain-lain', keterangan_alasan: 'Alasan keluarga' });
  assert.equal(lain.centang_lain, '[ X ]');
  assert.equal(lain.sebutan_lain, 'Alasan keluarga');
  assert.deepEqual(nilaiTambahanFormulir('AKTIF-PRIBADI', {}), {});
});

test('template formulir hanya memakai variabel yang dikenal dan semua isian formulir', () => {
  const t = TEMPLATE_FORMULIR['UNDUR-DIRI'];
  const teks = `${t.header}\n${t.isi}\n${t.footer}`;
  const tambahan = Object.keys(nilaiTambahanFormulir('UNDUR-DIRI', {}));
  assert.deepEqual(variabelTidakDikenal(teks).filter((v) => !tambahan.includes(v)), []);
  for (const isian of ISIAN_LAYANAN['UNDUR-DIRI'].filter((i) => !['alasan_pengunduran_diri', 'keterangan_alasan'].includes(i.nama))) {
    assert.ok(teks.includes(`{{${isian.nama}}}`), `isian ${isian.nama} tidak dicetak di formulir`);
  }
  assert.equal(FORMULIR_LAMPIRAN['UNDUR-DIRI'], 'Surat permohonan pengunduran diri yang sudah ditandatangani (hasil pindai)');
});
