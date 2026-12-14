const { sendError } = require('../utils/responseHandler');

const BATAS_GAGAL = 5;
const BATAS_GAGAL_PER_IP = 30;
const JENDELA_MS = 15 * 60 * 1000;

const gagalPerAkun = new Map();
const gagalPerIp = new Map();

const kunciAkun = (req) => `${String(req.body?.identifier || '').trim().toLowerCase()}|${req.ip}`;

const ambilCatatan = (peta, kunci) => {
  const catatan = peta.get(kunci);
  if (catatan && Date.now() - catatan.mulai > JENDELA_MS) {
    peta.delete(kunci);
    return null;
  }
  return catatan;
};

const tambahGagal = (peta, kunci) => {
  const catatan = ambilCatatan(peta, kunci);
  if (catatan) {
    catatan.jumlah += 1;
  } else {
    peta.set(kunci, { jumlah: 1, mulai: Date.now() });
  }
};

const sisaMenit = (catatan) => Math.ceil((JENDELA_MS - (Date.now() - catatan.mulai)) / 60000);

const batasiLogin = (req, res, next) => {
  const perIp = ambilCatatan(gagalPerIp, req.ip);
  if (perIp && perIp.jumlah >= BATAS_GAGAL_PER_IP) {
    return sendError(res, `Terlalu banyak percobaan login yang gagal dari perangkat ini. Coba lagi dalam ${sisaMenit(perIp)} menit.`, 429);
  }
  const perAkun = ambilCatatan(gagalPerAkun, kunciAkun(req));
  if (perAkun && perAkun.jumlah >= BATAS_GAGAL) {
    return sendError(res, `Terlalu banyak percobaan login yang gagal. Coba lagi dalam ${sisaMenit(perAkun)} menit.`, 429);
  }
  return next();
};

const catatLoginGagal = (req) => {
  tambahGagal(gagalPerAkun, kunciAkun(req));
  tambahGagal(gagalPerIp, req.ip);
};

const resetLoginGagal = (req) => {
  gagalPerAkun.delete(kunciAkun(req));
};

setInterval(() => {
  for (const kunci of gagalPerAkun.keys()) ambilCatatan(gagalPerAkun, kunci);
  for (const kunci of gagalPerIp.keys()) ambilCatatan(gagalPerIp, kunci);
}, JENDELA_MS).unref();

module.exports = { batasiLogin, catatLoginGagal, resetLoginGagal };
