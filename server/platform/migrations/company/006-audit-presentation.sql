ALTER TABLE audit ADD COLUMN IF NOT EXISTS presentation jsonb NOT NULL DEFAULT '{}';
-- Historical invitation payloads contained email addresses. Keep only explicit
-- administration fields; request bodies and authentication material are never copied.
UPDATE audit SET details=details-'email' WHERE details ? 'email';
CREATE OR REPLACE FUNCTION audit_display_text(value text, maximum integer DEFAULT 120) RETURNS text
LANGUAGE sql IMMUTABLE AS $$
 SELECT CASE WHEN char_length(value)<=maximum
 AND value !~ U&'[\0001-\001F\007F-\009F]'
 AND regexp_replace(value,U&'[\0009-\000D\0020\00A0\1680\2000-\200A\2028\2029\202F\205F\3000\FEFF]','','g')<>''
 THEN value END
$$;
CREATE OR REPLACE FUNCTION capture_audit_presentation() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE actor_name text; entity_name text; entity_id text; entity_type text;
BEGIN
 SELECT audit_display_text(display_name) INTO actor_name FROM members WHERE id=NEW.actor_id;
 IF NEW.action LIKE '%invitation%' THEN
  entity_type:='invitation'; entity_id:=NEW.details->>'invitationId';
  SELECT audit_display_text(display_name) INTO entity_name FROM invitations WHERE id::text=entity_id;
  entity_name:=COALESCE(entity_name,audit_display_text(NEW.details->>'displayName'));
 ELSIF NEW.action IN ('administration.access-change','administration.member-roles-replaced','administration.member-deactivated','administration.session-revocation') THEN
  entity_type:='member';entity_id:=COALESCE(NEW.subject_id::text,NEW.details->>'targetId');
  SELECT audit_display_text(display_name) INTO entity_name FROM members WHERE id::text=entity_id;
 ELSIF NEW.action LIKE '%role-%' THEN
  entity_type:='role';entity_id:=NEW.details->>'roleId';
  SELECT audit_display_text(name) INTO entity_name FROM roles WHERE id::text=entity_id;
  entity_name:=COALESCE(entity_name,audit_display_text(NEW.details->'after'->>'name'),audit_display_text(NEW.details->'proposed'->>'name'));
 ELSIF NEW.action LIKE 'company.%' THEN entity_type:='company';
 ELSE entity_type:='identity'; END IF;
 NEW.presentation:=jsonb_strip_nulls(jsonb_build_object('actorName',actor_name,'entityType',entity_type,'entityId',entity_id,'entityName',entity_name,'before',NEW.details->'before','after',NEW.details->'after')) || NEW.presentation;
 RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS audit_presentation ON audit;
CREATE TRIGGER audit_presentation BEFORE INSERT ON audit FOR EACH ROW EXECUTE FUNCTION capture_audit_presentation();
CREATE INDEX IF NOT EXISTS audit_newest ON audit(created_at DESC,id DESC);
INSERT INTO schema_versions(version) VALUES(6) ON CONFLICT DO NOTHING;
