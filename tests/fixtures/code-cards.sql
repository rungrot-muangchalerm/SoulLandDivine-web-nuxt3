CREATE TABLE `character_card_templates` (
  `id` varchar(36) NOT NULL,
  `name` varchar(100) NOT NULL,
  `definition_json` longtext NOT NULL,
  `created_by` varchar(100) NOT NULL,
  `created_at` datetime NOT NULL DEFAULT current_timestamp(),
  `updated_at` datetime NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp(),
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;
CREATE TABLE `character_card_batches` (
  `id` varchar(36) NOT NULL,
  `template_id` varchar(36) NOT NULL,
  `name` varchar(100) NOT NULL,
  `quantity` int(11) NOT NULL,
  `snapshot_json` longtext NOT NULL,
  `created_by` varchar(100) NOT NULL,
  `created_at` datetime NOT NULL DEFAULT current_timestamp(),
  PRIMARY KEY (`id`),
  KEY `ix_card_batch_template` (`template_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;
CREATE TABLE `character_card_codes` (
  `id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  `batch_id` varchar(36) NOT NULL,
  `code_hash` char(64) CHARACTER SET ascii COLLATE ascii_bin NULL,
  `code_ciphertext` varchar(256) NULL,
  `code_text` varchar(33) CHARACTER SET ascii COLLATE ascii_bin NULL,
  UNIQUE KEY `uq_card_code_text` (`code_text`),
  `status` varchar(16) NOT NULL DEFAULT 'ready',
  `reward_string` text NOT NULL,
  `snapshot_json` longtext NOT NULL,
  `redeemed_uid` int(10) unsigned DEFAULT NULL,
  `redeemed_at` datetime DEFAULT NULL,
  `email_uid` bigint(20) unsigned DEFAULT NULL,
  `created_at` datetime NOT NULL DEFAULT current_timestamp(),
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_card_code_hash` (`code_hash`),
  KEY `ix_card_code_batch` (`batch_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;
