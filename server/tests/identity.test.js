import test from 'node:test';
import assert from 'node:assert/strict';
import { continuationPath,createIdentity,verifiedIdentity } from '../app/identity.js';
import { Sessions,sameSecret } from '../app/session.js';
import { hasRoutingOverride } from '../app/instance-context.js';
import { authorizeDestination,permittedDestinations,requireOwnedOrAssigned,resolveSignInDestination,safeLanding } from '../app/authorization.js';
import { instanceContext } from '../app/instance-context.js';
import { oidcFixture } from './oidc-fixture.js';
test('only installer-approved identities are verified; email and provider roles do not authorize',()=>{
 for(const claims of [null,{iss:'local',sub:'a',email_verified:true},{iss:'local',sub:'a',local_approved:'true'},{iss:'foreign',sub:'a',local_approved:true},{iss:'local',sub:'',local_approved:true}]) assert.throws(()=>verifiedIdentity(claims,'local'),{code:'VERIFICATION_REQUIRED'});
 assert.deepEqual(verifiedIdentity({iss:'local',sub:'a',local_approved:true,roles:['anything']},'local'),{issuer:'local',subject:'a'});
 assert.deepEqual(verifiedIdentity({iss:'local',sub:'a',local_approved:true,email:' Person@Example.Test ',email_verified:true},'local'),{issuer:'local',subject:'a',email:'person@example.test'});
 assert.throws(()=>verifiedIdentity({iss:'local',sub:'pending',local_approved:false},'local'),error=>error.code==='VERIFICATION_REQUIRED'&&error.identity.issuer==='local'&&error.identity.subject==='pending');
});
test('hosted identity verifies protocol claims without treating provider roles as Company grants',()=>{
 assert.deepEqual(verifiedIdentity({iss:'hosted',sub:'member',roles:['global-admin']},'hosted','hosted'),{issuer:'hosted',subject:'member'});
 assert.throws(()=>verifiedIdentity({iss:'other',sub:'member',roles:['global-admin']},'hosted','hosted'),{code:'VERIFICATION_REQUIRED'});
});
test('a signed hosted callback consumes its continuation and issues only the verified member identity',async()=>{
 const fixture=await oidcFixture();let attempt,issued,redirected,attemptCookie;
 const pool={query:async(sql,params)=>{
  sql=String(sql);
  if(sql.startsWith('INSERT INTO oidc_attempts')){attempt={token_hash:params[0],state:params[1],nonce:params[2],verifier:params[3],continuation_path:params[4],expires_at:new Date(Date.now()+60000)};return {rows:[]};}
  if(sql.startsWith('DELETE FROM oidc_attempts WHERE token_hash=$1 RETURNING')){const row=attempt;attempt=undefined;return {rows:row?[row]:[]};}
  return {rows:[]};
 }};
 const sessions={issue:async(_req,_res,identity)=>{issued=identity;}};
 try {
  const identity=await createIdentity({issuer:fixture.issuer,clientId:'assetflow',clientSecret:'secret',origin:'https://app.test',providerType:'hosted'},pool,sessions,{customFetch:fixture.customFetch,resolveContinuation:async(actor,path)=>{assert.deepEqual(actor,{issuer:fixture.issuer,subject:'hosted-member'});assert.equal(path,'/workspace/administration');return path;}});
  const startResponse={cookie:(_name,value)=>{attemptCookie=value;},redirect:value=>{redirected=value;}};
  await identity.start({query:{returnTo:'/workspace/administration'},headers:{}},startResponse);
  const callback=fixture.authorize(redirected,'hosted-member',{roles:['provider-admin']});
  const callbackResponse={clearCookie(){},redirect:value=>{redirected=value;}};
  await identity.callback({headers:{cookie:'__Host-af-oidc='+attemptCookie},originalUrl:callback.pathname+callback.search},callbackResponse);
  assert.deepEqual(issued,{issuer:fixture.issuer,subject:'hosted-member'});assert.equal(redirected,'/workspace/administration');assert.equal(attempt,undefined);
 } finally { await fixture.close(); }
});
test('continuations accept only exact registered relative destinations',()=>{
 assert.equal(continuationPath(undefined),'/');
 assert.equal(continuationPath('/'),'/');
 assert.equal(continuationPath('/workspace/my-requests'),'/workspace/my-requests');
 assert.equal(continuationPath('/accept?continuation='+'a'.repeat(32)),'/accept?continuation='+'a'.repeat(32));
 for(const value of ['https://evil.example','//evil.example','/workspace/overview?next=evil','/workspace/private','/accept?token=secret','/accept?continuation=short',{},['/workspace/overview']]) assert.throws(()=>continuationPath(value),{code:'INVALID_CONTINUATION'});
});
test('server-owned role grants filter navigation and choose a safe landing',()=>{
 const admin={role:'company_admin'},employee={role:'employee'};
 assert.deepEqual(permittedDestinations(admin).map(item=>item.key),['overview','my-requests','administration']);
 assert.deepEqual(permittedDestinations(employee).map(item=>item.key),['my-requests']);
 assert.equal(safeLanding(employee).path,'/workspace/my-requests');
 assert.equal(authorizeDestination(admin,'/workspace/administration').current.key,'administration');
 assert.throws(()=>authorizeDestination(employee,'/workspace/administration'),error=>error.code==='ACCESS_DENIED'&&error.fields.safeLanding==='/workspace/my-requests');
 assert.throws(()=>authorizeDestination({role:'company_admin',grants:['requests:own']},'/workspace/administration'),error=>error.code==='ACCESS_DENIED'&&error.status===403);
 assert.equal(authorizeDestination({role:'employee',grants:['workspace:view','company:admin']},'/workspace/administration').current.key,'administration');
 assert.equal(safeLanding({grants:['company:admin']}).path,'/workspace/administration');
 assert.throws(()=>requireOwnedOrAssigned(undefined,{owner_id:'member'}),error=>error.code==='ACCESS_DENIED'&&error.status===403);
});
test('the same session loses direct administration access on its next request after grant revocation',async()=>{
 const instance={id:'company',state:'active'},identity={issuer:'hosted',subject:'member',roles:['provider-admin']},statements=[];
 const pool={query:async(sql,params)=>{statements.push({sql:String(sql),params});return String(sql).startsWith('SELECT * FROM instances')?{rows:[instance]}:{rows:[]};}};
 let grants=['workspace:view','requests:own','company:admin'];const databases={migrate:async()=>{},withRuntime:async(_instance,run)=>run({query:async()=>({rows:[{id:'member',role:'company_admin',active:true,verified:true,grants}]})})};
 assert.equal(await resolveSignInDestination(pool,databases,identity,'/workspace/administration','hosted'),'/workspace/administration');
 grants=['requests:own'];assert.equal(await resolveSignInDestination(pool,databases,identity,'/workspace/administration','hosted'),'/workspace/my-requests?access=denied');
 const denial=statements.find(item=>item.sql.startsWith('INSERT INTO audit')&&item.params?.[3]==='destination.resume');assert.ok(denial);assert.equal(JSON.stringify(denial).includes('administration record'),false);
});
test('hosted sign-in requires an active Company member and resumes the server-approved destination',async()=>{
 const instance={id:'company-id',state:'active'},identity={issuer:'hosted',subject:'member'};
 const statements=[],pool={query:async(sql)=>{statements.push(String(sql));return String(sql).startsWith('SELECT * FROM instances')?{rows:[instance]}:{rows:[]};}};
 let role='company_admin';const databases={migrate:async()=>{},withRuntime:async(_instance,run)=>run({query:async()=>({rows:[{id:'member-id',role}]})})};
 assert.equal(await resolveSignInDestination(pool,databases,identity,'/workspace/my-requests','hosted'),'/workspace/my-requests');
 role='employee';
 assert.equal(await resolveSignInDestination(pool,databases,identity,'/workspace/administration','hosted'),'/workspace/my-requests?access=denied');
 assert.ok(statements.some(sql=>sql.startsWith('INSERT INTO audit')));
});
test('local incomplete setup retains a registered task, while hosted identities without membership fail closed',async()=>{
 const pendingPool={query:async()=>({rows:[{id:'pending',state:'failed'}]})};
 assert.equal(await resolveSignInDestination(pendingPool,{}, {issuer:'local',subject:'approved'},'/','local'),'/');
 assert.equal(await resolveSignInDestination(pendingPool,{}, {issuer:'local',subject:'approved'},'/workspace/administration','local'),'/workspace/administration');
 const newLocalPool={query:async()=>({rows:[]})};
 assert.equal(await resolveSignInDestination(newLocalPool,{}, {issuer:'local',subject:'new'},'/workspace/overview','local'),'/workspace/overview');
 const queries=[],missingPool={query:async(sql)=>{queries.push(String(sql));return {rows:[]};}};
 await assert.rejects(resolveSignInDestination(missingPool,{}, {issuer:'hosted',subject:'outsider'},'/','hosted'),{code:'ACCESS_DENIED'});
 assert.ok(queries.some(sql=>sql.startsWith('INSERT INTO audit')));
 const inactiveQueries=[],inactivePool={query:async(sql,params)=>{inactiveQueries.push({sql:String(sql),params});return String(sql).startsWith('SELECT * FROM instances')?{rows:[{id:'inactive-company',state:'failed'}]}:{rows:[]};}};
 await assert.rejects(resolveSignInDestination(inactivePool,{}, {issuer:'hosted',subject:'inactive'},'/','hosted'),{code:'ACCESS_DENIED'});
 assert.deepEqual(inactiveQueries.find(item=>item.sql.startsWith('INSERT INTO audit')).params,['inactive-company','hosted','inactive','sign_in.membership','denied','ACCESS_DENIED','{}']);
});
test('deactivation is rechecked on the next request and revokes application sessions',async()=>{
 const statements=[],pool={query:async(sql)=>{statements.push(String(sql));if(String(sql).startsWith('SELECT * FROM instances'))return {rows:[{id:'company',state:'active'}]};return {rows:[]};}};
 const databases={migrate:async()=>{},withRuntime:async(_instance,run)=>run({query:async()=>({rows:[]})})};
 await assert.rejects(instanceContext(pool,databases,{issuer:'issuer',subject:'subject'}),{code:'ACCESS_DENIED'});
 assert.ok(statements.some(sql=>sql.startsWith('DELETE FROM sessions')));
 assert.ok(statements.some(sql=>sql.startsWith('INSERT INTO audit')));
});
test('CSRF requires both same origin and session token',()=>{
 const sessions=new Sessions(null),session={csrf:'token'};
 assert.throws(()=>sessions.csrf({headers:{origin:'https://evil','x-csrf-token':'token'}},session,'https://local'),{code:'CSRF_REJECTED'});
 assert.throws(()=>sessions.csrf({headers:{origin:'https://local'}},session,'https://local'),{code:'CSRF_REJECTED'});
 sessions.csrf({headers:{origin:'https://local','x-csrf-token':'token'}},session,'https://local');
 assert.equal(sameSecret(undefined,'token'),false);
 assert.equal(sameSecret('é','ab'),false);
});
test('absent and expired sessions fail closed',async()=>{
 const sessions=new Sessions({query:async()=>({rows:[]})});
 await assert.rejects(sessions.get({headers:{}}),{code:'SIGN_IN_REQUIRED'});
 await assert.rejects(sessions.get({headers:{cookie:'__Host-af-session=expired'}}),{code:'SESSION_EXPIRED'});
});
test('query, nested JSON, and header routing attempts are rejected',()=>{
 for(const part of [{query:{instanceId:'foreign'}},{query:{'instance-id':'foreign'}},{query:{'instanceId[]':'foreign'}},{body:{nested:{database_name:'secret'}}},{headers:{'x-tenant-id':'foreign'}},{body:{credentials:'secret'}}]) assert.equal(hasRoutingOverride({query:{},body:{},headers:{},...part}),true);
 assert.equal(hasRoutingOverride({query:{},body:{companyName:'Example',operationId:'operation'},headers:{}}),false);
});
