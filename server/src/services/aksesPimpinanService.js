const db = require('../config/db');
const { GalatAplikasi } = require('../utils/galat');
const { STATUS_TUNGGU, PERAN_DARI_STATUS } = require('../utils/rantaiPersetujuan');
const { delegasiAktif } = require('./delegasiService');

const PERAN_PIMPINAN = Object.keys(STATUS_TUNGGU);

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

const pastikanAksesPimpinan = async (pengajuanId, aktor, executor = db) => {
  if (!PERAN_PIMPINAN.includes(aktor?.role)) return;
  const boleh = await bolehBuka(pengajuanId, aktor.role, executor, aktor.id);
  if (boleh === null) throw new GalatAplikasi('Pengajuan tidak ditemukan', 404);
  if (!boleh) {
    throw new GalatAplikasi('Surat ini tidak ada di antrean atau riwayat persetujuan Anda, sehingga tidak dapat dibuka', 403);
  }
};

module.exports = { PERAN_PIMPINAN, bolehBuka, pastikanAksesPimpinan };
