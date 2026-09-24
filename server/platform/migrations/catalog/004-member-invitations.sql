CREATE TABLE IF NOT EXISTS identity_bindings (
 issuer text NOT NULL,
 subject text NOT NULL,
 instance_id uuid NOT NULL REFERENCES instances(id),
 state text NOT NULL DEFAULT 'active' CHECK (state IN ('pending','active')),
 created_at timestamptz NOT NULL DEFAULT now(),
 updated_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY (issuer, subject)
);

ALTER TABLE sessions ADD COLUMN IF NOT EXISTS verified_email text;

INSERT INTO identity_bindings(issuer,subject,instance_id,state)
SELECT issuer,subject,id,'active' FROM instances
ON CONFLICT (issuer,subject) DO NOTHING;

CREATE TABLE IF NOT EXISTS invitation_routes (
 token_hash text PRIMARY KEY,
 instance_id uuid NOT NULL REFERENCES instances(id),
 expires_at timestamptz NOT NULL,
 accepted_at timestamptz,
 created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS invitation_continuations (
 continuation_hash text PRIMARY KEY,
 token_hash text NOT NULL REFERENCES invitation_routes(token_hash),
 expires_at timestamptz NOT NULL,
 consumed_at timestamptz,
 created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS invitation_routes_expiry_idx ON invitation_routes(expires_at);
CREATE INDEX IF NOT EXISTS invitation_continuations_expiry_idx ON invitation_continuations(expires_at);
INSERT INTO schema_versions(version) VALUES (4) ON CONFLICT DO NOTHING;
