import { binding } from '../platform/catalog.js';
import { audit } from '../platform/audit.js';
import { ApiError } from './errors.js';
export function hasRoutingOverride(req) {
 const blocked=new Set(['instance','instanceid','companyid','database','databasename','databaseurl','db','tenant','tenantid','connection','connectionstring','credentials']);
 const normalize=key=>key.replace(/[^a-z0-9]/gi,'').toLowerCase();
 const scan=value => value&&typeof value==='object'&&Object.entries(value).some(([key,item])=>blocked.has(normalize(key))||scan(item));
 return scan(req.query)||scan(req.body)||Object.keys(req.headers).some(key=>/^x(?:instance|company|database|tenant|db)/.test(normalize(key)));
}
export async function rejectRouting(req,pool,identity) {
 if(hasRoutingOverride(req)) { const own=await binding(pool,identity); await audit(pool,identity,own?.id,'routing.override','denied'); throw new ApiError('ACCESS_DENIED',403); }
}
export async function instanceContext(pool,databases,identity) {
 const instance=await binding(pool,identity);
 if(!instance||instance.state!=='active') throw new ApiError('WORKSPACE_NOT_READY',409);
 await databases.migrate(instance);
 const member=await databases.withRuntime(instance,async db=>(await db.query(`SELECT id,role,active,verified,recovery_enabled,grants FROM (
   SELECT m.id,m.role,m.active,m.verified,m.recovery_enabled,m.issuer,m.subject,
   COALESCE(array_agg(DISTINCT rp.permission_key) FILTER (WHERE rp.permission_key IS NOT NULL),'{}') AS grants
   FROM members m LEFT JOIN member_roles mr ON mr.member_id=m.id LEFT JOIN role_permissions rp ON rp.role_id=mr.role_id GROUP BY m.id
  ) member_access WHERE issuer=$1 AND subject=$2 AND active AND verified`,[identity.issuer,identity.subject])).rows[0]);
 if(!member) {
  await pool.query('DELETE FROM sessions WHERE issuer=$1 AND subject=$2',[identity.issuer,identity.subject]);
  await audit(pool,identity,instance.id,'workspace.access','denied');
  throw new ApiError('ACCESS_DENIED',403);
 }
 return {instance,member};
}
