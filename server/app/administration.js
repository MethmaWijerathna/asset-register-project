import {randomUUID} from 'node:crypto';
import {grantsFor} from './authorization.js';
import {ApiError} from './errors.js';
import {hash,secret} from './session.js';
import {audit as catalogAudit} from '../platform/audit.js';
import {binding} from '../platform/catalog.js';
import {safeAuditText} from '../../src/lib/audit-contract.js';

const allowedChanges=new Set(['role','active','verified','recoveryEnabled']);
const allowedRoles=new Set(['company_admin','employee']);
const INVITATION_LIFETIME_MS=7*24*60*60*1000;
const CONTINUATION_LIFETIME_MS=10*60*1000;

function validChanges(changes) {
 if(!changes||typeof changes!=='object'||Array.isArray(changes))return false;
 const entries=Object.entries(changes);
 if(!entries.length||entries.some(([key])=>!allowedChanges.has(key)))return false;
 return entries.every(([key,value])=>key==='role'?typeof value==='string'&&allowedRoles.has(value):typeof value==='boolean');
}

function invitationDenied() { return new ApiError('INVITATION_INVALID',403); }
function normalizeEmail(value) {
 if(typeof value!=='string'||value.length>254||/[\u0000-\u001f\u007f]/.test(value))throw new ApiError('INVALID_FIELDS',400,{email:'Enter a valid work email address.'});
 const email=value.trim().toLowerCase();
 if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))throw new ApiError('INVALID_FIELDS',400,{email:'Enter a valid work email address.'});
 return email;
}
function normalizeName(value) {
 if(!safeAuditText(value,500))throw new ApiError('INVALID_FIELDS',400,{displayName:'Enter a name without control characters.'});
 const name=value.trim().replace(/\s{2,}/g,' ');
 if([...name].length<2||[...name].length>120)throw new ApiError('INVALID_FIELDS',400,{displayName:'Enter between 2 and 120 characters.'});
 return name;
}
function normalizeRoleName(value) {
 if(!safeAuditText(value,500))throw new ApiError('INVALID_FIELDS',400,{name:'Enter a role name without control characters.'});
 const name=value.trim().replace(/\s{2,}/g,' ');
 if([...name].length<2||[...name].length>80)throw new ApiError('INVALID_FIELDS',400,{name:'Enter between 2 and 80 characters.'});
 return name;
}
function validUuid(value){return typeof value==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);}
function attemptedName(value,normalize) {try{return normalize(value);}catch{return undefined;}}
async function validateGrantKeys(db,grantKeys) {
 if(!Array.isArray(grantKeys)||grantKeys.some(key=>typeof key!=='string')||new Set(grantKeys).size!==grantKeys.length)throw new ApiError('INVALID_FIELDS',400,{grants:'Choose each known permission at most once.'});
 const known=(await db.query('SELECT key FROM permissions ORDER BY key')).rows.map(row=>row.key);
 if(grantKeys.some(key=>!known.includes(key)))throw new ApiError('INVALID_FIELDS',400,{grants:'Choose only permissions from the Company catalog.'});
 return [...grantKeys].sort();
}
async function accessSnapshot(db) {
 const rows=(await db.query(`SELECT m.id,m.active,m.verified,m.recovery_enabled,
  COALESCE(array_agg(DISTINCT rp.permission_key) FILTER (WHERE rp.permission_key IS NOT NULL),'{}') AS grants
  FROM members m LEFT JOIN member_roles mr ON mr.member_id=m.id LEFT JOIN role_permissions rp ON rp.role_id=mr.role_id
  GROUP BY m.id`)).rows;
 return rows;
}
async function lockAuthorizationRows(db) {
 await db.query('SELECT id FROM roles ORDER BY id FOR UPDATE');
 await db.query('SELECT id FROM members ORDER BY id FOR UPDATE');
}
function safeRoleList(value) {
 return Array.isArray(value)&&value.length<=100&&value.every(validUuid)?[...value].sort():undefined;
}
function effectiveGrantSummary(rows) {
 return rows.map(member=>({memberId:member.id,effectiveGrants:[...(member.grants||[])].sort()})).sort((a,b)=>String(a.memberId).localeCompare(String(b.memberId)));
}
export function requireCompanyAdmin(member) {
 if(!grantsFor(member).has('company:admin'))throw new ApiError('ACCESS_DENIED',403);
}

