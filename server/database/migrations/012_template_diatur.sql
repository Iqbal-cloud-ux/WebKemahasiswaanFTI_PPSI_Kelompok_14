-- Migrasi 012: penanda template surat sudah diatur Staf Akademik
-- Alasan (keputusan pengguna, 7 Desember 2026): layanan baru dibuat dalam keadaan nonaktif beserta template
-- bawaan, dan baru boleh diaktifkan setelah staf menyimpan template suratnya sendiri. is_diatur = 0 berarti
-- template masih bawaan dari sistem; menjadi 1 begitu staf menyimpan template di menu Jenis Layanan & Template.
--
-- Template yang sudah ada dianggap sudah diatur (nilai bawaan 1), jadi layanan lama tidak berubah.
-- Butuh MariaDB 10.0.2 atau lebih baru. Aman dijalankan lebih dari sekali. Jalankan setelah migrasi 011.

SET NAMES utf8mb4;

ALTER TABLE `template_surat`
  ADD COLUMN IF NOT EXISTS `is_diatur` tinyint(1) NOT NULL DEFAULT 1
    COMMENT '0 = masih template bawaan layanan baru; 1 = sudah disimpan staf' AFTER `format_nomor`;

-- Untuk membatalkan migrasi ini:
-- ALTER TABLE `template_surat` DROP COLUMN `is_diatur`;
