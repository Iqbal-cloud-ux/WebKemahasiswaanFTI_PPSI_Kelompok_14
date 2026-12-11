const express = require('express');
const router = express.Router();
const { antrean, riwayat, detail, setujui, pratinjauQr, kembalikan, tolak } = require('../controllers/dekanController');
const pengaturanTte = require('../controllers/pengaturanTteController');
const { verifyToken, checkRole } = require('../middlewares/authMiddleware');

const dekan = [verifyToken, checkRole('dekan')];

router.get('/pengaturan-tte', ...dekan, pengaturanTte.ambil);
router.put('/pengaturan-tte', ...dekan, pengaturanTte.simpan);
// Manajemen akun pejabat dan staf pindah ke /api/akun-pejabat (routes/akunPejabatRoutes.js, UAT 11 Desember 2026).
router.get('/antrean', ...dekan, antrean);
router.get('/riwayat', ...dekan, riwayat);
router.get('/:pengajuanId', ...dekan, detail);
router.post('/:pengajuanId/pratinjau-qr', ...dekan, pratinjauQr);
router.post('/:pengajuanId/setujui', ...dekan, setujui);
router.post('/:pengajuanId/kembalikan', ...dekan, kembalikan);
router.post('/:pengajuanId/tolak', ...dekan, tolak);

module.exports = router;
