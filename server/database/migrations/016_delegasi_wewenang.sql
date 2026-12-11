-- Migrasi 016: delegasi wewenang sementara (masukan UAT 11 Desember 2026, keputusan pengguna 11 Desember 2026)
-- Pejabat yang sedang dinas luar atau cuti menunjuk bawahannya untuk sementara memproses antrean surat jabatannya
-- (paraf, tanda tangan, Mengetahui, kembalikan, tolak), TANPA memberikan akunnya. Pengganti login dengan akunnya
-- sendiri dan bertindak "sebagai Plh." jabatan itu. Surat yang terbit tetap mencetak nama penanda tangan biasa.
-- Aturan (dijalankan server, bukan database):
-- - Penerima harus jabatan di bawah pemberi: Dekan > Wakil Dekan I = Wakil Dekan II > Kepala Kantor >
--   Kepala Seksi Umum & Akademik > Staf Akademik. Tidak boleh ke jabatan setingkat atau di atasnya.
-- - Alasan wajib. Masa berlaku mulai..selesai; bisa dicabut lebih awal. Satu jabatan boleh punya lebih dari
--   satu delegasi aktif.
-- - Penerima yang juga berhalangan boleh mendelegasikan lagi ke bawahannya (induk_id = delegasi asal).
-- - Dibuat oleh pejabat itu sendiri, penerima delegasi (untuk delegasi lanjutan), Dekan, atau admin akun
--   (server/src/config/aksesAkunPejabat.js); admin tidak boleh membuat delegasi untuk dirinya sendiri.
-- 1. Tabel delegasi_wewenang. Baris tidak pernah dihapus (jejak audit); pencabutan mengisi dicabut_at.
-- 2. persetujuan.delegasi_id: terisi bila paraf/keputusan dilakukan pengganti. pimpinan_id = akun pengganti
--    (yang benar-benar bertindak), role_pimpinan = jabatan yang diwakili.
--
-- Hanya menambah tabel dan satu kolom boleh-kosong; data lama tidak berubah. Aman dijalankan lebih dari sekali.
-- Butuh MariaDB 10.0.2 atau lebih baru (XAMPP memakai MariaDB 10.4).
-- Jalankan di phpMyAdmin (tab SQL) pada database aplikasi, setelah migrasi 001 sampai 015.

SET NAMES utf8mb4;

-- 1. Delegasi wewenang.
CREATE TABLE IF NOT EXISTS `delegasi_wewenang` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `peran` enum('kasi','kakor','wadek1','wadek2','dekan') NOT NULL COMMENT 'Jabatan yang wewenangnya didelegasikan',
  `pemberi_id` int(11) NOT NULL COMMENT 'Akun yang mendelegasikan (pejabat itu, atau penerima delegasi induk)',
  `penerima_id` int(11) NOT NULL COMMENT 'Akun pengganti; harus berjabatan di bawah pemberi',
  `induk_id` int(11) DEFAULT NULL COMMENT 'Delegasi asal bila ini delegasi lanjutan',
  `alasan` varchar(255) NOT NULL COMMENT 'Misalnya dinas luar atau cuti',
  `mulai` datetime NOT NULL,
  `selesai` datetime NOT NULL,
  `dibuat_oleh` int(11) NOT NULL COMMENT 'Pemberi sendiri, Dekan, atau admin akun',
  `dicabut_at` datetime DEFAULT NULL,
  `dicabut_oleh` int(11) DEFAULT NULL,
  `created_at` timestamp NOT NULL DEFAULT current_timestamp(),
  PRIMARY KEY (`id`),
  KEY `delegasi_penerima_aktif` (`penerima_id`, `peran`, `mulai`, `selesai`),
  KEY `pemberi_id` (`pemberi_id`),
  KEY `induk_id` (`induk_id`),
  KEY `dibuat_oleh` (`dibuat_oleh`),
  KEY `dicabut_oleh` (`dicabut_oleh`),
  CONSTRAINT `delegasi_wewenang_ibfk_1` FOREIGN KEY (`pemberi_id`) REFERENCES `users` (`id`),
  CONSTRAINT `delegasi_wewenang_ibfk_2` FOREIGN KEY (`penerima_id`) REFERENCES `users` (`id`),
  CONSTRAINT `delegasi_wewenang_ibfk_3` FOREIGN KEY (`induk_id`) REFERENCES `delegasi_wewenang` (`id`),
  CONSTRAINT `delegasi_wewenang_ibfk_4` FOREIGN KEY (`dibuat_oleh`) REFERENCES `users` (`id`),
  CONSTRAINT `delegasi_wewenang_ibfk_5` FOREIGN KEY (`dicabut_oleh`) REFERENCES `users` (`id`),
  CONSTRAINT `delegasi_wewenang_masa` CHECK (`selesai` > `mulai`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

-- 2. Penanda tindakan pengganti pada catatan persetujuan.
ALTER TABLE `persetujuan`
  ADD COLUMN IF NOT EXISTS `delegasi_id` int(11) DEFAULT NULL COMMENT 'Terisi bila dilakukan pengganti (Plh.)' AFTER `role_pimpinan`;

ALTER TABLE `persetujuan`
  ADD CONSTRAINT `persetujuan_delegasi_fk` FOREIGN KEY IF NOT EXISTS (`delegasi_id`)
    REFERENCES `delegasi_wewenang` (`id`);

-- Untuk membatalkan migrasi ini (catatan "sebagai Plh." pada persetujuan ikut hilang):
-- ALTER TABLE `persetujuan` DROP FOREIGN KEY `persetujuan_delegasi_fk`;
-- ALTER TABLE `persetujuan` DROP COLUMN `delegasi_id`;
-- DROP TABLE IF EXISTS `delegasi_wewenang`;
