SET NAMES utf8mb4;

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

ALTER TABLE `persetujuan`
  ADD COLUMN IF NOT EXISTS `delegasi_id` int(11) DEFAULT NULL COMMENT 'Terisi bila dilakukan pengganti (Plh.)' AFTER `role_pimpinan`;

ALTER TABLE `persetujuan`
  ADD CONSTRAINT `persetujuan_delegasi_fk` FOREIGN KEY IF NOT EXISTS (`delegasi_id`)
    REFERENCES `delegasi_wewenang` (`id`);
