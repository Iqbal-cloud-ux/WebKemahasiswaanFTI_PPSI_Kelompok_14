// Rantai persetujuan surat (keputusan 6 Desember 2026, docs/alur-status.md "Alur persetujuan per jenis surat").
// Surat diparaf berurutan oleh pejabat dalam RANTAI_PARAF yang berada di bawah penandatangannya, lalu
// ditandatangani penandatangan. Pejabat di atas penandatangan tidak ikut. Kepala Seksi Umum & Akademik
// (kasi) tidak masuk rantai paraf; ia hanya menandatangani surat yang ditunjuk untuknya.
// Contoh: penandatangan wadek1 -> ['kakor', 'wadek1'] (paraf Kepala Kantor, tanda tangan Wakil Dekan I).
const { GalatAplikasi } = require('./galat');

const RANTAI_PARAF = ['kakor', 'wadek1', 'dekan'];

// Peran akun yang bisa menjadi penandatangan (penanda_tangan.peran, migrasi 009) dan status tunggunya.
const STATUS_TUNGGU = {
  kasi: 'pending_kasi',
  kakor: 'pending_kakor',
  wadek1: 'pending_wadek1',
  dekan: 'pending_dekan',
};
const PERAN_PENANDATANGAN = Object.keys(STATUS_TUNGGU);

// Nama jabatan untuk pesan, log, dan notifikasi.
const NAMA_PERAN = {
  kasi: 'Kepala Seksi Umum & Akademik',
  kakor: 'Kepala Kantor',
  wadek1: 'Wakil Dekan I',
  dekan: 'Dekan',
};
const PERAN_DARI_STATUS = Object.fromEntries(Object.entries(STATUS_TUNGGU).map(([peran, status]) => [status, peran]));

// Mengembalikan daftar peran berurutan; elemen terakhir adalah penandatangan, sisanya pemaraf.
const rantaiPersetujuan = (peranPenandatangan) => {
  if (!PERAN_PENANDATANGAN.includes(peranPenandatangan)) {
    throw new GalatAplikasi('Penanda tangan layanan ini belum punya peran persetujuan. Atur penanda tangannya di menu Jenis Layanan', 409);
  }
  const posisi = RANTAI_PARAF.indexOf(peranPenandatangan);
  return posisi === -1 ? [peranPenandatangan] : RANTAI_PARAF.slice(0, posisi + 1);
};

// Alur lama (sebelum penandatangan per surat): paraf Kepala Kantor, paraf Wakil Dekan 1, lalu Dekan.
// Dipakai statusService selama pemanggil belum mengirim rantai surat yang sebenarnya.
const RANTAI_LAMA = rantaiPersetujuan('dekan');

// Rantai surat dari salinan penanda tangan di draf (surat_resmi.penanda_tangan, JSON atau objek).
// Draf yang diteruskan sebelum penandatangan per surat (salinan tanpa peran, atau tanpa salinan)
// diselesaikan dengan alur lama agar tidak tersangkut.
const rantaiDariSalinan = (salinan) => {
  const data = typeof salinan === 'string' ? JSON.parse(salinan) : salinan;
  return data?.peran ? rantaiPersetujuan(data.peran) : RANTAI_LAMA;
};

// Tindakan peran ini pada surat: 'paraf' (pemaraf), 'tanda_tangan' (penandatangan), atau 'mengetahui'
// (penandatangan berjenis "Mengetahui", misalnya Wakil Dekan I pada Pernyataan Tidak Menerima Beasiswa).
const tindakanPeran = (rantai, peran, jenisTtd) => {
  if (rantai[rantai.length - 1] !== peran) return 'paraf';
  return jenisTtd === 'mengetahui' ? 'mengetahui' : 'tanda_tangan';
};

module.exports = {
  RANTAI_PARAF, STATUS_TUNGGU, PERAN_PENANDATANGAN, PERAN_DARI_STATUS, NAMA_PERAN, RANTAI_LAMA,
  rantaiPersetujuan, rantaiDariSalinan, tindakanPeran,
};
