SET NAMES utf8mb4;

ALTER TABLE `users`
  ADD COLUMN IF NOT EXISTS `email_notifikasi` varchar(100) DEFAULT NULL COMMENT 'Email pribadi untuk pemberitahuan (mahasiswa); tidak dipakai login' AFTER `email`,
  ADD COLUMN IF NOT EXISTS `sandi_awal_kedaluwarsa` datetime DEFAULT NULL COMMENT 'Batas berlaku kata sandi awal = NIM (akun hasil impor)' AFTER `wajib_ganti_sandi`;
