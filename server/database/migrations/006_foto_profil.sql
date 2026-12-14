SET NAMES utf8mb4;

ALTER TABLE `users`
  ADD COLUMN IF NOT EXISTS `foto_profil` mediumtext DEFAULT NULL AFTER `no_hp`;
