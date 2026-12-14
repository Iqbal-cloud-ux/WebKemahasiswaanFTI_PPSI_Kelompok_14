const Layanan = require('../models/layananModel');
const User = require('../models/userModel');
const { periksaKelayakan } = require('../services/kelayakanService');
const layananService = require('../services/layananService');
const {
  VARIABEL, ISIAN_LAYANAN, KEPERLUAN_TETAP, FORMULIR_MAHASISWA, LAYANAN_TANPA_NOMOR, GRUP_VARIABEL, variabelIsianLayanan,
} = require('../utils/templateSurat');
const { buatFormulirMahasiswa } = require('../services/drafService');
const { FORMULIR_LAMPIRAN, PETUNJUK_FORMULIR } = require('../utils/formulirLampiran');
const { PENANDA_NOMOR } = require('../utils/nomorSurat');
const db = require('../config/db');
const { sendSuccess, sendError } = require('../utils/responseHandler');
const { tanganiGalat } = require('../utils/galat');

const daftarLayanan = async (req, res) => {
  try {
    const layanan = (await Layanan.daftarAktif()).map((item) => ({
      ...item,
      isian: ISIAN_LAYANAN[item.kode_layanan] || [],
      keperluan_tetap: KEPERLUAN_TETAP[item.kode_layanan] || null,
      formulir_syarat: FORMULIR_MAHASISWA[item.kode_layanan] || FORMULIR_LAMPIRAN[item.kode_layanan] || null,
      formulir_petunjuk: PETUNJUK_FORMULIR[item.kode_layanan] || null,
    }));
    if (req.user.role !== 'mahasiswa') {
      return sendSuccess(res, 'Daftar layanan', layanan);
    }
    const mahasiswa = await User.findById(req.user.id);
    const hasil = await Promise.all(layanan.map(async (item) => ({
      ...item,
      kelayakan: await periksaKelayakan({ layanan: item, mahasiswa }),
    })));
    return sendSuccess(res, 'Daftar layanan', hasil);
  } catch (error) {
    return tanganiGalat(res, error, 'Daftar Layanan');
  }
};

const daftarKelola = async (req, res) => {
  try {
    const nomorUrut = await layananService.ambilNomorUrut(db);
    return sendSuccess(res, 'Daftar layanan untuk dikelola', {
      layanan: (await Layanan.daftarKelola()).map((item) => ({
        ...item,
        tanpa_nomor: LAYANAN_TANPA_NOMOR.includes(item.kode_layanan),
        nomor_terakhir: nomorUrut.per_layanan.get(item.id) || 0,
        isian_variabel: variabelIsianLayanan(item.kode_layanan),
      })),
      variabel: VARIABEL,
      grup_variabel: GRUP_VARIABEL,
      penanda_nomor: PENANDA_NOMOR,
      nomor_urut: { tahun: nomorUrut.tahun },
      penanda_tangan: await Layanan.daftarPenandaTangan(),
    });
  } catch (error) {
    return tanganiGalat(res, error, 'Daftar Kelola Layanan');
  }
};

const idDariParam = (req) => {
  const id = Number(req.params.id);
  return Number.isInteger(id) && id > 0 ? id : null;
};
const aktorDari = (req) => ({ id: req.user.id, ip: req.ip });

const aksi = (konteks, pesan, jalankan, status = 200) => async (req, res) => {
  try {
    const id = idDariParam(req);
    if (req.params.id !== undefined && !id) return sendError(res, 'Layanan tidak ditemukan', 404);
    return sendSuccess(res, pesan, await jalankan(id, req), status);
  } catch (error) {
    return tanganiGalat(res, error, konteks);
  }
};

const tambahLayanan = aksi('Tambah Layanan', 'Layanan berhasil ditambahkan', (id, req) => layananService.buatLayanan(req.body, aktorDari(req)), 201);
const ubahLayanan = aksi('Ubah Layanan', 'Layanan berhasil disimpan', (id, req) => layananService.ubahLayanan(id, req.body, aktorDari(req)));
const ubahStatusLayanan = aksi('Ubah Status Layanan', 'Status layanan berhasil diubah', (id, req) => layananService.ubahStatusLayanan(id, Boolean(req.body.is_active), aktorDari(req)));
const hapusLayanan = aksi('Hapus Layanan', 'Layanan berhasil dihapus', (id, req) => layananService.hapusLayanan(id, aktorDari(req)));
const simpanTemplate = aksi('Simpan Template', 'Template surat berhasil disimpan', (id, req) => layananService.simpanTemplate(id, req.body, aktorDari(req)));
const aturNomorUrut = aksi('Atur Nomor Urut Surat', 'Nomor urut surat berhasil disimpan', (id, req) => layananService.aturNomorUrut(id, req.body, aktorDari(req)));

const pratinjauTemplate = async (req, res) => {
  try {
    const id = idDariParam(req);
    if (!id) return sendError(res, 'Layanan tidak ditemukan', 404);
    const pdf = await layananService.pratinjauTemplate(id, req.body || {});
    res.set({
      'Content-Type': 'application/pdf',
      'Content-Length': pdf.length,
      'Content-Disposition': 'inline; filename="pratinjau-template.pdf"',
      'Cache-Control': 'private, no-store',
      'X-Content-Type-Options': 'nosniff',
    });
    return res.end(pdf);
  } catch (error) {
    return tanganiGalat(res, error, 'Pratinjau Template');
  }
};

const unduhFormulir = async (req, res) => {
  try {
    const id = idDariParam(req);
    if (!id) return sendError(res, 'Layanan tidak ditemukan', 404);
    const pdf = await buatFormulirMahasiswa(id, req.user.id, req.body.data_isian, req.body.no_hp);
    res.set({
      'Content-Type': 'application/pdf',
      'Content-Length': pdf.length,
      'Content-Disposition': 'attachment; filename="formulir.pdf"',
      'Cache-Control': 'private, no-store',
      'X-Content-Type-Options': 'nosniff',
    });
    return res.end(pdf);
  } catch (error) {
    return tanganiGalat(res, error, 'Unduh Formulir');
  }
};

module.exports = {
  unduhFormulir, pratinjauTemplate,
  daftarLayanan, daftarKelola, tambahLayanan, ubahLayanan, ubahStatusLayanan, hapusLayanan, simpanTemplate, aturNomorUrut,
};
