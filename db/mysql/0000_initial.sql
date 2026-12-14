CREATE TABLE IF NOT EXISTS settings (
  id VARCHAR(200) PRIMARY KEY,
  data LONGTEXT NOT NULL,
  version INT UNSIGNED NOT NULL DEFAULT 1,
  updated_at VARCHAR(40) NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;
-- statement-breakpoint
CREATE TABLE IF NOT EXISTS entries (
  id VARCHAR(200) PRIMARY KEY,
  collection VARCHAR(20) NOT NULL,
  slug VARCHAR(200),
  data LONGTEXT NOT NULL,
  status VARCHAR(16) NOT NULL DEFAULT 'draft',
  sort_order INT NOT NULL DEFAULT 0,
  version INT UNSIGNED NOT NULL DEFAULT 1,
  updated_at VARCHAR(40) NOT NULL,
  UNIQUE KEY entry_slug_unique (collection, slug),
  KEY entries_list (collection, status, sort_order, updated_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;
-- statement-breakpoint
CREATE TABLE IF NOT EXISTS media (
  id VARCHAR(90) PRIMARY KEY,
  name VARCHAR(200) NOT NULL,
  mime VARCHAR(40) NOT NULL,
  size INT UNSIGNED NOT NULL,
  created_at VARCHAR(40) NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;
-- statement-breakpoint
CREATE TABLE IF NOT EXISTS app_meta (
  `key` VARCHAR(100) PRIMARY KEY,
  value VARCHAR(255) NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;
-- statement-breakpoint
CREATE TABLE IF NOT EXISTS admins (
  id VARCHAR(36) PRIMARY KEY,
  login VARCHAR(200) COLLATE utf8mb4_unicode_ci NOT NULL UNIQUE,
  password_hash VARCHAR(255) NOT NULL,
  created_at VARCHAR(40) NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;
-- statement-breakpoint
CREATE TABLE IF NOT EXISTS sessions (
  token_hash CHAR(64) PRIMARY KEY,
  admin_id VARCHAR(36) NOT NULL,
  expires_at BIGINT UNSIGNED NOT NULL,
  created_at BIGINT UNSIGNED NOT NULL,
  CONSTRAINT teater_session_admin FOREIGN KEY (admin_id) REFERENCES admins(id) ON DELETE CASCADE,
  KEY sessions_expiry (expires_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;
-- statement-breakpoint
CREATE TABLE IF NOT EXISTS login_limits (
  `key` VARCHAR(80) PRIMARY KEY,
  attempts INT UNSIGNED NOT NULL,
  reset_at BIGINT UNSIGNED NOT NULL,
  KEY login_limits_expiry (reset_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;
-- statement-breakpoint
CREATE TABLE IF NOT EXISTS site_transfers (
  id VARCHAR(36) PRIMARY KEY,
  admin_id VARCHAR(36) NOT NULL,
  kind VARCHAR(12) NOT NULL CHECK (kind IN ('backup','restore')),
  status VARCHAR(20) NOT NULL,
  message VARCHAR(400) NOT NULL,
  summary TEXT,
  expected_revision CHAR(64),
  safety_id VARCHAR(36),
  active_slot INT CHECK (active_slot=1 OR active_slot IS NULL),
  created_at VARCHAR(40) NOT NULL,
  expires_at BIGINT UNSIGNED NOT NULL,
  CONSTRAINT teater_transfer_admin FOREIGN KEY (admin_id) REFERENCES admins(id) ON DELETE CASCADE,
  UNIQUE KEY site_transfers_one_active (active_slot),
  KEY site_transfers_owner (admin_id, created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;
-- statement-breakpoint
INSERT INTO app_meta (`key`,value) VALUES
  ('cms_generation',REPLACE(UUID(),'-','')), ('cms_write_lock','1'), ('auth_write_lock','1')
ON DUPLICATE KEY UPDATE value=app_meta.value;
