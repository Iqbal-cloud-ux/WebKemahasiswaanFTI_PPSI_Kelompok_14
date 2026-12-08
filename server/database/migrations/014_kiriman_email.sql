-- Migrasi 014: antrean dan catatan email notifikasi pengajuan (keputusan pengguna, 8 Desember 2026)
-- Saat status pengajuan menjadi Selesai (disetujui), Perlu Perbaikan, atau Ditolak, satu baris dibuat di sini
-- dalam transaksi yang sama dengan perubahan status. Setelah transaksi tersimpan, server mengirim emailnya ke
-- users.email_notifikasi (tidak pernah ke email resmi Unand). Bila pengiriman gagal, status pengajuan tetap
-- tersimpan; server mencoba lagi sampai 3 kali, lalu baris ditandai gagal.
-- Isi email tidak disimpan (bisa dibentuk ulang dari pengajuan); alamat_tujuan diisi saat email dikirim.
--
-- Butuh migrasi 013 (kolom users.email_notifikasi). Aman dijalankan lebih dari sekali.
-- Jalankan di phpMyAdmin (tab SQL) pada database aplikasi, setelah migrasi 001 sampai 013.

SET NAMES utf8mb4;

CREATE TABLE IF NOT EXISTS `kiriman_email` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `pengajuan_id` int(11) NOT NULL,
  `user_id` int(11) NOT NULL COMMENT 'Mahasiswa penerima',
  `status_pengajuan` varchar(30) NOT NULL COMMENT 'Status baru pengajuan yang diberitahukan (disetujui, perlu_perbaikan, ditolak)',
  `status` enum('menunggu','terkirim','gagal','dilewati') NOT NULL DEFAULT 'menunggu',
  `percobaan` tinyint(3) unsigned NOT NULL DEFAULT 0,
  `alamat_tujuan` varchar(100) DEFAULT NULL COMMENT 'email_notifikasi saat email dikirim',
  `keterangan` varchar(255) DEFAULT NULL COMMENT 'Alasan gagal atau dilewati (tanpa kata sandi SMTP)',
  `created_at` timestamp NOT NULL DEFAULT current_timestamp(),
  `diproses_at` datetime DEFAULT NULL COMMENT 'Waktu percobaan terakhir',
  PRIMARY KEY (`id`),
  KEY `kiriman_email_antrean` (`status`, `percobaan`, `id`),
  KEY `pengajuan_id` (`pengajuan_id`),
  KEY `user_id` (`user_id`),
  CONSTRAINT `kiriman_email_ibfk_1` FOREIGN KEY (`pengajuan_id`) REFERENCES `pengajuan` (`id`) ON DELETE CASCADE,
  CONSTRAINT `kiriman_email_ibfk_2` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

-- Untuk membatalkan migrasi ini (hapus tabel beserta isinya):
-- DROP TABLE IF EXISTS `kiriman_email`;
