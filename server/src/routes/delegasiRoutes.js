// Delegasi wewenang sementara (migrasi 016). Semua pejabat dan Staf Akademik (yang bisa menjadi pengganti) boleh
// membuka daftar; siapa boleh membuat atau mencabut diperiksa di services/delegasiService.js.
const express = require('express');
const router = express.Router();
const delegasi = require('../controllers/delegasiController');
const { verifyToken, checkRole } = require('../middlewares/authMiddleware');

const pengguna = [verifyToken, checkRole('staf', 'kasi', 'kakor', 'wadek1', 'wadek2', 'dekan')];

router.get('/', ...pengguna, delegasi.daftar);
router.get('/pengguna', ...pengguna, delegasi.pengguna);
router.post('/', ...pengguna, delegasi.buat);
router.post('/:id/cabut', ...pengguna, delegasi.cabut);

module.exports = router;
