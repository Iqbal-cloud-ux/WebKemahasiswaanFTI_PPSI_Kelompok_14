const bcrypt = require('bcryptjs');
const User = require('../models/userModel');
const { catatAktivitas } = require('../models/logModel');
const { sendSuccess, sendError } = require('../utils/responseHandler');
const { tanganiGalat } = require('../utils/galat');
const { buatToken } = require('../utils/token');
const { masalahEmailMahasiswa, masalahEmailNotifikasi, masalahEmailPegawai, normalEmail } = require('../utils/identitasAkun');

const POLA_NO_HP = /^\+?[0-9][0-9 -]{7,18}$/;

// Aturan kata sandi sama dengan yang ditampilkan di halaman Profil.
const masalahKataSandi = (sandi) => {
  if (sandi.length < 8) return 'Kata sandi baru minimal 8 karakter';
  if (sandi.length > 72) return 'Kata sandi baru maksimal 72 karakter';
  if (!/[A-Z]/.test(sandi)) return 'Kata sandi baru harus memuat huruf besar';
  if (!/[a-z]/.test(sandi)) return 'Kata sandi baru harus memuat huruf kecil';
  if (!/[0-9]/.test(sandi)) return 'Kata sandi baru harus memuat angka';
  if (!/[^A-Za-z0-9]/.test(sandi)) return 'Kata sandi baru harus memuat simbol';
  return null;
};

// Data profil yang boleh dikirim ke client (tanpa password).
const dataProfil = (user) => ({
  id: user.id,
  identifier: user.identifier,
  nama: user.nama,
  email: user.email,
  role: user.role,
  prodi: user.prodi,
  jenjang: user.jenjang ?? null,
  angkatan: user.angkatan ?? null,
  no_hp: user.no_hp,
  foto_profil: user.foto_profil ?? null,
  email_notifikasi: user.email_notifikasi ?? null,
});

// GET /api/profil
const lihatProfil = async (req, res) => {
  try {
    const user = await User.findById(req.user.id);
    if (!user) return sendError(res, 'Akun tidak ditemukan. Silakan masuk kembali', 401);
    return sendSuccess(res, 'Profil', dataProfil(user));
  } catch (error) {
    return tanganiGalat(res, error, 'Lihat Profil');
  }
};

// PATCH /api/profil  { email, no_hp }: hanya kontak yang boleh diubah sendiri.
// Nama, NIM/NIP, prodi, jenjang, dan angkatan adalah data akademik (hanya baca).
const ubahKontak = async (req, res) => {
  try {
    const email = typeof req.body.email === 'string' ? req.body.email.trim().toLowerCase() : '';
    const noHp = typeof req.body.no_hp === 'string' ? req.body.no_hp.trim() : '';
    const akun = await User.findById(req.user.id);
    if (!akun) return sendError(res, 'Akun tidak ditemukan. Silakan masuk kembali', 401);
    // Email resmi Unand (utils/identitasAkun.js). Email lama yang belum sesuai aturan tetap boleh disimpan
    // tanpa diubah, agar akun lama masih bisa memperbarui nomor teleponnya.
    if (email !== String(akun.email || '').toLowerCase()) {
      const masalah = akun.role === 'mahasiswa' ? masalahEmailMahasiswa(email, akun.identifier) : masalahEmailPegawai(email);
      if (masalah) return sendError(res, masalah, 400);
    }
    if (noHp && !POLA_NO_HP.test(noHp)) {
      return sendError(res, 'Nomor telepon/WhatsApp tidak valid. Gunakan angka, contoh: 081234567890', 400);
    }
    if (await User.emailDipakaiAkunLain(email, req.user.id)) {
      return sendError(res, 'Email ini sudah dipakai akun lain', 409);
    }

    // Email notifikasi mahasiswa boleh diganti tetapi tidak boleh dikosongkan: pemberitahuan hanya dikirim ke sana,
    // tidak ke email resmi Unand (keputusan pengguna 8 Desember 2026).
    let emailNotifikasi;
    if (akun.role === 'mahasiswa' && req.body.email_notifikasi !== undefined) {
      emailNotifikasi = normalEmail(req.body.email_notifikasi);
      const masalahNotif = masalahEmailNotifikasi(emailNotifikasi);
      if (masalahNotif) return sendError(res, masalahNotif, 400);
    }
    await User.ubahKontak(req.user.id, { email, noHp: noHp || null, emailNotifikasi });
    await catatAktivitas({ userId: req.user.id, action: 'ubah_profil', description: emailNotifikasi === undefined ? 'Mengubah email/nomor telepon' : 'Mengubah email/nomor telepon/email notifikasi', ipAddress: req.ip });
    return sendSuccess(res, 'Informasi kontak berhasil disimpan', dataProfil(await User.findById(req.user.id)));
  } catch (error) {
    return tanganiGalat(res, error, 'Ubah Kontak');
  }
};

