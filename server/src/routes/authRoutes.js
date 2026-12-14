const express = require('express');
const router = express.Router();
const { login, refresh, logout } = require('../controllers/authController');
const { verifyToken, checkRole } = require('../middlewares/authMiddleware');
const { batasiLogin } = require('../middlewares/loginLimiter');

router.post('/login', batasiLogin, login);

router.post('/refresh', verifyToken, refresh);
router.post('/logout', verifyToken, logout);

router.get('/me', verifyToken, (req, res) => {
  res.json({
    success: true,
    message: 'Akses diterima! Kamu terautentikasi.',
    user: req.user
  });
});

router.get('/khusus-staf', verifyToken, checkRole('staf'), (req, res) => {
  res.json({
    success: true,
    message: 'Selamat datang Staf Akademik FTI! Kamu memiliki akses penuh di route ini.'
  });
});

module.exports = router;
