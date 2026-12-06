-- Migrasi 009: penandatangan per jenis surat
-- Alasan (keputusan 6 Desember 2026, docs/alur-status.md "Penandatangan per jenis surat"): surat tidak
-- selalu ditandatangani Dekan. Penandatangan ditentukan per layanan, dan paraf hanya dilakukan pejabat
-- di bawah penandatangan (rantai Kepala Kantor -> Wakil Dekan I -> Dekan).
-- 1. Peran baru 'kasi' (Kepala Seksi Umum & Akademik), penandatangan Surat Aktif Kuliah Keperluan Orang Tua.
-- 2. Status 'pending_kasi' dan role_pimpinan 'kasi'.
-- 3. penanda_tangan.peran: peran akun di sistem yang menyetujui surat atas jabatan itu.
-- 4. jenis_layanan.jenis_ttd: pejabat menandatangani surat, atau hanya "Mengetahui"
--    (Pernyataan Tidak Menerima Beasiswa: mahasiswa yang menandatangani, Wakil Dekan I mengetahui).
-- 5. surat_resmi.posisi_qr: posisi QR yang dipilih pejabat penandatangan di pratinjau sebelum menyetujui.
--
-- Migrasi ini hanya menambah nilai dan kolom; kode yang memakainya dibuat bertahap. Selama kode belum
-- diubah, alur lama (paraf Kepala Kantor, paraf Wakil Dekan 1, keputusan Dekan) tetap berjalan.
-- Butuh MariaDB 10.0.2 atau lebih baru (XAMPP memakai MariaDB 10.4). Aman dijalankan lebih dari sekali.
-- Jalankan setelah migrasi 008.

SET NAMES utf8mb4;

-- 1. Peran Kepala Seksi Umum & Akademik.
ALTER TABLE `users`
  MODIFY `role` enum('mahasiswa','staf','kasi','kakor','wadek1','dekan') NOT NULL;

-- 2. Status tunggu dan catatan persetujuan untuk Kepala Seksi.
ALTER TABLE `pengajuan`
  MODIFY `status` enum('diajukan','perlu_perbaikan','diverifikasi','pending_kasi','pending_kakor','pending_wadek1','pending_dekan','disetujui','ditolak') DEFAULT 'diajukan';

ALTER TABLE `persetujuan`
  MODIFY `role_pimpinan` enum('kasi','kakor','wadek1','dekan') NOT NULL;

-- 3. Peran akun yang menyetujui surat atas jabatan penanda tangan. Kosong = belum diatur staf;
--    draf layanan yang memakai penanda tangan ini tidak bisa diteruskan sampai diatur.
ALTER TABLE `penanda_tangan`
  ADD COLUMN IF NOT EXISTS `peran` enum('kasi','kakor','wadek1','dekan') DEFAULT NULL
    COMMENT 'Peran akun yang menyetujui surat atas jabatan ini' AFTER `jabatan`;

-- Isi peran untuk penanda tangan yang jabatannya sama persis dengan jabatan di contoh surat resmi.
-- Hanya mengisi yang masih kosong; penanda tangan lain diatur Staf Akademik lewat aplikasi.
UPDATE `penanda_tangan` SET `peran` = 'kasi' WHERE `peran` IS NULL AND `jabatan` = 'Kepala Seksi Umum & Akademik';
UPDATE `penanda_tangan` SET `peran` = 'kakor' WHERE `peran` IS NULL AND `jabatan` = 'Kepala Kantor Sekretariat';
UPDATE `penanda_tangan` SET `peran` = 'wadek1' WHERE `peran` IS NULL AND `jabatan` = 'Wakil Dekan I';
UPDATE `penanda_tangan` SET `peran` = 'dekan' WHERE `peran` IS NULL AND `jabatan` = 'Dekan';

-- 4. Jenis tanda tangan pejabat pada surat layanan ini.
ALTER TABLE `jenis_layanan`
  ADD COLUMN IF NOT EXISTS `jenis_ttd` enum('menandatangani','mengetahui') NOT NULL DEFAULT 'menandatangani'
    COMMENT 'mengetahui = pejabat hanya Mengetahui; penanda tangan utama dokumen adalah mahasiswa' AFTER `atas_nama`;

UPDATE `jenis_layanan` SET `jenis_ttd` = 'mengetahui' WHERE `kode_layanan` = 'TIDAK-BEASISWA';

-- 5. Posisi QR (JSON: { "halaman": 1, "x": 0, "y": 0, "ukuran": 0 }, dalam satuan titik PDF).
--    Kosong = posisi bawaan (ruang [[ttd]] pada template, atau kolom pejabat pada formulir pindaian).
ALTER TABLE `surat_resmi`
  ADD COLUMN IF NOT EXISTS `posisi_qr` longtext DEFAULT NULL CHECK (`posisi_qr` IS NULL OR json_valid(`posisi_qr`)) AFTER `qr_code_path`;

-- Untuk membatalkan migrasi ini (kolom baru beserta isinya ikut terhapus). Ubah atau hapus dulu akun
-- berperan 'kasi', pengajuan berstatus 'pending_kasi', dan persetujuan ber-role 'kasi' sebelum MODIFY.
-- ALTER TABLE `surat_resmi` DROP COLUMN `posisi_qr`;
-- ALTER TABLE `jenis_layanan` DROP COLUMN `jenis_ttd`;
-- ALTER TABLE `penanda_tangan` DROP COLUMN `peran`;
-- ALTER TABLE `persetujuan` MODIFY `role_pimpinan` enum('kakor','wadek1','dekan') NOT NULL;
-- ALTER TABLE `pengajuan` MODIFY `status` enum('diajukan','perlu_perbaikan','diverifikasi','pending_kakor','pending_wadek1','pending_dekan','disetujui','ditolak') DEFAULT 'diajukan';
-- ALTER TABLE `users` MODIFY `role` enum('mahasiswa','staf','kakor','wadek1','dekan') NOT NULL;