export function assertAdministrationContinuity(members) {
 const admins=members.filter(member=>member.active&&member.verified&&grantsFor(member).has('company:admin'));
 if(!admins.length) throw new ApiError('FINAL_ADMIN_REQUIRED',409,{repair:'Keep at least one active, verified member with Company administration access.'});
 if(!admins.some(member=>member.recovery_enabled)) throw new ApiError('RECOVERY_PATH_REQUIRED',409,{repair:'Enable recovery for at least one active, verified Company administrator.'});
 return true;
}

export async function changeMemberAccess(db,{actorId,targetId,changes}) {
 let blocked,target,started=false;
 try {
  if(!validChanges(changes)) throw new ApiError('INVALID_FIELDS');
  await db.query('BEGIN');started=true;
  const members=(await db.query('SELECT id,role,active,verified,recovery_enabled FROM members ORDER BY id FOR UPDATE')).rows;
  target=members.find(member=>member.id===targetId);
  if(!target) throw new ApiError('NOT_FOUND',404);
  const prospective=members.map(member=>member.id===targetId?{...member,...changes,recovery_enabled:changes.recoveryEnabled??member.recovery_enabled}:member);
  assertAdministrationContinuity(prospective);
  await db.query('UPDATE members SET role=$2,active=$3,verified=$4,recovery_enabled=$5 WHERE id=$1',[targetId,changes.role??target.role,changes.active??target.active,changes.verified??target.verified,changes.recoveryEnabled??target.recovery_enabled]);
  await db.query("INSERT INTO audit(actor_id,subject_id,action,outcome,details) VALUES($1,$2,'administration.access-change','committed',$3)",[actorId,targetId,JSON.stringify({before:{role:target.role,active:target.active,verified:target.verified,recoveryEnabled:target.recovery_enabled},after:{role:changes.role??target.role,active:changes.active??target.active,verified:changes.verified??target.verified,recoveryEnabled:changes.recoveryEnabled??target.recovery_enabled}})]);
  await db.query('COMMIT');
 } catch(error) {
  if(started)try{await db.query('ROLLBACK');}catch{}
  blocked=error;
 }
 if(blocked) {
  await deniedRoleAudit(db,{actorId,subjectId:target?.id,action:'administration.access-change',error:blocked,context:{targetId:validUuid(targetId)?targetId:undefined}});
  throw blocked;
 }
 return {committed:true};
}

export async function listCompanyMembers(db) {
 const [members,invitations]=await Promise.all([
  db.query(`SELECT m.id,m.display_name,m.email,m.role,m.active,m.verified,m.recovery_enabled,m.version,m.created_at,
   COALESCE(array_agg(r.name ORDER BY r.name) FILTER (WHERE r.id IS NOT NULL),'{}') AS role_names
   FROM members m LEFT JOIN member_roles mr ON mr.member_id=m.id LEFT JOIN roles r ON r.id=mr.role_id
   GROUP BY m.id ORDER BY m.active DESC,m.display_name NULLS LAST,m.created_at`),
  db.query('SELECT id,display_name,email,expires_at,accepted_at,version,created_at FROM invitations ORDER BY created_at DESC')
 ]);
 return {members:members.rows,invitations:invitations.rows};
}

export async function listRoleAdministration(db) {
 const [permissions,roles,members]=await Promise.all([
  db.query('SELECT key,kind,description FROM permissions ORDER BY kind,key'),
  db.query(`SELECT r.id,r.key,r.name,r.built_in,r.version,COALESCE(array_agg(rp.permission_key ORDER BY rp.permission_key) FILTER (WHERE rp.permission_key IS NOT NULL),'{}') AS grants
   FROM roles r LEFT JOIN role_permissions rp ON rp.role_id=r.id GROUP BY r.id ORDER BY r.built_in DESC,r.name`),
  db.query(`SELECT m.id,m.display_name,m.email,m.active,m.verified,m.recovery_enabled,m.version,
   COALESCE(array_agg(DISTINCT r.id) FILTER (WHERE r.id IS NOT NULL),'{}') AS role_ids,
   COALESCE(array_agg(DISTINCT rp.permission_key) FILTER (WHERE rp.permission_key IS NOT NULL),'{}') AS effective_grants
   FROM members m LEFT JOIN member_roles mr ON mr.member_id=m.id LEFT JOIN roles r ON r.id=mr.role_id LEFT JOIN role_permissions rp ON rp.role_id=r.id
   GROUP BY m.id ORDER BY m.active DESC,m.display_name NULLS LAST,m.created_at`)
 ]);
 return {permissions:permissions.rows,roles:roles.rows,members:members.rows};
}

