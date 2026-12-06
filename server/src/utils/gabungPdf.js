// Menggabungkan beberapa PDF menjadi satu, berurutan (misalnya surat dinas lalu lampiran pindaian dari mahasiswa).
const { PDFDocument } = require('pdf-lib');
const { GalatAplikasi } = require('./galat');

const gabungPdf = async (...daftarPdf) => {
  const hasil = await PDFDocument.create();
  for (const pdf of daftarPdf) {
    let sumber;
    try {
      sumber = await PDFDocument.load(pdf);
    } catch {
      throw new GalatAplikasi('Berkas lampiran PDF rusak atau terkunci sehingga tidak bisa digabung. Minta mahasiswa mengunggah ulang PDF yang tidak dikunci', 409);
    }
    const halaman = await hasil.copyPages(sumber, sumber.getPageIndices());
    halaman.forEach((h) => hasil.addPage(h));
  }
  return Buffer.from(await hasil.save());
};

module.exports = { gabungPdf };
