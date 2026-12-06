-- Migrasi 010: pengaturan TTE milik setiap pejabat penandatangan
-- Alasan (keputusan 6 Desember 2026, docs/data.md "config_tte"): surat tidak lagi selalu ditandatangani
-- Dekan (migrasi 009). Setiap pejabat yang bisa menandatangani (kasi, kakor, wadek1, dekan) mungkin punya
-- TTE sendiri, jadi setiap pejabat mengelola pengaturan TTE miliknya: satu baris config_tte per akun.
-- 1. config_tte.user_id: akun pemilik konfigurasi (unik, satu baris per pejabat).
-- 2. Konfigurasi lama (satu untuk seluruh sistem, dikelola Dekan) diberikan ke akun Dekan aktif pertama.
--
-- user_id dibiarkan boleh kosong: baris lama yang tidak bisa diberikan ke Dekan (misalnya belum ada akun
-- Dekan) tidak dihapus, tetapi diabaikan oleh kode. Migrasi ini tidak mengubah isi kunci rahasia; kunci
-- tetap terenkripsi dengan TTE_SECRET_ENCRYPTION_KEY yang sama.
-- Butuh MariaDB 10.0.2 atau lebih baru (XAMPP memakai MariaDB 10.4). Aman dijalankan lebih dari sekali.
-- Jalankan setelah migrasi 009.

SET NAMES utf8mb4;

-- 1. Pemilik konfigurasi.
ALTER TABLE `config_tte`
  ADD COLUMN IF NOT EXISTS `user_id` int(11) DEFAULT NULL
    COMMENT 'Akun pejabat pemilik konfigurasi (kasi, kakor, wadek1, dekan)' AFTER `id`;

ALTER TABLE `config_tte`
  ADD UNIQUE KEY IF NOT EXISTS `config_tte_user_id` (`user_id`);

ALTER TABLE `config_tte`
  ADD CONSTRAINT `config_tte_user_fk` FOREIGN KEY IF NOT EXISTS (`user_id`)
    REFERENCES `users` (`id`) ON DELETE CASCADE;

-- 2. Berikan konfigurasi lama terbaru ke akun Dekan aktif pertama, bila Dekan itu belum punya konfigurasi.
SET @dekan_id := (SELECT `id` FROM `users` WHERE `role` = 'dekan' AND `is_active` = 1 ORDER BY `id` LIMIT 1);

UPDATE `config_tte`
SET `user_id` = @dekan_id
WHERE `user_id` IS NULL
  AND @dekan_id IS NOT NULL
  AND NOT EXISTS (
    SELECT 1 FROM (SELECT `user_id` FROM `config_tte` WHERE `user_id` IS NOT NULL) AS `pemilik`
    WHERE `pemilik`.`user_id` = @dekan_id
  )
ORDER BY `id` DESC
LIMIT 1;

-- Untuk membatalkan migrasi ini (pemilik konfigurasi ikut hilang; konfigurasi pejabat selain Dekan
-- sebaiknya dihapus dulu agar tidak bercampur dengan konfigurasi Dekan):
-- ALTER TABLE `config_tte` DROP FOREIGN KEY `config_tte_user_fk`;
-- ALTER TABLE `config_tte` DROP INDEX `config_tte_user_id`;
-- ALTER TABLE `config_tte` DROP COLUMN `user_id`;