async function deniedRoleAudit(db,{actorId,subjectId,action,error,context={}}) {
 const details={...context};if(error?.fields?.repair)details.repair=error.fields.repair;
 try { await (db.freshQuery||db.query)('INSERT INTO audit(actor_id,subject_id,action,outcome,reason,details) VALUES($1,$2,$3,$4,$5,$6)',[actorId,subjectId||null,action,error instanceof ApiError&&error.status<500?'denied':'failed',error?.code||'SERVICE_UNAVAILABLE',JSON.stringify(details)]); } catch {}
}

export async function createCustomRole(db,args={}) {
 let {actorId,name,grants}=args;
 const roleId=randomUUID(),proposed={name:attemptedName(name,normalizeRoleName)};let started=false;
 try {
  if(args._invalidRequest||Object.keys(args).some(key=>!['actorId','name','grants','_invalidRequest'].includes(key)))throw new ApiError('INVALID_FIELDS');
  name=normalizeRoleName(name);grants=await validateGrantKeys(db,grants);proposed.name=name;proposed.grants=grants;
  await db.query('BEGIN');started=true;
  if((await db.query('SELECT 1 FROM roles WHERE lower(name)=lower($1)',[name])).rowCount)throw new ApiError('DUPLICATE_ROLE_NAME',409,{name:'A role with this name already exists.'});
  const role=(await db.query('INSERT INTO roles(id,name,built_in) VALUES($1,$2,false) RETURNING id,key,name,built_in,version',[roleId,name])).rows[0]||{id:roleId,key:null,name,built_in:false,version:1};
  for(const key of grants)await db.query('INSERT INTO role_permissions(role_id,permission_key) VALUES($1,$2)',[roleId,key]);
  await db.query("INSERT INTO audit(actor_id,action,outcome,details) VALUES($1,'administration.role-created','committed',$2)",[actorId,JSON.stringify({roleId,before:null,after:{name,grants,version:1}})]);
  await db.query('COMMIT');return {...role,grants,committed:true};
 } catch(error) { if(started)try{await db.query('ROLLBACK');}catch{}const mapped=error?.code==='23505'?new ApiError('DUPLICATE_ROLE_NAME',409,{name:'A role with this name already exists.'}):error;await deniedRoleAudit(db,{actorId,action:'administration.role-created',error:mapped,context:{proposed}});throw mapped; }
}

