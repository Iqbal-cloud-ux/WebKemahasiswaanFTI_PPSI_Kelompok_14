const { daftarLog } = require('../services/logService');
const { sendSuccess } = require('../utils/responseHandler');
const { tanganiGalat } = require('../utils/galat');

const daftar = async (req, res) => {
  try {
    return sendSuccess(res, 'Log aktivitas', await daftarLog(req.query, { id: req.user.id, role: req.user.role }));
  } catch (error) {
    return tanganiGalat(res, error, 'Log Aktivitas');
  }
};

module.exports = { daftar };
