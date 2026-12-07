const dekanService = require('../services/dekanService');
const { sendSuccess, sendError } = require('../utils/responseHandler');
const { pastikanAksesPimpinan } = require('../services/aksesPimpinanService');
const { tanganiGalat } = require('../utils/galat');

const idDari = (req) => {
  const id = Number(req.params.pengajuanId);
  return Number.isInteger(id) && id > 0 ? id : null;
};

const antrean = async (req, res) => {
  try {
    return sendSuccess(res, 'Daftar surat menunggu keputusan Dekan', await dekanService.antrean());
  } catch (error) {
    return tanganiGalat(res, error, 'Antrean Keputusan Dekan');
  }
};

const riwayat = async (req, res) => {
  try {
    return sendSuccess(res, 'Riwayat keputusan Dekan', await dekanService.riwayat(req.user.id));
  } catch (error) {
    return tanganiGalat(res, error, 'Riwayat Keputusan Dekan');
  }
};

const detail = async (req, res) => {
  try {
    const id = idDari(req);
    if (!id) return sendError(res, 'Pengajuan tidak ditemukan', 404);
    await pastikanAksesPimpinan(id, req.user);
    return sendSuccess(res, 'Detail pemeriksaan surat', await dekanService.detail(id));
  } catch (error) {
    return tanganiGalat(res, error, 'Detail Keputusan Dekan');
  }
};

const keputusan = (jalankan, pesan, konteks) => async (req, res) => {
  try {
    const id = idDari(req);
    if (!id) return sendError(res, 'Pengajuan tidak ditemukan', 404);
    const hasil = await jalankan({
      pengajuanId: id,
      aktor: { id: req.user.id, role: req.user.role },
      catatan: req.body.catatan,
      ipAddress: req.ip,
      posisiQr: req.body.posisi_qr || null,
    });
    return sendSuccess(res, pesan, hasil);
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
    const hasil = await dekanService.pratinjauQr({ pengajuanId: id, aktor: { id: req.user.id, role: req.user.role }, posisi: req.body.posisi || null });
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

const setujui = keputusan(dekanService.setujui, 'Surat disetujui dan berhasil diterbitkan', 'Setujui Surat');
const kembalikan = keputusan(dekanService.kembalikan, 'Draf dikembalikan ke Staf Akademik untuk direvisi', 'Kembalikan Surat');
const tolak = keputusan(dekanService.tolak, 'Pengajuan ditolak', 'Tolak Pengajuan');

module.exports = { antrean, riwayat, detail, setujui, pratinjauQr, kembalikan, tolak };
