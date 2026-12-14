const express = require('express');
const router = express.Router();
const { bukaBerkas } = require('../controllers/berkasController');
const { verifyToken } = require('../middlewares/authMiddleware');

router.get('/:id', verifyToken, bukaBerkas);

module.exports = router;