export async function replaceRoleGrants(db,args={}) {
 let {actorId,roleId,version,grants}=args;
 let role,before,started=false;const context={roleId:validUuid(roleId)?roleId:undefined,proposed:{version:Number.isInteger(version)?version:undefined}};
 try {
  if(args._invalidRequest||Object.keys(args).some(key=>!['actorId','roleId','version','grants','_invalidRequest'].includes(key)))throw new ApiError('INVALID_FIELDS');
  if(!validUuid(roleId)||!Number.isInteger(version)||version<1)throw new ApiError('INVALID_FIELDS');grants=await validateGrantKeys(db,grants);context.proposed.grants=grants;
  await db.query('BEGIN');started=true;await lockAuthorizationRows(db);
  role=(await db.query('SELECT id,key,name,built_in,version FROM roles WHERE id=$1',[roleId])).rows[0];if(!role)throw new ApiError('NOT_FOUND',404);
  before=(await db.query('SELECT permission_key FROM role_permissions WHERE role_id=$1 ORDER BY permission_key',[roleId])).rows.map(row=>row.permission_key);const affected=(await db.query('SELECT member_id FROM member_roles WHERE role_id=$1 ORDER BY member_id',[roleId])).rows.map(row=>row.member_id);const beforeAccess=await accessSnapshot(db);context.before={grants:before,version:role.version,effectiveGrants:effectiveGrantSummary(beforeAccess)};
  if(role.version!==version)throw new ApiError('STALE_WRITE',409,{repair:'Reload roles and review the latest grants before saving again.'});
  await db.query('DELETE FROM role_permissions WHERE role_id=$1',[roleId]);for(const key of grants)await db.query('INSERT INTO role_permissions(role_id,permission_key) VALUES($1,$2)',[roleId,key]);
  const afterAccess=await accessSnapshot(db);context.proposed.effectiveGrants=effectiveGrantSummary(afterAccess);assertAdministrationContinuity(afterAccess);
  await db.query('UPDATE roles SET version=version+1 WHERE id=$1 AND version=$2',[roleId,version]);
  if(affected.length)await db.query('UPDATE members SET version=version+1 WHERE id=ANY($1::uuid[])',[affected]);
  await db.query("INSERT INTO audit(actor_id,action,outcome,details) VALUES($1,'administration.role-grants-replaced','committed',$2)",[actorId,JSON.stringify({roleId,before:context.before,after:{...context.proposed,version:version+1}})]);
  await db.query('COMMIT');return {committed:true,version:version+1};
 } catch(error) { if(started)try{await db.query('ROLLBACK');}catch{}await deniedRoleAudit(db,{actorId,action:'administration.role-grants-replaced',error,context});throw error; }
}

export async function replaceMemberRoles(db,args={}) {
 let {actorId,targetId,version,roleIds}=args;
 let member,beforeRoles,beforeGrants,started=false;const context={targetId:validUuid(targetId)?targetId:undefined,proposed:{roleIds:safeRoleList(roleIds),version:Number.isInteger(version)?version:undefined}};
 try {
  if(args._invalidRequest||Object.keys(args).some(key=>!['actorId','targetId','version','roleIds','_invalidRequest'].includes(key)))throw new ApiError('INVALID_FIELDS');
  if(!validUuid(targetId)||!Number.isInteger(version)||version<1||!Array.isArray(roleIds)||!roleIds.length||roleIds.some(id=>!validUuid(id))||new Set(roleIds).size!==roleIds.length)throw new ApiError('INVALID_FIELDS',400,{roles:'Choose one or more roles without duplicates.'});
  roleIds=[...roleIds].sort();context.proposed.roleIds=roleIds;
  await db.query('BEGIN');started=true;await lockAuthorizationRows(db);
  member=(await db.query('SELECT id,version FROM members WHERE id=$1',[targetId])).rows[0];if(!member)throw new ApiError('NOT_FOUND',404);
  const prior=(await db.query(`SELECT COALESCE(array_agg(DISTINCT mr.role_id) FILTER (WHERE mr.role_id IS NOT NULL),'{}') AS role_ids,COALESCE(array_agg(DISTINCT rp.permission_key) FILTER (WHERE rp.permission_key IS NOT NULL),'{}') AS grants FROM member_roles mr LEFT JOIN role_permissions rp ON rp.role_id=mr.role_id WHERE mr.member_id=$1`,[targetId])).rows[0]||{};beforeRoles=prior.role_ids||[];beforeGrants=prior.grants||[];context.before={roleIds:beforeRoles,effectiveGrants:beforeGrants,version:member.version};
  if(member.version!==version)throw new ApiError('STALE_WRITE',409,{repair:'Reload members and review their latest roles before saving again.'});
  const roles=(await db.query('SELECT id FROM roles WHERE id=ANY($1::uuid[])',[roleIds])).rows;if(roles.length!==roleIds.length)throw new ApiError('INVALID_FIELDS',400,{roles:'Choose only current Company roles.'});
  const proposedGrants=(await db.query('SELECT DISTINCT permission_key FROM role_permissions WHERE role_id=ANY($1::uuid[]) ORDER BY permission_key',[roleIds])).rows.map(row=>row.permission_key);context.proposed.effectiveGrants=proposedGrants;
  await db.query('DELETE FROM member_roles WHERE member_id=$1',[targetId]);for(const id of roleIds)await db.query('INSERT INTO member_roles(member_id,role_id) VALUES($1,$2)',[targetId,id]);
  assertAdministrationContinuity(await accessSnapshot(db));
  await db.query('UPDATE members SET version=version+1 WHERE id=$1 AND version=$2',[targetId,version]);
  const after=(await db.query('SELECT COALESCE(array_agg(DISTINCT rp.permission_key),\'{}\') AS grants FROM member_roles mr JOIN role_permissions rp ON rp.role_id=mr.role_id WHERE mr.member_id=$1',[targetId])).rows[0]?.grants||[];
  await db.query("INSERT INTO audit(actor_id,subject_id,action,outcome,details) VALUES($1,$2,'administration.member-roles-replaced','committed',$3)",[actorId,targetId,JSON.stringify({before:{roleIds:beforeRoles,effectiveGrants:beforeGrants,version},after:{roleIds,effectiveGrants:after,version:version+1}})]);
  await db.query('COMMIT');return {committed:true,version:version+1,effectiveGrants:after};
 } catch(error) { if(started)try{await db.query('ROLLBACK');}catch{}await deniedRoleAudit(db,{actorId,subjectId:member?.id,action:'administration.member-roles-replaced',error,context});throw error; }
}

