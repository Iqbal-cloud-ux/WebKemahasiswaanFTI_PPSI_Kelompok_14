// Delegasi wewenang sementara (services/delegasiService.js, migrasi 016). Rute: /api/delegasi.
const layanan = require('../services/delegasiService');
const { sendSuccess, sendError } = require('../utils/responseHandler');
const { tanganiGalat } = require('../utils/galat');

const aktorDari = (req) => ({ id: req.user.id, role: req.user.role, nama: req.user.nama });

// GET /api/delegasi
const daftar = async (req, res) => {
  try {
    return sendSuccess(res, 'Daftar delegasi wewenang', await layanan.daftarDelegasi(aktorDari(req)));
  } catch (error) {
    return tanganiGalat(res, error, 'Daftar Delegasi');
  }
};

// GET /api/delegasi/pengguna: akun aktif yang bisa menjadi pemberi atau pengganti (id, nama, role).
const pengguna = async (req, res) => {
  try {
    return sendSuccess(res, 'Daftar akun untuk delegasi', await layanan.daftarPengguna());
  } catch (error) {
    return tanganiGalat(res, error, 'Pengguna Delegasi');
  }
};

// POST /api/delegasi  { peran?, pemberi_id?, induk_id?, penerima_id, alasan, mulai, selesai }
const buat = async (req, res) => {
  try {
    const hasil = await layanan.buatDelegasi({ data: req.body, aktor: aktorDari(req), ipAddress: req.ip });
    return sendSuccess(res, 'Delegasi wewenang dibuat', hasil, 201);
  } catch (error) {
    return tanganiGalat(res, error, 'Buat Delegasi');
  }
};

// POST /api/delegasi/:id/cabut
const cabut = async (req, res) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) return sendError(res, 'Delegasi tidak ditemukan', 404);
    return sendSuccess(res, 'Delegasi dicabut', await layanan.cabutDelegasi({ id, aktor: aktorDari(req), ipAddress: req.ip }));
  } catch (error) {
    return tanganiGalat(res, error, 'Cabut Delegasi');
  }
};

module.exports = { daftar, pengguna, buat, cabut };
