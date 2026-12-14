SET NAMES utf8mb4;

ALTER TABLE `users`
  ADD COLUMN IF NOT EXISTS `jenjang` varchar(10) DEFAULT NULL COMMENT 'Jenjang studi mahasiswa, misalnya S1' AFTER `prodi`,
  ADD COLUMN IF NOT EXISTS `angkatan` smallint(4) DEFAULT NULL COMMENT 'Tahun masuk mahasiswa, misalnya 2023' AFTER `jenjang`;
