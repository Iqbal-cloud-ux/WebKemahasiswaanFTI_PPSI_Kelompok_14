const { GalatAplikasi } = require('./galat');

const RANTAI_PARAF = ['kakor', 'wadek1', 'dekan'];

const PEMARAF_KHUSUS = { wadek2: ['kakor'] };

const STATUS_TUNGGU = {
  kasi: 'pending_kasi',
  kakor: 'pending_kakor',
  wadek1: 'pending_wadek1',
  wadek2: 'pending_wadek2',
  dekan: 'pending_dekan',
};
const PERAN_PENANDATANGAN = Object.keys(STATUS_TUNGGU);

const NAMA_PERAN = {
  kasi: 'Kepala Seksi Umum & Akademik',
  kakor: 'Kepala Kantor',
  wadek1: 'Wakil Dekan I',
  wadek2: 'Wakil Dekan II',
  dekan: 'Dekan',
};
const PERAN_DARI_STATUS = Object.fromEntries(Object.entries(STATUS_TUNGGU).map(([peran, status]) => [status, peran]));

const rantaiPersetujuan = (peranPenandatangan) => {
  if (!PERAN_PENANDATANGAN.includes(peranPenandatangan)) {
    throw new GalatAplikasi('Penanda tangan layanan ini belum punya peran persetujuan. Atur penanda tangannya di menu Jenis Layanan', 409);
  }
  if (PEMARAF_KHUSUS[peranPenandatangan]) return [...PEMARAF_KHUSUS[peranPenandatangan], peranPenandatangan];
  const posisi = RANTAI_PARAF.indexOf(peranPenandatangan);
  return posisi === -1 ? [peranPenandatangan] : RANTAI_PARAF.slice(0, posisi + 1);
};

const RANTAI_LAMA = rantaiPersetujuan('dekan');

const rantaiDariSalinan = (salinan) => {
  const data = typeof salinan === 'string' ? JSON.parse(salinan) : salinan;
  return data?.peran ? rantaiPersetujuan(data.peran) : RANTAI_LAMA;
};

const tindakanPeran = (rantai, peran, jenisTtd) => {
  if (rantai[rantai.length - 1] !== peran) return 'paraf';
  return jenisTtd === 'mengetahui' ? 'mengetahui' : 'tanda_tangan';
};

module.exports = {
  RANTAI_PARAF, STATUS_TUNGGU, PERAN_PENANDATANGAN, PERAN_DARI_STATUS, NAMA_PERAN, RANTAI_LAMA,
  rantaiPersetujuan, rantaiDariSalinan, tindakanPeran,
};
