import {randomUUID} from 'node:crypto';
import {grantsFor} from './authorization.js';
import {ApiError} from './errors.js';
import {hash,secret} from './session.js';
import {audit as catalogAudit} from '../platform/audit.js';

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
 if(typeof value!=='string'||/[\u0000-\u001f\u007f]/.test(value))throw new ApiError('INVALID_FIELDS',400,{displayName:'Enter a name without control characters.'});
 const name=value.trim().replace(/\s{2,}/g,' ');
 if(name.length<2||name.length>120)throw new ApiError('INVALID_FIELDS',400,{displayName:'Enter between 2 and 120 characters.'});
 return name;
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
 if(!validChanges(changes)) throw new ApiError('INVALID_FIELDS');
 let blocked;
 await db.query('BEGIN');
 try {
  const members=(await db.query('SELECT id,role,active,verified,recovery_enabled FROM members ORDER BY id FOR UPDATE')).rows;
  const target=members.find(member=>member.id===targetId);
  if(!target) throw new ApiError('NOT_FOUND',404);
  const prospective=members.map(member=>member.id===targetId?{...member,...changes,recovery_enabled:changes.recoveryEnabled??member.recovery_enabled}:member);
  assertAdministrationContinuity(prospective);
  await db.query('UPDATE members SET role=$2,active=$3,verified=$4,recovery_enabled=$5 WHERE id=$1',[targetId,changes.role??target.role,changes.active??target.active,changes.verified??target.verified,changes.recoveryEnabled??target.recovery_enabled]);
  await db.query("INSERT INTO audit(actor_id,subject_id,action,outcome) VALUES($1,$2,'administration.access-change','committed')",[actorId,targetId]);
  await db.query('COMMIT');
 } catch(error) {
  await db.query('ROLLBACK');
  blocked=error;
 }
 if(blocked) {
  if(['FINAL_ADMIN_REQUIRED','RECOVERY_PATH_REQUIRED'].includes(blocked.code)) await db.query("INSERT INTO audit(actor_id,subject_id,action,outcome,reason) VALUES($1,$2,'administration.access-change','denied',$3)",[actorId,targetId,blocked.code]);
  throw blocked;
 }
 return {committed:true};
}

export async function listCompanyMembers(db) {
 const [members,invitations]=await Promise.all([
  db.query('SELECT id,display_name,email,role,active,verified,recovery_enabled,version,created_at FROM members ORDER BY active DESC,display_name NULLS LAST,created_at'),
  db.query('SELECT id,display_name,email,expires_at,accepted_at,version,created_at FROM invitations ORDER BY created_at DESC')
 ]);
 return {members:members.rows,invitations:invitations.rows};
}

async function auditInvitationFailure(db,actorId,error) {
 const outcome=error instanceof ApiError&&error.status<500?'denied':'failed',reason=error?.code||'SERVICE_UNAVAILABLE';
 try { await (db.freshQuery||db.query)("INSERT INTO audit(actor_id,action,outcome,reason) VALUES($1,'administration.invitation-issued',$2,$3)",[actorId,outcome,reason]); } catch {}
}

