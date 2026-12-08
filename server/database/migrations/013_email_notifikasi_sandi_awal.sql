-- Migrasi 013: email notifikasi mahasiswa dan masa berlaku kata sandi awal (keputusan pengguna, 8 Desember 2026)
-- 1. email_notifikasi: alamat pribadi (misalnya Gmail) untuk menerima pemberitahuan pengajuan. Wajib diisi
--    mahasiswa saat mengganti kata sandi awal; bisa diganti di Profil tetapi tidak boleh dikosongkan. Tidak dipakai
--    untuk masuk, tidak harus unik, dan tidak diverifikasi (opsi A). Pemberitahuan hanya dikirim ke alamat ini,
--    tidak ke email resmi Unand.
-- 2. sandi_awal_kedaluwarsa: batas waktu kata sandi awal = NIM untuk akun hasil impor Excel. Setelah lewat,
--    login dengan kata sandi itu ditolak dan mahasiswa meminta Reset Sandi ke Staf Akademik. Dikosongkan saat
--    kata sandi diganti atau direset.
-- Jalankan di phpMyAdmin (tab SQL) pada database aplikasi, setelah migrasi 001 sampai 012.

SET NAMES utf8mb4;

ALTER TABLE `users`
  ADD COLUMN IF NOT EXISTS `email_notifikasi` varchar(100) DEFAULT NULL COMMENT 'Email pribadi untuk pemberitahuan (mahasiswa); tidak dipakai login' AFTER `email`,
  ADD COLUMN IF NOT EXISTS `sandi_awal_kedaluwarsa` datetime DEFAULT NULL COMMENT 'Batas berlaku kata sandi awal = NIM (akun hasil impor)' AFTER `wajib_ganti_sandi`;

-- Untuk membatalkan migrasi ini:
-- ALTER TABLE `users` DROP COLUMN `email_notifikasi`, DROP COLUMN `sandi_awal_kedaluwarsa`;
