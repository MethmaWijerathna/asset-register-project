import {safeAuditText} from '../../src/lib/audit-contract.js';
import {safeReasons} from '../app/audit-log.js';
export async function audit(pool, identity, instanceId, action, outcome, context={}) {
 const presentation={};
 for(const key of ['entityName','entityId'])if(safeAuditText(context[key],120))presentation[key]=context[key];
 await pool.query('INSERT INTO audit(instance_id,issuer,subject,action,outcome,reason,presentation) VALUES($1,$2,$3,$4,$5,$6,$7)', [instanceId || null, safeAuditText(identity?.issuer,200)||'Unknown issuer', safeAuditText(identity?.subject,120)||'Unknown subject', action, outcome,safeReasons.has(context.reason)?context.reason:null,JSON.stringify(presentation)]);
}
export async function bestEffortAudit(...args) {
 try {await audit(...args);}catch {}
}