async function auditInvitationFailure(db,actorId,error,displayName) {
 const outcome=error instanceof ApiError&&error.status<500?'denied':'failed',reason=error?.code||'SERVICE_UNAVAILABLE';
 try { await (db.freshQuery||db.query)("INSERT INTO audit(actor_id,action,outcome,reason,details) VALUES($1,'administration.invitation-issued',$2,$3,$4)",[actorId,outcome,reason,JSON.stringify({displayName:attemptedName(displayName,normalizeName)})]); } catch {}
}

async function issueInvitationCommand({db,catalog,instance,actorId,displayName,email,operationId,now=new Date(),_invalidRequest}) {
 if(_invalidRequest)throw new ApiError('INVALID_FIELDS');
 displayName=normalizeName(displayName);email=normalizeEmail(email);
 if(!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(operationId||''))throw new ApiError('INVALID_OPERATION');
 const token=secret(),tokenHash=hash(token),id=randomUUID(),expiresAt=new Date(now.getTime()+INVITATION_LIFETIME_MS);
 let row,created=false,routeCreated=false;
 await db.query('BEGIN');
 try {
  await db.query('SELECT pg_advisory_xact_lock(hashtextextended(lower($1),0))',[email]);
  const existing=(await db.query('SELECT * FROM invitations WHERE operation_id=$1 FOR UPDATE',[operationId])).rows[0];
  if(existing){if(existing.email!==email||existing.display_name!==displayName)throw new ApiError('INVALID_OPERATION');row=existing;}
  else {
   if((await db.query('SELECT 1 FROM members WHERE lower(email)=lower($1)',[email])).rowCount)throw new ApiError('INVALID_FIELDS',400,{email:'This verified email already belongs to a Company member.'});
   if((await db.query('SELECT 1 FROM invitations WHERE lower(email)=lower($1) AND accepted_at IS NULL AND expires_at>$2',[email,now])).rowCount)throw new ApiError('INVALID_FIELDS',400,{email:'An unexpired invitation already exists for this email.'});
   row=(await db.query('INSERT INTO invitations(id,operation_id,inviter_id,display_name,email,token_hash,expires_at) VALUES($1,$2,$3,$4,$5,$6,$7) RETURNING *',[id,operationId,actorId,displayName,email,tokenHash,expiresAt])).rows[0];created=true;
   await db.query("INSERT INTO audit(actor_id,action,outcome,details) VALUES($1,'administration.invitation-issued','committed',$2)",[actorId,JSON.stringify({invitationId:id,displayName})]);
  }
  try { routeCreated=!!(await catalog.query('INSERT INTO invitation_routes(token_hash,instance_id,expires_at) VALUES($1,$2,$3) ON CONFLICT (token_hash) DO NOTHING RETURNING token_hash',[row.token_hash,instance.id,row.expires_at])).rowCount; }
  catch { const error=new ApiError('INVITATION_ROUTE_UNAVAILABLE',503,{repair:'No invitation committed. Retry this operation safely.'});error.retryable=true;throw error; }
  let commitAcknowledged=false;
  try { await db.query('COMMIT');commitAcknowledged=true; }
  catch(error) {
   try {
    const confirmed=(await (db.freshQuery||db.query)('SELECT * FROM invitations WHERE operation_id=$1',[operationId])).rows[0];
    if(confirmed){row=confirmed;commitAcknowledged=true;}
   } catch {
    const unknown=new ApiError('INVITATION_ISSUE_UNKNOWN',503,{repair:'The save result is unknown. Check the invitation list before trying again.'});unknown.committed='unknown';unknown.retryable=false;throw unknown;
   }
   if(!commitAcknowledged)throw error;
  }
 } catch(error) { try{await db.query('ROLLBACK');}catch{}if(routeCreated&&error.code!=='INVITATION_ISSUE_UNKNOWN')try{await catalog.query('DELETE FROM invitation_routes WHERE token_hash=$1',[row.token_hash]);}catch{}if(error?.code==='23505')throw new ApiError('INVALID_FIELDS',400,{email:'An open invitation already exists for this email.'});throw error; }
 return {id:row.id,companyName:instance.company_name,displayName:row.display_name,email:row.email,expiresAt:row.expires_at,acceptanceToken:created?token:undefined,committed:true};
}

