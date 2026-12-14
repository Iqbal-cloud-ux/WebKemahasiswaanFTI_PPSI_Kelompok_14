const express = require('express');
const router = express.Router();
const { periksaKeaslian } = require('../controllers/verifikasiController');
const { buatPembatasLaju } = require('../middlewares/pembatasLaju');

const batasiVerifikasi = buatPembatasLaju({
  batas: 30,
  jendelaMs: 10 * 60 * 1000,
  pesan: 'Terlalu banyak pemeriksaan keaslian surat dari perangkat ini.',
});

router.post('/', batasiVerifikasi, periksaKeaslian);

module.exports = router;
