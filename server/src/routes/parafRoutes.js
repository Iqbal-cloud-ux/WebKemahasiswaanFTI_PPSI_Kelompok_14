const express = require('express');
const router = express.Router();
const { antrean, riwayat, detail, setujui, pratinjauQr, kembalikan, tolak } = require('../controllers/parafController');
const pengaturanTte = require('../controllers/pengaturanTteController');
const { verifyToken, checkRole } = require('../middlewares/authMiddleware');

// Portal pimpinan (#88): Kepala Seksi Umum & Akademik, Kepala Kantor, dan Wakil Dekan I.
// Tahap yang boleh diproses tiap peran mengikuti rantai persetujuan surat (statusService dan penerbitanService):
// pemaraf hanya meneruskan atau mengembalikan; penandatangan menyetujui, mengembalikan, atau menolak.
const pimpinan = [verifyToken, checkRole('kasi', 'kakor', 'wadek1', 'wadek2')];
// Antrean dan keputusan juga untuk Staf Akademik yang menerima delegasi wewenang (migrasi 016). Tanpa delegasi,
// antreannya kosong dan setiap tindakan ditolak 403 oleh parafService/penerbitanService.
const pemroses = [verifyToken, checkRole('staf', 'kasi', 'kakor', 'wadek1', 'wadek2')];

// Pengaturan TTE milik akun sendiri (migrasi 010). Didaftarkan sebelum '/:pengajuanId'.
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
