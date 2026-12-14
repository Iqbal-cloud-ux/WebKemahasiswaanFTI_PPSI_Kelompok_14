const express = require('express');
const router = express.Router();
const {
  unduhFormulir, daftarLayanan, daftarKelola, tambahLayanan, ubahLayanan, ubahStatusLayanan, hapusLayanan, simpanTemplate, aturNomorUrut, pratinjauTemplate,
} = require('../controllers/layananController');
const penandaTangan = require('../controllers/penandaTanganController');
const { verifyToken, checkRole } = require('../middlewares/authMiddleware');

router.get('/', verifyToken, daftarLayanan);
router.post('/:id/formulir', verifyToken, checkRole('mahasiswa'), unduhFormulir);

router.get('/kelola', verifyToken, checkRole('staf'), daftarKelola);
router.post('/', verifyToken, checkRole('staf'), tambahLayanan);
router.get('/penanda-tangan', verifyToken, checkRole('staf'), penandaTangan.daftar);
router.post('/penanda-tangan', verifyToken, checkRole('staf'), penandaTangan.tambah);
router.put('/penanda-tangan/:pejabatId', verifyToken, checkRole('staf'), penandaTangan.ubah);
router.patch('/penanda-tangan/:pejabatId/status', verifyToken, checkRole('staf'), penandaTangan.ubahStatus);
router.put('/:id', verifyToken, checkRole('staf'), ubahLayanan);
router.patch('/:id/status', verifyToken, checkRole('staf'), ubahStatusLayanan);
router.delete('/:id', verifyToken, checkRole('staf'), hapusLayanan);
router.put('/:id/template', verifyToken, checkRole('staf'), simpanTemplate);
router.post('/:id/pratinjau-template', verifyToken, checkRole('staf'), pratinjauTemplate);
router.put('/:id/nomor-surat', verifyToken, checkRole('staf'), aturNomorUrut);

module.exports = router;
