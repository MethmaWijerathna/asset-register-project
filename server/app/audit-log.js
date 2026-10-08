import {createHash} from 'node:crypto';
import {ApiError} from './errors.js';
import {safeAuditText,auditOutcomes,auditFilterErrors} from '../../src/lib/audit-contract.js';

export const safeReasons=new Set(['ACCESS_DENIED','CSRF_REJECTED','INVALID_FIELDS','INVALID_OPERATION','NOT_FOUND','STALE_WRITE','DUPLICATE_ROLE_NAME','FINAL_ADMIN_REQUIRED','RECOVERY_PATH_REQUIRED','SERVICE_UNAVAILABLE','INVITATION_INVALID','INVITATION_ROUTE_UNAVAILABLE','INVITATION_ISSUE_UNKNOWN','INVITATION_BINDING_PENDING','INVITATION_ACCEPTANCE_PENDING','SESSION_REVOCATION_PENDING','INSTANCE_BOUND','INITIALIZATION_FAILED','INVALID_COMPANY_NAME','WORKSPACE_NOT_READY','RECOVERY_NOT_ELIGIBLE','RECOVERY_FAILED','INVALID_RECOVERY_PROOF','LOCAL_RECOVERY_UNAVAILABLE','RECOVERY_ORIGIN_REJECTED','INVALID_PASSWORD','PASSWORD_POLICY_REJECTED','INVALID_CALLBACK','INVALID_CONTINUATION','VERIFICATION_REQUIRED','SESSION_EXPIRED','SIGN_IN_REQUIRED']);
const actions=new Set(['company.initialized','company.create','company.activated','company.provision','sign_in.membership','destination.resume','destination.open','workspace.access','routing.override','csrf.rejected','oidc.callback','audit.read','identity.recovery-issued','identity.recovery-proof','identity.recovery','invitation.accept','administration.access-change','administration.role-created','administration.role-grants-replaced','administration.member-roles-replaced','administration.invitation-issued','administration.invitation-accepted','administration.member-deactivated','administration.session-revocation','administration.members-list','administration.roles-list','administration.role-create','administration.role-grants-replace','administration.member-roles-replace','administration.invitation-issue','administration.member-deactivate']);
const memberAction=action=>/^administration\.(access-change|member-|session-revocation)/.test(action);
const object=value=>value&&typeof value==='object'&&!Array.isArray(value)?value:{};
const id=value=>typeof value==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value)?value:null;
export function safeAuditState(value) {
 const result={};
 for(const [key,item] of Object.entries(object(value))) {
  if(['active','verified','recoveryEnabled','recovery_enabled'].includes(key)&&typeof item==='boolean')result[key]=item;
  if(key==='version'&&Number.isSafeInteger(item)&&item>0)result[key]=item;
  if(['role','name'].includes(key)&&safeAuditText(item,120))result[key]=item;
  if(['roleIds','grants','effectiveGrants'].includes(key)&&Array.isArray(item)&&item.length<=100) {
   const grant=value=>typeof value==='string'&&/^[a-z][a-z0-9-]*:[a-z][a-z0-9-]*$/.test(value)&&value.length<=80;
   const valid=item.every(entry=>key==='roleIds'?id(entry):key==='effectiveGrants'&&object(entry).memberId?id(entry.memberId)&&Array.isArray(entry.effectiveGrants)&&entry.effectiveGrants.length<=100&&entry.effectiveGrants.every(grant):grant(entry));
   if(valid)result[key]=key==='effectiveGrants'?item.map(entry=>typeof entry==='string'?entry:{memberId:entry.memberId,effectiveGrants:[...entry.effectiveGrants]}):[...item];
  }
 }
 return Object.keys(result).length?result:null;
}
export function projectAudit(row,instance) {
 const p=object(row.presentation),d=object(row.details),action=actions.has(row.action)?row.action:'unknown';
 const outcome=auditOutcomes.includes(row.outcome)?row.outcome:'unknown';
 const invitation=action.includes('invitation')||action==='invitation.accept';
 const type=invitation?'invitation':memberAction(action)?'member':action.includes('role-')?'role':action.startsWith('company.')?'company':'identity';
 const entityId=id(p.entityId)||id(invitation?d.invitationId:type==='member'?d.targetId||row.subject_id:type==='role'?d.roleId:type==='company'?instance.id:null);
 const currentName=safeAuditText(type==='company'?instance.company_name:type==='member'?row.entity_name:null,120);
 const entityName=safeAuditText(p.entityName,120)||safeAuditText(type==='role'?object(d.after).name||object(d.proposed).name:invitation?d.displayName:null,120)||(currentName?`${currentName} (current name)`:null)||entityId||`Unknown ${type}`;
 const currentActor=safeAuditText(row.actor_name,120);
 const actorName=safeAuditText(p.actorName,120)||(currentActor?`${currentActor} (current name)`:null)||safeAuditText(row.actor_id,120)||(safeAuditText(row.subject,120)&&safeAuditText(row.issuer,200)?`${row.issuer} / ${row.subject}`:'Unknown actor');
 const reason=safeReasons.has(row.reason)?row.reason:null;
 const description=action==='unknown'?'Unknown action':action.replaceAll(/[.-]/g,' ');
 return {id:createHash('sha256').update(`${instance.id}\0${row.source}\0${row.id}`).digest('base64url'),actor:{id:id(row.actor_id),name:actorName},entity:{type,id:entityId,name:entityName},action,description,outcome,reason:reason?.replaceAll('_',' ')||null,before:safeAuditState(p.before||d.before),after:outcome==='committed'?safeAuditState(p.after||d.after):null,createdAt:row.instant||new Date(row.created_at).toISOString()};
}
function instantValid(value) {
 if(typeof value!=='string'||!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{6}Z$/.test(value)||value<'0001-01-01T00:00:00.000000Z'||value>'9999-12-31T23:59:59.999999Z')return false;
 const date=new Date(value);return Number.isFinite(+date)&&date.toISOString()===value.slice(0,23)+'Z';
}
const scope=instance=>createHash('sha256').update(instance.id).digest('base64url');
export function parseAuditQuery(query,instance,{recent=false}={}) {
 if(!query||Object.keys(query).some(key=>!['search','action','outcome','from','to','cursor','limit'].includes(key))||Object.values(query).some(value=>typeof value!=='string'))throw new ApiError('INVALID_FILTER',400,{filters:'Use only supported single-value filters.'});
 const errors=auditFilterErrors(query);if(Object.keys(errors).length)throw new ApiError('INVALID_FILTER',400,errors);
 const limit=query.limit===undefined?(recent?5:25):Number(query.limit);
 if(!Number.isInteger(limit)||limit<1||limit>(recent?20:100)||query.limit&&!/^\d{1,3}$/.test(query.limit))throw new ApiError('INVALID_FILTER',400,{limit:`Choose a limit between 1 and ${recent?20:100}.`});
 let cursor;
 if(query.cursor!==undefined)try {
  if(query.cursor.length>600||!/^[A-Za-z0-9_-]+$/.test(query.cursor))throw Error();
  cursor=JSON.parse(Buffer.from(query.cursor,'base64url').toString());
  if(cursor.company!==scope(instance)||!['company','catalog'].includes(cursor.source)||!instantValid(cursor.instant)||typeof cursor.id!=='string'||!/^\d{1,19}$/.test(cursor.id)||BigInt(cursor.id)<1n||BigInt(cursor.id)>9223372036854775807n)throw Error();
 } catch {throw new ApiError('INVALID_CURSOR',400,{cursor:'Clear filters and reload the first page.'});}
 return {...query,limit,cursor};
}
function compare(a,b) {return b.instant.localeCompare(a.instant)||b.source.localeCompare(a.source)||(BigInt(a.id)>BigInt(b.id)?-1:BigInt(a.id)<BigInt(b.id)?1:0);}
function matches(entry,filter) {
 return (!filter.action||entry.action===filter.action)&&(!filter.outcome||entry.outcome===filter.outcome)&&(!filter.search||[entry.actor.name,entry.entity.type,entry.entity.name,entry.description,entry.reason].filter(Boolean).join(' ').toLowerCase().includes(filter.search.toLowerCase()));
}
// Filtering uses the actual response projection: historical, malformed, and Unicode
// values can never be searched by a different sanitizer than the displayed one.
// Each source is read in bounded keyset chunks, retaining only a page of matches.
export async function readAuditLogs({catalog,db,instance,query={},recent=false}) {
 const filter=parseAuditQuery(query,instance,{recent}),entries=[];
 const streams=['company','catalog'].map(source=>({source,rows:[],after:filter.cursor,done:false}));
 const fill=async stream=>{
  if(stream.rows.length||stream.done)return;
  const params=[],where=[];const add=value=>{params.push(value);return '$'+params.length;};
  if(stream.source==='catalog')where.push(`a.instance_id=${add(instance.id)}`);
  if(filter.from)where.push(`a.created_at>=${add(filter.from+'T00:00:00.000Z')}::timestamptz`);
  if(filter.to){const end=new Date(filter.to+'T00:00:00Z');end.setUTCDate(end.getUTCDate()+1);where.push(`a.created_at<${add(end.toISOString())}::timestamptz`);}
  if(stream.after){const c=stream.after,t=add(c.instant),n=add(c.id),same=stream.source===c.source;where.push(`(a.created_at<${t}::timestamptz OR (a.created_at=${t}::timestamptz AND ${same?`a.id<${n}::bigint`:stream.source<c.source?`${n}::bigint>0`:`${n}::bigint<0`}))`);}
  const fields=stream.source==='company'?'a.actor_id,a.subject_id,a.details,m.display_name AS actor_name,e.display_name AS entity_name':'a.issuer,a.subject';
  const sql=`SELECT a.id::text,a.action,a.outcome,a.reason,a.presentation,${fields},to_char(a.created_at AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS.US"Z"') AS instant FROM audit a ${stream.source==='company'?'LEFT JOIN members m ON m.id=a.actor_id LEFT JOIN members e ON e.id=a.subject_id':''} ${where.length?'WHERE '+where.join(' AND '):''} ORDER BY a.created_at DESC,a.id DESC LIMIT 200`;
  const rows=(await (stream.source==='company'?db:catalog).query(sql,params)).rows;
  stream.rows=rows.map(row=>({...row,source:stream.source}));stream.done=rows.length<200;
  if(rows.length)stream.after=stream.rows.at(-1);
 };
 while(entries.length<=filter.limit) {
  await Promise.all(streams.map(fill));const available=streams.filter(stream=>stream.rows.length);if(!available.length)break;
  available.sort((a,b)=>compare(a.rows[0],b.rows[0]));const row=available[0].rows.shift(),entry=projectAudit(row,instance);
  if(matches(entry,filter))entries.push({row,entry});
 }
 const hasMore=entries.length>filter.limit;entries.length=Math.min(entries.length,filter.limit);
 const last=entries.at(-1)?.row;
 return {entries:entries.map(item=>item.entry),nextCursor:hasMore?Buffer.from(JSON.stringify({company:scope(instance),source:last.source,id:last.id,instant:last.instant})).toString('base64url'):null};
}
