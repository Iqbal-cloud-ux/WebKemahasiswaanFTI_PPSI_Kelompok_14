const express = require('express');
const router = express.Router();
const { antrean, riwayat, detail, setujui, pratinjauQr, kembalikan, tolak } = require('../controllers/parafController');
const pengaturanTte = require('../controllers/pengaturanTteController');
const { verifyToken, checkRole } = require('../middlewares/authMiddleware');

const pimpinan = [verifyToken, checkRole('kasi', 'kakor', 'wadek1', 'wadek2')];
const pemroses = [verifyToken, checkRole('staf', 'kasi', 'kakor', 'wadek1', 'wadek2')];

router.get('/pengaturan-tte', ...pimpinan, pengaturanTte.ambil);
router.put('/pengaturan-tte', ...pimpinan, pengaturanTte.simpan);
router.get('/antrean', ...pemroses, antrean);
router.get('/riwayat', ...pemroses, riwayat);
router.get('/:pengajuanId', ...pemroses, detail);
router.post('/:pengajuanId/pratinjau-qr', ...pemroses, pratinjauQr);
router.post('/:pengajuanId/setujui', ...pemroses, setujui);
router.post('/:pengajuanId/kembalikan', ...pemroses, kembalikan);
router.post('/:pengajuanId/tolak', ...pemroses, tolak);

module.exports = router;
