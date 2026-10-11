CREATE TABLE IF NOT EXISTS provisioning_jobs (
 instance_id uuid PRIMARY KEY REFERENCES instances(id) ON DELETE RESTRICT,
 state text NOT NULL DEFAULT 'queued' CHECK (state IN ('queued','running','retry','failed','completed')),
 attempts integer NOT NULL DEFAULT 0 CHECK (attempts >= 0),
 max_attempts integer NOT NULL DEFAULT 5 CHECK (max_attempts > 0),
 available_at timestamptz NOT NULL DEFAULT now(),
 lease_token uuid,
 leased_until timestamptz,
 last_error_code text,
 created_at timestamptz NOT NULL DEFAULT now(),
 updated_at timestamptz NOT NULL DEFAULT now(),
 CHECK ((state = 'running') = (lease_token IS NOT NULL AND leased_until IS NOT NULL))
);
CREATE INDEX IF NOT EXISTS provisioning_jobs_available
 ON provisioning_jobs(available_at, created_at)
 WHERE state IN ('queued','retry','running');
INSERT INTO provisioning_jobs(instance_id)
 SELECT id FROM instances WHERE state='pending'
 ON CONFLICT(instance_id) DO NOTHING;
INSERT INTO schema_versions(version) VALUES (6) ON CONFLICT DO NOTHING;
