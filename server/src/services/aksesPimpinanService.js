// Batas akses pejabat (kasi, kakor, wadek1, dekan) ke pengajuan (keputusan pengguna, 7 Desember 2026):
// pejabat hanya boleh membuka pengajuan yang suratnya ada di rantai persetujuan mereka, yaitu bila
// (a) surat itu sedang menunggu peran ini (pengajuan.status = pending_<peran>), atau
// (b) peran ini pernah memaraf, menyetujui, mengembalikan, atau menolak surat itu (ada baris persetujuan),
//     sehingga Riwayat Pengesahan dan surat yang sudah terbit tetap bisa dibuka.
// (c) delegasi wewenang (migrasi 016): surat menunggu jabatan yang sedang didelegasikan kepada akun ini, atau
//     akun ini sendiri pernah bertindak atas surat itu (termasuk sebagai Plh.).
// Pengajuan yang masih diverifikasi staf, atau surat yang belum sampai ke peran ini, ditolak 403.
// Berlaku untuk detail pengajuan, berkas persyaratan, PDF draf, PDF surat terbit, dan halaman pemeriksaan.
const db = require('../config/db');
const { GalatAplikasi } = require('../utils/galat');
const { STATUS_TUNGGU, PERAN_DARI_STATUS } = require('../utils/rantaiPersetujuan');
const { delegasiAktif } = require('./delegasiService');

const PERAN_PIMPINAN = Object.keys(STATUS_TUNGGU);

// true bila peran boleh membuka pengajuan; null bila pengajuan tidak ada. userId (opsional) = akun yang login,
// untuk tindakan yang pernah ia ambil sendiri dan delegasi yang sedang ia terima.
const bolehBuka = async (pengajuanId, role, executor = db, userId = null) => {
  const [[row]] = await executor.query(
    `SELECT p.status,
       EXISTS (SELECT 1 FROM persetujuan ps WHERE ps.pengajuan_id = p.id AND (ps.role_pimpinan = ? OR ps.pimpinan_id = ?)) AS pernah
     FROM pengajuan p WHERE p.id = ?`,
    [role, userId ?? 0, pengajuanId]
  );
  if (!row) return null;
  if (row.status === STATUS_TUNGGU[role] || Number(row.pernah) === 1) return true;
  const peranDitunggu = PERAN_DARI_STATUS[row.status];
  if (!userId || !peranDitunggu) return false;
  return (await delegasiAktif(userId, executor)).some((d) => d.peran === peranDitunggu);
};

// Melempar 403 bila aktor pejabat tidak berhak (404 bila pengajuan tidak ada). Peran lain tidak diperiksa di sini.
const pastikanAksesPimpinan = async (pengajuanId, aktor, executor = db) => {
  if (!PERAN_PIMPINAN.includes(aktor?.role)) return;
  const boleh = await bolehBuka(pengajuanId, aktor.role, executor, aktor.id);
  if (boleh === null) throw new GalatAplikasi('Pengajuan tidak ditemukan', 404);
  if (!boleh) {
    throw new GalatAplikasi('Surat ini tidak ada di antrean atau riwayat persetujuan Anda, sehingga tidak dapat dibuka', 403);
  }
};

module.exports = { PERAN_PIMPINAN, bolehBuka, pastikanAksesPimpinan };
