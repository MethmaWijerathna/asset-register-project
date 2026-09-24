ALTER TABLE members ADD COLUMN IF NOT EXISTS recovery_enabled boolean NOT NULL DEFAULT true;
ALTER TABLE audit ADD COLUMN IF NOT EXISTS subject_id uuid REFERENCES members(id);
ALTER TABLE audit ADD COLUMN IF NOT EXISTS reason text;
INSERT INTO schema_versions(version) VALUES (3) ON CONFLICT DO NOTHING;
