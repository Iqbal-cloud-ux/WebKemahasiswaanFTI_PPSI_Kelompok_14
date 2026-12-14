SET NAMES utf8mb4;

CREATE TABLE IF NOT EXISTS `nomor_urut_layanan` (
  `jenis_layanan_id` int(11) NOT NULL,
  `tahun` smallint(4) NOT NULL,
  `nomor_terakhir` int(11) NOT NULL DEFAULT 0 COMMENT 'Nomor urut terakhir layanan ini yang sudah dipakai pada tahun itu',
  `updated_at` timestamp NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp(),
  PRIMARY KEY (`jenis_layanan_id`, `tahun`),
  CONSTRAINT `nomor_urut_layanan_ibfk_1` FOREIGN KEY (`jenis_layanan_id`) REFERENCES `jenis_layanan` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

INSERT IGNORE INTO `nomor_urut_layanan` (`jenis_layanan_id`, `tahun`, `nomor_terakhir`)
SELECT j.id, n.tahun, n.nomor_terakhir
FROM `jenis_layanan` j CROSS JOIN `nomor_surat_urut` n;
