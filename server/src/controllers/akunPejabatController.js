// Manajemen akun Staf Akademik dan pejabat oleh Dekan dan admin (config/aksesAkunPejabat.js;
// services/akunPejabatService.js). Rute: /api/akun-pejabat (routes/akunPejabatRoutes.js).
const layanan = require('../services/akunPejabatService');
const { sendSuccess, sendError } = require('../utils/responseHandler');
const { tanganiGalat } = require('../utils/galat');

const idDariParam = (req) => {
  const id = Number(req.params.id);
  return Number.isInteger(id) && id > 0 ? id : null;
};
const aktorDari = (req) => ({ id: req.user.id, role: req.user.role });

// GET /api/akun-pejabat
const daftar = async (req, res) => {
  try {
    return sendSuccess(res, 'Daftar akun pejabat dan staf', await layanan.daftarAkunPejabat(aktorDari(req)));
  } catch (error) {
    return tanganiGalat(res, error, 'Daftar Akun Pejabat');
  }
};

// POST /api/akun-pejabat  { role, identifier, nama, email, no_hp }
const tambah = async (req, res) => {
  try {
    const hasil = await layanan.tambahAkunPejabat({ data: req.body, aktor: aktorDari(req), ipAddress: req.ip });
    res.set('Cache-Control', 'no-store'); // respons memuat kata sandi sementara
    return sendSuccess(res, 'Akun berhasil dibuat', hasil, 201);
  } catch (error) {
    return tanganiGalat(res, error, 'Tambah Akun Pejabat');
  }
};

// PUT /api/akun-pejabat/:id  { identifier, nama, email, no_hp }
const ubah = async (req, res) => {
  try {
    const id = idDariParam(req);
    if (!id) return sendError(res, 'Akun tidak ditemukan', 404);
    const hasil = await layanan.ubahAkunPejabat({ id, data: req.body, aktor: aktorDari(req), ipAddress: req.ip });
    return sendSuccess(res, hasil.berubah.length ? 'Data akun berhasil disimpan' : 'Tidak ada data yang berubah', hasil);
  } catch (error) {
    return tanganiGalat(res, error, 'Ubah Akun Pejabat');
  }
};

// PATCH /api/akun-pejabat/:id/status  { is_active }
const status = async (req, res) => {
  try {
    const id = idDariParam(req);
    if (!id) return sendError(res, 'Akun tidak ditemukan', 404);
    const aktif = req.body?.is_active;
    const hasil = await layanan.aturStatusAkunPejabat({ id, aktif, aktor: aktorDari(req), ipAddress: req.ip });
    const pesan = !hasil.berubah ? 'Status akun tidak berubah' : aktif ? 'Akun diaktifkan' : 'Akun dinonaktifkan dan semua sesinya diakhiri';
    return sendSuccess(res, pesan, hasil);
  } catch (error) {
    return tanganiGalat(res, error, 'Status Akun Pejabat');
  }
};

// POST /api/akun-pejabat/:id/reset-sandi
const resetSandi = async (req, res) => {
  try {
    const id = idDariParam(req);
    if (!id) return sendError(res, 'Akun tidak ditemukan', 404);
    const hasil = await layanan.resetSandiAkunPejabat({ id, aktor: aktorDari(req), ipAddress: req.ip });
    res.set('Cache-Control', 'no-store');
    return sendSuccess(res, 'Kata sandi sementara dibuat', hasil);
  } catch (error) {
    return tanganiGalat(res, error, 'Reset Sandi Akun Pejabat');
  }
};

// DELETE /api/akun-pejabat/:id  (hanya akun staf/pejabat tanpa jejak)
const hapus = async (req, res) => {
  try {
    const id = idDariParam(req);
    if (!id) return sendError(res, 'Akun tidak ditemukan', 404);
    const hasil = await layanan.hapusAkunPejabat({ id, aktor: aktorDari(req), ipAddress: req.ip });
    return sendSuccess(res, 'Akun dihapus', hasil);
  } catch (error) {
    return tanganiGalat(res, error, 'Hapus Akun Pejabat');
  }
};

module.exports = { daftar, tambah, ubah, status, resetSandi, hapus };
