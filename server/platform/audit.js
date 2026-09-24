export async function audit(pool, identity, instanceId, action, outcome) {
 await pool.query('INSERT INTO audit(instance_id,issuer,subject,action,outcome) VALUES($1,$2,$3,$4,$5)', [instanceId || null, identity.issuer, identity.subject, action, outcome]);
}
