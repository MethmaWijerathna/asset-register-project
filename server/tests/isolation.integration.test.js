import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {readFile} from 'node:fs/promises';
import https from 'node:https';
import pg from 'pg';
import {catalogPool,migrateCatalog,binding} from '../platform/catalog.js';
import {CompanyDatabases} from '../platform/company-db.js';
import {Provisioning} from '../platform/provisioning.js';
import {Sessions} from '../app/session.js';
import {createIdentity} from '../app/identity.js';
import {createApp} from '../app/index.js';
import {instanceContext} from '../app/instance-context.js';
import {resolveSignInDestination} from '../app/authorization.js';
import {createRecovery} from '../app/recovery.js';
import {oidcFixture} from './oidc-fixture.js';
import {acceptInvitation,changeMemberAccess,deactivateMember,issueInvitation,prepareInvitation,replaceRoleGrants} from '../app/administration.js';
import {readAuditLogs} from '../app/audit-log.js';
import {audit} from '../platform/audit.js';
import {ProvisioningJobs} from '../platform/jobs.js';
import {runWorker} from '../worker/index.js';

test('real PostgreSQL isolation, retries, durable sessions and signed local OIDC',async t=>{
 assert.ok(process.env.TEST_DATABASE_URL,'Set TEST_DATABASE_URL to a disposable PostgreSQL cluster admin URL.');
 assert.ok(process.env.TEST_TLS_CERT&&process.env.TEST_TLS_KEY,'Provide trusted localhost test TLS files and NODE_EXTRA_CA_CERTS.');
 const admin=new pg.Pool({connectionString:process.env.TEST_DATABASE_URL,max:2});
 const name='af_test_'+randomUUID().replaceAll('-','');await admin.query(`CREATE DATABASE "${name}"`);
 const url=new URL(process.env.TEST_DATABASE_URL);url.pathname='/'+name;
 const pool=catalogPool(url.toString()),databases=new CompanyDatabases(process.env.TEST_DATABASE_URL);
 const tls={cert:await readFile(process.env.TEST_TLS_CERT),key:await readFile(process.env.TEST_TLS_KEY)};
 let fixture,server,app,workerWork;const workerAbort=new AbortController();
 try {
  await migrateCatalog(pool);const provisioning=new Provisioning(pool,databases),jobs=new ProvisioningJobs(pool,{leaseSeconds:2,maxAttempts:2});
  const a={issuer:'local-unit',subject:'admin-a'},b={issuer:'local-unit',subject:'admin-b'},op=randomUUID();
  await t.test('concurrent signup and retries retain one database and admin',async()=>{
   await Promise.all(Array.from({length:8},()=>provisioning.create(a,'Company A',op)));
   await Promise.all(Array.from({length:8},()=>provisioning.resume(a,op)));
   const row=await binding(pool,a);assert.equal(row.state,'active');
   assert.equal((await pool.query('SELECT count(*)::int AS n FROM instances')).rows[0].n,1);
   assert.equal((await pool.query('SELECT count(*)::int AS n FROM identity_bindings WHERE issuer=$1 AND subject=$2 AND state=\'active\'',[a.issuer,a.subject])).rows[0].n,1);
   assert.deepEqual((await pool.query('SELECT version FROM schema_versions ORDER BY version')).rows.map(row=>row.version),[1,2,3,4,5,6]);
   await databases.withRuntime(row,async db=>assert.equal((await db.query('SELECT count(*)::int AS n FROM members')).rows[0].n,1));
   await assert.rejects(provisioning.create(a,'Another',randomUUID()),{code:'INSTANCE_BOUND'});
  });
  await t.test('only one lease wins and an expired lease is safely resumed to exhaustion',async()=>{
   const instance=await binding(pool,a);await jobs.enqueue(instance.id);
   const raced=await Promise.all(Array.from({length:8},()=>jobs.lease())),leased=raced.filter(Boolean);
   assert.equal(leased.length,1);await pool.query("UPDATE provisioning_jobs SET leased_until=now()-interval '1 second' WHERE instance_id=$1",[instance.id]);
   const resumed=await jobs.lease();assert.ok(resumed);assert.notEqual(resumed.lease_token,leased[0].lease_token);assert.equal(resumed.attempts,2);
   assert.equal((await jobs.fail(resumed,'CONTROLLED_FAILURE')).state,'failed');assert.equal((await jobs.inspect(instance.id)).last_error_code,'CONTROLLED_FAILURE');
   await pool.query('DELETE FROM provisioning_jobs WHERE instance_id=$1',[instance.id]);
  });
  await t.test('an active schema-v1 Company upgrades in place before workspace access',async()=>{
   const row=await binding(pool,a),companyUrl=new URL(process.env.TEST_DATABASE_URL);companyUrl.pathname='/'+row.database_name;
   const companyAdmin=new pg.Pool({connectionString:companyUrl.toString()});
   try {
    const before=(await companyAdmin.query('SELECT id,issuer,subject FROM members')).rows;
    await companyAdmin.query('DROP TRIGGER audit_presentation ON audit');
    await companyAdmin.query('DROP FUNCTION capture_audit_presentation()');
    await companyAdmin.query('DROP FUNCTION audit_display_text(text,integer)');
    await companyAdmin.query('ALTER TABLE audit DROP COLUMN presentation');
    await companyAdmin.query('DROP INDEX audit_newest');
    await companyAdmin.query('DROP TABLE member_roles,role_permissions,roles,permissions');
    await companyAdmin.query('DROP TABLE invitations');
    await companyAdmin.query('ALTER TABLE audit DROP COLUMN details');
    await companyAdmin.query('ALTER TABLE members DROP COLUMN display_name, DROP COLUMN email, DROP COLUMN version, DROP COLUMN deactivated_at');
    await companyAdmin.query('DELETE FROM schema_versions WHERE version>1');
    await companyAdmin.query('ALTER TABLE members DROP COLUMN recovery_enabled');
    await companyAdmin.query('ALTER TABLE members DROP CONSTRAINT members_role_check');
    await companyAdmin.query("ALTER TABLE members ADD CONSTRAINT members_role_check CHECK (role='company_admin')");
    const context=await instanceContext(pool,databases,a);assert.equal(context.member.role,'company_admin');
    assert.equal((await companyAdmin.query('SELECT count(*)::int AS n FROM schema_versions WHERE version=2')).rows[0].n,1);
    assert.equal((await companyAdmin.query('SELECT count(*)::int AS n FROM schema_versions WHERE version=3')).rows[0].n,1);
    assert.equal((await companyAdmin.query('SELECT count(*)::int AS n FROM schema_versions WHERE version=4')).rows[0].n,1);
    assert.equal((await companyAdmin.query('SELECT count(*)::int AS n FROM schema_versions WHERE version=5')).rows[0].n,1);
    assert.deepEqual((await companyAdmin.query('SELECT version FROM schema_versions ORDER BY version')).rows.map(row=>row.version),[1,2,3,4,5,6]);
    assert.equal((await companyAdmin.query('SELECT count(*)::int AS n FROM roles WHERE built_in')).rows[0].n,5);
    assert.equal((await companyAdmin.query("SELECT count(*)::int AS n FROM member_roles mr JOIN roles r ON r.id=mr.role_id WHERE r.key='company_admin'")).rows[0].n,1);
    assert.equal((await companyAdmin.query('SELECT recovery_enabled FROM members LIMIT 1')).rows[0].recovery_enabled,true);
    assert.equal((await companyAdmin.query("SELECT count(*)::int AS n FROM information_schema.columns WHERE table_name='members' AND column_name IN ('display_name','email','version','deactivated_at')")).rows[0].n,4);
    assert.deepEqual((await companyAdmin.query('SELECT id,issuer,subject FROM members')).rows,before);
    await companyAdmin.query("INSERT INTO members(id,issuer,subject,role) VALUES($1,'local-unit','schema-v2-employee','employee')",[randomUUID()]);
   } finally { await companyAdmin.end(); }
  });
  await t.test('invitation acceptance is isolated, serialized, idempotent after interruption, and deactivation revokes all sessions',async()=>{
   const instance=await binding(pool,a),operationId=randomUUID();let issued;
   await databases.withAdmin(instance,async db=>{issued=await issueInvitation({db,catalog:pool,instance,actorId:instance.id,displayName:'Invited Employee',email:'invitee@example.test',operationId});});
   assert.ok(issued.acceptanceToken);assert.equal(JSON.stringify(await pool.query("SELECT action,outcome FROM audit WHERE action LIKE 'invitation.%'")).includes(issued.acceptanceToken),false);
   const prepared=await prepareInvitation(pool,issued.acceptanceToken),invitee={issuer:'local-unit',subject:'invitee',email:'invitee@example.test'};
   const raced=await Promise.allSettled([acceptInvitation({catalog:pool,databases,identity:invitee,continuation:prepared.continuation}),acceptInvitation({catalog:pool,databases,identity:invitee,continuation:prepared.continuation})]);
   assert.equal(raced.filter(item=>item.status==='fulfilled').length,1);assert.equal(raced.find(item=>item.status==='rejected').reason.code,'INVITATION_INVALID');
   const inviteeInstance=await binding(pool,invitee);assert.equal(inviteeInstance.id,instance.id);
   let invitedMember;await databases.withRuntime(instance,async db=>{const rows=(await db.query("SELECT * FROM members WHERE issuer=$1 AND subject=$2",[invitee.issuer,invitee.subject])).rows;assert.equal(rows.length,1);invitedMember=rows[0];assert.equal(invitedMember.role,'employee');assert.equal(invitedMember.active,true);});
   await pool.query("INSERT INTO sessions(token_hash,issuer,subject,csrf,expires_at) VALUES('invitee-session-1',$1,$2,'x',now()+interval '1 hour'),('invitee-session-2',$1,$2,'y',now()+interval '1 hour')",[invitee.issuer,invitee.subject]);
   await databases.withAdmin(instance,db=>deactivateMember({db,catalog:pool,actorId:instance.id,targetId:invitedMember.id,version:invitedMember.version}));
   assert.equal((await pool.query('SELECT count(*)::int AS n FROM sessions WHERE issuer=$1 AND subject=$2',[invitee.issuer,invitee.subject])).rows[0].n,0);
   await assert.rejects(instanceContext(pool,databases,invitee),{code:'ACCESS_DENIED'});
   await assert.rejects(databases.withAdmin(instance,db=>issueInvitation({db,catalog:pool,instance,actorId:instance.id,displayName:'Former Employee',email:invitee.email,operationId:randomUUID()})),error=>error.code==='INVALID_FIELDS'&&/Company member/.test(error.fields.email));
   await pool.query("INSERT INTO sessions(token_hash,issuer,subject,csrf,expires_at) VALUES('invitee-session-pending',$1,$2,'z',now()+interval '1 hour')",[invitee.issuer,invitee.subject]);
   await assert.rejects(databases.withAdmin(instance,db=>deactivateMember({db,catalog:{query:async()=>{throw new Error('catalog unavailable');}},actorId:instance.id,targetId:invitedMember.id,version:invitedMember.version})),error=>error.code==='SESSION_REVOCATION_PENDING'&&error.committed&&error.retryable);
   await databases.withAdmin(instance,db=>deactivateMember({db,catalog:pool,actorId:instance.id,targetId:invitedMember.id,version:invitedMember.version}));
   assert.equal((await pool.query('SELECT count(*)::int AS n FROM sessions WHERE issuer=$1 AND subject=$2',[invitee.issuer,invitee.subject])).rows[0].n,0);
  });
  await t.test('failure after database initialization resumes original allocation after restart',async()=>{
   const operation=randomUUID();await provisioning.create(b,'Company B',operation);const initial=await binding(pool,b);
   const broken=new Provisioning(pool,{initialize:async row=>{await databases.initialize(row);throw new Error('activation interrupted');}});
   assert.equal((await broken.resume(b,operation)).state,'failed');
   await assert.rejects(instanceContext(pool,databases,b),{code:'WORKSPACE_NOT_READY'});
   const restarted=new Provisioning(pool,new CompanyDatabases(process.env.TEST_DATABASE_URL));
   try{assert.equal((await restarted.resume(b,operation)).state,'active');}finally{await restarted.databases.close();}
   const final=await binding(pool,b);assert.equal(final.database_name,initial.database_name);assert.equal(final.id,initial.id);
   await databases.withRuntime(final,async db=>assert.equal((await db.query('SELECT count(*)::int AS n FROM members')).rows[0].n,1));
  });
  await t.test('live audit projection preserves trigger snapshots, filters both sources, paginates and isolates Companies',async()=>{
   const own=await binding(pool,a),foreign=await binding(pool,b),memberId=randomUUID(),canary='SECRET_PAYLOAD_CANARY';
   await databases.withAdmin(own,async db=>{
    await db.query('UPDATE members SET display_name=$2 WHERE id=$1',[own.id,'Saved administrator']);
    await db.query("INSERT INTO members(id,issuer,subject,role,display_name) VALUES($1,'test','audit-target','employee','Saved employee')",[memberId]);
    await changeMemberAccess(db,{actorId:own.id,targetId:memberId,changes:{active:false}});
    const saved=(await db.query("SELECT presentation FROM audit WHERE action='administration.access-change' ORDER BY id DESC LIMIT 1")).rows[0].presentation;
    assert.equal(saved.actorName,'Saved administrator');assert.equal(saved.entityName,'Saved employee');assert.equal(saved.entityType,'member');assert.equal(saved.before.active,true);assert.equal(saved.after.active,false);
    await db.query('UPDATE members SET display_name=$2 WHERE id=$1',[own.id,'Renamed administrator']);
    await db.query('UPDATE members SET display_name=$2 WHERE id=$1',[memberId,'Renamed employee']);
    await db.query("INSERT INTO audit(actor_id,action,outcome,details,created_at) VALUES($1,'administration.role-created','committed',$2,'2040-01-01T00:00:00.123456Z')",[own.id,JSON.stringify({roleId:randomUUID(),after:{name:'Timed Company role',grants:[]},password:canary})]);
   });
   await audit(pool,a,own.id,'company.provision','failed',{entityName:'Catalog saved Company',reason:'INITIALIZATION_FAILED'});
   await pool.query("INSERT INTO audit(instance_id,issuer,subject,action,outcome,presentation,created_at) VALUES($1,'test','timed','company.activated','committed',$2,'2040-01-01T00:00:00.123456Z'),($1,'test','microsecond','company.activated','committed',$3,'2040-01-01T00:00:00.123457Z')",[own.id,JSON.stringify({entityName:'Timed catalog Company'}),JSON.stringify({entityName:'Newest microsecond'})]);
   await audit(pool,b,foreign.id,'company.activated','committed',{entityName:'Foreign Company canary'});
   await audit(pool,a,null,'company.activated','committed',{entityName:'Unbound Company canary'});
   const read=query=>databases.withRuntime(own,db=>readAuditLogs({catalog:pool,db,instance:own,query}));
   const access=(await read({search:'Saved employee'})).entries;assert.equal(access.length,1);assert.equal(access[0].actor.name,'Saved administrator');assert.equal(access[0].before.active,true);assert.equal(access[0].after.active,false);
   assert.equal((await read({search:'Renamed employee'})).entries.length,0);
   assert.equal((await read({search:'Catalog saved Company'})).entries.length,1);
   assert.equal((await read({search:'INITIALIZATION FAILED'})).entries.length,1);
   for(const search of [canary,'Foreign Company canary','Unbound Company canary','no-such-activity'])assert.equal((await read({search})).entries.length,0,search);
   const first=await read({limit:'2',from:'2040-01-01',to:'2040-01-01'});assert.equal(first.entries[0].entity.name,'Newest microsecond');assert.equal(first.entries[1].entity.name,'Timed Company role');assert.ok(first.nextCursor);
   const second=await read({limit:'2',from:'2040-01-01',to:'2040-01-01',cursor:first.nextCursor});assert.equal(second.entries.length,1);assert.equal(second.entries[0].entity.name,'Timed catalog Company');assert.equal(second.nextCursor,null);
   const recent=await databases.withRuntime(own,db=>readAuditLogs({catalog:pool,db,instance:own,recent:true,query:{limit:'2'}}));assert.deepEqual(recent.entries,first.entries);
   assert.equal(new Set([...first.entries,...second.entries].map(entry=>entry.id)).size,3);assert.ok(first.entries.every(entry=>/^[A-Za-z0-9_-]{43}$/.test(entry.id)));
   await databases.withRuntime(own,async db=>{await assert.rejects(db.query("UPDATE audit SET outcome='failed'"),/permission denied/);await assert.rejects(db.query('DELETE FROM audit'),/permission denied/);});
  });
  await t.test('catalog audit migration upgrades older rows without losing historical events',async()=>{
   const before=(await pool.query('SELECT count(*)::int AS n FROM audit')).rows[0].n;
   await pool.query('ALTER TABLE audit DROP COLUMN reason,DROP COLUMN presentation');await pool.query('DROP INDEX audit_instance_newest');await pool.query('DELETE FROM schema_versions WHERE version=5');
   await migrateCatalog(pool);assert.deepEqual((await pool.query('SELECT version FROM schema_versions ORDER BY version')).rows.map(row=>row.version),[1,2,3,4,5,6]);assert.equal((await pool.query('SELECT count(*)::int AS n FROM audit')).rows[0].n,before);
  });
  await t.test('Company credentials cannot connect to the other database or change membership',async()=>{
   const rowA=await binding(pool,a),rowB=await binding(pool,b);assert.notEqual(rowA.database_name,rowB.database_name);
   const foreign=new URL(process.env.TEST_DATABASE_URL);foreign.pathname='/'+rowB.database_name;foreign.username=rowA.runtime_role;foreign.password=rowA.runtime_password;
   const client=new pg.Client({connectionString:foreign.toString()});await assert.rejects(client.connect(),/permission denied/);await client.end();
   await databases.withRuntime(rowA,async db=>{assert.equal((await db.query('SELECT subject FROM members WHERE issuer=$1 AND subject=$2',[a.issuer,a.subject])).rows[0].subject,a.subject);await assert.rejects(db.query("UPDATE members SET active=false"),/permission denied/);});
  });
  await t.test('runtime connections admit five callers, queue the sixth, and recover after errors',async()=>{
   const instance=await binding(pool,a),releases=[];let entered=0;
   const calls=Array.from({length:6},()=>databases.withRuntime(instance,async()=>{entered++;await new Promise(resolve=>releases.push(resolve));}));
   const waitFor=async expected=>{for(let attempt=0;attempt<50&&entered<expected;attempt++)await new Promise(resolve=>setTimeout(resolve,10));assert.equal(entered,expected);};
   await waitFor(5);assert.equal(releases.length,5);releases.shift()();await waitFor(6);
   for(const release of releases.splice(0))release();await Promise.all(calls);assert.equal(databases.runtimeCount,0);
   await assert.rejects(databases.withRuntime(instance,async()=>{throw new Error('controlled callback failure');}),/controlled callback failure/);
   assert.equal(databases.runtimeCount,0);assert.equal(databases.runtimeWaiters.length,0);
  });
  await t.test('failure after database or runtime-role creation resumes without a second allocation',async()=>{
   for(const boundary of ['CREATE DATABASE','CREATE ROLE']){
    const actor={issuer:'local-unit',subject:randomUUID()},operation=randomUUID();await provisioning.create(actor,'Partial stage',operation);
    const before=await binding(pool,actor),partial=new CompanyDatabases(process.env.TEST_DATABASE_URL),query=partial.admin.query.bind(partial.admin);let injected=false;
    partial.admin.query=async(...args)=>{const result=await query(...args);if(!injected&&String(args[0]).startsWith(boundary)){injected=true;throw new Error('stage interruption');}return result;};
    try{assert.equal((await new Provisioning(pool,partial).resume(actor,operation)).state,'failed');assert.equal(injected,true);}finally{await partial.close();}
    assert.equal((await provisioning.resume(actor,operation)).state,'active');assert.equal((await binding(pool,actor)).database_name,before.database_name);
   }
  });
  workerWork=runWorker({catalog:pool,databases,jobs,signal:workerAbort.signal,pollMs:10});
  fixture=await oidcFixture(tls);const sessions=new Sessions(pool);
  server=https.createServer(tls,(req,res)=>app(req,res));await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  const origin='https://localhost:'+server.address().port;
  const identity=await createIdentity({issuer:fixture.issuer,clientId:'assetflow',clientSecret:'test-only-secret',origin},pool,sessions,{resolveContinuation:(actor,path)=>resolveSignInDestination(pool,databases,actor,path,'local')});
  let resetSubject;const recovery=createRecovery({pool,provider:{validate:async()=>{},reset:async subject=>{resetSubject=subject;}},providerType:'local',origin});
  app=createApp({pool,databases,identity,sessions,origin,recovery,provisioningJobs:jobs});
  const request=(path,options={})=>fetch(origin+path,{redirect:'manual',...options});
  const cookieOf=response=>response.headers.getSetCookie().filter(x=>!x.includes('Expires=Thu, 01 Jan 1970')).at(-1)?.split(';')[0];
  async function signIn(subject,claims={},badSignature=false,returnTo){const start=await request('/api/v1/identity/start'+(returnTo?'?returnTo='+encodeURIComponent(returnTo):''));const callback=fixture.authorize(start.headers.get('location'),subject,claims,badSignature);const response=await fetch(callback,{redirect:'manual',headers:{cookie:cookieOf(start)}});return {response,callback,attemptCookie:cookieOf(start),cookie:cookieOf(response)};}
  let authCookie,csrf,setupDraftScope;
  await t.test('verified local OIDC creates rotated HttpOnly session, replay and invalid claims fail',async()=>{
   const login=await signIn('verified-admin');assert.equal(login.response.headers.get('location'),'/');authCookie=login.cookie;
   assert.match(login.response.headers.getSetCookie().join(';'),/HttpOnly/);assert.match(login.response.headers.getSetCookie().join(';'),/Secure/);
   const session=await request('/api/v1/session',{headers:{cookie:authCookie}});assert.equal(session.status,200);const sessionBody=await session.json();csrf=sessionBody.csrfToken;setupDraftScope=sessionBody.setupDraftScope;assert.match(setupDraftScope,/^[a-f0-9]{64}$/);
   const replay=await fetch(login.callback,{redirect:'manual',headers:{cookie:login.attemptCookie}});assert.match(replay.headers.get('location'),/INVALID_CALLBACK/);
   for(const [claims,bad] of [[{local_approved:false},false],[{aud:'foreign'},false],[{iss:'https://foreign'},false],[{nonce:'wrong'},false],[{exp:1},false],[{},true]]){
    const invalid=await signIn('unverified',claims,bad);assert.match(invalid.response.headers.get('location'),/authError=/);assert.equal(invalid.cookie,undefined);
   }
   const start=await request('/api/v1/identity/start');const callback=fixture.authorize(start.headers.get('location'),'wrong-state');callback.searchParams.set('state','forged');
   const invalid=await fetch(callback,{redirect:'manual',headers:{cookie:cookieOf(start)}});assert.match(invalid.headers.get('location'),/INVALID_CALLBACK/);
   const authenticatedStart=await request('/api/v1/identity/start',{headers:{cookie:authCookie}}),authenticatedAttempt=cookieOf(authenticatedStart),badCallback=fixture.authorize(authenticatedStart.headers.get('location'),'bad-callback');badCallback.searchParams.set('state','forged');
   const rejected=await fetch(badCallback,{redirect:'manual',headers:{cookie:authCookie+'; '+authenticatedAttempt}});assert.match(rejected.headers.get('location'),/INVALID_CALLBACK/);
   assert.equal((await request('/api/v1/session',{headers:{cookie:authCookie}})).status,200);
   assert.ok((await pool.query("SELECT count(*)::int AS n FROM audit WHERE action='oidc.callback' AND subject='unverified'")).rows[0].n>=1);
   assert.equal((await pool.query("SELECT count(*)::int AS n FROM audit WHERE action='oidc.callback' AND subject='verified-admin'")).rows[0].n,0);
   for(const update of ["UPDATE oidc_attempts SET verifier='invalid-verifier'", "UPDATE oidc_attempts SET expires_at=now()-interval '1 second'"]){
    const attempt=await request('/api/v1/identity/start'),url=fixture.authorize(attempt.headers.get('location'),'invalid-attempt');await pool.query(update);
    const failed=await fetch(url,{redirect:'manual',headers:{cookie:cookieOf(attempt)}});assert.match(failed.headers.get('location'),/INVALID_CALLBACK/);
    const replay=await fetch(url,{redirect:'manual',headers:{cookie:cookieOf(attempt)}});assert.match(replay.headers.get('location'),/INVALID_CALLBACK/);
   }
   const attemptsBefore=(await pool.query('SELECT count(*)::int AS n FROM oidc_attempts')).rows[0].n;
   const invalidReturn=await request('/api/v1/identity/start?returnTo='+encodeURIComponent('https://evil.example/steal'));
   assert.equal(invalidReturn.status,400);assert.equal((await pool.query('SELECT count(*)::int AS n FROM oidc_attempts')).rows[0].n,attemptsBefore);
  });
  await t.test('session restores failed provisioning and the retry endpoint resumes the same allocation',async()=>{
   const login=await signIn('retry-admin'),cookie=login.cookie,sessionResponse=await request('/api/v1/session',{headers:{cookie}}),sessionBody=await sessionResponse.json(),operationId=randomUUID();
   let releaseInitialization;const initializationGate=new Promise(resolve=>{releaseInitialization=resolve;}),originalInitialize=databases.initialize.bind(databases);let failuresRemaining=2;
   databases.initialize=async row=>{if(failuresRemaining>0){failuresRemaining--;await initializationGate;throw new Error('controlled initialization failure');}return originalInitialize(row);};
   const create=await request('/api/v1/instances',{method:'POST',headers:{cookie,origin,'X-CSRF-Token':sessionBody.csrfToken,'Content-Type':'application/json'},body:JSON.stringify({companyName:'Retry Company',operationId})});
   assert.equal(create.status,202);
   const pending=await(await request('/api/v1/session',{headers:{cookie}})).json();assert.equal(pending.instance.state,'pending');assert.equal(pending.instance.operationId,operationId);
   releaseInitialization();await jobs.awaitIdle();
   const failed=await(await request('/api/v1/session',{headers:{cookie}})).json();assert.equal(failed.instance.state,'failed');assert.equal(failed.instance.operationId,operationId);
   assert.equal((await request('/api/v1/instance/retry',{method:'POST',headers:{cookie,origin,'X-CSRF-Token':sessionBody.csrfToken,'Content-Type':'application/json'},body:'null'})).status,400);
   assert.equal((await request('/api/v1/instance/retry',{method:'POST',headers:{cookie,origin,'X-CSRF-Token':sessionBody.csrfToken,'Content-Type':'application/json'},body:JSON.stringify({operationId:randomUUID()})})).status,403);
   databases.initialize=originalInitialize;
   const retry=await request('/api/v1/instance/retry',{method:'POST',headers:{cookie,origin,'X-CSRF-Token':sessionBody.csrfToken,'Content-Type':'application/json'},body:JSON.stringify({operationId})});assert.equal(retry.status,202);
   await jobs.awaitIdle();const active=await(await request('/api/v1/session',{headers:{cookie}})).json();assert.equal(active.instance.state,'active');assert.equal(active.instance.operationId,operationId);assert.equal(active.instance.committed,true);
  });
  await t.test('CSRF, anonymous provision, active workspace, forged routing, and session expiry',async()=>{
   assert.equal((await request('/api/v1/instances',{method:'POST',headers:{'Content-Type':'application/json'},body:'{}'})).status,401);
   assert.equal((await request('/api/v1/instances',{method:'POST',headers:{cookie:authCookie,'Content-Type':'application/json'},body:'{}'})).status,403);
   assert.equal((await pool.query("SELECT count(*)::int AS n FROM audit WHERE action='csrf.rejected' AND subject='verified-admin'")).rows[0].n,1);
   const operationId=randomUUID(),response=await request('/api/v1/instances',{method:'POST',headers:{cookie:authCookie,origin,'X-CSRF-Token':csrf,'Content-Type':'application/json'},body:JSON.stringify({companyName:'Verified Company',operationId})});assert.equal(response.status,202);
   await jobs.awaitIdle();const workspace=await request('/api/v1/workspace',{headers:{cookie:authCookie}}),workspaceBody=await workspace.json();
   assert.equal(workspaceBody.companyName,'Verified Company');assert.equal(workspaceBody.role,'company_admin');assert.equal(workspaceBody.currentSection.path,'/workspace/overview');assert.deepEqual(workspaceBody.destinations.map(item=>item.path),['/workspace/overview','/workspace/my-requests','/workspace/administration','/workspace/audit-logs']);
   const resumed=await signIn('verified-admin',{},false,'/workspace/administration');assert.equal(resumed.response.headers.get('location'),'/workspace/administration');authCookie=resumed.cookie;
   assert.equal((await(await request('/api/v1/session',{headers:{cookie:authCookie}})).json()).setupDraftScope,setupDraftScope);
   const deepWorkspace=await(await request('/api/v1/workspace?destination='+encodeURIComponent('/workspace/administration'),{headers:{cookie:authCookie}})).json();assert.equal(deepWorkspace.currentSection.key,'administration');
   assert.match(deepWorkspace.draftScope,/^[a-f0-9]{64}$/);
   const repeated=await request('/api/v1/workspace?destination='+encodeURIComponent('/workspace/overview')+'&destination='+encodeURIComponent('/workspace/administration'),{headers:{cookie:authCookie}});assert.equal(repeated.status,400);assert.equal((await repeated.json()).code,'INVALID_CONTINUATION');
   const malformed=await request('/api/v1/instances',{method:'POST',headers:{cookie:authCookie,origin,'X-CSRF-Token':csrf,'Content-Type':'application/json'},body:'{"companyName":'});const malformedBody=await malformed.json();assert.equal(malformed.status,400);assert.deepEqual({code:malformedBody.code,committed:malformedBody.committed,retryable:malformedBody.retryable},{code:'INVALID_JSON',committed:false,retryable:false});
   const hostedIdentity=await createIdentity({issuer:fixture.issuer,clientId:'assetflow',clientSecret:'test-only-secret',origin,providerType:'hosted'},pool,sessions,{resolveContinuation:(actor,path)=>resolveSignInDestination(pool,databases,actor,path,'hosted')});
   app=createApp({pool,databases,identity:hostedIdentity,sessions,origin,provisioningJobs:jobs});
   const hosted=await signIn('verified-admin',{roles:['provider-admin']},false,'/workspace/administration');assert.equal(hosted.response.headers.get('location'),'/workspace/administration');assert.ok(hosted.cookie);
   app=createApp({pool,databases,identity,sessions,origin,recovery,provisioningJobs:jobs});
   const restored=await(await request('/api/v1/session',{headers:{cookie:authCookie}})).json();assert.equal(restored.instance.state,'active');assert.equal(restored.instance.operationId,operationId);assert.equal(restored.instance.committed,true);
   let connections=0;const original=databases.withRuntime.bind(databases);databases.withRuntime=async(...args)=>{connections++;return original(...args);};
   const denied=await request('/api/v1/workspace?database_name=foreign',{headers:{cookie:authCookie}});assert.equal(denied.status,403);assert.equal(connections,0);assert.equal(JSON.stringify(await denied.json()).includes('foreign'),false);
   const denial=(await pool.query("SELECT * FROM audit WHERE action='routing.override'")).rows.at(-1);assert.equal(denial.subject,'verified-admin');assert.ok(denial.instance_id);
   app=createApp({pool,databases,identity,sessions:new Sessions(pool),origin,recovery,provisioningJobs:jobs});assert.equal((await request('/api/v1/workspace',{headers:{cookie:authCookie}})).status,200);
   const own=await binding(pool,{issuer:fixture.issuer,subject:'verified-admin'}),companyUrl=new URL(process.env.TEST_DATABASE_URL);companyUrl.pathname='/'+own.database_name;
   const companyAdmin=new pg.Pool({connectionString:companyUrl.toString()});
   try {
    const backupMember=randomUUID(),backupRole=randomUUID();await companyAdmin.query("INSERT INTO members(id,issuer,subject,role,recovery_enabled) VALUES($1,'integration','backup-admin','employee',true)",[backupMember]);await companyAdmin.query("INSERT INTO roles(id,name,built_in) VALUES($1,'Recovery administrator',false)",[backupRole]);await companyAdmin.query("INSERT INTO role_permissions(role_id,permission_key) VALUES($1,'company:admin')",[backupRole]);await companyAdmin.query('INSERT INTO member_roles(member_id,role_id) VALUES($1,$2)',[backupMember,backupRole]);
    const builtIn=(await companyAdmin.query("SELECT id,version FROM roles WHERE key='company_admin'")).rows[0];await databases.withAdmin(own,db=>replaceRoleGrants(db,{actorId:backupMember,roleId:builtIn.id,version:builtIn.version,grants:['workspace:view','requests:own','audit:view']}));
    const revoked=await request('/api/v1/workspace?destination='+encodeURIComponent('/workspace/administration'),{headers:{cookie:authCookie}});assert.equal(revoked.status,403);assert.equal((await revoked.json()).fields.safeLanding,'/workspace/overview');
    assert.equal((await pool.query("SELECT count(*)::int AS n FROM audit WHERE action='destination.open' AND subject='verified-admin'")).rows[0].n,1);
    const ownWork=await(await request('/api/v1/workspace',{headers:{cookie:authCookie}})).json();assert.deepEqual(ownWork.destinations.map(item=>item.key),['overview','my-requests','audit-logs']);assert.equal(ownWork.currentSection.key,'overview');
    assert.equal((await request('/api/v1/audit-logs',{headers:{cookie:authCookie}})).status,200);
    const memberVersion=(await companyAdmin.query('SELECT version FROM members WHERE id=$1',[own.id])).rows[0].version;
    await databases.withAdmin(own,db=>replaceRoleGrants(db,{actorId:backupMember,roleId:builtIn.id,version:builtIn.version+1,grants:['workspace:view','requests:own']}));
    assert.equal((await companyAdmin.query('SELECT version FROM members WHERE id=$1',[own.id])).rows[0].version,memberVersion+1);
    for(const path of ['/api/v1/audit-logs','/api/v1/audit-logs/recent','/api/v1/workspace?destination=/workspace/audit-logs'])assert.equal((await request(path,{headers:{cookie:authCookie}})).status,403,path);
    await databases.withAdmin(own,db=>replaceRoleGrants(db,{actorId:backupMember,roleId:builtIn.id,version:builtIn.version+2,grants:['workspace:view','requests:own','company:admin','audit:view']}));
    await companyAdmin.query('UPDATE members SET active=false');assert.equal((await request('/api/v1/session',{headers:{cookie:authCookie}})).status,403);await companyAdmin.query('UPDATE members SET active=true');
   }finally{await companyAdmin.end();}
   const issued=execFileSync(process.execPath,['server/platform/recover-local.js','verified-admin'],{env:{...process.env,CATALOG_URL:url.toString(),PROVISIONER_URL:process.env.TEST_DATABASE_URL,APP_ORIGIN:origin,OIDC_ISSUER:fixture.issuer,LOCAL_RECOVERY_VERIFIED:'yes'},encoding:'utf8'}),proof=issued.match(/Recovery code \(shown once\): (\S+)/)?.[1];assert.ok(proof);
   const completed=await request('/api/v1/recovery/complete',{method:'POST',headers:{origin,'Content-Type':'application/json'},body:JSON.stringify({proof,password:'a-secure-password-42'})});assert.equal(completed.status,200);assert.equal(resetSubject,'verified-admin');
   assert.equal((await request('/api/v1/workspace',{headers:{cookie:authCookie}})).status,401);
   const replay=await request('/api/v1/recovery/complete',{method:'POST',headers:{origin,'Content-Type':'application/json'},body:JSON.stringify({proof,password:'a-secure-password-42'})});assert.equal(replay.status,400);assert.equal((await replay.json()).code,'INVALID_RECOVERY_PROOF');
   assert.equal((await pool.query("SELECT count(*)::int AS n FROM audit WHERE action='identity.recovery' AND outcome='committed' AND subject='verified-admin'")).rows[0].n,1);
   const recovered=await signIn('verified-admin');authCookie=recovered.cookie;assert.equal((await request('/api/v1/workspace',{headers:{cookie:authCookie}})).status,200);
   const logoutSession=await(await request('/api/v1/session',{headers:{cookie:authCookie}})).json();assert.equal((await request('/api/v1/identity/logout',{method:'POST',headers:{cookie:authCookie,origin,'X-CSRF-Token':logoutSession.csrfToken}})).status,200);assert.equal((await request('/api/v1/workspace',{headers:{cookie:authCookie}})).status,401);
   authCookie=(await signIn('verified-admin')).cookie;
   await pool.query("UPDATE sessions SET expires_at=now()-interval '1 second'");assert.equal((await request('/api/v1/workspace',{headers:{cookie:authCookie}})).status,401);
  });
 } finally {
  workerAbort.abort();if(workerWork)await workerWork;if(server){server.closeAllConnections();await new Promise(resolve=>server.close(resolve));}if(fixture)await fixture.close();
  const rows=(await pool.query('SELECT database_name,runtime_role FROM instances')).rows;
  await databases.close();await pool.end();
  for(const row of rows){assert.match(row.database_name,/^af_[a-f0-9]{32}$/);assert.match(row.runtime_role,/^af_[a-f0-9]{32}_run$/);await admin.query(`DROP DATABASE "${row.database_name}" WITH (FORCE)`);await admin.query(`DROP ROLE "${row.runtime_role}"`);}
  await admin.query(`DROP DATABASE "${name}" WITH (FORCE)`);await admin.end();
 }
});
