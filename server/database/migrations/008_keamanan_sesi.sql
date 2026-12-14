SET NAMES utf8mb4;

ALTER TABLE `users`
  ADD COLUMN IF NOT EXISTS `wajib_ganti_sandi` tinyint(1) NOT NULL DEFAULT 0 COMMENT '1 = harus mengganti kata sandi sementara sebelum memakai sistem' AFTER `password`,
  ADD COLUMN IF NOT EXISTS `versi_token` int(10) unsigned NOT NULL DEFAULT 0 COMMENT 'Naik saat logout atau kata sandi berubah; token dengan versi lama ditolak' AFTER `wajib_ganti_sandi`;
