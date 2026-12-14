SET NAMES utf8mb4;

CREATE TABLE IF NOT EXISTS `penanda_tangan` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `nama` varchar(150) NOT NULL COMMENT 'Nama lengkap beserta gelar, sesuai yang dicetak di surat',
  `nip` varchar(30) DEFAULT NULL,
  `pangkat_golongan` varchar(100) DEFAULT NULL COMMENT 'Misalnya Penata Tk. I / III/d',
  `jabatan` varchar(150) NOT NULL COMMENT 'Jabatan yang dicetak di blok tanda tangan',
  `is_active` tinyint(1) NOT NULL DEFAULT 1,
  `created_at` timestamp NOT NULL DEFAULT current_timestamp(),
  `updated_at` timestamp NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp(),
  PRIMARY KEY (`id`),
  UNIQUE KEY `nip` (`nip`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

ALTER TABLE `jenis_layanan`
  ADD COLUMN IF NOT EXISTS `penanda_tangan_id` int(11) DEFAULT NULL AFTER `is_active`,
  ADD COLUMN IF NOT EXISTS `atas_nama` varchar(150) DEFAULT NULL COMMENT 'Misalnya a.n. Wakil Dekan I' AFTER `penanda_tangan_id`;

ALTER TABLE `jenis_layanan`
  ADD CONSTRAINT `jenis_layanan_penanda_tangan_fk` FOREIGN KEY IF NOT EXISTS (`penanda_tangan_id`)
    REFERENCES `penanda_tangan` (`id`) ON DELETE SET NULL;

ALTER TABLE `pengajuan`
  ADD COLUMN IF NOT EXISTS `data_isian` longtext DEFAULT NULL CHECK (`data_isian` IS NULL OR json_valid(`data_isian`)) AFTER `keperluan`;

ALTER TABLE `surat_resmi`
  ADD COLUMN IF NOT EXISTS `penanda_tangan` longtext DEFAULT NULL CHECK (`penanda_tangan` IS NULL OR json_valid(`penanda_tangan`)) AFTER `file_draf_path`;