// PATCH /api/profil/identitas  { nama, identifier }: khusus Dekan (dijaga checkRole di rute dan diperiksa lagi
// di sini). Dipakai saat akun Dekan diwariskan ke pejabat baru, yang lalu mengganti kata sandinya sendiri.
// Nama dan NIP di surat tetap diambil dari data penanda tangan yang dikelola Staf Akademik.
// Token baru dikirim karena token memuat nama dan NIP; versi token tidak naik, jadi sesi lain tidak berakhir.
const POLA_NIP = /^\d{8,30}$/;
const ubahIdentitas = async (req, res) => {
  try {
    if (req.user.role !== 'dekan') return sendError(res, 'Hanya Dekan yang dapat mengubah nama dan NIP akunnya sendiri', 403);
    const nama = typeof req.body.nama === 'string'
      ? req.body.nama.replace(/[\u0000-\u001f\u007f]+/g, ' ').replace(/\s+/g, ' ').trim()
      : '';
    const identifier = typeof req.body.identifier === 'string' ? req.body.identifier.trim() : '';
    if (!nama || nama.length > 100) return sendError(res, 'Nama wajib diisi dan maksimal 100 karakter', 400);
    if (!POLA_NIP.test(identifier)) return sendError(res, 'NIP harus berisi 8 sampai 30 digit angka', 400);

    const lama = await User.findById(req.user.id);
    if (!lama) return sendError(res, 'Akun tidak ditemukan. Silakan masuk kembali', 401);
    if (lama.nama === nama && lama.identifier === identifier) {
      return sendSuccess(res, 'Tidak ada data yang berubah', { profil: dataProfil(lama), token: buatToken(lama) });
    }
    if (await User.identifierDipakaiAkunLain(identifier, req.user.id)) {
      return sendError(res, 'NIP ini sudah dipakai akun lain', 409);
    }

    try {
      await User.ubahIdentitas(req.user.id, { nama, identifier });
    } catch (error) {
      if (error.code === 'ER_DUP_ENTRY') return sendError(res, 'NIP ini sudah dipakai akun lain', 409);
      throw error;
    }
    // NIP tidak ditulis ke log (sama dengan perubahan data penanda tangan); cukup dicatat bahwa NIP berubah.
    const bagian = [];
    if (lama.nama !== nama) bagian.push(`nama "${lama.nama}" menjadi "${nama}"`);
    if (lama.identifier !== identifier) bagian.push('NIP diganti');
    await catatAktivitas({ userId: req.user.id, action: 'ubah_identitas_akun', description: `Mengubah identitas akun Dekan: ${bagian.join('; ')}`, ipAddress: req.ip });

    const baru = await User.findById(req.user.id);
    return sendSuccess(res, 'Nama dan NIP akun berhasil disimpan', { profil: dataProfil(baru), token: buatToken(baru) });
  } catch (error) {
    return tanganiGalat(res, error, 'Ubah Identitas Akun');
  }
};

