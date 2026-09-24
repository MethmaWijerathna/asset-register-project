import test from 'node:test';
import assert from 'node:assert/strict';
import {createRecovery,issueRecoveryProof} from '../app/recovery.js';
import {hash} from '../app/session.js';
import {localRecoveryProvider,validateRecoveryPassword} from '../platform/local-recovery-provider.js';

function recoveryHarness({expired=false,providerResetError,claimUpdateError}={}) {
 const events=[],row={token_hash:hash('fresh-proof'),instance_id:'company',issuer:'local',subject:'member',expires_at:new Date(Date.now()+60000),claimed_at:null};let claimed=false;
 const query=async(sql,params)=>{
  sql=String(sql);events.push({sql,params});
  if(sql.startsWith('SELECT p.*'))return {rows:!expired&&!claimed&&params[0]===row.token_hash?[row]:[]};
  if(sql.startsWith('UPDATE recovery_proofs')){if(claimUpdateError)throw claimUpdateError;if(claimed)return {rows:[]};claimed=true;return {rows:[{...row,claimed_at:new Date()}]};}
  return {rows:[]};
 };
 const client={query,release(){events.push({sql:'RELEASE'});}},pool={query,connect:async()=>client};
 const provider={validate:async(_subject,password)=>validateRecoveryPassword(password,'member'),reset:async(subject)=>{events.push({sql:'PROVIDER_RESET',params:[subject]});if(providerResetError)throw providerResetError;}};
 return {events,recovery:createRecovery({pool,provider,providerType:'local',origin:'https://app.test'}),request:{headers:{origin:'https://app.test'},body:{proof:'fresh-proof',password:'a-secure-password-42'}}};
}

test('local recovery consumes proof once, revokes old sessions and attempts, and audits without secret values',async()=>{
 const {events,recovery,request}=recoveryHarness();assert.deepEqual(await recovery.complete(request),{committed:true});
 await assert.rejects(recovery.complete(request),{code:'INVALID_RECOVERY_PROOF'});
 assert.ok(events.some(item=>item.sql.startsWith('DELETE FROM sessions')));assert.ok(events.some(item=>item.sql==='DELETE FROM oidc_attempts'));assert.ok(events.some(item=>item.sql==='PROVIDER_RESET'));
 assert.ok(events.findIndex(item=>item.sql==='PROVIDER_RESET')<events.findIndex(item=>item.sql.startsWith('DELETE FROM sessions')));
 assert.ok(events.some(item=>item.params?.includes('identity.recovery')&&item.params?.includes('committed')));
 assert.equal(JSON.stringify(events).includes('fresh-proof'),false);assert.equal(JSON.stringify(events).includes('a-secure-password-42'),false);
});

test('expired proof and a concurrent loser receive the same generic non-retryable error',async()=>{
 const expired=recoveryHarness({expired:true});await assert.rejects(expired.recovery.complete(expired.request),error=>error.code==='INVALID_RECOVERY_PROOF'&&error.committed===false&&error.retryable===false);
 const active=recoveryHarness();const outcomes=await Promise.allSettled([active.recovery.complete(active.request),active.recovery.complete(active.request)]);
 assert.equal(outcomes.filter(item=>item.status==='fulfilled').length,1);assert.equal(outcomes.filter(item=>item.status==='rejected'&&item.reason.code==='INVALID_RECOVERY_PROOF').length,1);
});

test('provider failure leaves consumed proof failed closed with honest commit state and sanitized audit',async()=>{
 const {events,recovery,request}=recoveryHarness({providerResetError:new Error('provider unavailable')});
 await assert.rejects(recovery.complete(request),error=>error.code==='RECOVERY_FAILED'&&error.committed===true&&error.retryable===false);
 assert.ok(events.some(item=>item.params?.includes('identity.recovery')&&item.params?.includes('failed')));
 await assert.rejects(recovery.complete(request),{code:'INVALID_RECOVERY_PROOF'});
});

test('hosted recovery exposes only its configured provider handoff and never accepts local proof',async()=>{
 const recovery=createRecovery({pool:{},providerType:'hosted',origin:'https://app.test',providerRecoveryUrl:'https://identity.example/recover'});
 assert.deepEqual(recovery.config(),{providerType:'hosted',recoveryMode:'provider-owned',recoveryUrl:'https://identity.example/recover'});
 await assert.rejects(recovery.complete({}),{code:'LOCAL_RECOVERY_UNAVAILABLE'});
});

test('password validation mirrors the configured local minimum before proof is consumed',()=>{
 assert.equal(validateRecoveryPassword('a-secure-password-42','member'),'a-secure-password-42');
 assert.throws(()=>validateRecoveryPassword('short','member'),error=>error.code==='PASSWORD_POLICY_REJECTED'&&Boolean(error.fields.password));
 assert.throws(()=>validateRecoveryPassword('member','member'),{code:'PASSWORD_POLICY_REJECTED'});
});

