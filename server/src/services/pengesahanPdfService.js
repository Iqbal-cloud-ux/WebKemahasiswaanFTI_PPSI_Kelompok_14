const { PDFDocument, StandardFonts } = require('pdf-lib');
const crypto = require('crypto');
const QRCode = require('qrcode');
const { GalatAplikasi } = require('../utils/galat');

const HALAMAN_A4 = { lebar: 595.28, tinggi: 841.89 };
const UKURAN_QR = 144;
// Alamat client saat pengembangan (Vite). Di server sungguhan ALAMAT_VERIFIKASI wajib diisi (lihat app.js).
const ALAMAT_VERIFIKASI_BAWAAN = 'http://localhost:5173';

// Alamat dasar halaman verifikasi publik dari ALAMAT_VERIFIKASI di .env, tanpa garis miring di akhir.
const alamatVerifikasi = (nilai = process.env.ALAMAT_VERIFIKASI) => {
  const teks = typeof nilai === 'string' ? nilai.trim() : '';
  if (!teks) return ALAMAT_VERIFIKASI_BAWAAN;
  let alamat;
  try {
    alamat = new URL(teks);
  } catch {
    throw new Error('ALAMAT_VERIFIKASI di server/.env bukan alamat yang valid. Contoh: http://192.168.1.10:5173');
  }
  if (!['http:', 'https:'].includes(alamat.protocol)) {
    throw new Error('ALAMAT_VERIFIKASI di server/.env harus diawali http:// atau https://');
  }
  return `${alamat.origin}${alamat.pathname.replace(/\/+$/, '')}`;
};

// Isi QR: tautan ke halaman /verifikasi yang langsung memeriksa nomor dan hash saat dibuka dari HP.
const tautanVerifikasi = (nomor, hash, alamat = alamatVerifikasi()) => {
  const parameter = new URLSearchParams({ nomor, hash });
  return `${alamat}/verifikasi?${parameter.toString()}`;
};

const buatKodeVerifikasi = async (pdfSumber, nomor) => {
  if (!Buffer.isBuffer(pdfSumber) || pdfSumber.length === 0) {
    throw new TypeError('PDF sumber harus berupa Buffer yang tidak kosong');
  }
  if (typeof nomor !== 'string' || !nomor.trim() || nomor.length > 150) {
    throw new TypeError('Nomor surat atau referensi wajib diisi dan maksimal 150 karakter');
  }

  const hashSha256 = crypto.createHash('sha256').update(pdfSumber).digest('hex');
  const isiQr = tautanVerifikasi(nomor.trim(), hashSha256);
  const qrPng = await QRCode.toBuffer(isiQr, { type: 'png', errorCorrectionLevel: 'M', margin: 2 });
  return { hashSha256, qrPng };
};

const tempelLembarVerifikasi = async ({ pdfSumber, qrPng, noReferensi, hashSha256 }) => {
  if (!Buffer.isBuffer(pdfSumber) || pdfSumber.length === 0) {
    throw new TypeError('PDF sumber harus berupa Buffer yang tidak kosong');
  }
  if (!Buffer.isBuffer(qrPng) || qrPng.length === 0) {
    throw new TypeError('Kode QR harus berupa Buffer PNG yang tidak kosong');
  }

  const referensi = typeof noReferensi === 'string' ? noReferensi.trim() : '';
  if (!referensi || referensi.length > 100) {
    throw new TypeError('Nomor referensi wajib diisi dan maksimal 100 karakter');
  }
  if (typeof hashSha256 !== 'string' || !/^[a-f0-9]{64}$/i.test(hashSha256)) {
    throw new TypeError('Sidik jari SHA-256 harus berupa 64 karakter heksadesimal');
  }

  const dokumen = await PDFDocument.load(pdfSumber);
  if (dokumen.getPageCount() === 0) throw new Error('PDF sumber tidak memiliki halaman');

  const qr = await dokumen.embedPng(qrPng);
  const halaman = dokumen.addPage([HALAMAN_A4.lebar, HALAMAN_A4.tinggi]);
  const huruf = await dokumen.embedFont(StandardFonts.Helvetica);
  const hurufTebal = await dokumen.embedFont(StandardFonts.HelveticaBold);
  const hurufKode = await dokumen.embedFont(StandardFonts.Courier);

  halaman.drawText('Kode Verifikasi Dokumen', {
    x: 54,
    y: 755,
    size: 18,
    font: hurufTebal,
  });
  halaman.drawText('Dokumen ini disahkan melalui persetujuan elektronik beserta kode verifikasi.', {
    x: 54,
    y: 720,
    size: 11,
    font: huruf,
    maxWidth: HALAMAN_A4.lebar - 108,
  });
  halaman.drawImage(qr, {
    x: (HALAMAN_A4.lebar - UKURAN_QR) / 2,
    y: 500,
    width: UKURAN_QR,
    height: UKURAN_QR,
  });
  halaman.drawText(`Nomor referensi: ${referensi}`, {
    x: 54,
    y: 455,
    size: 11,
    font: huruf,
    maxWidth: HALAMAN_A4.lebar - 108,
  });
  halaman.drawText('Sidik jari digital (SHA-256):', {
    x: 54,
    y: 420,
    size: 10,
    font: huruf,
  });
  halaman.drawText(hashSha256.toLowerCase(), {
    x: 54,
    y: 398,
    size: 9,
    font: hurufKode,
    maxWidth: HALAMAN_A4.lebar - 108,
  });

  return Buffer.from(await dokumen.save());
};

