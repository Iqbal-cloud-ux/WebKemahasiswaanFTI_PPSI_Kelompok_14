-- Migrasi 015: peran Wakil Dekan II (wadek2), disiapkan untuk jaga-jaga
-- Alasan (keputusan pengguna, 9 Desember 2026): bila FTI menetapkan Wakil Dekan II sebagai penandatangan
-- surat tertentu (misalnya Pengembalian UKT), Dekan cukup membuat akun Wakil Dekan II dan Staf Akademik
-- menunjuknya sebagai penanda tangan layanan, tanpa mengubah kode. Selama belum ada akun berperan wadek2,
-- peran ini tidak dipakai di alur mana pun.
-- Alur persetujuan sama dengan surat yang ditandatangani Wakil Dekan I: paraf Kepala Kantor, lalu tanda
-- tangan Wakil Dekan II. Wakil Dekan II tidak ikut memaraf surat yang ditandatangani Dekan
-- (server/src/utils/rantaiPersetujuan.js).
-- 1. users.role: nilai 'wadek2'.
-- 2. pengajuan.status: 'pending_wadek2'; persetujuan.role_pimpinan: 'wadek2'.
-- 3. penanda_tangan.peran: 'wadek2'.
--
-- Hanya menambah nilai ENUM; data lama tidak berubah. Aman dijalankan lebih dari sekali. Jalankan setelah migrasi 014.

SET NAMES utf8mb4;

-- 1. Peran akun.
ALTER TABLE `users`
  MODIFY `role` enum('mahasiswa','staf','kasi','kakor','wadek1','wadek2','dekan') NOT NULL;

-- 2. Status tunggu dan catatan persetujuan untuk Wakil Dekan II.
ALTER TABLE `pengajuan`
  MODIFY `status` enum('diajukan','perlu_perbaikan','diverifikasi','pending_kasi','pending_kakor','pending_wadek1','pending_wadek2','pending_dekan','disetujui','ditolak') DEFAULT 'diajukan';

ALTER TABLE `persetujuan`
  MODIFY `role_pimpinan` enum('kasi','kakor','wadek1','wadek2','dekan') NOT NULL;

-- 3. Peran persetujuan penanda tangan.
ALTER TABLE `penanda_tangan`
  MODIFY `peran` enum('kasi','kakor','wadek1','wadek2','dekan') DEFAULT NULL
    COMMENT 'Peran akun yang menyetujui surat atas jabatan ini';

-- Untuk membatalkan migrasi ini, ubah atau hapus dulu akun berperan 'wadek2', pengajuan berstatus
-- 'pending_wadek2', persetujuan ber-role 'wadek2', dan penanda tangan berperan 'wadek2', lalu:
-- ALTER TABLE `penanda_tangan` MODIFY `peran` enum('kasi','kakor','wadek1','dekan') DEFAULT NULL COMMENT 'Peran akun yang menyetujui surat atas jabatan ini';
-- ALTER TABLE `persetujuan` MODIFY `role_pimpinan` enum('kasi','kakor','wadek1','dekan') NOT NULL;
-- ALTER TABLE `pengajuan` MODIFY `status` enum('diajukan','perlu_perbaikan','diverifikasi','pending_kasi','pending_kakor','pending_wadek1','pending_dekan','disetujui','ditolak') DEFAULT 'diajukan';
-- ALTER TABLE `users` MODIFY `role` enum('mahasiswa','staf','kasi','kakor','wadek1','dekan') NOT NULL;
