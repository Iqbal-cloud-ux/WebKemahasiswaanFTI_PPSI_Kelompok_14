const express = require('express');
const router = express.Router();
const { antrean, riwayat, detail, setujui, pratinjauQr, kembalikan, tolak } = require('../controllers/parafController');
const { verifyToken, checkRole } = require('../middlewares/authMiddleware');

// Portal pimpinan (#88): Kepala Seksi Umum & Akademik, Kepala Kantor, dan Wakil Dekan I.
// Tahap yang boleh diproses tiap peran mengikuti rantai persetujuan surat (statusService dan penerbitanService):
// pemaraf hanya meneruskan atau mengembalikan; penandatangan menyetujui, mengembalikan, atau menolak.
const pimpinan = [verifyToken, checkRole('kasi', 'kakor', 'wadek1')];

router.get('/antrean', ...pimpinan, antrean);
router.get('/riwayat', ...pimpinan, riwayat);
router.get('/:pengajuanId', ...pimpinan, detail);
router.post('/:pengajuanId/pratinjau-qr', ...pimpinan, pratinjauQr);
router.post('/:pengajuanId/setujui', ...pimpinan, setujui);
router.post('/:pengajuanId/kembalikan', ...pimpinan, kembalikan);
router.post('/:pengajuanId/tolak', ...pimpinan, tolak);

module.exports = router;
