SET NAMES utf8mb4;

ALTER TABLE `users`
  MODIFY `role` enum('mahasiswa','staf','kasi','kakor','wadek1','wadek2','dekan') NOT NULL;

ALTER TABLE `pengajuan`
  MODIFY `status` enum('diajukan','perlu_perbaikan','diverifikasi','pending_kasi','pending_kakor','pending_wadek1','pending_wadek2','pending_dekan','disetujui','ditolak') DEFAULT 'diajukan';

ALTER TABLE `persetujuan`
  MODIFY `role_pimpinan` enum('kasi','kakor','wadek1','wadek2','dekan') NOT NULL;

ALTER TABLE `penanda_tangan`
  MODIFY `peran` enum('kasi','kakor','wadek1','wadek2','dekan') DEFAULT NULL
    COMMENT 'Peran akun yang menyetujui surat atas jabatan ini';