export async function issueInvitation(args) {
 try { return await issueInvitationCommand(args); }
 catch(error) { await auditInvitationFailure(args.db,args.actorId,error,args.displayName);throw error; }
}

export async function prepareInvitation(catalog,rawToken,{now=new Date()}={}) {
 if(typeof rawToken!=='string'||rawToken.length<20||rawToken.length>200)throw invitationDenied();
 const tokenHash=hash(rawToken),continuation=secret(),client=typeof catalog.connect==='function'?await catalog.connect():catalog;
 try {
  await client.query('BEGIN');
  await client.query('DELETE FROM invitation_continuations WHERE expires_at<=$1',[now]);
  await client.query('DELETE FROM invitation_continuations WHERE token_hash IN (SELECT token_hash FROM invitation_routes WHERE expires_at<=$1)',[now]);
  await client.query('DELETE FROM invitation_routes WHERE expires_at<=$1',[now]);
  const route=(await client.query('SELECT r.token_hash,i.company_name FROM invitation_routes r JOIN instances i ON i.id=r.instance_id WHERE r.token_hash=$1 AND r.accepted_at IS NULL AND r.expires_at>$2 FOR UPDATE OF r',[tokenHash,now])).rows[0];
  if(!route)throw invitationDenied();
  await client.query('DELETE FROM invitation_continuations WHERE token_hash=$1 AND consumed_at IS NULL',[tokenHash]);
  await client.query('INSERT INTO invitation_continuations(continuation_hash,token_hash,expires_at) VALUES($1,$2,$3)',[hash(continuation),tokenHash,new Date(now.getTime()+CONTINUATION_LIFETIME_MS)]);
  await client.query('COMMIT');
  return {continuation,continueTo:'/accept?continuation='+encodeURIComponent(continuation),companyName:route.company_name};
 } catch(error) { try{await client.query('ROLLBACK');}catch{}if(error instanceof ApiError)throw error;throw new ApiError('SERVICE_UNAVAILABLE',503); }
 finally { if(client!==catalog)client.release(); }
}

export async function validInvitationContinuation(catalog,continuation,{now=new Date()}={}) {
 if(typeof continuation!=='string')return false;
 return !!(await catalog.query('SELECT 1 FROM invitation_continuations WHERE continuation_hash=$1 AND consumed_at IS NULL AND expires_at>$2',[hash(continuation),now])).rows[0];
}

