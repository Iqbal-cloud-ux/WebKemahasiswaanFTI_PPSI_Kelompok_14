const crypto = require('crypto');
const { GalatAplikasi } = require('./galat');

const ambilKunci = () => {
  const nilai = process.env.TTE_SECRET_ENCRYPTION_KEY || '';
  if (!/^[\da-f]{64}$/i.test(nilai)) {
    throw new GalatAplikasi('TTE_SECRET_ENCRYPTION_KEY harus diisi dengan 64 karakter heksadesimal di server/.env sebelum menyimpan kunci rahasia', 503);
  }
  return Buffer.from(nilai, 'hex');
};

const enkripsiRahasia = (nilai) => {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', ambilKunci(), iv);
  const ciphertext = Buffer.concat([cipher.update(nilai, 'utf8'), cipher.final()]);
  return `v1:${iv.toString('base64')}:${cipher.getAuthTag().toString('base64')}:${ciphertext.toString('base64')}`;
};

const dekripsiRahasia = (nilaiTerenkripsi) => {
  const [versi, ivTeks, tagTeks, dataTeks, ...sisa] = String(nilaiTerenkripsi || '').split(':');
  if (versi !== 'v1' || !ivTeks || !tagTeks || dataTeks === undefined || sisa.length > 0) {
    throw new Error('Format kunci rahasia TTE terenkripsi tidak valid');
  }
  const decipher = crypto.createDecipheriv('aes-256-gcm', ambilKunci(), Buffer.from(ivTeks, 'base64'));
  decipher.setAuthTag(Buffer.from(tagTeks, 'base64'));
  return Buffer.concat([
    decipher.update(Buffer.from(dataTeks, 'base64')),
    decipher.final(),
  ]).toString('utf8');
};

module.exports = { enkripsiRahasia, dekripsiRahasia };
