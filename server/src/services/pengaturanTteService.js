const { URL } = require('url');
const db = require('../config/db');
const { LogAktivitas } = require('../models/logModel');
const { denganTransaksi } = require('../utils/transaksi');
const { GalatAplikasi } = require('../utils/galat');
const { enkripsiRahasia } = require('../utils/enkripsiTte');
const { PERAN_PENANDATANGAN, NAMA_PERAN } = require('../utils/rantaiPersetujuan');

// Pengaturan TTE milik setiap pejabat penandatangan (migrasi 010, keputusan 6 Desember 2026):
// satu baris config_tte per akun (config_tte.user_id). Pejabat hanya membaca dan mengubah miliknya sendiri.

const PENYEDIA = ['Internal Engine FTI', 'External BSrE API'];
const KONFIGURASI_KOSONG = {
  provider_name: PENYEDIA[0],
  api_endpoint: '',
  is_active: false,
  has_secret_key: false,
  updated_at: null,
};

const pastikanPejabat = (aktor) => {
  if (!PERAN_PENANDATANGAN.includes(aktor?.role) || !aktor?.id) {
    throw new GalatAplikasi('Hanya pejabat penandatangan yang dapat mengelola pengaturan TTE', 403);
  }
};

const teks = (nilai) => (typeof nilai === 'string'
  ? nilai.replace(/[\u0000-\u001f\u007f]/g, '').trim()
  : '');

const validasiData = (data = {}) => {
  const providerName = teks(data.provider_name);
  const apiEndpoint = teks(data.api_endpoint);
  if (!PENYEDIA.includes(providerName)) {
    throw new GalatAplikasi(`Penyedia harus salah satu dari: ${PENYEDIA.join(' atau ')}`, 400);
  }
  if (apiEndpoint.length > 255) throw new GalatAplikasi('Alamat endpoint maksimal 255 karakter', 400);
  if (apiEndpoint) {
    let url;
    try {
      url = new URL(apiEndpoint);
    } catch {
      throw new GalatAplikasi('Alamat endpoint harus berupa URL yang valid', 400);
    }
    if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password) {
      throw new GalatAplikasi('Endpoint harus menggunakan HTTP/HTTPS dan tidak boleh memuat nama pengguna atau kata sandi', 400);
    }
  }
  if (typeof data.is_active !== 'boolean') {
    throw new GalatAplikasi('Status aktif harus dipilih', 400);
  }
  if (data.secret_key !== undefined && typeof data.secret_key !== 'string') {
    throw new GalatAplikasi('Kunci rahasia harus berupa teks', 400);
  }
  const secretKey = data.secret_key || '';
  if (secretKey.length > 4096) throw new GalatAplikasi('Kunci rahasia maksimal 4096 karakter', 400);
  if (data.hapus_kunci_rahasia !== undefined && typeof data.hapus_kunci_rahasia !== 'boolean') {
    throw new GalatAplikasi('Pilihan penghapusan kunci rahasia tidak valid', 400);
  }
  if (secretKey && data.hapus_kunci_rahasia) {
    throw new GalatAplikasi('Isi kunci baru atau pilih hapus kunci tersimpan, jangan keduanya', 400);
  }
  return {
    provider_name: providerName,
    api_endpoint: apiEndpoint || null,
    is_active: data.is_active,
    secret_key: secretKey,
    hapus_kunci_rahasia: data.hapus_kunci_rahasia === true,
  };
};

const bentukPengaturan = (baris) => {
  if (!baris) return { ...KONFIGURASI_KOSONG };
  return {
    provider_name: baris.provider_name,
    api_endpoint: baris.api_endpoint || '',
    is_active: Number(baris.is_active) === 1,
    has_secret_key: Boolean(baris.encrypted_secret_key),
    updated_at: baris.updated_at,
  };
};

const ambilPengaturan = async (aktor) => {
  pastikanPejabat(aktor);
  const [baris] = await db.query(
    `SELECT provider_name, api_endpoint, encrypted_secret_key, is_active, updated_at
     FROM config_tte WHERE user_id = ? LIMIT 1`,
    [aktor.id]
  );
  return bentukPengaturan(baris[0]);
};

