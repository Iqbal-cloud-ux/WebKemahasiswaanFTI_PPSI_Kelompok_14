// Manajemen akun Staf Akademik dan pejabat (masukan UAT 11 Desember 2026). Dekan dan peran admin di
// config/aksesAkunPejabat.js boleh masuk; peran lain ditolak 403 di sini. Pembatasan per tindakan (Ubah dan
// Hapus khusus Dekan, akun Dekan dan akun sendiri tidak bisa dikelola) diperiksa di services/akunPejabatService.js.
const express = require('express');
const router = express.Router();
const akunPejabat = require('../controllers/akunPejabatController');
const { verifyToken, checkRole } = require('../middlewares/authMiddleware');
const { PERAN_PENGELOLA_AKUN_PEJABAT } = require('../config/aksesAkunPejabat');

const pengelola = [verifyToken, checkRole(...PERAN_PENGELOLA_AKUN_PEJABAT)];

router.get('/', ...pengelola, akunPejabat.daftar);
router.post('/', ...pengelola, akunPejabat.tambah);
router.put('/:id', ...pengelola, akunPejabat.ubah);
router.patch('/:id/status', ...pengelola, akunPejabat.status);
router.post('/:id/reset-sandi', ...pengelola, akunPejabat.resetSandi);
router.delete('/:id', ...pengelola, akunPejabat.hapus);

module.exports = router;
module.exports.pengelola = pengelola;
