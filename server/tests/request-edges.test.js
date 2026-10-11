import test from 'node:test';
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {createApp,createRecoveryFromEnvironment} from '../app/index.js';
import {CompanyDatabases} from '../platform/company-db.js';
import {ApiError} from '../app/errors.js';
import {createRecovery} from '../app/recovery.js';

async function serve(app,run) {
 const server=createServer(app);
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 try { await run('http://127.0.0.1:'+server.address().port); }
 finally { await new Promise(resolve=>server.close(resolve)); }
}

function harness({callbackError,actor={issuer:'issuer',subject:'member'},memberId='22222222-2222-4222-8222-222222222222',memberRole='employee',recovery,enforceCsrf=false,adminQuery,readiness}={}) {
 const statements=[],companyStatements=[];
 const instance={id:'11111111-1111-4111-8111-111111111111',company_name:'Example Company',state:'active'};
 const pool={query:async(sql,params)=>{statements.push({sql:String(sql),params});return String(sql).startsWith('SELECT * FROM instances')?{rows:[instance]}:{rows:[]};}};
 let signedIn=true;
 const sessions={get:async()=>{if(!signedIn)throw new ApiError('SIGN_IN_REQUIRED',401);return {...actor,verified_email:'member@example.test',csrf:'csrf'};},csrf(req){if(enforceCsrf&&(req.headers.origin!=='https://app.test'||req.headers['x-csrf-token']!=='csrf'))throw new ApiError('CSRF_REJECTED',403);},remove:async()=>{signedIn=false;}};
 const databases={migrate:async()=>{},withRuntime:async(_instance,run)=>run({query:async sql=>{sql=String(sql);companyStatements.push({scope:'runtime',sql});return sql.startsWith('SELECT id,role')?{rows:[{id:memberId,role:memberRole}]}:sql.startsWith('SELECT m.id,m.display_name')?{rows:[{id:memberId,display_name:'Admin',role:memberRole,role_names:[memberRole==='company_admin'?'Company admin':'Employee'],active:true,version:1}]}:{rows:[]};}}),withAdmin:async(_instance,run)=>run({query:async(sql,params)=>{companyStatements.push({scope:'admin',sql:String(sql),params});return adminQuery?adminQuery(sql,params):{rows:[]};}}),close:async()=>{}};
 const identity={start:async()=>{},callback:async()=>{throw callbackError||new Error('provider unavailable');}};
 return {app:createApp({pool,databases,identity,sessions,origin:'https://app.test',recovery,readiness}),statements,companyStatements};
}

test('API health HTTP boundaries keep liveness separate and return safe readiness status',async()=>{
 let state={status:'ready'};const {app}=harness({readiness:{status:async()=>state}});
 await serve(app,async origin=>{
  let response=await fetch(origin+'/api/v1/health');assert.equal(response.status,200);assert.deepEqual(await response.json(),{status:'ok'});
  response=await fetch(origin+'/api/v1/ready');assert.equal(response.status,200);assert.deepEqual(await response.json(),{status:'ready'});
  state={status:'not-ready',stage:'company-migration',instanceId:'safe-id'};response=await fetch(origin+'/api/v1/ready');assert.equal(response.status,503);const body=await response.json();assert.deepEqual(body,state);assert.equal(JSON.stringify(body).includes('secret'),false);
  response=await fetch(origin+'/api/v1/health');assert.equal(response.status,200);
 });
});

test('malformed JSON has an honest stable mapping and callback infrastructure failures remain retryable',async()=>{
 const {app,statements}=harness();
 await serve(app,async origin=>{
  const malformed=await fetch(origin+'/api/v1/instances',{method:'POST',headers:{'Content-Type':'application/json'},body:'{"companyName":'}),body=await malformed.json();
  assert.equal(malformed.status,400);assert.deepEqual(body,{code:'INVALID_JSON',committed:false,retryable:false});
  const callback=await fetch(origin+'/api/v1/identity/callback',{redirect:'manual'});
  assert.equal(callback.status,302);assert.equal(callback.headers.get('location'),'/?authError=SERVICE_UNAVAILABLE');
  assert.equal(statements.some(item=>item.sql.startsWith('INSERT INTO audit')&&item.params?.[3]==='oidc.callback'),false);
 });
});

test('oversized JSON has a stable non-retryable client-error mapping',async()=>{
 const {app}=harness();
 await serve(app,async origin=>{
  const response=await fetch(origin+'/api/v1/instances',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({companyName:'x'.repeat(9000)})}),body=await response.json();
  assert.equal(response.status,400);assert.deepEqual(body,{code:'PAYLOAD_TOO_LARGE',committed:false,retryable:false});
 });
});

