SET NAMES utf8mb4;

ALTER TABLE `config_tte`
  ADD COLUMN IF NOT EXISTS `user_id` int(11) DEFAULT NULL
    COMMENT 'Akun pejabat pemilik konfigurasi (kasi, kakor, wadek1, dekan)' AFTER `id`;

ALTER TABLE `config_tte`
  ADD UNIQUE KEY IF NOT EXISTS `config_tte_user_id` (`user_id`);

ALTER TABLE `config_tte`
  ADD CONSTRAINT `config_tte_user_fk` FOREIGN KEY IF NOT EXISTS (`user_id`)
    REFERENCES `users` (`id`) ON DELETE CASCADE;

SET @dekan_id := (SELECT `id` FROM `users` WHERE `role` = 'dekan' AND `is_active` = 1 ORDER BY `id` LIMIT 1);

UPDATE `config_tte`
SET `user_id` = @dekan_id
WHERE `user_id` IS NULL
  AND @dekan_id IS NOT NULL
  AND NOT EXISTS (
    SELECT 1 FROM (SELECT `user_id` FROM `config_tte` WHERE `user_id` IS NOT NULL) AS `pemilik`
    WHERE `pemilik`.`user_id` = @dekan_id
  )
ORDER BY `id` DESC
LIMIT 1;
