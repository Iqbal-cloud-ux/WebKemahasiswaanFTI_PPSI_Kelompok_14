const express = require('express');
const cors = require('cors');
const { sendError } = require('./utils/responseHandler');
require('dotenv').config();

if (!process.env.JWT_SECRET) {
  throw new Error('JWT_SECRET belum diisi di server/.env. Server tidak dijalankan.');
}
if (process.env.JWT_SECRET.length < 32) {
  throw new Error('JWT_SECRET di server/.env terlalu pendek (minimal 32 karakter acak). Server tidak dijalankan.');
}

if (process.env.NODE_ENV === 'production' && !process.env.ALAMAT_VERIFIKASI?.trim()) {
  throw new Error('ALAMAT_VERIFIKASI belum diisi di server/.env. Server tidak dijalankan.');
}
require('./services/pengesahanPdfService').alamatVerifikasi();

require('./config/db');

const app = express();

app.disable('x-powered-by');

const trustProxy = (process.env.TRUST_PROXY || '').trim();
if (trustProxy) app.set('trust proxy', /^\d+$/.test(trustProxy) ? Number(trustProxy) : trustProxy);

app.use((req, res, next) => {
  res.set({
    'X-Content-Type-Options': 'nosniff',
    'X-Frame-Options': 'DENY',
    'Content-Security-Policy': "frame-ancestors 'none'",
    'Referrer-Policy': 'no-referrer',
    'Cross-Origin-Resource-Policy': 'same-origin',
  });
  next();
});

const asalDiizinkan = (process.env.CORS_ORIGIN || '').split(',').map((asal) => asal.trim()).filter(Boolean);
if (asalDiizinkan.length > 0) app.use(cors({ origin: asalDiizinkan }));
app.use(express.json({ limit: '4mb' }));
app.use(express.urlencoded({ extended: true, limit: '4mb' }));
app.use((req, res, next) => {
  if (req.body === undefined) req.body = {};
  next();
});

const authRoutes = require('./routes/authRoutes');
const layananRoutes = require('./routes/layananRoutes');
const pengajuanRoutes = require('./routes/pengajuanRoutes');
const profilRoutes = require('./routes/profilRoutes');
const berkasRoutes = require('./routes/berkasRoutes');
const notifikasiRoutes = require('./routes/notifikasiRoutes');
const drafRoutes = require('./routes/drafRoutes');
const parafRoutes = require('./routes/parafRoutes');
const dekanRoutes = require('./routes/dekanRoutes');
const suratRoutes = require('./routes/suratRoutes');
const verifikasiRoutes = require('./routes/verifikasiRoutes');
const rekapRoutes = require('./routes/rekapRoutes');
const akunRoutes = require('./routes/akunRoutes');
const akunPejabatRoutes = require('./routes/akunPejabatRoutes');
const delegasiRoutes = require('./routes/delegasiRoutes');
const logRoutes = require('./routes/logRoutes');
const kesehatanRoutes = require('./routes/kesehatanRoutes');

app.use('/api/auth', authRoutes);
app.use('/api/layanan', layananRoutes);
app.use('/api/pengajuan', pengajuanRoutes);
app.use('/api/profil', profilRoutes);
app.use('/api/berkas', berkasRoutes);
app.use('/api/notifikasi', notifikasiRoutes);
app.use('/api/draf', drafRoutes);
app.use('/api/paraf', parafRoutes);
app.use('/api/dekan', dekanRoutes);
app.use('/api/surat', suratRoutes);
app.use('/api/verifikasi', verifikasiRoutes);
app.use('/api/rekap', rekapRoutes);
app.use('/api/akun', akunRoutes);
app.use('/api/akun-pejabat', akunPejabatRoutes);
app.use('/api/delegasi', delegasiRoutes);
app.use('/api/log', logRoutes);
app.use('/api/kesehatan', kesehatanRoutes);

app.get('/', (req, res) => {
  res.json({ message: 'API Layanan Kemahasiswaan FTI UNAND Berhasil Berjalan!' });
});

app.use('/api', (req, res) => sendError(res, 'Alamat API tidak ditemukan', 404));

app.use((error, req, res, next) => {
  if (error?.type === 'entity.too.large') {
    return sendError(res, 'Data yang dikirim terlalu besar. Bila mengganti foto profil, pilih foto JPG atau PNG yang lebih kecil.', 413);
  }
  if (error?.type === 'entity.parse.failed') {
    return sendError(res, 'Format data yang dikirim tidak valid', 400);
  }
  console.error('Error Tidak Tertangani:', error);
  return sendError(res, 'Terjadi kesalahan pada server. Coba lagi beberapa saat lagi', 500);
});

module.exports = app;
