// Cek kesehatan server untuk pemantau uptime (KNF-02.b, keputusan pengguna 9 Desember 2026), misalnya UptimeRobot.
// Publik tanpa login, jadi jawabannya sengaja minimal: tidak memuat data pengguna, versi, konfigurasi, atau pesan
// galat database. 200 = server dan database sehat; 503 = database tidak menjawab.
const db = require('../config/db');

const BATAS_WAKTU_MS = 3000;

const cekDatabase = () => Promise.race([
  db.query('SELECT 1'),
  new Promise((_, gagal) => setTimeout(() => gagal(new Error('Database tidak menjawab tepat waktu')), BATAS_WAKTU_MS).unref()),
]);

const periksaKesehatan = async (req, res) => {
  res.set({ 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' });
  const waktu = new Date().toISOString();
  try {
    await cekDatabase();
    return res.status(200).json({ status: 'sehat', database: 'tersambung', waktu });
  } catch (error) {
    console.error(`Cek kesehatan: database bermasalah (${error.code || error.message}).`);
    return res.status(503).json({ status: 'bermasalah', database: 'tidak tersambung', waktu });
  }
};

module.exports = { periksaKesehatan };
