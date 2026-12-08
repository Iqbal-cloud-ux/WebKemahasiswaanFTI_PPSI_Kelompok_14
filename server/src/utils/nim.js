// Struktur NIM S1 FTI Universitas Andalas (10 digit; keputusan pengguna 8 Desember 2026):
//   digit 1-2  = dua digit terakhir tahun masuk (23 = angkatan 2023)
//   digit 3    = jenjang (1 = S1)
//   digit 4-5  = kode fakultas (15 = Fakultas Teknologi Informasi)
//   digit 6    = program studi (1 = Teknik Komputer, 2 = Sistem Informasi, 3 = Informatika)
//   digit 7-10 = jalur masuk dan nomor urut. TIDAK dipakai untuk keputusan apa pun; arti digit ke-7
//                [BELUM FINAL]. Cukup empat digit angka.
// Akun mahasiswa hanya boleh dibuat untuk NIM yang cocok dengan POLA_NIM_FTI.
// Salinan aturan yang sama ada di client/src/utils/nim.js.
const POLA_NIM = /^\d{10}$/;
const POLA_NIM_FTI = /^\d{2}115[123]\d{4}$/;
const KODE_FAKULTAS_FTI = '15';
const PESAN_BUKAN_FTI = 'NIM ini bukan NIM mahasiswa S1 FTI Unand, jadi akun tidak bisa dibuat. NIM harus 10 digit dengan digit ke-3 sampai ke-5 "115" dan digit ke-6 1, 2, atau 3.';
const PROGRAM_STUDI_DARI_KODE = {
  1: 'Teknik Komputer',
  2: 'Sistem Informasi',
  3: 'Informatika',
};
const PROGRAM_STUDI = Object.values(PROGRAM_STUDI_DARI_KODE);

// Mengembalikan { angkatan, jenjang, kodeFakultas } atau null bila bukan 10 digit angka.
const bacaNim = (nim) => {
  const teks = String(nim ?? '').trim();
  if (!POLA_NIM.test(teks)) return null;
  return {
    angkatan: 2000 + Number(teks.slice(0, 2)),
    jenjang: teks[2] === '1' ? 'S1' : null,
    kodeFakultas: teks.slice(3, 5),
  };
};

// Pesan masalah NIM mahasiswa S1 FTI, atau null bila NIM sah.
const masalahNimFti = (nim, tanggal = new Date()) => {
  const teks = String(nim ?? '').trim();
  if (!POLA_NIM.test(teks)) return 'NIM harus tepat 10 digit angka.';
  if (!POLA_NIM_FTI.test(teks)) return PESAN_BUKAN_FTI;
  if (bacaNim(teks).angkatan > tanggal.getFullYear()) return 'Dua digit pertama NIM (tahun masuk) belum mungkin terjadi.';
  return null;
};

// Saran program studi dari digit ke-6, misalnya 2311523001 -> Sistem Informasi. Staf boleh menggantinya.
const prodiDariNim = (nim) => {
  const teks = String(nim ?? '').trim();
  if (!POLA_NIM_FTI.test(teks)) return null;
  return PROGRAM_STUDI_DARI_KODE[teks[5]] || null;
};

module.exports = { KODE_FAKULTAS_FTI, POLA_NIM_FTI, PROGRAM_STUDI, bacaNim, masalahNimFti, prodiDariNim };
