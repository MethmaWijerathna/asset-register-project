import pg from 'pg';
import { readFile } from 'node:fs/promises';
export const migration = name => readFile(new URL(`./migrations/${name}`, import.meta.url), 'utf8');
export function catalogPool(connectionString) { return new pg.Pool({ connectionString, max: 5, idleTimeoutMillis: 30000, connectionTimeoutMillis: 5000 }); }
export async function migrateCatalog(pool) {
 await pool.query(await migration('catalog/001-instances.sql'));
 await pool.query(await migration('catalog/002-identity-continuations.sql'));
 await pool.query(await migration('catalog/003-recovery.sql'));
 await pool.query(await migration('catalog/004-member-invitations.sql'));
 await pool.query(await migration('catalog/005-audit-presentation.sql'));
 await pool.query(await migration('catalog/006-provisioning-jobs.sql'));
}
export async function binding(pool, identity) {
 return (await pool.query("SELECT * FROM instances WHERE id=(SELECT instance_id FROM identity_bindings WHERE issuer=$1 AND subject=$2 AND state='active') OR (issuer=$1 AND subject=$2) ORDER BY CASE WHEN issuer=$1 AND subject=$2 THEN 0 ELSE 1 END LIMIT 1", [identity.issuer, identity.subject])).rows[0];
}
