const express = require('express');
const router = express.Router();
const { periksaKesehatan } = require('../controllers/kesehatanController');
const { buatPembatasLaju } = require('../middlewares/pembatasLaju');

const batasiKesehatan = buatPembatasLaju({
  batas: 60,
  jendelaMs: 60 * 1000,
  pesan: 'Terlalu banyak permintaan cek kesehatan dari perangkat ini.',
});

router.get('/', batasiKesehatan, periksaKesehatan);

module.exports = router;
