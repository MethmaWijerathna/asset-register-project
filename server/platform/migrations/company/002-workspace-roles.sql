ALTER TABLE members DROP CONSTRAINT IF EXISTS members_role_check;
ALTER TABLE members ADD CONSTRAINT members_role_check CHECK (role IN ('company_admin','employee'));
INSERT INTO schema_versions(version) VALUES (2) ON CONFLICT DO NOTHING;
