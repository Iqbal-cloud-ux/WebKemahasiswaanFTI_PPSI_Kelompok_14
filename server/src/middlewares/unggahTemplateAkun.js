const multer = require('multer');
const { sendError } = require('../utils/responseHandler');

const MAKS_UKURAN = 2 * 1024 * 1024;
const MIME_XLSX = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAKS_UKURAN, files: 1, fields: 0, parts: 1 },
  fileFilter: (req, file, cb) => {
    if (!file.originalname.toLowerCase().endsWith('.xlsx') || file.mimetype !== MIME_XLSX) {
      const error = new Error('Gunakan template Excel .xlsx yang diunduh dari halaman ini.');
      error.code = 'FORMAT_TEMPLATE_TIDAK_DIDUKUNG';
      return cb(error);
    }
    return cb(null, true);
  },
});

const terimaTemplateAkun = (req, res, next) => {
  upload.single('file')(req, res, (error) => {
    if (error) {
      if (error.code === 'LIMIT_FILE_SIZE') {
        return sendError(res, 'Ukuran file template maksimal 2 MB.', 400);
      }
      if (error.code === 'LIMIT_FILE_COUNT' || error.code === 'LIMIT_UNEXPECTED_FILE') {
        return sendError(res, 'Unggah satu file template .xlsx saja.', 400);
      }
      if (error.code === 'FORMAT_TEMPLATE_TIDAK_DIDUKUNG') {
        return sendError(res, error.message, 400);
      }
      if (error instanceof multer.MulterError) {
        return sendError(res, 'File template tidak dapat diunggah. Periksa file lalu coba lagi.', 400);
      }
      console.error('Error Unggah Template Akun:', error);
      return sendError(res, 'File template gagal diunggah. Coba lagi beberapa saat lagi.', 500);
    }

    if (!req.file) return sendError(res, 'Pilih file template Excel .xlsx terlebih dahulu.', 400);
    if (!req.file.buffer.subarray(0, 4).equals(Buffer.from([0x50, 0x4b, 0x03, 0x04]))) {
      return sendError(res, 'Isi file bukan workbook Excel .xlsx yang valid.', 400);
    }
    return next();
  });
};

module.exports = { terimaTemplateAkun, MAKS_UKURAN };
