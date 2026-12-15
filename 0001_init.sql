PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS licenses (
  id TEXT PRIMARY KEY,
  key_hash TEXT NOT NULL UNIQUE,
  created_at TEXT NOT NULL,
  created_by TEXT NOT NULL DEFAULT 'admin',
  redeemed_at TEXT,
  redeemed_installation_hash TEXT,
  revoked_at TEXT
);

CREATE TABLE IF NOT EXISTS activations (
  id TEXT PRIMARY KEY,
  license_id TEXT NOT NULL UNIQUE REFERENCES licenses(id) ON DELETE CASCADE,
  installation_hash TEXT NOT NULL,
  activation_token_hash TEXT NOT NULL UNIQUE,
  platform TEXT NOT NULL,
  activated_at TEXT NOT NULL,
  last_validated_at TEXT,
  revoked_at TEXT
);

CREATE INDEX IF NOT EXISTS idx_licenses_created_at ON licenses(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_activations_installation_hash ON activations(installation_hash);

-- A successful activation insert consumes the matching license in the same DB transaction.
CREATE TRIGGER IF NOT EXISTS consume_license_after_activation
AFTER INSERT ON activations
BEGIN
  UPDATE licenses
  SET redeemed_at = NEW.activated_at,
      redeemed_installation_hash = NEW.installation_hash
  WHERE id = NEW.license_id AND redeemed_at IS NULL;
END;
