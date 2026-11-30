const pengaturanTteService = require('../services/pengaturanTteService');
const { sendSuccess } = require('../utils/responseHandler');
const { tanganiGalat } = require('../utils/galat');

const ambil = async (req, res) => {
  try {
    return sendSuccess(res, 'Pengaturan TTE berhasil dimuat', await pengaturanTteService.ambilPengaturan(req.user));
  } catch (error) {
    return tanganiGalat(res, error, 'Pengaturan TTE');
  }
};

const simpan = async (req, res) => {
  try {
    const data = await pengaturanTteService.simpanPengaturan({
      data: req.body,
      aktor: req.user,
      ipAddress: req.ip,
    });
    return sendSuccess(res, 'Pengaturan TTE berhasil disimpan', data);
  } catch (error) {
    return tanganiGalat(res, error, 'Simpan Pengaturan TTE');
  }
};

module.exports = { ambil, simpan };