// PUT /api/profil/kata-sandi  { kata_sandi_lama, kata_sandi_baru }
const ubahKataSandi = async (req, res) => {
  try {
    const lama = typeof req.body.kata_sandi_lama === 'string' ? req.body.kata_sandi_lama : '';
    const baru = typeof req.body.kata_sandi_baru === 'string' ? req.body.kata_sandi_baru : '';
    if (!lama || !baru) return sendError(res, 'Kata sandi lama dan kata sandi baru wajib diisi', 400);

    const masalah = masalahKataSandi(baru);
    if (masalah) return sendError(res, masalah, 400);
    if (lama === baru) return sendError(res, 'Kata sandi baru harus berbeda dari kata sandi lama', 400);

    const user = await User.findById(req.user.id);
    if (!user) return sendError(res, 'Akun tidak ditemukan. Silakan masuk kembali', 401);
    if (!(await bcrypt.compare(lama, user.password))) {
      await catatAktivitas({ userId: user.id, action: 'ubah_kata_sandi_gagal', description: 'Kata sandi lama salah', ipAddress: req.ip });
      return sendError(res, 'Kata sandi lama salah', 400);
    }

    // Mahasiswa yang mengganti kata sandi awal wajib mengisi email notifikasi (keputusan pengguna 8 Desember 2026).
    let emailNotifikasi;
    if (user.role === 'mahasiswa' && Number(user.wajib_ganti_sandi) === 1) {
      emailNotifikasi = normalEmail(req.body.email_notifikasi ?? user.email_notifikasi);
      const masalahNotif = masalahEmailNotifikasi(emailNotifikasi);
      if (masalahNotif) return sendError(res, masalahNotif, 400);
    }
    await User.ubahPassword(user.id, await bcrypt.hash(baru, 10), emailNotifikasi);
    await catatAktivitas({ userId: user.id, action: 'ubah_kata_sandi', description: 'Kata sandi diubah', ipAddress: req.ip });
    // Ganti kata sandi mencabut semua token lama (termasuk di perangkat lain); perangkat ini memakai token baru.
    return sendSuccess(res, 'Kata sandi berhasil diubah', { token: buatToken(await User.findById(user.id)) });
  } catch (error) {
    return tanganiGalat(res, error, 'Ubah Kata Sandi');
  }
};

// PUT /api/profil/foto  { foto_profil: "data:image/png;base64,..."}
const UKURAN_FOTO_MAKS = 2 * 1024 * 1024;

const ubahFotoProfil = async (req, res) => {
  try {
    const foto = typeof req.body.foto_profil === 'string' ? req.body.foto_profil : '';
    const cocok = /^data:image\/(png|jpeg);base64,([A-Za-z0-9+/]+={0,2})$/.exec(foto);
    if (!cocok) return sendError(res, 'Foto profil harus berupa JPG atau PNG', 400);

    let buffer;
    try {
      buffer = Buffer.from(cocok[2], 'base64');
    } catch {
      return sendError(res, 'Foto profil tidak valid', 400);
    }
    if (buffer.length > UKURAN_FOTO_MAKS) return sendError(res, 'Ukuran foto profil maksimal 2 MB', 400);

    const png = buffer.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]));
    const jpg = buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;
    if (!png && !jpg) return sendError(res, 'Isi foto profil harus berupa JPG atau PNG', 400);

    await User.ubahFotoProfil(req.user.id, foto);
    await catatAktivitas({ userId: req.user.id, action: 'ubah_foto_profil', description: 'Mengubah foto profil', ipAddress: req.ip });
    return sendSuccess(res, 'Foto profil berhasil diperbarui', dataProfil(await User.findById(req.user.id)));
  } catch (error) {
    return tanganiGalat(res, error, 'Ubah Foto Profil');
  }
};

const hapusFotoProfil = async (req, res) => {
  try {
    await User.ubahFotoProfil(req.user.id, null);
    await catatAktivitas({ userId: req.user.id, action: 'hapus_foto_profil', description: 'Menghapus foto profil', ipAddress: req.ip });
    return sendSuccess(res, 'Foto profil berhasil dihapus', dataProfil(await User.findById(req.user.id)));
  } catch (error) {
    return tanganiGalat(res, error, 'Hapus Foto Profil');
  }
};

module.exports = { lihatProfil, ubahKontak, ubahIdentitas, ubahKataSandi, ubahFotoProfil, hapusFotoProfil };
