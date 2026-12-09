// Aturan nomor telepon/WhatsApp untuk semua pintu (profil, pengajuan, akun mahasiswa, akun pejabat).
// Hanya angka, 10 sampai 15 digit, tanpa spasi, tanda hubung, atau tanda + (temuan uji T3, 9 Desember 2026).
const POLA_NO_HP = /^[0-9]{10,15}$/;
const PESAN_NO_HP = 'Nomor telepon/WhatsApp hanya boleh berisi angka, 10 sampai 15 digit, contoh: 081234567890';

module.exports = { POLA_NO_HP, PESAN_NO_HP };
