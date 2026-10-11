import assert from 'node:assert/strict';
import https from 'node:https';
import {readFile} from 'node:fs/promises';
import {randomUUID,randomBytes} from 'node:crypto';
import pg from 'pg';
import {catalogPool,migrateCatalog} from '../platform/catalog.js';
import {CompanyDatabases} from '../platform/company-db.js';
import {Sessions} from '../app/session.js';
import {createIdentity} from '../app/identity.js';
import {createApp,resolveIdentityDestination} from '../app/index.js';
import {localIdentityAdmin} from '../platform/local-identity-admin.js';
import {localRecoveryProvider} from '../platform/local-recovery-provider.js';
import {createRecovery,issueRecoveryProof} from '../app/recovery.js';
import {ProvisioningJobs} from '../platform/jobs.js';
import {runWorker} from '../worker/index.js';

// Run only on the disposable local installation. Configures the intended admin-only approval policy.
const env=process.env;
for(const key of ['TEST_DATABASE_URL','TEST_TLS_CERT','TEST_TLS_KEY','OIDC_CLIENT_SECRET','OIDC_RECOVERY_CLIENT_SECRET','KEYCLOAK_ADMIN_PASSWORD'])assert.ok(env[key],`Missing ${key}`);
const issuer='https://localhost:8443/realms/assetflow',origin='https://localhost:3443';
const installer=await localIdentityAdmin({issuer,username:env.KEYCLOAK_ADMIN||'installer',password:env.KEYCLOAK_ADMIN_PASSWORD});
await installer.configureApproval();
await installer.configureRecoveryClient(env.OIDC_RECOVERY_CLIENT_SECRET);
const admin=new pg.Pool({connectionString:env.TEST_DATABASE_URL});
const catalogName='af_smoke_'+randomUUID().replaceAll('-','');await admin.query(`CREATE DATABASE "${catalogName}"`);
const catalogUrl=new URL(env.TEST_DATABASE_URL);catalogUrl.pathname='/'+catalogName;
const pool=catalogPool(catalogUrl.toString()),databases=new CompanyDatabases(env.TEST_DATABASE_URL),users=[];let server,app,workerWork;const workerAbort=new AbortController();
try {
 await migrateCatalog(pool);const jobs=new ProvisioningJobs(pool),sessions=new Sessions(pool),identity=await createIdentity({issuer,clientId:'assetflow',clientSecret:env.OIDC_CLIENT_SECRET,origin},pool,sessions,{resolveContinuation:(actor,path)=>resolveIdentityDestination(pool,databases,actor,path,'local')});
 workerWork=runWorker({catalog:pool,databases,jobs,signal:workerAbort.signal,pollMs:10});
 const recovery=createRecovery({pool,provider:localRecoveryProvider({issuer,clientId:'assetflow-recovery',clientSecret:env.OIDC_RECOVERY_CLIENT_SECRET}),providerType:'local',origin});
 app=createApp({pool,databases,sessions,identity,origin,recovery,provisioningJobs:jobs});
 server=https.createServer({cert:await readFile(env.TEST_TLS_CERT),key:await readFile(env.TEST_TLS_KEY)},app);await new Promise(resolve=>server.listen(3443,'0.0.0.0',resolve));
 async function newUser(approved,email){
  const username='smoke-'+randomUUID(),password=randomBytes(24).toString('base64url');
  await installer.request('/users','POST',{username,email,enabled:true,emailVerified:!!email,attributes:{local_approved:[String(approved)]},credentials:[{type:'password',value:password,temporary:false}]});
  const user=(await(await installer.request('/users?exact=true&username='+encodeURIComponent(username))).json())[0];users.push(user.id);return {id:user.id,username,password,email};
 }
 async function login(user,returnTo){
  const jar=new Map();
  async function request(url,options={}){const response=await fetch(url,{redirect:'manual',...options,headers:{...(options.headers||{}),cookie:[...jar].map(([k,v])=>k+'='+v).join('; ')}});for(const cookie of response.headers.getSetCookie()){const part=cookie.split(';')[0],index=part.indexOf('=');jar.set(part.slice(0,index),part.slice(index+1));}return response;}
  const start=await request(origin+'/api/v1/identity/start'+(returnTo?'?returnTo='+encodeURIComponent(returnTo):''));
  const loginPage=await request(start.headers.get('location'));const html=await loginPage.text();
  const action=html.match(/<form[^>]*action="([^"]+)"/i)?.[1]?.replaceAll('&amp;','&');assert.ok(action,'Provider login form must exist');
  let response=await request(action,{method:'POST',body:new URLSearchParams({username:user.username,password:user.password,credentialId:''})});
  for(let i=0;i<5&&response.status===302;i++) {const location=response.headers.get('location');if(location?.startsWith('/'))return {location,request};response=await request(location);}
  throw new Error('Provider sign-in did not return to app');
 }
 const unapproved=await newUser(false),rejected=await login(unapproved);assert.match(rejected.location,/VERIFICATION_REQUIRED/);
 assert.equal((await pool.query('SELECT count(*)::int AS n FROM instances')).rows[0].n,0);
 const approved=await newUser(true),signedIn=await login(approved);assert.equal(signedIn.location,'/');
 const session=await(await signedIn.request(origin+'/api/v1/session')).json();assert.ok(session.csrfToken);
 const result=await signedIn.request(origin+'/api/v1/instances',{method:'POST',headers:{origin,'Content-Type':'application/json','X-CSRF-Token':session.csrfToken},body:JSON.stringify({companyName:'Offline local smoke Company',operationId:randomUUID()})});assert.equal(result.status,202);await jobs.awaitIdle();
 const workspace=await(await signedIn.request(origin+'/api/v1/workspace')).json();assert.equal(workspace.companyName,'Offline local smoke Company');assert.equal(workspace.empty,true);
 const first=(await pool.query('SELECT id,database_name FROM instances')).rows[0];
 // Recreate request/session modules to check a durable sign-in and independent provider login.
 app=createApp({pool,databases,sessions:new Sessions(pool),identity,origin,recovery,provisioningJobs:jobs});
 const again=await login(approved);assert.equal(again.location,'/workspace/overview');assert.equal((await(await again.request(origin+'/api/v1/workspace')).json()).companyName,workspace.companyName);
 const final=(await pool.query('SELECT id,database_name FROM instances')).rows[0];assert.deepEqual(final,first);
 const issued=await issueRecoveryProof({pool,databases,issuer,subject:users.at(-1)}),newPassword=randomBytes(24).toString('base64url');
 const recovered=await signedIn.request(origin+'/api/v1/recovery/complete',{method:'POST',headers:{origin,'Content-Type':'application/json'},body:JSON.stringify({proof:issued.proof,password:newPassword})});assert.equal(recovered.status,200);
 assert.equal((await again.request(origin+'/api/v1/workspace')).status,401);
 await assert.rejects(login(approved));approved.password=newPassword;const afterRecovery=await login(approved);assert.equal(afterRecovery.location,'/workspace/overview');
 const replay=await signedIn.request(origin+'/api/v1/recovery/complete',{method:'POST',headers:{origin,'Content-Type':'application/json'},body:JSON.stringify({proof:issued.proof,password:newPassword})});assert.equal(replay.status,400);
 const adminSession=await(await afterRecovery.request(origin+'/api/v1/session')).json(),invitee=await newUser(true,'invitee-'+randomUUID()+'@example.test');
 const inviteResponse=await afterRecovery.request(origin+'/api/v1/administration/invitations',{method:'POST',headers:{origin,'Content-Type':'application/json','X-CSRF-Token':adminSession.csrfToken},body:JSON.stringify({displayName:'Offline Invitee',email:invitee.email,operationId:randomUUID()})});assert.equal(inviteResponse.status,201);const invitation=await inviteResponse.json();assert.equal(invitation.companyName,'Offline local smoke Company');
 const prepared=await(await afterRecovery.request(origin+'/api/v1/invitations/prepare',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({token:new URL(invitation.acceptanceLink).searchParams.get('token')})})).json();
 const invited=await login(invitee,prepared.continueTo);assert.equal(invited.location,prepared.continueTo);const invitedSession=await(await invited.request(origin+'/api/v1/session')).json();
 const acceptance=await invited.request(origin+'/api/v1/invitations/accept',{method:'POST',headers:{origin,'Content-Type':'application/json','X-CSRF-Token':invitedSession.csrfToken},body:JSON.stringify({continuation:prepared.continuation})});assert.equal(acceptance.status,200);assert.equal((await acceptance.json()).member.role,'employee');
 assert.equal((await invited.request(origin+'/api/v1/workspace')).status,200);const invitedAgain=await login(invitee);assert.equal(invitedAgain.location,'/workspace/my-requests');
 const directory=await(await afterRecovery.request(origin+'/api/v1/administration/members')).json(),member=directory.members.find(item=>item.email===invitee.email);assert.ok(member);
 const deactivated=await afterRecovery.request(origin+`/api/v1/administration/members/${member.id}/deactivate`,{method:'POST',headers:{origin,'Content-Type':'application/json','X-CSRF-Token':adminSession.csrfToken},body:JSON.stringify({version:member.version})});assert.equal(deactivated.status,200);
 assert.equal((await invited.request(origin+'/api/v1/workspace')).status,401);assert.equal((await invitedAgain.request(origin+'/api/v1/workspace')).status,401);
 console.log('PASS: actual Keycloak approval, signed OIDC signup, repeat sign-in, offline recovery, verified invitation acceptance, and deactivation session revocation.');
}finally{
 workerAbort.abort();if(workerWork)await workerWork;if(server){server.closeAllConnections();await new Promise(resolve=>server.close(resolve));}
 for(const id of users)await installer.request('/users/'+id,'DELETE');
 const rows=(await pool.query('SELECT database_name,runtime_role FROM instances')).rows;await databases.close();await pool.end();
 for(const row of rows){assert.match(row.database_name,/^af_[a-f0-9]{32}$/);assert.match(row.runtime_role,/^af_[a-f0-9]{32}_run$/);await admin.query(`DROP DATABASE "${row.database_name}" WITH(FORCE)`);await admin.query(`DROP ROLE "${row.runtime_role}"`);}
 await admin.query(`DROP DATABASE "${catalogName}" WITH(FORCE)`);await admin.end();
}