test('callback denials use the validated failing identity instead of an unrelated session',async()=>{
 const callbackError=new ApiError('VERIFICATION_REQUIRED',403);callbackError.identity={issuer:'validated-issuer',subject:'validated-subject'};
 const {app,statements}=harness({callbackError,actor:{issuer:'unrelated',subject:'session'}});
 await serve(app,async origin=>{const response=await fetch(origin+'/api/v1/identity/callback',{redirect:'manual'});assert.match(response.headers.get('location'),/VERIFICATION_REQUIRED/);});
 const entry=statements.find(item=>item.sql.startsWith('INSERT INTO audit')&&item.params?.[3]==='oidc.callback');
 assert.deepEqual(entry.params.slice(1),['validated-issuer','validated-subject','oidc.callback','denied','VERIFICATION_REQUIRED','{}']);
});

test('draft scopes are stable per verified identity and member and separate other accounts',async()=>{
 const first=harness(),second=harness({actor:{issuer:'issuer',subject:'other'},memberId:'33333333-3333-4333-8333-333333333333'});let firstSession,repeatSession,secondSession,firstWorkspace,secondWorkspace;
 await serve(first.app,async origin=>{firstSession=await(await fetch(origin+'/api/v1/session')).json();repeatSession=await(await fetch(origin+'/api/v1/session')).json();firstWorkspace=await(await fetch(origin+'/api/v1/workspace')).json();});
 await serve(second.app,async origin=>{secondSession=await(await fetch(origin+'/api/v1/session')).json();secondWorkspace=await(await fetch(origin+'/api/v1/workspace')).json();});
 assert.match(firstSession.setupDraftScope,/^[a-f0-9]{64}$/);assert.equal(firstSession.setupDraftScope,repeatSession.setupDraftScope);assert.notEqual(firstSession.setupDraftScope,secondSession.setupDraftScope);
 assert.match(firstWorkspace.draftScope,/^[a-f0-9]{64}$/);assert.notEqual(firstWorkspace.draftScope,secondWorkspace.draftScope);
});

test('logout revokes the current application session completely',async()=>{
 const {app}=harness();
 await serve(app,async origin=>{const logout=await fetch(origin+'/api/v1/identity/logout',{method:'POST'});assert.equal(logout.status,200);assert.equal((await logout.json()).committed,true);assert.equal((await fetch(origin+'/api/v1/workspace')).status,401);});
});

test('repeated destinations fail explicitly and attributable forbidden destinations are audited',async()=>{
 const {app,statements}=harness();
 await serve(app,async origin=>{
  const repeated=await fetch(origin+'/api/v1/workspace?destination=%2Fworkspace%2Foverview&destination=%2Fworkspace%2Fmy-requests');
  assert.equal(repeated.status,400);assert.equal((await repeated.json()).code,'INVALID_CONTINUATION');
  const denied=await fetch(origin+'/api/v1/workspace?destination=%2Fworkspace%2Fadministration');
  assert.equal(denied.status,403);assert.equal((await denied.json()).fields.safeLanding,'/workspace/my-requests');
  const audit=statements.find(item=>item.sql.startsWith('INSERT INTO audit')&&item.params?.[3]==='destination.open');
  assert.deepEqual(audit.params.slice(1),['issuer','member','destination.open','denied','ACCESS_DENIED','{}']);
 });
});

test('runtime admission is released when connection setup throws before pool construction',async()=>{
 const databases=new CompanyDatabases('not a valid URL');
 try {
  await assert.rejects(databases.withRuntime({database_name:'af_'+'a'.repeat(32),runtime_role:'af_'+'a'.repeat(32)+'_run',runtime_password:'secret'},async()=>{}),TypeError);
  assert.equal(databases.runtimeCount,0);assert.equal(databases.runtimeWaiters.length,0);
 } finally { await databases.close(); }
});

test('public recovery rejects a foreign origin before touching proof or provider state',async()=>{
 let queried=false,validated=false;
 const recovery=createRecovery({pool:{query:async()=>{queried=true;return {rows:[]};}},provider:{validate:async()=>{validated=true;}},origin:'https://app.test'});
 const {app}=harness({recovery});
 await serve(app,async origin=>{
  const response=await fetch(origin+'/api/v1/recovery/complete',{method:'POST',headers:{origin:'https://foreign.test','Content-Type':'application/json'},body:JSON.stringify({proof:'proof',password:'a-secure-password-42'})});
  assert.equal(response.status,403);assert.equal((await response.json()).code,'RECOVERY_ORIGIN_REJECTED');
 });
 assert.equal(queried,false);assert.equal(validated,false);
});

