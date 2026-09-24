ALTER TABLE oidc_attempts ADD COLUMN IF NOT EXISTS continuation_path text NOT NULL DEFAULT '/';

CREATE TABLE IF NOT EXISTS registered_return_destinations (
 key text PRIMARY KEY,
 path text NOT NULL UNIQUE CHECK (path ~ '^/workspace/[a-z0-9-]+$'),
 permission text NOT NULL,
 label text NOT NULL
);

INSERT INTO registered_return_destinations(key,path,permission,label) VALUES
 ('overview','/workspace/overview','workspace:view','Overview'),
 ('my-requests','/workspace/my-requests','requests:own','My Requests'),
 ('administration','/workspace/administration','company:admin','Administration')
ON CONFLICT DO NOTHING;

INSERT INTO schema_versions(version) VALUES (2) ON CONFLICT DO NOTHING;
