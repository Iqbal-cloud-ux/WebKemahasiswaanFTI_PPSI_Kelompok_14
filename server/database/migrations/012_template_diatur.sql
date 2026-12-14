SET NAMES utf8mb4;

ALTER TABLE `template_surat`
  ADD COLUMN IF NOT EXISTS `is_diatur` tinyint(1) NOT NULL DEFAULT 1
    COMMENT '0 = masih template bawaan layanan baru; 1 = sudah disimpan staf' AFTER `format_nomor`;