test('recovery HTTP contracts expose local startup configuration and committed partial failure state',async()=>{
 const local=createRecoveryFromEnvironment({OIDC_ISSUER:'https://identity.test/realms/assetflow',OIDC_RECOVERY_CLIENT_ID:'assetflow-recovery',OIDC_RECOVERY_CLIENT_SECRET:'x'.repeat(32),APP_ORIGIN:'https://app.test'},{});
 const failure=new ApiError('RECOVERY_FAILED',502);failure.committed=true;failure.retryable=false;
 const recovery={config:local.config,complete:async()=>{throw failure;}};
 const {app}=harness({recovery});
 await serve(app,async origin=>{
  const config=await fetch(origin+'/api/v1/recovery/config');assert.deepEqual(await config.json(),{providerType:'local',recoveryMode:'installer-assisted'});
  const response=await fetch(origin+'/api/v1/recovery/complete',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({proof:'proof',password:'a-secure-password-42'})});
  assert.equal(response.status,502);assert.deepEqual(await response.json(),{code:'RECOVERY_FAILED',committed:true,retryable:false});
 });
 const hosted=createRecoveryFromEnvironment({OIDC_PROVIDER_TYPE:'hosted',OIDC_PROVIDER_RECOVERY_URL:'https://identity.example/recover',APP_ORIGIN:'https://app.test'},{});
 assert.deepEqual(hosted.config(),{providerType:'hosted',recoveryMode:'provider-owned',recoveryUrl:'https://identity.example/recover'});
});

test('the server registers the recovery SPA entry route',()=>{
 const {app}=harness();
 assert.ok(app.router.stack.some(layer=>layer.route?.path==='/recover'&&layer.route.methods.get));
});

test('member administration requires server-owned Company admin and CSRF before privileged writes',async()=>{
 const employee=harness();await serve(employee.app,async origin=>{const denied=await fetch(origin+'/api/v1/administration/members');assert.equal(denied.status,403);assert.equal((await denied.json()).code,'ACCESS_DENIED');});assert.ok(employee.statements.some(item=>item.sql.startsWith('INSERT INTO audit')&&item.params?.[3]==='administration.members-list'&&item.params?.[4]==='denied'));
 const admin=harness({memberRole:'company_admin',enforceCsrf:true});await serve(admin.app,async origin=>{
  const list=await fetch(origin+'/api/v1/administration/members');assert.equal(list.status,200);assert.equal((await list.json()).members[0].role,'company_admin');
  const rejected=await fetch(origin+'/api/v1/administration/invitations',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({displayName:'Invitee',email:'invitee@example.test',operationId:'11111111-1111-4111-8111-111111111111'})});assert.equal(rejected.status,403);assert.equal((await rejected.json()).code,'CSRF_REJECTED');
 });
});

test('every role administration route neutrally denies an employee before role data reads or writes',async()=>{
 const employee=harness(),requests=[
  ['/api/v1/administration/roles',{}],
  ['/api/v1/administration/roles',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({name:'Forbidden',grants:[]})}],
  ['/api/v1/administration/roles/10000000-0000-4000-8000-000000000005/grants',{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify({version:1,grants:[]})}],
  ['/api/v1/administration/members/22222222-2222-4222-8222-222222222222/roles',{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify({version:1,roleIds:['10000000-0000-4000-8000-000000000001']})}]
 ];
 await serve(employee.app,async origin=>{for(const [path,options] of requests){const response=await fetch(origin+path,options),body=await response.json();assert.equal(response.status,403,path);assert.equal(body.code,'ACCESS_DENIED',path);assert.equal(JSON.stringify(body).includes('Forbidden'),false,path);}});
 assert.equal(employee.companyStatements.some(item=>item.scope==='admin'),false);assert.equal(employee.companyStatements.every(item=>item.scope==='runtime'&&item.sql.startsWith('SELECT id,role')),true);
});

test('authorized invitation HTTP handoff names the Company without exposing routing credentials',async()=>{
 let invitation;const adminQuery=async(sql,params=[])=>{if(String(sql).startsWith('SELECT * FROM invitations'))return {rows:[]};if(String(sql).startsWith('SELECT 1 FROM members'))return {rows:[],rowCount:0};if(String(sql).startsWith('INSERT INTO invitations')){invitation={id:params[0],operation_id:params[1],inviter_id:params[2],display_name:params[3],email:params[4],token_hash:params[5],expires_at:params[6]};return {rows:[invitation]};}return {rows:[]};};
 const {app}=harness({memberRole:'company_admin',enforceCsrf:true,adminQuery});await serve(app,async origin=>{
  const response=await fetch(origin+'/api/v1/administration/invitations',{method:'POST',headers:{origin:'https://app.test','X-CSRF-Token':'csrf','Content-Type':'application/json'},body:JSON.stringify({displayName:'Invitee',email:'invitee@example.test',operationId:'11111111-1111-4111-8111-111111111111'})}),body=await response.json();
  assert.equal(response.status,201);assert.equal(body.companyName,'Example Company');assert.match(body.acceptanceLink,/\/accept\?token=/);assert.equal('database_name' in body,false);assert.equal('token_hash' in body,false);assert.notEqual(invitation.token_hash,new URL(body.acceptanceLink).searchParams.get('token'));
 });
});

test('the server registers the invitation acceptance SPA entry route',()=>{
 const {app}=harness();assert.ok(app.router.stack.some(layer=>layer.route?.path==='/accept'&&layer.route.methods.get));
});
