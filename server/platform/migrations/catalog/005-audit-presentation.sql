ALTER TABLE audit ADD COLUMN IF NOT EXISTS reason text;
ALTER TABLE audit ADD COLUMN IF NOT EXISTS presentation jsonb NOT NULL DEFAULT '{}';
CREATE INDEX IF NOT EXISTS audit_instance_newest ON audit(instance_id,created_at DESC,id DESC);
INSERT INTO schema_versions(version) VALUES(5) ON CONFLICT DO NOTHING;
