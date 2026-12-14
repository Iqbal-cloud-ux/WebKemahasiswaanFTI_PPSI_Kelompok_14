SET NAMES utf8mb4;

ALTER TABLE `users`
  ADD COLUMN IF NOT EXISTS `tgl_lulus` date DEFAULT NULL COMMENT 'Tanggal mahasiswa ditandai lulus; akun ditutup 30 hari setelahnya' AFTER `angkatan`,
  ADD COLUMN IF NOT EXISTS `tambahan_semester` tinyint(3) unsigned NOT NULL DEFAULT 0 COMMENT 'Perpanjangan batas 14 semester, misalnya karena cuti' AFTER `tgl_lulus`;
