INSERT INTO app_meta (key,value) VALUES ('cms_generation',lower(hex(randomblob(16))));
CREATE TABLE site_transfers (
 id TEXT PRIMARY KEY,
 admin_id TEXT NOT NULL REFERENCES admins(id) ON DELETE CASCADE,
 kind TEXT NOT NULL CHECK(kind IN ('backup','restore')),
 status TEXT NOT NULL,
 message TEXT NOT NULL,
 summary TEXT,
 expected_revision TEXT,
 safety_id TEXT,
 active_slot INTEGER CHECK(active_slot=1 OR active_slot IS NULL),
 created_at TEXT NOT NULL,
 expires_at INTEGER NOT NULL
);
CREATE UNIQUE INDEX site_transfers_one_active ON site_transfers(active_slot) WHERE active_slot=1;
CREATE INDEX site_transfers_owner ON site_transfers(admin_id,created_at);