// ===== QR di posisi pilihan penandatangan (keputusan 6 Desember 2026, docs/alur-status.md) =====
// posisi = { halaman, x, y, ukuran } dalam pecahan halaman, diukur dari sudut KIRI ATAS:
// halaman mulai dari 1; x dan y = letak sudut kiri atas QR (0..1 dari lebar dan tinggi halaman);
// ukuran = sisi QR sebagai pecahan lebar halaman. Disimpan di surat_resmi.posisi_qr (migrasi 009).
const UKURAN_QR_MIN = 0.06;
const UKURAN_QR_MAKS = 0.3;

// Posisi awal sebelum diatur pejabat. Formulir (Pernyataan Beasiswa): kolom kiri "Mengetahui, Wakil Dekan I"
// di halaman pertama. Surat template: sekitar blok tanda tangan di kanan bawah.
const POSISI_BAWAAN = {
  formulir: { halaman: 1, x: 0.12, y: 0.655, ukuran: 0.11 },
  template: { halaman: 1, x: 0.58, y: 0.68, ukuran: 0.13 },
};

// Kalimat di bawah QR (AGENTS.md aturan 4: bukan "tanda tangan tersertifikasi" atau "berkekuatan hukum").
const keteranganQr = (jenisTtd) => (jenisTtd === 'mengetahui'
  ? 'Diketahui melalui persetujuan elektronik beserta kode verifikasi.'
  : 'Disahkan melalui persetujuan elektronik beserta kode verifikasi.');

// Memeriksa posisi dari client. Mengembalikan posisi yang dirapikan, atau melempar GalatAplikasi 400.
const validasiPosisiQr = (posisi, jumlahHalaman, tinggiPerLebar = HALAMAN_A4.tinggi / HALAMAN_A4.lebar) => {
  const galat = (pesan) => new GalatAplikasi(pesan, 400);
  if (!posisi || typeof posisi !== 'object' || Array.isArray(posisi)) throw galat('Posisi QR tidak valid');
  const halaman = Number(posisi.halaman);
  const x = Number(posisi.x);
  const y = Number(posisi.y);
  const ukuran = Number(posisi.ukuran);
  if (!Number.isInteger(halaman) || halaman < 1 || halaman > jumlahHalaman) throw galat(`Halaman QR harus 1 sampai ${jumlahHalaman}`);
  if (![x, y, ukuran].every(Number.isFinite)) throw galat('Posisi QR harus berupa angka');
  if (ukuran < UKURAN_QR_MIN || ukuran > UKURAN_QR_MAKS) throw galat('Ukuran QR di luar batas yang diizinkan');
  const tinggiQr = ukuran / tinggiPerLebar; // sisi QR sebagai pecahan tinggi halaman
  if (x < 0 || y < 0 || x + ukuran > 1 || y + tinggiQr > 1) throw galat('QR harus berada di dalam halaman');
  const bulat = (nilai) => Math.round(nilai * 10000) / 10000;
  return { halaman, x: bulat(x), y: bulat(y), ukuran: bulat(ukuran) };
};

// Menempelkan QR (dan keterangan kecil di bawahnya) pada halaman PDF sumber di posisi yang dipilih.
// PDF sumber tidak diubah selain penambahan gambar dan teks; hash dihitung dari PDF sumber sebelum ini.
const tempelQrDiPosisi = async ({ pdfSumber, qrPng, posisi, keterangan = '' }) => {
  if (!Buffer.isBuffer(pdfSumber) || pdfSumber.length === 0) throw new TypeError('PDF sumber harus berupa Buffer yang tidak kosong');
  if (!Buffer.isBuffer(qrPng) || qrPng.length === 0) throw new TypeError('Kode QR harus berupa Buffer PNG yang tidak kosong');
  const dokumen = await PDFDocument.load(pdfSumber);
  const halamanPdf = dokumen.getPages();
  if (halamanPdf.length === 0) throw new Error('PDF sumber tidak memiliki halaman');
  const halaman = halamanPdf[(posisi?.halaman || 1) - 1];
  if (!halaman) throw new GalatAplikasi('Halaman QR tidak ada di PDF', 400);
  const { width: lebar, height: tinggi } = halaman.getSize();
  const tempat = validasiPosisiQr(posisi, halamanPdf.length, tinggi / lebar);

  const sisi = tempat.ukuran * lebar;
  const x = tempat.x * lebar;
  const yAtas = tinggi - tempat.y * tinggi; // pdf-lib mengukur y dari bawah
  const qr = await dokumen.embedPng(qrPng);
  halaman.drawImage(qr, { x, y: yAtas - sisi, width: sisi, height: sisi });
  if (keterangan) {
    // Keterangan di samping kanan QR (seperti surat template) agar tidak menutupi nama pejabat di bawahnya;
    // bila ruang di kanan kurang dari 90 pt, keterangan diletakkan di bawah QR.
    const huruf = await dokumen.embedFont(StandardFonts.Helvetica);
    const ruangKanan = lebar - (x + sisi + 6) - 10;
    if (ruangKanan >= 90) {
      halaman.drawText(keterangan, { x: x + sisi + 6, y: yAtas - 8, size: 6, font: huruf, maxWidth: Math.min(ruangKanan, 150), lineHeight: 7 });
    } else {
      halaman.drawText(keterangan, { x, y: yAtas - sisi - 8, size: 6, font: huruf, maxWidth: Math.max(lebar - x - 10, 60), lineHeight: 7 });
    }
  }
  return Buffer.from(await dokumen.save());
};

// Jumlah halaman PDF (untuk pilihan halaman di editor posisi QR).
const jumlahHalamanPdf = async (pdf) => (await PDFDocument.load(pdf)).getPageCount();

module.exports = {
  alamatVerifikasi, tautanVerifikasi, buatKodeVerifikasi, tempelLembarVerifikasi,
  POSISI_BAWAAN, keteranganQr, validasiPosisiQr, tempelQrDiPosisi, jumlahHalamanPdf,
};
