SET NAMES utf8mb4;

ALTER TABLE `users`
  MODIFY `role` enum('mahasiswa','staf','kasi','kakor','wadek1','dekan') NOT NULL;

ALTER TABLE `pengajuan`
  MODIFY `status` enum('diajukan','perlu_perbaikan','diverifikasi','pending_kasi','pending_kakor','pending_wadek1','pending_dekan','disetujui','ditolak') DEFAULT 'diajukan';

ALTER TABLE `persetujuan`
  MODIFY `role_pimpinan` enum('kasi','kakor','wadek1','dekan') NOT NULL;

ALTER TABLE `penanda_tangan`
  ADD COLUMN IF NOT EXISTS `peran` enum('kasi','kakor','wadek1','dekan') DEFAULT NULL
    COMMENT 'Peran akun yang menyetujui surat atas jabatan ini' AFTER `jabatan`;

UPDATE `penanda_tangan` SET `peran` = 'kasi' WHERE `peran` IS NULL AND `jabatan` = 'Kepala Seksi Umum & Akademik';
UPDATE `penanda_tangan` SET `peran` = 'kakor' WHERE `peran` IS NULL AND `jabatan` = 'Kepala Kantor Sekretariat';
UPDATE `penanda_tangan` SET `peran` = 'wadek1' WHERE `peran` IS NULL AND `jabatan` = 'Wakil Dekan I';
UPDATE `penanda_tangan` SET `peran` = 'dekan' WHERE `peran` IS NULL AND `jabatan` = 'Dekan';

ALTER TABLE `jenis_layanan`
  ADD COLUMN IF NOT EXISTS `jenis_ttd` enum('menandatangani','mengetahui') NOT NULL DEFAULT 'menandatangani'
    COMMENT 'mengetahui = pejabat hanya Mengetahui; penanda tangan utama dokumen adalah mahasiswa' AFTER `atas_nama`;

UPDATE `jenis_layanan` SET `jenis_ttd` = 'mengetahui' WHERE `kode_layanan` = 'TIDAK-BEASISWA';

ALTER TABLE `surat_resmi`
  ADD COLUMN IF NOT EXISTS `posisi_qr` longtext DEFAULT NULL CHECK (`posisi_qr` IS NULL OR json_valid(`posisi_qr`)) AFTER `qr_code_path`;