const simpanPengaturan = async ({ data, aktor, ipAddress }) => {
  pastikanPejabat(aktor);
  const nilai = validasiData(data);
  const kunciBaru = nilai.secret_key ? enkripsiRahasia(nilai.secret_key) : null;

  return denganTransaksi(async (conn) => {
    const [baris] = await conn.query(
      `SELECT id, encrypted_secret_key FROM config_tte
       WHERE user_id = ? LIMIT 1 FOR UPDATE`,
      [aktor.id]
    );
    const pengaturanLama = baris[0] || null;
    const encryptedSecret = kunciBaru
      || (nilai.hapus_kunci_rahasia ? '' : pengaturanLama?.encrypted_secret_key || '');

    let pengaturanId = pengaturanLama?.id;
    if (pengaturanLama) {
      await conn.query(
        `UPDATE config_tte
         SET provider_name = ?, api_endpoint = ?, encrypted_secret_key = ?, is_active = ?
         WHERE id = ?`,
        [nilai.provider_name, nilai.api_endpoint, encryptedSecret, Number(nilai.is_active), pengaturanId]
      );
    } else {
      const [hasil] = await conn.query(
        `INSERT INTO config_tte (user_id, provider_name, api_endpoint, encrypted_secret_key, is_active)
         VALUES (?, ?, ?, ?, ?)`,
        [aktor.id, nilai.provider_name, nilai.api_endpoint, encryptedSecret, Number(nilai.is_active)]
      );
      pengaturanId = hasil.insertId;
    }

    const perubahanKunci = kunciBaru
      ? 'kunci rahasia diganti'
      : nilai.hapus_kunci_rahasia
        ? 'kunci rahasia dihapus'
        : 'kunci rahasia tidak diubah';
    await LogAktivitas.create({
      userId: aktor.id,
      action: 'ubah_pengaturan_tte',
      description: `${NAMA_PERAN[aktor.role]} memperbarui pengaturan TTE miliknya (${nilai.provider_name}; ${nilai.is_active ? 'aktif' : 'nonaktif'}; ${perubahanKunci})`,
      ipAddress,
    }, conn);

    const [hasil] = await conn.query(
      `SELECT provider_name, api_endpoint, encrypted_secret_key, is_active, updated_at
       FROM config_tte WHERE id = ?`,
      [pengaturanId]
    );
    return bentukPengaturan(hasil[0]);
  });
};

// Keterangan untuk log penerbitan (dipanggil di dalam transaksi penerbitan). Ada dua jenis TTE: Internal
// Engine FTI (dibuat sistem ini: hash SHA-256, QR, halaman /verifikasi) dan External BSrE API (TTE resmi dari
// penyedia luar). Integrasi BSrE belum dibuat, jadi surat selalu disahkan Internal Engine FTI; pengaturan
// pejabat hanya dicatat dan tidak menolak penerbitan (keputusan pengguna, 6 Desember 2026).
const keteranganTtePenerbitan = async (executor, userId) => {
  const [baris] = await executor.query(
    'SELECT provider_name, is_active FROM config_tte WHERE user_id = ? LIMIT 1',
    [userId]
  );
  const pengaturan = baris[0];
  let teksPengaturan = 'belum diatur';
  if (pengaturan) {
    const status = Number(pengaturan.is_active) === 1 ? 'aktif' : 'nonaktif';
    const catatan = pengaturan.provider_name === PENYEDIA[0] ? '' : '; integrasi belum berjalan';
    teksPengaturan = `${pengaturan.provider_name} (${status}${catatan})`;
  }
  return `pengesahan: ${PENYEDIA[0]} (hash SHA-256 dan QR); pengaturan TTE penandatangan: ${teksPengaturan}`;
};

module.exports = { ambilPengaturan, simpanPengaturan, validasiData, keteranganTtePenerbitan };
