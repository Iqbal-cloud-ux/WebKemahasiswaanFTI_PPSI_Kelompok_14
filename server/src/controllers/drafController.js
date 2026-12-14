const fs = require('fs');
const drafService = require('../services/drafService');
const { catatAktivitas } = require('../models/logModel');
const { sendSuccess, sendError } = require('../utils/responseHandler');
const { pastikanAksesPimpinan } = require('../services/aksesPimpinanService');
const { tanganiGalat } = require('../utils/galat');

const idDari = (req) => {
  const id = Number(req.params.pengajuanId);
  return Number.isInteger(id) && id > 0 ? id : null;
};
const aktorDari = (req) => ({ id: req.user.id, ip: req.ip });

const kirimPdf = (res, buffer, namaFile) => {
  res.set({
    'Content-Type': 'application/pdf',
    'Content-Length': buffer.length,
    'Content-Disposition': `inline; filename="${namaFile}"`,
    'Cache-Control': 'private, no-store',
    'X-Content-Type-Options': 'nosniff',
  });
  return res.end(buffer);
};

const daftar = async (req, res) => {
  try {
    return sendSuccess(res, 'Daftar draf surat', await drafService.daftarDraf());
  } catch (error) {
    return tanganiGalat(res, error, 'Daftar Draf');
  }
};

const detail = async (req, res) => {
  try {
    const id = idDari(req);
    if (!id) return sendError(res, 'Pengajuan tidak ditemukan', 404);
    return sendSuccess(res, 'Detail draf surat', await drafService.ambilDraf(id));
  } catch (error) {
    return tanganiGalat(res, error, 'Detail Draf');
  }
};

const simpan = async (req, res) => {
  try {
    const id = idDari(req);
    if (!id) return sendError(res, 'Pengajuan tidak ditemukan', 404);
    return sendSuccess(res, 'Draf surat berhasil disimpan', await drafService.simpanDraf(id, req.body.isi_draf, aktorDari(req)));
  } catch (error) {
    return tanganiGalat(res, error, 'Simpan Draf');
  }
};

const pratinjau = async (req, res) => {
  try {
    const id = idDari(req);
    if (!id) return sendError(res, 'Pengajuan tidak ditemukan', 404);
    return kirimPdf(res, await drafService.pratinjauDraf(id, req.body.isi_draf), 'pratinjau-draf.pdf');
  } catch (error) {
    return tanganiGalat(res, error, 'Pratinjau Draf');
  }
};

const teruskan = async (req, res) => {
  try {
    const id = idDari(req);
    if (!id) return sendError(res, 'Pengajuan tidak ditemukan', 404);
    return sendSuccess(res, 'Draf diteruskan ke Kepala Kantor', await drafService.teruskanDraf(id, aktorDari(req)));
  } catch (error) {
    return tanganiGalat(res, error, 'Teruskan Draf');
  }
};

const mintaPerbaikan = async (req, res) => {
  try {
    const id = idDari(req);
    if (!id) return sendError(res, 'Pengajuan tidak ditemukan', 404);
    const hasil = await drafService.mintaPerbaikan(id, { catatan: req.body.catatan, berkas: req.body.berkas }, aktorDari(req));
    return sendSuccess(res, 'Pengajuan dikembalikan ke mahasiswa untuk diperbaiki', hasil);
  } catch (error) {
    return tanganiGalat(res, error, 'Minta Perbaikan Draf');
  }
};

const pdf = async (req, res) => {
  try {
    const id = idDari(req);
    if (!id) return sendError(res, 'Pengajuan tidak ditemukan', 404);
    await pastikanAksesPimpinan(id, req.user);
    const { lokasi, namaFile } = await drafService.lokasiPdfDraf(id);
    await catatAktivitas({ userId: req.user.id, action: 'buka_draf', description: `Membuka PDF draf pengajuan #${id}`, ipAddress: req.ip });
    return kirimPdf(res, await fs.promises.readFile(lokasi), namaFile);
  } catch (error) {
    return tanganiGalat(res, error, 'PDF Draf');
  }
};

module.exports = { daftar, detail, simpan, pratinjau, teruskan, mintaPerbaikan, pdf };
