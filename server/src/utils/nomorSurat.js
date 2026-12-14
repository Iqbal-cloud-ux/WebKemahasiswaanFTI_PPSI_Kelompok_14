const { GalatAplikasi } = require('./galat');
const { LAYANAN_TANPA_NOMOR } = require('./templateSurat');

const PENANDA_NOMOR = {
  urut: 'Nomor urut surat layanan ini (urutan sendiri per jenis surat, mulai dari 1 setiap tahun)',
  tahun: 'Tahun terbit, misalnya 2026',
  bulan: 'Bulan terbit dalam angka Romawi, misalnya XI',
};
const POLA_PENANDA = /\{([a-z_]+)\}/g;
const FORMAT_MAKS = 150;
const ROMAWI = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII'];

const validasiFormatNomor = (format) => {
  const teks = typeof format === 'string' ? format.trim() : '';
  if (!teks) return null;
  if (teks.length > FORMAT_MAKS) throw new GalatAplikasi(`Format nomor surat maksimal ${FORMAT_MAKS} karakter`, 400);
  if (/[\r\n]/.test(teks)) throw new GalatAplikasi('Format nomor surat harus satu baris', 400);
  const asing = [...teks.matchAll(POLA_PENANDA)].map((m) => m[1]).filter((p) => !PENANDA_NOMOR[p]);
  if (asing.length) {
    throw new GalatAplikasi(`Penanda tidak dikenal di format nomor surat: ${asing.map((p) => `{${p}}`).join(', ')}. Gunakan {urut}, {tahun}, atau {bulan}`, 400);
  }
  if (!teks.includes('{urut}')) throw new GalatAplikasi('Format nomor surat wajib memuat {urut} agar setiap surat bernomor berbeda', 400);
  return teks;
};

const bentukNomor = (format, urut, tanggal = new Date()) => String(format).replace(POLA_PENANDA, (asli, nama) => {
  if (nama === 'urut') return String(urut);
  if (nama === 'tahun') return String(tanggal.getFullYear());
  if (nama === 'bulan') return ROMAWI[tanggal.getMonth()];
  return asli;
});

const ambilNomorUrut = async (conn, layananId, tahun) => {
  await conn.query(
    `INSERT INTO nomor_urut_layanan (jenis_layanan_id, tahun, nomor_terakhir) VALUES (?, ?, 1)
     ON DUPLICATE KEY UPDATE nomor_terakhir = nomor_terakhir + 1`,
    [layananId, tahun]
  );
  const [[row]] = await conn.query(
    'SELECT nomor_terakhir FROM nomor_urut_layanan WHERE jenis_layanan_id = ? AND tahun = ?',
    [layananId, tahun]
  );
  return row.nomor_terakhir;
};

const buatNomorSurat = async (conn, formatNomor, tanggal = new Date(), kodeLayanan = null, layananId = null) => {
  if (kodeLayanan && LAYANAN_TANPA_NOMOR.includes(kodeLayanan)) return null;
  if (!formatNomor) return null;
  if (!layananId) throw new Error('buatNomorSurat butuh id jenis layanan untuk nomor urut per layanan');
  const urut = await ambilNomorUrut(conn, layananId, tanggal.getFullYear());
  return bentukNomor(formatNomor, urut, tanggal);
};

module.exports = { PENANDA_NOMOR, validasiFormatNomor, bentukNomor, ambilNomorUrut, buatNomorSurat };
