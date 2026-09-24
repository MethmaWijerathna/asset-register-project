CREATE TABLE IF NOT EXISTS recovery_proofs (
 token_hash text PRIMARY KEY,
 instance_id uuid NOT NULL REFERENCES instances(id),
 issuer text NOT NULL,
 subject text NOT NULL,
 expires_at timestamptz NOT NULL,
 claimed_at timestamptz,
 created_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE (issuer, subject)
);

CREATE INDEX IF NOT EXISTS recovery_proofs_expiry_idx ON recovery_proofs(expires_at);
INSERT INTO schema_versions(version) VALUES (3) ON CONFLICT DO NOTHING;
