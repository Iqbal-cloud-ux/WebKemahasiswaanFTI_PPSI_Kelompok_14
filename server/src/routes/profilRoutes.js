const express = require('express');
const router = express.Router();
const { lihatProfil, ubahKontak, ubahIdentitas, ubahKataSandi, ubahFotoProfil, hapusFotoProfil } = require('../controllers/profilController');
const { verifyToken, checkRole } = require('../middlewares/authMiddleware');

// Setiap peran hanya bisa melihat dan mengubah profilnya sendiri (id diambil dari token).
router.get('/', verifyToken, lihatProfil);
router.patch('/', verifyToken, ubahKontak);
router.patch('/identitas', verifyToken, checkRole('dekan'), ubahIdentitas);
router.put('/kata-sandi', verifyToken, ubahKataSandi);
router.put('/foto', verifyToken, ubahFotoProfil);
router.delete('/foto', verifyToken, hapusFotoProfil);

module.exports = router;
