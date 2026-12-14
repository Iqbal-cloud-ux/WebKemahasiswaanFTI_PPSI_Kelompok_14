const bcrypt = require('bcryptjs');
const User = require('../models/userModel');
const { catatAktivitas } = require('../models/logModel');
const { catatLoginGagal, resetLoginGagal } = require('../middlewares/loginLimiter');
const { sendSuccess, sendError } = require('../utils/responseHandler');
const { statusStudi } = require('../utils/statusStudi');
const { buatToken } = require('../utils/token');
const { bolehKelolaAkunPejabat } = require('../config/aksesAkunPejabat');

const HASH_TIRUAN = bcrypt.hashSync('hash-tiruan-untuk-penyamaan-waktu', 10);

const createUserData = (user) => ({
  id: user.id,
  identifier: user.identifier,
  nama: user.nama,
  email: user.email,
  role: user.role,
  prodi: user.prodi,
  jenjang: user.jenjang ?? null,
  angkatan: user.angkatan ?? null,
  no_hp: user.no_hp,
  foto_profil: user.foto_profil ?? null,
  email_notifikasi: user.email_notifikasi ?? null,
  wajib_ganti_sandi: Number(user.wajib_ganti_sandi || 0) === 1,
  boleh_kelola_akun_pejabat: bolehKelolaAkunPejabat(user.role),
  token: buatToken(user)
});

const login = async (req, res) => {
  try {
    const identifier = typeof req.body.identifier === 'string' ? req.body.identifier.trim() : '';
    const password = typeof req.body.password === 'string' ? req.body.password : '';

    if (!identifier || !password) {
      return sendError(res, 'NIM/NIP/email dan kata sandi wajib diisi', 400);
    }

    const user = await User.findByIdentifierOrEmail(identifier);
    const isMatch = await bcrypt.compare(password, user ? user.password : HASH_TIRUAN) && Boolean(user);

    if (!isMatch) {
      catatLoginGagal(req);
      await catatAktivitas({
        userId: user ? user.id : null,
        action: 'login_gagal',
        description: user ? 'Login gagal: kata sandi salah' : 'Login gagal: akun tidak ditemukan',
        ipAddress: req.ip
      });
      return sendError(res, 'NIM/NIP/email atau kata sandi salah', 401);
    }

    resetLoginGagal(req);

    const status = statusStudi(user);
    if (!status.bolehLogin) {
      await catatAktivitas({ userId: user.id, action: 'login_ditolak', description: `Login ditolak: ${status.label.toLowerCase()}`, ipAddress: req.ip });
      return sendError(res, status.pesan, 403);
    }

    if (Number(user.wajib_ganti_sandi) === 1 && user.sandi_awal_kedaluwarsa && new Date(user.sandi_awal_kedaluwarsa) < new Date()) {
      await catatAktivitas({ userId: user.id, action: 'login_ditolak', description: 'Login ditolak: kata sandi awal kedaluwarsa', ipAddress: req.ip });
      return sendError(res, 'Kata sandi awal Anda sudah kedaluwarsa. Hubungi Staf Akademik untuk Reset Sandi.', 403);
    }

    await catatAktivitas({ userId: user.id, action: 'login', description: 'Login berhasil', ipAddress: req.ip });
    return sendSuccess(res, 'Login berhasil', createUserData(user));
  } catch (error) {
    console.error('Error Login:', error);
    return sendError(res, 'Terjadi kesalahan pada server. Coba lagi beberapa saat lagi', 500);
  }
};

const refresh = async (req, res) => {
  try {
    const user = await User.findById(req.user.id);
    if (!user) {
      return sendError(res, 'Akun tidak ditemukan. Silakan masuk kembali', 401);
    }
    const status = statusStudi(user);
    if (!status.bolehLogin) return sendError(res, status.pesan, 401);
    return sendSuccess(res, 'Sesi diperpanjang', { token: buatToken(user) });
  } catch (error) {
    console.error('Error Refresh Sesi:', error);
    return sendError(res, 'Terjadi kesalahan pada server. Coba lagi beberapa saat lagi', 500);
  }
};

const logout = async (req, res) => {
  try {
    await User.naikkanVersiToken(req.user.id);
  } catch (error) {
    console.error('Error Cabut Token Logout:', error.message);
  }
  await catatAktivitas({ userId: req.user.id, action: 'logout', description: 'Logout', ipAddress: req.ip });
  return sendSuccess(res, 'Logout berhasil');
};

module.exports = { login, refresh, logout };
