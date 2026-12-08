// Manajemen Data dan Akun (#131), khusus Staf Akademik.
const akunService = require('../services/akunService');
const { sendSuccess, sendError } = require('../utils/responseHandler');
const { tanganiGalat } = require('../utils/galat');

const idDariParam = (req) => {
  const id = Number(req.params.id);
  return Number.isInteger(id) && id > 0 ? id : null;
};
const aktorDari = (req) => ({ id: req.user.id, role: req.user.role });

// GET /api/akun
const daftar = async (req, res) => {
  try {
    return sendSuccess(res, 'Daftar akun', await akunService.daftarAkun(aktorDari(req)));
  } catch (error) {
    return tanganiGalat(res, error, 'Daftar Akun');
  }
};

// PUT /api/akun/:id  { identifier, nama, email, no_hp, prodi, jenjang, angkatan }
const ubah = async (req, res) => {
  try {
    const id = idDariParam(req);
    if (!id) return sendError(res, 'Akun tidak ditemukan', 404);
    const hasil = await akunService.ubahDataMahasiswa({ id, data: req.body, aktor: aktorDari(req), ipAddress: req.ip });
    const pesan = hasil.berubah.length ? 'Data akun berhasil disimpan' : 'Tidak ada data yang berubah';
    return sendSuccess(res, pesan, hasil);
  } catch (error) {
    return tanganiGalat(res, error, 'Ubah Data Akun');
  }
};

// POST /api/akun  { identifier, nama, email, no_hp, jenjang }: kata sandi sementara hanya dikirim di respons ini.
const tambah = async (req, res) => {
  try {
    const hasil = await akunService.tambahMahasiswa({ data: req.body, aktor: aktorDari(req), ipAddress: req.ip });
    res.set('Cache-Control', 'no-store');
    return sendSuccess(res, 'Akun mahasiswa berhasil dibuat', hasil, 201);
  } catch (error) {
    return tanganiGalat(res, error, 'Tambah Akun Mahasiswa');
  }
};

// PATCH /api/akun/:id/aktifkan
const aktifkan = async (req, res) => {
  try {
    const id = idDariParam(req);
    if (!id) return sendError(res, 'Akun tidak ditemukan', 404);
    const akun = await akunService.aktifkanAkun({ id, aktor: aktorDari(req), ipAddress: req.ip });
    return sendSuccess(res, 'Akun berhasil diaktifkan', akun);
  } catch (error) {
    return tanganiGalat(res, error, 'Aktifkan Akun');
  }
};

// POST /api/akun/:id/reset-sandi: kata sandi sementara hanya dikirim di respons ini.
const resetSandi = async (req, res) => {
  try {
    const id = idDariParam(req);
    if (!id) return sendError(res, 'Akun tidak ditemukan', 404);
    const hasil = await akunService.resetKataSandi({ id, aktor: aktorDari(req), ipAddress: req.ip });
    res.set('Cache-Control', 'no-store');
    return sendSuccess(res, 'Kata sandi berhasil direset', hasil);
  } catch (error) {
    return tanganiGalat(res, error, 'Reset Kata Sandi');
  }
};

// GET /api/akun/template-impor
const unduhTemplate = async (req, res) => {
  try {
    const buffer = await akunService.buatTemplateAkunMahasiswa();
    res.set({
      'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'Content-Length': buffer.length,
      'Content-Disposition': 'attachment; filename="template_akun_mahasiswa.xlsx"',
      'Cache-Control': 'private, no-store',
      'X-Content-Type-Options': 'nosniff',
    });
    return res.send(buffer);
  } catch (error) {
    return tanganiGalat(res, error, 'Unduh Template Akun');
  }
};

// POST /api/akun/impor: kata sandi sementara hanya dikembalikan sekali di respons ini.
const impor = async (req, res) => {
  try {
    const hasil = await akunService.imporAkunMahasiswa({
      buffer: req.file.buffer,
      aktor: aktorDari(req),
      ipAddress: req.ip,
    });
    res.set('Cache-Control', 'private, no-store');
    res.set('Pragma', 'no-cache');
    return sendSuccess(res, 'Impor akun mahasiswa selesai', hasil);
  } catch (error) {
    return tanganiGalat(res, error, 'Impor Akun Mahasiswa');
  }
};

// POST /api/akun/impor/hasil: membuat Excel sementara tanpa menyimpan kredensial ke disk atau log.
const unduhHasilImpor = async (req, res) => {
  try {
    const buffer = await akunService.buatFileHasilImpor({
      rows: req.body.rows,
      aktor: aktorDari(req),
      ipAddress: req.ip,
    });
    res.set({
      'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'Content-Length': buffer.length,
      'Content-Disposition': 'attachment; filename="hasil_impor_akun_mahasiswa.xlsx"',
      'Cache-Control': 'private, no-store',
      Pragma: 'no-cache',
      'X-Content-Type-Options': 'nosniff',
    });
    return res.send(buffer);
  } catch (error) {
    return tanganiGalat(res, error, 'Unduh Hasil Impor Akun');
  }
};

module.exports = { daftar, tambah, ubah, aktifkan, resetSandi, unduhTemplate, impor, unduhHasilImpor };
