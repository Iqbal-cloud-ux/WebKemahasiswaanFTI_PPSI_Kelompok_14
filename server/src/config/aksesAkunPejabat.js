// Siapa yang boleh membuka Manajemen Akun pejabat (masukan UAT 11 Desember 2026: pengelolaan akun rutin
// tidak lagi hanya oleh Dekan, tetapi juga oleh admin dari unit pelaksana).
//
// SATU-SATUNYA tempat mengatur peran admin. Ganti isi daftar di bawah bila kelompok memutuskan peran lain
// (nilai users.role, misalnya 'kakor'). Dekan SELALU boleh dan tidak perlu ditulis di sini. Jangan memasukkan
// 'mahasiswa' atau 'dekan'. Rute (routes/akunPejabatRoutes.js), layanan (services/akunPejabatService.js), dan
// penanda menu di client (boleh_kelola_akun_pejabat saat login) semuanya membaca daftar ini.
// Catatan: portal pimpinan (kasi, kakor, wadek1, wadek2) sudah menampilkan menunya otomatis; peran 'staf'
// belum punya menu ini di portal staf.
const PERAN_ADMIN_AKUN_PEJABAT = ['kasi'];

// Peran yang boleh membuka fitur: Dekan + admin.
const PERAN_PENGELOLA_AKUN_PEJABAT = ['dekan', ...PERAN_ADMIN_AKUN_PEJABAT.filter((peran) => !['dekan', 'mahasiswa'].includes(peran))];

const bolehKelolaAkunPejabat = (peran) => PERAN_PENGELOLA_AKUN_PEJABAT.includes(peran);

module.exports = { PERAN_ADMIN_AKUN_PEJABAT, PERAN_PENGELOLA_AKUN_PEJABAT, bolehKelolaAkunPejabat };
