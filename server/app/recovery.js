import {randomBytes} from 'node:crypto';
import {audit} from '../platform/audit.js';
import {binding} from '../platform/catalog.js';
import {ApiError} from './errors.js';
import {hash} from './session.js';

const proofLifetimeMs=15*60*1000;
const genericProofError=()=>new ApiError('INVALID_RECOVERY_PROOF',400,{proof:'The recovery code is invalid, expired, or already used.'});
const recoveryFailure=error=>{
 const failure=error instanceof ApiError?error:new ApiError('RECOVERY_FAILED',502,{repair:'Ask the installer for a new recovery code before retrying.'});
 failure.committed=true;failure.retryable=false;return failure;
};
async function recordOutcome(pool,identity,instanceId,action,outcome,reason) {
 try { await audit(pool,identity,instanceId,action,outcome,{reason}); } catch {}
}

export async function issueRecoveryProof({pool,databases,issuer,subject,now=new Date()}) {
 const identity={issuer,subject},instance=await binding(pool,identity);
 if(!instance||instance.state!=='active') {
  await recordOutcome(pool,identity,instance?.id,'identity.recovery-issued','denied','RECOVERY_NOT_ELIGIBLE');
  throw new ApiError('RECOVERY_NOT_ELIGIBLE',403);
 }
 let member;
 try {
  await databases.migrate(instance);
  member=await databases.withRuntime(instance,async db=>(await db.query('SELECT id FROM members WHERE issuer=$1 AND subject=$2 AND active AND verified AND recovery_enabled',[issuer,subject])).rows[0]);
 } catch(error) {
  await recordOutcome(pool,identity,instance.id,'identity.recovery-issued','failed',error?.code||'SERVICE_UNAVAILABLE');
  throw error;
 }
 if(!member) {
  await recordOutcome(pool,identity,instance.id,'identity.recovery-issued','denied','RECOVERY_NOT_ELIGIBLE');
  throw new ApiError('RECOVERY_NOT_ELIGIBLE',403);
 }
 const proof=randomBytes(32).toString('base64url'),expiresAt=new Date(now.getTime()+proofLifetimeMs),client=await pool.connect();
 try {
  await client.query('BEGIN');
  await client.query('DELETE FROM recovery_proofs WHERE expires_at<=now()');
  await client.query(`INSERT INTO recovery_proofs(token_hash,instance_id,issuer,subject,expires_at,claimed_at)
   VALUES($1,$2,$3,$4,$5,NULL)
   ON CONFLICT(issuer,subject) DO UPDATE SET token_hash=excluded.token_hash,instance_id=excluded.instance_id,expires_at=excluded.expires_at,claimed_at=NULL,created_at=now()`,[hash(proof),instance.id,issuer,subject,expiresAt]);
  await audit(client,identity,instance.id,'identity.recovery-issued','committed');
  await client.query('COMMIT');
  return {proof,expiresAt};
 } catch(error) { try{await client.query('ROLLBACK');}catch{}await recordOutcome(pool,identity,instance.id,'identity.recovery-issued','failed',error.code||'SERVICE_UNAVAILABLE');throw error; }
 finally { client.release(); }
}

export function createRecovery({pool,provider,providerType='local',origin,providerRecoveryUrl}) {
 return {
  config() { return providerType==='local'?{providerType,recoveryMode:'installer-assisted'}:{providerType,recoveryMode:'provider-owned',recoveryUrl:providerRecoveryUrl}; },
  async complete(req) {
   if(providerType!=='local'||!provider) throw new ApiError('LOCAL_RECOVERY_UNAVAILABLE',409);
   if(req.headers.origin!==origin) throw new ApiError('RECOVERY_ORIGIN_REJECTED',403);
   const body=req.body;
   if(!body||typeof body!=='object'||Array.isArray(body)||Object.keys(body).some(key=>!['proof','password'].includes(key))||typeof body.proof!=='string') throw genericProofError();
   const proofHash=hash(body.proof),candidate=(await pool.query(`SELECT p.* FROM recovery_proofs p JOIN instances i ON i.id=p.instance_id
    WHERE p.token_hash=$1 AND p.claimed_at IS NULL AND p.expires_at>now() AND i.state='active'`,[proofHash])).rows[0];
   if(!candidate) throw genericProofError();
   const identity={issuer:candidate.issuer,subject:candidate.subject};
   try { await provider.validate(candidate.subject,body.password); }
   catch(error) {
    await recordOutcome(pool,identity,candidate.instance_id,'identity.recovery',error instanceof ApiError?'denied':'failed',error.code||'RECOVERY_FAILED');
    if(error instanceof ApiError)throw error;
    throw new ApiError('RECOVERY_FAILED',502,{repair:'Try again after the local identity provider is available.'});
   }
   const client=await pool.connect();let claimed;
   try {
    await client.query('BEGIN');
    claimed=(await client.query('UPDATE recovery_proofs SET claimed_at=now() WHERE token_hash=$1 AND claimed_at IS NULL AND expires_at>now() RETURNING *',[proofHash])).rows[0];
    if(!claimed)throw genericProofError();
    await audit(client,{issuer:claimed.issuer,subject:claimed.subject},claimed.instance_id,'identity.recovery-proof','claimed');
    await client.query('COMMIT');
   } catch(error) { try { await client.query('ROLLBACK'); } catch {} await recordOutcome(pool,identity,candidate.instance_id,'identity.recovery',error instanceof ApiError?'denied':'failed',error.code||'RECOVERY_FAILED');throw error; }
   finally { client.release(); }
   try { await provider.reset(claimed.subject,body.password); }
   catch(error) {
    await recordOutcome(pool,identity,claimed.instance_id,'identity.recovery','failed',error.code||'RECOVERY_FAILED');
    throw recoveryFailure(error);
   }
   let completionClient;
   try {
    completionClient=await pool.connect();
    await completionClient.query('BEGIN');
    await completionClient.query('DELETE FROM sessions WHERE issuer=$1 AND subject=$2',[claimed.issuer,claimed.subject]);
    await completionClient.query('DELETE FROM oidc_attempts');
    await audit(completionClient,identity,claimed.instance_id,'identity.recovery','committed');
    await completionClient.query('COMMIT');
   } catch(error) {
    if(completionClient)try { await completionClient.query('ROLLBACK'); } catch {}
    await recordOutcome(pool,identity,claimed.instance_id,'identity.recovery','failed',error.code||'RECOVERY_FAILED');
    throw recoveryFailure(error);
   } finally {
    completionClient?.release();
   }
   return {committed:true};
  }
 };
}
