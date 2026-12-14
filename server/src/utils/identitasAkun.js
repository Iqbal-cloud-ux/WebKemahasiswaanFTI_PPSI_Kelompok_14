const { masalahNimFti } = require('./nim');

const POLA_EMAIL_MAHASISWA = /^(\d{10})_[a-z0-9._-]+@student\.unand\.ac\.id$/;
const POLA_DOMAIN_PEGAWAI = /^([a-z0-9-]+\.)*unand\.ac\.id$/;
const DOMAIN_MAHASISWA = 'student.unand.ac.id';
const POLA_BAGIAN_LOKAL = /^[a-z0-9._%+-]+$/;
const MAKS_EMAIL = 100;

const normalEmail = (email) => String(email ?? '').trim().toLowerCase();

const masalahEmailMahasiswa = (email, nim) => {
  const teks = normalEmail(email);
  if (!teks) return 'Email wajib diisi.';
  if (teks.length > MAKS_EMAIL) return `Email maksimal ${MAKS_EMAIL} karakter.`;
  const cocok = POLA_EMAIL_MAHASISWA.exec(teks);
  if (!cocok) return 'Email harus email mahasiswa Unand dengan format NIM_nama@student.unand.ac.id.';
  if (cocok[1] !== String(nim ?? '').trim()) return 'Angka NIM di depan email harus sama dengan NIM akun.';
  return null;
};

const masalahEmailPegawai = (email) => {
  const teks = normalEmail(email);
  if (!teks) return 'Email wajib diisi.';
  if (teks.length > MAKS_EMAIL) return `Email maksimal ${MAKS_EMAIL} karakter.`;
  const bagian = teks.split('@');
  if (bagian.length !== 2 || !POLA_BAGIAN_LOKAL.test(bagian[0])) return 'Format email belum benar.';
  if (!POLA_DOMAIN_PEGAWAI.test(bagian[1]) || bagian[1] === DOMAIN_MAHASISWA) {
    return 'Email staf dan pejabat harus email resmi Unand (berakhiran unand.ac.id, misalnya @unand.ac.id, @it.unand.ac.id, atau @fti.unand.ac.id). Email mahasiswa dan email pribadi tidak diterima.';
  }
  return null;
};

const POLA_EMAIL_UMUM = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const masalahEmailNotifikasi = (email) => {
  const teks = normalEmail(email);
  if (!teks) return 'Email notifikasi wajib diisi.';
  if (teks.length > MAKS_EMAIL) return `Email notifikasi maksimal ${MAKS_EMAIL} karakter.`;
  if (!POLA_EMAIL_UMUM.test(teks)) return 'Format email notifikasi belum benar, contoh: nama@gmail.com.';
  return null;
};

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
  POLA_DOMAIN_PEGAWAI,
  POLA_EMAIL_MAHASISWA,
  normalEmail,
  masalahEmailMahasiswa,
  masalahEmailPegawai,
  masalahEmailNotifikasi,
  masalahIdentitasAkun,
};
