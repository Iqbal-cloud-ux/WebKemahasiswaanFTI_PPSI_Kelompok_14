const express = require('express');
const router = express.Router();
const { antrean, riwayat, detail, setujui, pratinjauQr, kembalikan, tolak } = require('../controllers/dekanController');
const pengaturanTte = require('../controllers/pengaturanTteController');
const akunPejabat = require('../controllers/akunPejabatController');
const { verifyToken, checkRole } = require('../middlewares/authMiddleware');

const dekan = [verifyToken, checkRole('dekan')];

router.get('/pengaturan-tte', ...dekan, pengaturanTte.ambil);
router.put('/pengaturan-tte', ...dekan, pengaturanTte.simpan);
// Manajemen akun pejabat dan staf: didaftarkan sebelum '/:pengajuanId' agar 'akun' tidak dibaca sebagai id.
router.get('/akun', ...dekan, akunPejabat.daftar);
router.post('/akun', ...dekan, akunPejabat.tambah);
router.put('/akun/:id', ...dekan, akunPejabat.ubah);
router.patch('/akun/:id/status', ...dekan, akunPejabat.status);
router.post('/akun/:id/reset-sandi', ...dekan, akunPejabat.resetSandi);
router.delete('/akun/:id', ...dekan, akunPejabat.hapus);
router.get('/antrean', ...dekan, antrean);
router.get('/riwayat', ...dekan, riwayat);
router.get('/:pengajuanId', ...dekan, detail);
router.post('/:pengajuanId/pratinjau-qr', ...dekan, pratinjauQr);
router.post('/:pengajuanId/setujui', ...dekan, setujui);
router.post('/:pengajuanId/kembalikan', ...dekan, kembalikan);
router.post('/:pengajuanId/tolak', ...dekan, tolak);

module.exports = router;
