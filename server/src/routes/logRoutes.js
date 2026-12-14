const express = require('express');
const router = express.Router();
const { daftar } = require('../controllers/logController');
const { verifyToken, checkRole } = require('../middlewares/authMiddleware');

router.get('/', verifyToken, checkRole('dekan'), daftar);

module.exports = router;