export async function acceptInvitation({catalog,databases,identity,continuation,now=new Date(),_invalidRequest}) {
 let client,route,member,invitationId,invitationName,companyCommitted=false;
 try {
  if(_invalidRequest||!identity?.email||typeof continuation!=='string'||continuation.length<20||continuation.length>200)throw invitationDenied();
  let verifiedEmail;try{verifiedEmail=normalizeEmail(identity.email);}catch{throw invitationDenied();}
  const continuationHash=hash(continuation);
  client=typeof catalog.connect==='function'?await catalog.connect():catalog;
  await client.query('BEGIN');
  route=(await client.query("SELECT c.token_hash,r.instance_id,r.expires_at,r.accepted_at,i.* FROM invitation_continuations c JOIN invitation_routes r ON r.token_hash=c.token_hash JOIN instances i ON i.id=r.instance_id WHERE c.continuation_hash=$1 AND c.consumed_at IS NULL AND c.expires_at>$2 FOR UPDATE OF c,r",[continuationHash,now])).rows[0];
  if(!route||route.accepted_at||new Date(route.expires_at)<=now)throw invitationDenied();
  const preflight=await databases.withAdmin(route,async db=>(await db.query('SELECT email,expires_at,accepted_at,accepted_member_id,id,display_name FROM invitations WHERE token_hash=$1',[route.token_hash])).rows[0]);
  invitationId=preflight?.id;invitationName=safeAuditText(preflight?.display_name,120);
  if(!preflight||new Date(preflight.expires_at)<=now||normalizeEmail(preflight.email)!==verifiedEmail)throw invitationDenied();
  await client.query("INSERT INTO identity_bindings(issuer,subject,instance_id,state) VALUES($1,$2,$3,'pending') ON CONFLICT (issuer,subject) DO NOTHING",[identity.issuer,identity.subject,route.instance_id]);
  const own=(await client.query('SELECT instance_id,state FROM identity_bindings WHERE issuer=$1 AND subject=$2 FOR UPDATE',[identity.issuer,identity.subject])).rows[0];
  if(!own||own.instance_id!==route.instance_id)throw invitationDenied();
  member=await databases.withAdmin(route,async db=>{
   await db.query('BEGIN');
   try {
    const invitation=(await db.query('SELECT * FROM invitations WHERE token_hash=$1 FOR UPDATE',[route.token_hash])).rows[0];
    if(!invitation||new Date(invitation.expires_at)<=now||normalizeEmail(invitation.email)!==verifiedEmail)throw invitationDenied();
    if(invitation.accepted_at) {
     const accepted=(await db.query('SELECT * FROM members WHERE id=$1',[invitation.accepted_member_id])).rows[0];
     if(!accepted||accepted.issuer!==identity.issuer||accepted.subject!==identity.subject)throw invitationDenied();
     await db.query('COMMIT');return accepted;
    }
    const existing=(await db.query('SELECT * FROM members WHERE issuer=$1 AND subject=$2 FOR UPDATE',[identity.issuer,identity.subject])).rows[0];
    if(existing&&(!existing.active||!existing.verified||existing.role!=='employee'||normalizeEmail(existing.email)!==verifiedEmail))throw invitationDenied();
    const acceptedMember=existing||(await db.query("INSERT INTO members(id,issuer,subject,display_name,email,role,active,verified,recovery_enabled) VALUES($1,$2,$3,$4,$5,'employee',true,true,false) RETURNING *",[randomUUID(),identity.issuer,identity.subject,invitation.display_name,verifiedEmail])).rows[0];
    await db.query("INSERT INTO member_roles(member_id,role_id) SELECT $1,id FROM roles WHERE key='employee' ON CONFLICT DO NOTHING",[acceptedMember.id]);
    await db.query('UPDATE invitations SET accepted_at=$2,accepted_member_id=$3,version=version+1 WHERE id=$1',[invitation.id,now,acceptedMember.id]);
    await db.query("INSERT INTO audit(actor_id,subject_id,action,outcome,details) VALUES($1,$1,'administration.invitation-accepted','committed',$2)",[acceptedMember.id,JSON.stringify({invitationId:invitation.id})]);
    await db.query('COMMIT');return acceptedMember;
   } catch(error) { try{await db.query('ROLLBACK');}catch{}throw error; }
  });
  companyCommitted=true;
  await client.query("UPDATE identity_bindings SET state='active',updated_at=now() WHERE issuer=$1 AND subject=$2 AND instance_id=$3",[identity.issuer,identity.subject,route.instance_id]);
  await client.query('UPDATE invitation_routes SET accepted_at=$2 WHERE token_hash=$1',[route.token_hash,now]);
  await client.query('UPDATE invitation_continuations SET consumed_at=$2 WHERE continuation_hash=$1',[continuationHash,now]);
  await client.query('COMMIT');
  return {committed:true,companyName:route.company_name,member:{id:member.id,role:member.role,active:member.active}};
 } catch(error) {
  try { await client?.query('ROLLBACK'); } catch {}
  try {
   const own=await binding(catalog,identity),scope=own?.id||route?.instance_id;
   await catalogAudit(catalog,identity,scope,'invitation.accept',error instanceof ApiError?'denied':'failed',{reason:error?.code||'SERVICE_UNAVAILABLE',entityId:!own||own.id===route?.instance_id?invitationId:undefined,entityName:!own||own.id===route?.instance_id?invitationName:undefined});
  } catch {}
  if(error instanceof ApiError)throw error;
  const pending=new ApiError(companyCommitted?'INVITATION_BINDING_PENDING':'INVITATION_ACCEPTANCE_PENDING',503,{repair:companyCommitted?'Your membership committed. Retry this acceptance link to finish sign-in routing.':'No access is active yet. Retry the invitation safely.'});pending.committed=companyCommitted;pending.retryable=true;throw pending;
 } finally { if(client&&client!==catalog)client.release(); }
}

