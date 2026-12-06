// Kelola penanda tangan surat (khusus Staf Akademik). Lihat services/penandaTanganService.js.
const penandaTanganService = require('../services/penandaTanganService');
const { sendSuccess, sendError } = require('../utils/responseHandler');
const { tanganiGalat } = require('../utils/galat');

const aktorDari = (req) => ({ id: req.user.id, role: req.user.role, ip: req.ip });
const idDari = (req) => {
  const id = Number(req.params.pejabatId);
  return Number.isInteger(id) && id > 0 ? id : null;
};

const aksi = (konteks, pesan, jalankan, status = 200) => async (req, res) => {
  try {
    const id = idDari(req);
    if (req.params.pejabatId !== undefined && !id) return sendError(res, 'Penanda tangan tidak ditemukan', 404);
    return sendSuccess(res, pesan, await jalankan(id, req), status);
  } catch (error) {
    return tanganiGalat(res, error, konteks);
  }
};

// GET /api/layanan/penanda-tangan
const daftar = aksi('Daftar Penanda Tangan', 'Daftar penanda tangan', (id, req) => penandaTanganService.daftar(aktorDari(req)));
// POST /api/layanan/penanda-tangan  { nama, nip, pangkat_golongan, jabatan, peran }
const tambah = aksi('Tambah Penanda Tangan', 'Penanda tangan berhasil ditambahkan', (id, req) => penandaTanganService.tambah(req.body, aktorDari(req)), 201);
// PUT /api/layanan/penanda-tangan/:pejabatId  (body sama dengan tambah)
const ubah = aksi('Ubah Penanda Tangan', 'Data penanda tangan berhasil disimpan', (id, req) => penandaTanganService.ubah(id, req.body, aktorDari(req)));
// PATCH /api/layanan/penanda-tangan/:pejabatId/status  { is_active }
const ubahStatus = aksi('Ubah Status Penanda Tangan', 'Status penanda tangan berhasil diubah', (id, req) => penandaTanganService.ubahStatus(id, req.body.is_active === true, aktorDari(req)));

module.exports = { daftar, tambah, ubah, ubahStatus };
