const express = require('express');
const router = express.Router();
const { daftar, tambah, ubah, aktifkan, resetSandi, unduhTemplate, impor, unduhHasilImpor } = require('../controllers/akunController');
const { verifyToken, checkRole } = require('../middlewares/authMiddleware');
const { terimaTemplateAkun } = require('../middlewares/unggahTemplateAkun');

// Manajemen Data dan Akun (#131): khusus Staf Akademik.
const staf = [verifyToken, checkRole('staf')];

router.get('/template-impor', ...staf, unduhTemplate);
router.post('/impor', ...staf, terimaTemplateAkun, impor);
router.post('/impor/hasil', ...staf, unduhHasilImpor);
router.get('/', ...staf, daftar);
router.post('/', ...staf, tambah);
router.put('/:id', ...staf, ubah);
router.patch('/:id/aktifkan', ...staf, aktifkan);
router.post('/:id/reset-sandi', ...staf, resetSandi);

module.exports = router;
