const parafService = require('../services/parafService');
const { sendSuccess, sendError } = require('../utils/responseHandler');
const { pastikanAksesPimpinan } = require('../services/aksesPimpinanService');
const { aktorEfektif } = require('../services/delegasiService');
const db = require('../config/db');

// Aktor untuk tindakan pada surat: akun yang login, atau akun itu sebagai Plh. bila surat menunggu jabatan yang
// sedang didelegasikan kepadanya (services/delegasiService.js).
const aktorUntuk = (req, pengajuanId) => aktorEfektif(db, pengajuanId, { id: req.user.id, role: req.user.role, nama: req.user.nama });
const { tanganiGalat } = require('../utils/galat');

const idDari = (req) => {
  const id = Number(req.params.pengajuanId);
  return Number.isInteger(id) && id > 0 ? id : null;
};

// GET /api/paraf/antrean (kasi, kakor, wadek1, wadek2; staf hanya delegasi): draf yang menunggu peran yang login,
// ditambah draf jabatan yang sedang didelegasikan kepadanya.
const antrean = async (req, res) => {
  try {
    return sendSuccess(res, 'Antrean draf menunggu pemeriksaan', await parafService.antrean({ id: req.user.id, role: req.user.role }));
  } catch (error) {
    return tanganiGalat(res, error, 'Antrean Paraf');
  }
};

// GET /api/paraf/riwayat (kasi, kakor, wadek1, wadek2): keputusan yang pernah diambil pimpinan yang login.
const riwayat = async (req, res) => {
  try {
    return sendSuccess(res, 'Riwayat pengesahan', await parafService.riwayat(req.user.id));
  } catch (error) {
    return tanganiGalat(res, error, 'Riwayat Paraf');
  }
};

// GET /api/paraf/:pengajuanId: detail pemeriksaan surat.
const detail = async (req, res) => {
  try {
    const id = idDari(req);
    if (!id) return sendError(res, 'Pengajuan tidak ditemukan', 404);
    await pastikanAksesPimpinan(id, req.user);
    return sendSuccess(res, 'Detail pemeriksaan surat', await parafService.detail(id, { id: req.user.id, role: req.user.role }));
  } catch (error) {
    return tanganiGalat(res, error, 'Detail Paraf');
  }
};

const keputusan = (jalankan, pesan, konteks) => async (req, res) => {
  try {
    const id = idDari(req);
    if (!id) return sendError(res, 'Pengajuan tidak ditemukan', 404);
    const hasil = await jalankan({
      pengajuanId: id,
      aktor: await aktorUntuk(req, id),
      catatan: req.body.catatan,
      ipAddress: req.ip,
      posisiQr: req.body.posisi_qr || null,
    });
    return sendSuccess(res, typeof pesan === 'function' ? pesan(hasil) : pesan, hasil);
  } catch (error) {
    return tanganiGalat(res, error, konteks);
  }
};

// POST /:pengajuanId/pratinjau-qr  { posisi? }: PDF draf dengan QR contoh di posisi itu (tidak menyimpan apa pun).
// Header X-Jumlah-Halaman dan X-Posisi-Qr (JSON posisi yang dipakai, termasuk bawaan) untuk editor posisi.
const pratinjauQr = async (req, res) => {
  try {
    const id = idDari(req);
    if (!id) return sendError(res, 'Pengajuan tidak ditemukan', 404);
    const hasil = await parafService.pratinjauQr({ pengajuanId: id, aktor: await aktorUntuk(req, id), posisi: req.body.posisi || null });
    res.set({
      'Content-Type': 'application/pdf',
      'Content-Length': hasil.pdf.length,
      'Content-Disposition': 'inline; filename="pratinjau-posisi-qr.pdf"',
      'Cache-Control': 'private, no-store',
      'X-Content-Type-Options': 'nosniff',
      'X-Jumlah-Halaman': String(hasil.jumlahHalaman),
      'X-Posisi-Qr': JSON.stringify(hasil.posisi),
    });
    return res.end(hasil.pdf);
  } catch (error) {
    return tanganiGalat(res, error, 'Pratinjau Posisi QR');
  }
};

// POST /api/paraf/:pengajuanId/setujui  { catatan?, posisi_qr? }
// Pemaraf: draf diteruskan; penandatangan: surat terbit (hasil.tindakan = 'paraf' atau 'terbit').
const setujui = keputusan(
  parafService.setujui,
  (hasil) => (hasil.tindakan === 'terbit' ? 'Surat disetujui dan berhasil diterbitkan' : 'Draf diparaf dan diteruskan ke tahap berikutnya'),
  'Setujui Paraf'
);
// POST /api/paraf/:pengajuanId/kembalikan  { catatan }
const kembalikan = keputusan(parafService.kembalikan, 'Draf dikembalikan ke Staf Akademik untuk direvisi', 'Kembalikan Draf');
// POST /api/paraf/:pengajuanId/tolak  { catatan } (hanya penandatangan surat)
const tolak = keputusan(parafService.tolak, 'Pengajuan ditolak', 'Tolak Pengajuan');

module.exports = { antrean, riwayat, detail, setujui, pratinjauQr, kembalikan, tolak };