test('a rejected password is audited without consuming the proof or revoking sessions, and the proof remains usable',async()=>{
 const {events,recovery,request}=recoveryHarness();request.body.password='short';
 await assert.rejects(recovery.complete(request),{code:'PASSWORD_POLICY_REJECTED'});
 assert.equal(events.some(item=>item.sql.startsWith('UPDATE recovery_proofs')),false);
 assert.equal(events.some(item=>item.sql.startsWith('DELETE FROM sessions')),false);
 assert.ok(events.some(item=>item.params?.includes('identity.recovery')&&item.params?.includes('denied')));
 request.body.password='a-secure-password-42';assert.deepEqual(await recovery.complete(request),{committed:true});
});

test('a failed claim update always rolls back before releasing its pooled connection',async()=>{
 const {events,recovery,request}=recoveryHarness({claimUpdateError:new Error('write failed')});
 await assert.rejects(recovery.complete(request),/write failed/);
 assert.ok(events.some(item=>item.sql==='ROLLBACK'));
 assert.ok(events.findIndex(item=>item.sql==='ROLLBACK')<events.findIndex(item=>item.sql==='RELEASE'));
});

test('installer issuance replaces prior proof, stores only its hash, and expires after fifteen minutes',async()=>{
 const statements=[],client={query:async(sql,params)=>{statements.push({sql:String(sql),params});return {rows:[]};},release(){}};
 const pool={query:async()=>({rows:[{id:'company',state:'active'}]}),connect:async()=>client};
 const databases={migrate:async()=>{},withRuntime:async(_instance,run)=>run({query:async()=>({rows:[{id:'member'}]})})};
 const now=new Date('2026-09-20T10:00:00Z'),issued=await issueRecoveryProof({pool,databases,issuer:'local',subject:'member',now});
 const insert=statements.find(item=>item.sql.startsWith('INSERT INTO recovery_proofs'));
 assert.equal(insert.params[0],hash(issued.proof));assert.notEqual(insert.params[0],issued.proof);assert.equal(issued.expiresAt.toISOString(),'2026-09-20T10:15:00.000Z');assert.match(insert.sql,/ON CONFLICT\(issuer,subject\) DO UPDATE/);
});

test('installer issuance rejects inactive Companies and ineligible members with an attributable audit',async()=>{
 for(const state of [undefined,'pending','failed']) {
  const statements=[],pool={query:async(sql,params)=>{statements.push({sql:String(sql),params});return String(sql).startsWith('SELECT * FROM instances')?{rows:state?[{id:'company',state}]:[]}:{rows:[]};}};
  await assert.rejects(issueRecoveryProof({pool,databases:{},issuer:'local',subject:'member'}),{code:'RECOVERY_NOT_ELIGIBLE'});
  assert.ok(statements.some(item=>item.sql.startsWith('INSERT INTO audit')&&item.params?.includes('denied')));
 }
 const statements=[],pool={query:async(sql,params)=>{statements.push({sql:String(sql),params});return String(sql).startsWith('SELECT * FROM instances')?{rows:[{id:'company',state:'active'}]}:{rows:[]};}};
 const databases={migrate:async()=>{},withRuntime:async(_instance,run)=>run({query:async sql=>{statements.push({sql:String(sql)});return {rows:[]};}})};
 await assert.rejects(issueRecoveryProof({pool,databases,issuer:'local',subject:'member'}),{code:'RECOVERY_NOT_ELIGIBLE'});
 const eligibility=statements.find(item=>item.sql.startsWith('SELECT id FROM members')).sql;
 assert.match(eligibility,/active AND verified AND recovery_enabled/);
 assert.ok(statements.some(item=>item.sql.startsWith('INSERT INTO audit')&&item.params?.includes('denied')));
});

test('only reset-password HTTP 400 responses are presented as password-policy errors',async()=>{
 const fetcher=async url=>{
  if(String(url).endsWith('/protocol/openid-connect/token'))return new Response(JSON.stringify({access_token:'token'}),{status:200,headers:{'Content-Type':'application/json'}});
  if(String(url).endsWith('/reset-password'))return new Response(null,{status:204});
  return new Response(null,{status:400});
 };
 const provider=localRecoveryProvider({issuer:'https://identity.test/realms/assetflow',clientId:'recovery',clientSecret:'x'.repeat(32),fetcher});
 await assert.rejects(provider.reset('member','a-secure-password-42'),error=>error.code!=='PASSWORD_POLICY_REJECTED'&&/operation failed/.test(error.message));
});