async function issueInvitationCommand({db,catalog,instance,actorId,displayName,email,operationId,now=new Date()}) {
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
   await db.query("INSERT INTO audit(actor_id,action,outcome,details) VALUES($1,'administration.invitation-issued','committed',$2)",[actorId,JSON.stringify({invitationId:id,email})]);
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
 catch(error) { await auditInvitationFailure(args.db,args.actorId,error);throw error; }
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

export async function acceptInvitation({catalog,databases,identity,continuation,now=new Date()}) {
 if(!identity?.email)throw invitationDenied();
 if(typeof continuation!=='string'||continuation.length<20||continuation.length>200)throw invitationDenied();
 let verifiedEmail;
 try { verifiedEmail=normalizeEmail(identity.email); } catch { throw invitationDenied(); }
 const continuationHash=hash(continuation||'');
 const client=typeof catalog.connect==='function'?await catalog.connect():catalog;
 let route,member,companyCommitted=false;
 try {
  await client.query('BEGIN');
  route=(await client.query("SELECT c.token_hash,r.instance_id,r.expires_at,r.accepted_at,i.* FROM invitation_continuations c JOIN invitation_routes r ON r.token_hash=c.token_hash JOIN instances i ON i.id=r.instance_id WHERE c.continuation_hash=$1 AND c.consumed_at IS NULL AND c.expires_at>$2 FOR UPDATE OF c,r",[continuationHash,now])).rows[0];
  if(!route||route.accepted_at||new Date(route.expires_at)<=now)throw invitationDenied();
  const preflight=await databases.withAdmin(route,async db=>(await db.query('SELECT email,expires_at,accepted_at,accepted_member_id FROM invitations WHERE token_hash=$1',[route.token_hash])).rows[0]);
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
    await db.query('UPDATE invitations SET accepted_at=$2,accepted_member_id=$3,version=version+1 WHERE id=$1',[invitation.id,now,acceptedMember.id]);
    await db.query("INSERT INTO audit(actor_id,subject_id,action,outcome,details) VALUES($1,$1,'administration.invitation-accepted','committed',$2)",[acceptedMember.id,JSON.stringify({invitationId:invitation.id})]);
    await db.query('COMMIT');return acceptedMember;
   } catch(error) { await db.query('ROLLBACK');throw error; }
  });
  companyCommitted=true;
  await client.query("UPDATE identity_bindings SET state='active',updated_at=now() WHERE issuer=$1 AND subject=$2 AND instance_id=$3",[identity.issuer,identity.subject,route.instance_id]);
  await client.query('UPDATE invitation_routes SET accepted_at=$2 WHERE token_hash=$1',[route.token_hash,now]);
  await client.query('UPDATE invitation_continuations SET consumed_at=$2 WHERE continuation_hash=$1',[continuationHash,now]);
  await client.query('COMMIT');
  return {committed:true,companyName:route.company_name,member:{id:member.id,role:member.role,active:member.active}};
 } catch(error) {
  try { await client.query('ROLLBACK'); } catch {}
  try { await catalogAudit(catalog,identity,route?.instance_id,'invitation.accept',error instanceof ApiError?'denied':'failed'); } catch {}
  if(error instanceof ApiError)throw error;
  const pending=new ApiError(companyCommitted?'INVITATION_BINDING_PENDING':'INVITATION_ACCEPTANCE_PENDING',503,{repair:companyCommitted?'Your membership committed. Retry this acceptance link to finish sign-in routing.':'No access is active yet. Retry the invitation safely.'});pending.committed=companyCommitted;pending.retryable=true;throw pending;
 } finally { if(client!==catalog)client.release(); }
}

export async function deactivateMember({db,catalog,actorId,targetId,version}) {
 if(!Number.isInteger(version)||version<1)throw new ApiError('INVALID_FIELDS');
 let target,alreadyInactive=false,resultVersion;
 await db.query('BEGIN');
 try {
  const members=(await db.query('SELECT id,issuer,subject,role,active,verified,recovery_enabled,version FROM members ORDER BY id FOR UPDATE')).rows;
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
 } catch(error) { await db.query('ROLLBACK');try{await db.query("INSERT INTO audit(actor_id,subject_id,action,outcome,reason) VALUES($1,$2,'administration.member-deactivated',$3,$4)",[actorId,target?.id||null,error instanceof ApiError&&error.status<500?'denied':'failed',error?.code||'SERVICE_UNAVAILABLE']);}catch{}throw error; }
 try { await catalog.query('DELETE FROM sessions WHERE issuer=$1 AND subject=$2',[target.issuer,target.subject]); }
 catch { try{await db.query("INSERT INTO audit(actor_id,subject_id,action,outcome,reason) VALUES($1,$2,'administration.session-revocation','failed','SESSION_REVOCATION_PENDING')",[actorId,targetId]);}catch{}const error=new ApiError('SESSION_REVOCATION_PENDING',503,{repair:'The membership is inactive. Retry this action to finish removing stored sessions.'});error.committed=true;error.retryable=true;throw error; }
 if(alreadyInactive)try{await db.query("INSERT INTO audit(actor_id,subject_id,action,outcome) VALUES($1,$2,'administration.session-revocation','committed')",[actorId,targetId]);}catch{}
 return {committed:true,version:resultVersion};
}
