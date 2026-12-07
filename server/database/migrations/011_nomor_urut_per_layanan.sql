-- Migrasi 011: nomor urut surat terpisah untuk setiap jenis layanan
-- Alasan (keputusan pengguna, 7 Desember 2026; menggantikan keputusan 25 November 2026 di migrasi 005):
-- setiap jenis surat punya urutan nomornya sendiri, mulai dari 1 setiap tahun. Surat Keterangan Aktif Kuliah
-- yang terbit banyak tidak lagi menaikkan nomor Surat Keterangan Lulus.
--
-- Data lama: setiap layanan melanjutkan dari nomor bersama terakhir (tabel nomor_surat_urut) pada tahun yang
-- sama, agar nomor baru tidak mungkin sama dengan nomor surat yang sudah terbit. Tabel nomor_surat_urut tidak
-- dipakai lagi oleh kode, tetapi dibiarkan sebagai catatan.
--
-- Butuh MariaDB 10.0.2 atau lebih baru. Aman dijalankan lebih dari sekali. Jalankan setelah migrasi 010.

SET NAMES utf8mb4;

CREATE TABLE IF NOT EXISTS `nomor_urut_layanan` (
  `jenis_layanan_id` int(11) NOT NULL,
  `tahun` smallint(4) NOT NULL,
  `nomor_terakhir` int(11) NOT NULL DEFAULT 0 COMMENT 'Nomor urut terakhir layanan ini yang sudah dipakai pada tahun itu',
  `updated_at` timestamp NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp(),
  PRIMARY KEY (`jenis_layanan_id`, `tahun`),
  CONSTRAINT `nomor_urut_layanan_ibfk_1` FOREIGN KEY (`jenis_layanan_id`) REFERENCES `jenis_layanan` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

-- Salin nomor bersama ke setiap layanan (INSERT IGNORE: baris yang sudah ada tidak ditimpa).
INSERT IGNORE INTO `nomor_urut_layanan` (`jenis_layanan_id`, `tahun`, `nomor_terakhir`)
SELECT j.id, n.tahun, n.nomor_terakhir
FROM `jenis_layanan` j CROSS JOIN `nomor_surat_urut` n;

-- Untuk membatalkan migrasi ini:
-- DROP TABLE `nomor_urut_layanan`;
