// Nomor surat resmi (migrasi 005). Format diatur Staf Akademik per jenis layanan (template_surat.format_nomor),
// misalnya "B/{urut}/UN.16.15/KM.00.00/{tahun}". Sejak migrasi 011, setiap jenis layanan punya urutan nomor
// sendiri, mulai dari 1 setiap tahun (tabel nomor_urut_layanan). Nomor diberikan saat penandatangan menyetujui.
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

// Mengembalikan format yang sudah dirapikan, atau null bila kosong. Melempar galat bila tidak valid.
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

// urut boleh berupa teks (misalnya "[urut]" untuk pratinjau draf).
const bentukNomor = (format, urut, tanggal = new Date()) => String(format).replace(POLA_PENANDA, (asli, nama) => {
  if (nama === 'urut') return String(urut);
  if (nama === 'tahun') return String(tanggal.getFullYear());
  if (nama === 'bulan') return ROMAWI[tanggal.getMonth()];
  return asli;
});

// Mengambil nomor urut berikutnya layanan itu pada tahun itu dan langsung menandainya terpakai (migrasi 011:
// satu urutan per jenis layanan). Wajib dipanggil di dalam transaksi penerbitan surat: baris layanan+tahun
// terkunci sampai transaksi selesai, sehingga dua surat yang terbit bersamaan tidak mendapat nomor sama;
// bila penerbitan gagal (rollback), nomor tidak terbuang.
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

// Nomor surat lengkap untuk penerbitan (#91): format layanan + nomor urut berikutnya.
// kodeLayanan di LAYANAN_TANPA_NOMOR (misalnya TIDAK-BEASISWA), atau format nomor kosong, mengembalikan null
// tanpa memakai nomor urut; untuk surat seperti itu, QR memuat nomor pengajuan (no_referensi) dan hash.
// Format nomor kosong juga berarti surat tanpa nomor (keputusan pengguna, 7 Desember 2026): penandatangan
// tetap bisa menyetujui, no_surat dibiarkan kosong, dan QR memuat nomor pengajuan seperti surat di
// LAYANAN_TANPA_NOMOR.
const buatNomorSurat = async (conn, formatNomor, tanggal = new Date(), kodeLayanan = null, layananId = null) => {
  if (kodeLayanan && LAYANAN_TANPA_NOMOR.includes(kodeLayanan)) return null;
  if (!formatNomor) return null;
  if (!layananId) throw new Error('buatNomorSurat butuh id jenis layanan untuk nomor urut per layanan');
  const urut = await ambilNomorUrut(conn, layananId, tanggal.getFullYear());
  return bentukNomor(formatNomor, urut, tanggal);
};

module.exports = { PENANDA_NOMOR, validasiFormatNomor, bentukNomor, ambilNomorUrut, buatNomorSurat };
