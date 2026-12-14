const express = require('express');
const router = express.Router();
const { daftar, detail, simpan, pratinjau, teruskan, mintaPerbaikan, pdf } = require('../controllers/drafController');
const { verifyToken, checkRole } = require('../middlewares/authMiddleware');

router.get('/', verifyToken, checkRole('staf'), daftar);
router.get('/:pengajuanId', verifyToken, checkRole('staf'), detail);
router.put('/:pengajuanId', verifyToken, checkRole('staf'), simpan);
router.post('/:pengajuanId/pratinjau', verifyToken, checkRole('staf'), pratinjau);
router.post('/:pengajuanId/teruskan', verifyToken, checkRole('staf'), teruskan);
router.post('/:pengajuanId/minta-perbaikan', verifyToken, checkRole('staf'), mintaPerbaikan);
router.get('/:pengajuanId/pdf', verifyToken, checkRole('staf', 'kasi', 'kakor', 'wadek1', 'wadek2', 'dekan'), pdf);

module.exports = router;
