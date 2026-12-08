// Aturan identitas akun (keputusan pengguna, 8 Desember 2026), dipakai SEMUA pintu yang membuat atau
// mengubah NIM/NIP dan email: tambah dan impor mahasiswa, ubah data mahasiswa, akun pejabat oleh Dekan,
// skrip buat-dekan, ubah kontak di Profil, dan seed. Salinan untuk pesan cepat di client/src/utils/identitasAkun.js.
//
// - Mahasiswa: NIM S1 FTI (utils/nim.js) dan email NIM_nama@student.unand.ac.id dengan NIM yang SAMA.
// - Staf dan pejabat: email berdomain tepat unand.ac.id atau it.unand.ac.id (dibandingkan persis, bukan
//   "diakhiri"), sehingga evilunand.ac.id atau unand.ac.id.contoh.com ditolak.
// Format yang benar belum membuktikan kepemilikan email; verifikasi kepemilikan tidak dibuat (opsi A).
const { masalahNimFti } = require('./nim');

const POLA_EMAIL_MAHASISWA = /^(\d{10})_[a-z0-9._-]+@student\.unand\.ac\.id$/;
const DOMAIN_PEGAWAI = ['unand.ac.id', 'it.unand.ac.id'];
const POLA_BAGIAN_LOKAL = /^[a-z0-9._%+-]+$/;
const MAKS_EMAIL = 100;

const normalEmail = (email) => String(email ?? '').trim().toLowerCase();

// Pesan masalah email mahasiswa, atau null bila sah. nim = NIM yang diisi pada akun.
const masalahEmailMahasiswa = (email, nim) => {
  const teks = normalEmail(email);
  if (!teks) return 'Email wajib diisi.';
  if (teks.length > MAKS_EMAIL) return `Email maksimal ${MAKS_EMAIL} karakter.`;
  const cocok = POLA_EMAIL_MAHASISWA.exec(teks);
  if (!cocok) return 'Email harus email mahasiswa Unand dengan format NIM_nama@student.unand.ac.id.';
  if (cocok[1] !== String(nim ?? '').trim()) return 'Angka NIM di depan email harus sama dengan NIM akun.';
  return null;
};

// Pesan masalah email staf/pejabat, atau null bila sah.
const masalahEmailPegawai = (email) => {
  const teks = normalEmail(email);
  if (!teks) return 'Email wajib diisi.';
  if (teks.length > MAKS_EMAIL) return `Email maksimal ${MAKS_EMAIL} karakter.`;
  const bagian = teks.split('@');
  if (bagian.length !== 2 || !POLA_BAGIAN_LOKAL.test(bagian[0])) return 'Format email belum benar.';
  if (!DOMAIN_PEGAWAI.includes(bagian[1])) {
    return 'Email staf dan pejabat harus email resmi Unand (@unand.ac.id atau @it.unand.ac.id). Email pribadi tidak diterima.';
  }
  return null;
};

// Email notifikasi mahasiswa (migrasi 013): alamat pribadi apa saja, misalnya Gmail. Hanya format yang diperiksa.
const POLA_EMAIL_UMUM = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const masalahEmailNotifikasi = (email) => {
  const teks = normalEmail(email);
  if (!teks) return 'Email notifikasi wajib diisi.';
  if (teks.length > MAKS_EMAIL) return `Email notifikasi maksimal ${MAKS_EMAIL} karakter.`;
  if (!POLA_EMAIL_UMUM.test(teks)) return 'Format email notifikasi belum benar, contoh: nama@gmail.com.';
  return null;
};

// Satu pintu pemeriksaan: { role, identifier, email } -> daftar masalah [{ kolom, pesan }] (kosong = sah).
// NIP staf/pejabat tetap diperiksa pemanggilnya (8 sampai 30 digit).
const masalahIdentitasAkun = ({ role, identifier, email }, tanggal = new Date()) => {
  const masalah = [];
  if (role === 'mahasiswa') {
    const nim = masalahNimFti(identifier, tanggal);
    if (nim) masalah.push({ kolom: 'identifier', pesan: nim });
    const surel = masalahEmailMahasiswa(email, String(identifier ?? '').trim());
    if (surel && !(nim && surel.startsWith('Angka NIM'))) masalah.push({ kolom: 'email', pesan: surel });
  } else {
    const surel = masalahEmailPegawai(email);
    if (surel) masalah.push({ kolom: 'email', pesan: surel });
  }
  return masalah;
};

module.exports = {
  DOMAIN_PEGAWAI,
  POLA_EMAIL_MAHASISWA,
  normalEmail,
  masalahEmailMahasiswa,
  masalahEmailPegawai,
  masalahEmailNotifikasi,
  masalahIdentitasAkun,
};