export async function deactivateMember({db,catalog,actorId,targetId,version,_invalidRequest}) {
 let target,alreadyInactive=false,resultVersion,started=false;
 try {
  if(_invalidRequest||!Number.isInteger(version)||version<1)throw new ApiError('INVALID_FIELDS');
  await db.query('BEGIN');started=true;
  const members=(await db.query('SELECT id,issuer,subject,role,active,verified,recovery_enabled,version FROM members ORDER BY id FOR UPDATE')).rows;
  const grantRows=(await db.query(`SELECT m.id,COALESCE(array_agg(DISTINCT rp.permission_key) FILTER (WHERE rp.permission_key IS NOT NULL),'{}') AS grants
   FROM members m LEFT JOIN member_roles mr ON mr.member_id=m.id LEFT JOIN role_permissions rp ON rp.role_id=mr.role_id GROUP BY m.id`)).rows;
  for(const member of members)member.grants=grantRows.find(row=>row.id===member.id)?.grants;
  target=members.find(item=>item.id===targetId);
  if(!target)throw new ApiError('NOT_FOUND',404);
  alreadyInactive=!target.active;
  if(!alreadyInactive) {
   if(target.version!==version)throw new ApiError('STALE_WRITE',409,{repair:'Reload the member list and review the latest state before retrying.'});
   assertAdministrationContinuity(members.map(item=>item.id===targetId?{...item,active:false}:item));
   resultVersion=version+1;
   await db.query('UPDATE members SET active=false,deactivated_at=now(),version=version+1 WHERE id=$1 AND version=$2',[targetId,version]);
   await db.query("INSERT INTO audit(actor_id,subject_id,action,outcome,details) VALUES($1,$2,'administration.member-deactivated','committed',$3)",[actorId,targetId,JSON.stringify({before:{active:true,version},after:{active:false,version:resultVersion}})]);
  } else resultVersion=target.version;
  await db.query('COMMIT');
 } catch(error) { if(started)try{await db.query('ROLLBACK');}catch{}await deniedRoleAudit(db,{actorId,subjectId:target?.id,action:'administration.member-deactivated',error,context:{targetId:validUuid(targetId)?targetId:undefined}});throw error; }
 try { await catalog.query('DELETE FROM sessions WHERE issuer=$1 AND subject=$2',[target.issuer,target.subject]); }
 catch { try{await db.query("INSERT INTO audit(actor_id,subject_id,action,outcome,reason) VALUES($1,$2,'administration.session-revocation','failed','SESSION_REVOCATION_PENDING')",[actorId,targetId]);}catch{}const error=new ApiError('SESSION_REVOCATION_PENDING',503,{repair:'The membership is inactive. Retry this action to finish removing stored sessions.'});error.committed=true;error.retryable=true;throw error; }
 if(alreadyInactive)try{await db.query("INSERT INTO audit(actor_id,subject_id,action,outcome) VALUES($1,$2,'administration.session-revocation','committed')",[actorId,targetId]);}catch{}
 return {committed:true,version:resultVersion};
}
