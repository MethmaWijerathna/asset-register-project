ALTER TABLE members ADD COLUMN IF NOT EXISTS display_name text;
ALTER TABLE members ADD COLUMN IF NOT EXISTS email text;
ALTER TABLE members ADD COLUMN IF NOT EXISTS version integer NOT NULL DEFAULT 1;
ALTER TABLE members ADD COLUMN IF NOT EXISTS deactivated_at timestamptz;

CREATE UNIQUE INDEX IF NOT EXISTS members_email_unique ON members(lower(email)) WHERE email IS NOT NULL;

CREATE TABLE IF NOT EXISTS invitations (
 id uuid PRIMARY KEY,
 operation_id uuid NOT NULL UNIQUE,
 inviter_id uuid NOT NULL REFERENCES members(id),
 display_name text NOT NULL,
 email text NOT NULL,
 token_hash text NOT NULL UNIQUE,
 expires_at timestamptz NOT NULL,
 accepted_at timestamptz,
 accepted_member_id uuid REFERENCES members(id),
 version integer NOT NULL DEFAULT 1,
 created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE audit ADD COLUMN IF NOT EXISTS details jsonb;
INSERT INTO schema_versions(version) VALUES (4) ON CONFLICT DO NOTHING;
