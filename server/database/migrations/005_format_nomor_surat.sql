SET NAMES utf8mb4;

ALTER TABLE `template_surat`
  ADD COLUMN IF NOT EXISTS `format_nomor` varchar(150) DEFAULT NULL
    COMMENT 'Format nomor surat; penanda {urut}, {tahun}, {bulan} (Romawi)' AFTER `footer_surat`;

CREATE TABLE IF NOT EXISTS `nomor_surat_urut` (
  `tahun` smallint(4) NOT NULL,
  `nomor_terakhir` int(11) NOT NULL DEFAULT 0 COMMENT 'Nomor urut terakhir yang sudah dipakai pada tahun itu',
  `updated_at` timestamp NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp(),
  PRIMARY KEY (`tahun`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;
