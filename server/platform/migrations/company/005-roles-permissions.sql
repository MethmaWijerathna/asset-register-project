CREATE TABLE IF NOT EXISTS permissions (
 key text PRIMARY KEY,
 kind text NOT NULL CHECK (kind IN ('data_access','action')),
 description text NOT NULL
);

CREATE TABLE IF NOT EXISTS roles (
 id uuid PRIMARY KEY,
 key text UNIQUE,
 name text NOT NULL,
 built_in boolean NOT NULL DEFAULT false,
 version integer NOT NULL DEFAULT 1,
 created_at timestamptz NOT NULL DEFAULT now(),
 CHECK ((built_in AND key IS NOT NULL) OR (NOT built_in AND key IS NULL))
);
CREATE UNIQUE INDEX IF NOT EXISTS roles_name_unique ON roles(lower(name));

CREATE TABLE IF NOT EXISTS role_permissions (
 role_id uuid NOT NULL REFERENCES roles(id) ON DELETE CASCADE,
 permission_key text NOT NULL REFERENCES permissions(key),
 PRIMARY KEY(role_id,permission_key)
);

CREATE TABLE IF NOT EXISTS member_roles (
 member_id uuid NOT NULL REFERENCES members(id) ON DELETE CASCADE,
 role_id uuid NOT NULL REFERENCES roles(id) ON DELETE RESTRICT,
 PRIMARY KEY(member_id,role_id)
);

INSERT INTO permissions(key,kind,description) VALUES
 ('workspace:view','data_access','View Company workspace information.'),
 ('requests:own','data_access','View requests you own.'),
 ('requests:approve','action','Decide request approval steps assigned to you.'),
 ('finance:approve','action','Decide finance approval steps assigned to you.'),
 ('assets:manage','action','Manage inventory and Asset handovers.'),
 ('company:admin','action','Manage Company members, roles, settings, and connectors.'),
 ('audit:view','data_access','Inspect permitted Company activity.')
ON CONFLICT (key) DO UPDATE SET kind=EXCLUDED.kind,description=EXCLUDED.description;

INSERT INTO roles(id,key,name,built_in) VALUES
 ('10000000-0000-4000-8000-000000000001','employee','Employee',true),
 ('10000000-0000-4000-8000-000000000002','manager','Manager',true),
 ('10000000-0000-4000-8000-000000000003','finance','Finance',true),
 ('10000000-0000-4000-8000-000000000004','asset_steward','Asset steward',true),
 ('10000000-0000-4000-8000-000000000005','company_admin','Company admin',true)
ON CONFLICT (id) DO UPDATE SET key=EXCLUDED.key,name=EXCLUDED.name,built_in=true;

INSERT INTO role_permissions(role_id,permission_key)
SELECT role_id::uuid,permission_key FROM (VALUES
 ('10000000-0000-4000-8000-000000000001','requests:own'),
 ('10000000-0000-4000-8000-000000000002','workspace:view'),
 ('10000000-0000-4000-8000-000000000002','requests:own'),
 ('10000000-0000-4000-8000-000000000002','requests:approve'),
 ('10000000-0000-4000-8000-000000000003','workspace:view'),
 ('10000000-0000-4000-8000-000000000003','finance:approve'),
 ('10000000-0000-4000-8000-000000000004','workspace:view'),
 ('10000000-0000-4000-8000-000000000004','assets:manage'),
 ('10000000-0000-4000-8000-000000000005','workspace:view'),
 ('10000000-0000-4000-8000-000000000005','requests:own'),
 ('10000000-0000-4000-8000-000000000005','company:admin'),
 ('10000000-0000-4000-8000-000000000005','audit:view')) AS defaults(role_id,permission_key)
WHERE NOT EXISTS (SELECT 1 FROM schema_versions WHERE version=5)
ON CONFLICT DO NOTHING;

INSERT INTO member_roles(member_id,role_id)
SELECT m.id,r.id FROM members m JOIN roles r ON r.key=m.role
WHERE NOT EXISTS (SELECT 1 FROM schema_versions WHERE version=5)
ON CONFLICT DO NOTHING;

INSERT INTO schema_versions(version) VALUES (5) ON CONFLICT DO NOTHING;
