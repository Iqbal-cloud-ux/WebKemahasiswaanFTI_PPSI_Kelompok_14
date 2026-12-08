// Akun Dekan lewat skrip server (npm run buat-dekan), keputusan pengguna 8 Desember 2026.
// Dipakai untuk dua keadaan: Dekan berganti orang, dan Dekan lupa kata sandi. Hasilnya selalu satu akun
// Dekan aktif dengan kata sandi sementara acak yang wajib diganti saat masuk; akun Dekan lain dinonaktifkan
// dan sesinya dicabut. Tidak ada endpoint HTTP untuk ini: hanya orang yang memegang server yang bisa menjalankannya.
const bcrypt = require('bcryptjs');
const { LogAktivitas } = require('../models/logModel');
const { GalatAplikasi } = require('../utils/galat');
const { buatSandiSementara } = require('./akunService');
const { masalahEmailPegawai } = require('../utils/identitasAkun');

// Pola sama dengan profilController (ubah identitas) dan akunService.
const POLA_NIP = /^\d{8,30}$/;

const bersihkan = (teks) => String(teks ?? '').replace(/[\u0000-\u001f\u007f]+/g, ' ').replace(/\s+/g, ' ').trim();

const periksaData = ({ identifier, nama, email }) => {
  const data = { identifier: bersihkan(identifier), nama: bersihkan(nama), email: bersihkan(email).toLowerCase() };
  const kurang = [];
  if (!POLA_NIP.test(data.identifier)) kurang.push('NIP harus 8 sampai 30 digit angka (--nip)');
  if (data.nama.length < 3 || data.nama.length > 100) kurang.push('nama harus 3 sampai 100 karakter (--nama)');
  const masalahEmail = masalahEmailPegawai(data.email); // email resmi @unand.ac.id atau @it.unand.ac.id
  if (masalahEmail) kurang.push(`${masalahEmail.replace(/\.$/, '')} (--email)`);
  if (kurang.length) throw new GalatAplikasi(`Data belum lengkap: ${kurang.join('; ')}.`, 400);
  return data;
};

// conn: koneksi dalam transaksi (utils/transaksi.js). Mengembalikan kata sandi sementara satu kali;
// pemanggil hanya boleh menampilkannya, tidak menyimpannya atau menulisnya ke log.
const siapkanAkunDekan = async (conn, masukan) => {
  const data = periksaData(masukan);

  const [cocok] = await conn.query(
    'SELECT id, identifier, email, nama, role FROM users WHERE identifier = ? OR email = ? FOR UPDATE',
    [data.identifier, data.email]
  );
  const bukanDekan = cocok.find((akun) => akun.role !== 'dekan');
  if (bukanDekan) {
    const kolom = bukanDekan.identifier === data.identifier ? 'NIP' : 'Email';
    throw new GalatAplikasi(`${kolom} itu sudah dipakai akun lain dengan peran ${bukanDekan.role}. Gunakan NIP atau email lain.`, 409);
  }
  if (cocok.length > 1) {
    throw new GalatAplikasi('NIP dan email itu milik dua akun Dekan yang berbeda. Gunakan pasangan NIP dan email dari akun yang sama, atau email baru.', 409);
  }

  const kataSandi = buatSandiSementara();
  const hash = await bcrypt.hash(kataSandi, 10);
  const lama = cocok[0];
  let id;
  if (lama) {
    // Dekan yang sama lupa kata sandi: akunnya dipakai lagi supaya riwayat keputusan tetap tersambung.
    id = lama.id;
    await conn.query(
      `UPDATE users SET identifier = ?, nama = ?, email = ?, password = ?, wajib_ganti_sandi = 1,
         versi_token = versi_token + 1, is_active = 1 WHERE id = ?`,
      [data.identifier, data.nama, data.email, hash, id]
    );
  } else {
    const [hasil] = await conn.query(
      `INSERT INTO users (identifier, nama, email, password, role, wajib_ganti_sandi, is_active)
       VALUES (?, ?, ?, ?, 'dekan', 1, 1)`,
      [data.identifier, data.nama, data.email, hash]
    );
    id = hasil.insertId;
  }

  // Hanya satu Dekan aktif: akun Dekan lain dinonaktifkan dan semua sesinya dicabut.
  const [lainnya] = await conn.query(
    "SELECT id, nama FROM users WHERE role = 'dekan' AND is_active = 1 AND id <> ? FOR UPDATE",
    [id]
  );
  if (lainnya.length) {
    await conn.query(
      'UPDATE users SET is_active = 0, versi_token = versi_token + 1 WHERE id IN (?)',
      [lainnya.map((akun) => akun.id)]
    );
  }

  const keterangan = lama ? 'Kata sandi akun Dekan diatur ulang' : 'Akun Dekan baru dibuat';
  const nonaktif = lainnya.length ? `; akun Dekan dinonaktifkan: ${lainnya.map((akun) => akun.nama).join(', ')}` : '';
  await LogAktivitas.create({
    userId: id,
    action: lama ? 'pulihkan_akun_dekan' : 'buat_akun_dekan',
    description: `${keterangan} lewat skrip server untuk ${data.nama}${nonaktif}. Kata sandi sementara wajib diganti saat masuk.`,
  }, conn);

  return {
    akun: { id, identifier: data.identifier, nama: data.nama, email: data.email },
    dipulihkan: Boolean(lama),
    dinonaktifkan: lainnya.map((akun) => akun.nama),
    kata_sandi_sementara: kataSandi,
  };
};

module.exports = { siapkanAkunDekan };
