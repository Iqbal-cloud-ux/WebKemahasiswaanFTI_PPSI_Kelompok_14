SET NAMES utf8mb4;

ALTER TABLE `surat_resmi`
  ADD COLUMN IF NOT EXISTS `status_draf` enum('dibuat','dikembalikan','diteruskan','terbit') NOT NULL DEFAULT 'dibuat' AFTER `pengajuan_id`,
  ADD COLUMN IF NOT EXISTS `isi_draf` longtext DEFAULT NULL COMMENT 'Isi surat setelah variabel template diganti; bisa disunting staf' AFTER `status_draf`,
  ADD COLUMN IF NOT EXISTS `file_draf_path` varchar(255) DEFAULT NULL COMMENT 'PDF pratinjau draf di uploads/letters/' AFTER `isi_draf`,
  ADD COLUMN IF NOT EXISTS `updated_at` timestamp NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp();

ALTER TABLE `persetujuan`
  MODIFY `status` enum('approved','rejected','returned') NOT NULL;

ALTER TABLE `berkas_pengajuan`
  ADD COLUMN IF NOT EXISTS `status_verifikasi` enum('belum_diperiksa','sesuai','tidak_sesuai') NOT NULL DEFAULT 'belum_diperiksa',
  ADD COLUMN IF NOT EXISTS `catatan_verifikasi` text DEFAULT NULL;

ALTER TABLE `users`
  ADD COLUMN IF NOT EXISTS `is_active` tinyint(1) NOT NULL DEFAULT 1 AFTER `no_hp`;
