const jwt = require('jsonwebtoken');
const User = require('../models/userModel');
const { sendError } = require('../utils/responseHandler');
const { statusStudi } = require('../utils/statusStudi');

const BOLEH_SAAT_WAJIB_GANTI_SANDI = new Set([
  'GET /api/auth/me',
  'POST /api/auth/refresh',
  'POST /api/auth/logout',
  'GET /api/profil',
  'PUT /api/profil/kata-sandi',
]);

const verifyToken = async (req, res, next) => {
  const authHeader = req.headers['authorization'];
  const token = authHeader && authHeader.split(' ')[1];

  if (!token) {
    return sendError(res, 'Akses ditolak. Token tidak ditemukan', 401);
  }

  let decoded;
  try {
    decoded = jwt.verify(token, process.env.JWT_SECRET);
  } catch {
    return sendError(res, 'Sesi tidak valid atau sudah berakhir. Silakan masuk kembali', 401);
  }

  try {
    const akun = await User.statusAkses(decoded.id);
    if (!akun) return sendError(res, 'Akun tidak ditemukan. Silakan masuk kembali', 401);
    const status = statusStudi(akun);
    if (!status.bolehLogin) return sendError(res, status.pesan, 401);
    if (akun.role !== decoded.role) {
      return sendError(res, 'Peran akun Anda telah berubah. Silakan masuk kembali', 401);
    }
    if (Number(akun.versi_token || 0) !== Number(decoded.v || 0)) {
      return sendError(res, 'Sesi ini sudah tidak berlaku karena Anda keluar atau kata sandi diganti. Silakan masuk kembali', 401);
    }
    const permintaan = `${req.method} ${`${req.baseUrl}${req.path}`.replace(/\/+$/, '')}`;
    if (Number(akun.wajib_ganti_sandi || 0) === 1 && !BOLEH_SAAT_WAJIB_GANTI_SANDI.has(permintaan)) {
      return sendError(res, 'Ganti kata sandi sementara Anda terlebih dahulu', 403);
    }
  } catch (error) {
    console.error('Error Periksa Akun:', error);
    return sendError(res, 'Terjadi kesalahan pada server. Coba lagi beberapa saat lagi', 500);
  }

  req.user = decoded;
  return next();
};

const checkRole = (...allowedRoles) => {
  return (req, res, next) => {
    if (!req.user || !allowedRoles.includes(req.user.role)) {
      return sendError(
        res, 
        `Akses ditolak. Role '${req.user?.role || 'Guest'}' tidak memiliki izin mengakses fitur ini`, 
        403
      );
    }
    next();
  };
};

module.exports = { verifyToken, checkRole };