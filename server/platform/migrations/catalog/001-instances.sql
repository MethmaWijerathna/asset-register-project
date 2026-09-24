CREATE TABLE IF NOT EXISTS schema_versions (version integer PRIMARY KEY, applied_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE IF NOT EXISTS instances (
 id uuid PRIMARY KEY, company_name text NOT NULL, database_name text NOT NULL UNIQUE,
 runtime_role text NOT NULL UNIQUE, runtime_password text NOT NULL,
 operation_id uuid NOT NULL UNIQUE, issuer text NOT NULL, subject text NOT NULL,
 state text NOT NULL CHECK (state IN ('pending','failed','active')), failure_code text,
 created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE (issuer, subject)
);
CREATE TABLE IF NOT EXISTS sessions (
 token_hash text PRIMARY KEY, issuer text NOT NULL, subject text NOT NULL,
 csrf text NOT NULL, expires_at timestamptz NOT NULL, created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS oidc_attempts (
 token_hash text PRIMARY KEY, state text NOT NULL, nonce text NOT NULL, verifier text NOT NULL,
 expires_at timestamptz NOT NULL
);
CREATE TABLE IF NOT EXISTS audit (
 id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY, instance_id uuid REFERENCES instances(id),
 issuer text NOT NULL, subject text NOT NULL, action text NOT NULL, outcome text NOT NULL,
 created_at timestamptz NOT NULL DEFAULT now()
);
INSERT INTO schema_versions(version) VALUES (1) ON CONFLICT DO NOTHING;
