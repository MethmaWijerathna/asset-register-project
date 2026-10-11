import express from 'express';
import https from 'node:https';
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { catalogPool,binding } from '../platform/catalog.js';
import { CompanyDatabases } from '../platform/company-db.js';
import { Provisioning,publicInstance } from '../platform/provisioning.js';
import {ProvisioningJobs} from '../platform/jobs.js';
import {Readiness,probeIdentity} from '../platform/readiness.js';
import { bestEffortAudit as audit } from '../platform/audit.js';
import {readAuditLogs} from './audit-log.js';
import { Sessions,cookieOptions } from './session.js';
import { createIdentity } from './identity.js';
import { rejectRouting,instanceContext } from './instance-context.js';
import { authorizeDestination,resolveSignInDestination,requirePermission } from './authorization.js';
import { ApiError } from './errors.js';
import {createRecovery} from './recovery.js';
import {localRecoveryProvider} from '../platform/local-recovery-provider.js';
import {acceptInvitation,createCustomRole,deactivateMember,issueInvitation,listCompanyMembers,listRoleAdministration,prepareInvitation,replaceMemberRoles,replaceRoleGrants,requireCompanyAdmin,validInvitationContinuation} from './administration.js';

export async function resolveIdentityDestination(pool,databases,actor,path,providerType='local') {
 if(path.startsWith('/accept?continuation=')) {
  const continuation=new URL(path,'https://assetflow.invalid').searchParams.get('continuation');
  if(await validInvitationContinuation(pool,continuation))return path;
  throw new ApiError('INVITATION_INVALID',403);
 }
 return resolveSignInDestination(pool,databases,actor,path,providerType);
}
export function createApp({pool,databases,identity,sessions,origin,recovery,provisioningJobs,readiness}) {
 const app=express(), provisioning=new Provisioning(pool,databases,provisioningJobs);
 const administrationContext=async(req,action)=>{const context=req.instanceContext||await instanceContext(pool,databases,req.session);try{requireCompanyAdmin(context.member);}catch(error){await audit(pool,req.session,context.instance.id,action,'denied',{reason:error.code});throw error;}return context;};
 const administrationDb=async(req,context,action,mode,run)=>{
  let entered=false;
  try {return await databases[mode](context.instance,db=>{entered=true;return run(db);});}
  catch(error){if(!entered)await audit(pool,req.session,context.instance.id,action,'failed',{reason:error?.code||'SERVICE_UNAVAILABLE'});throw error;}
 };
 app.disable('x-powered-by');
 app.use((req,res,next)=>{res.set({'Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer'});next();});
 app.use(express.json({limit:'8kb'}));
 app.get('/api/v1/identity/start',async(req,res)=>identity.start(req,res));
 app.get('/api/v1/identity/callback',async(req,res)=>{try{await identity.callback(req,res);}catch(error){
  try { const actor=error?.identity;if(actor){const own=await binding(pool,actor);await audit(pool,actor,own?.id,'oidc.callback','denied',{reason:error.code});} } catch {}
  res.redirect('/?authError='+encodeURIComponent(error instanceof ApiError?error.code:'SERVICE_UNAVAILABLE'));
 }});
 app.get('/api/v1/health',(_req,res)=>res.json({status:'ok'}));
 app.get('/api/v1/ready',async(_req,res)=>{const status=readiness?await readiness.status():{status:'ready'};res.status(status.status==='ready'?200:503).json(status);});
 app.get('/api/v1/recovery/config',(_req,res)=>res.json(recovery?.config()||{providerType:'local',recoveryMode:'unavailable'}));
 app.post('/api/v1/recovery/complete',async(req,res)=>{if(!recovery)throw new ApiError('LOCAL_RECOVERY_UNAVAILABLE',409);res.json(await recovery.complete(req));});
 app.post('/api/v1/invitations/prepare',async(req,res)=>{
  if(!req.body||Object.keys(req.body).some(key=>key!=='token'))throw new ApiError('INVITATION_INVALID',403);
  res.json(await prepareInvitation(pool,req.body.token));
 });
 app.use('/api/v1',async(req,res,next)=>{
  req.session=await sessions.get(req);
  await rejectRouting(req,pool,req.session);
  const own=await binding(pool,req.session);
  if(own?.state==='active'&&req.path!=='/identity/logout') req.instanceContext=await instanceContext(pool,databases,req.session);
  if(!['GET','HEAD','OPTIONS'].includes(req.method)) {
   try { sessions.csrf(req,req.session,origin); }
   catch(error) {
    if(error instanceof ApiError&&error.code==='CSRF_REJECTED') await audit(pool,req.session,own?.id,'csrf.rejected','denied',{reason:error.code});
    throw error;
   }
  }
  next();
 });
 app.get('/api/v1/session',async(req,res)=>res.json({authenticated:true,csrfToken:req.session.csrf,setupDraftScope:createHash('sha256').update('setup\0'+req.session.issuer+'\0'+req.session.subject).digest('hex'),instance:publicInstance(await binding(pool,req.session))}));
 app.post('/api/v1/identity/logout',async(req,res)=>{await sessions.remove(req);res.clearCookie('__Host-af-session',cookieOptions);res.json({committed:true});});
 app.post('/api/v1/instances',async(req,res)=>{
  const invalid=!req.body||typeof req.body!=='object'||Array.isArray(req.body)||Object.keys(req.body).some(key=>!['companyName','operationId'].includes(key));
  const result=await provisioning.create(req.session,req.body?.companyName,req.body?.operationId,invalid);
  res.status(result.state==='active'?200:202).json(result);
 });
 app.get('/api/v1/instance/status',async(req,res)=>res.json({instance:publicInstance(await binding(pool,req.session))}));
 app.post('/api/v1/instance/retry',async(req,res)=>{
  const row=await binding(pool,req.session);
  if(!req.body||typeof req.body!=='object'||Array.isArray(req.body)||Object.keys(req.body).some(key=>key!=='operationId')){await audit(pool,req.session,row?.id,'company.provision','denied',{reason:'INVALID_FIELDS'});throw new ApiError('INVALID_FIELDS');}
  if(!row||row.operation_id!==req.body?.operationId){await audit(pool,req.session,row?.id,'company.provision','denied',{reason:'ACCESS_DENIED'});throw new ApiError('ACCESS_DENIED',403);}
  if(!provisioningJobs)throw new ApiError('SERVICE_UNAVAILABLE',503);
  await provisioningJobs.retry(row.id);res.status(202).json(publicInstance(row));
 });
 app.get('/api/v1/workspace',async(req,res)=>{
  const {instance,member}=req.instanceContext||await instanceContext(pool,databases,req.session);
  if(Array.isArray(req.query.destination))throw new ApiError('INVALID_CONTINUATION',400);
  const requested=typeof req.query.destination==='string'?req.query.destination:undefined;
  let authorized;
  try { authorized=authorizeDestination(member,requested); }
  catch(error) { if(error instanceof ApiError&&error.code==='ACCESS_DENIED')await audit(pool,req.session,instance.id,'destination.open','denied',{reason:error.code});throw error; }
  const draftScope=createHash('sha256').update(instance.id+'\0'+member.id).digest('hex');
  res.json({companyName:instance.company_name,role:member.role,draftScope,currentSection:authorized.current,destinations:authorized.destinations,empty:true});
 });
 app.post('/api/v1/invitations/accept',async(req,res)=>{
  const invalid=!req.body||typeof req.body!=='object'||Array.isArray(req.body)||Object.keys(req.body).some(key=>key!=='continuation');
  res.json(await acceptInvitation({catalog:pool,databases,identity:{issuer:req.session.issuer,subject:req.session.subject,email:req.session.verified_email},continuation:req.body?.continuation,_invalidRequest:invalid}));
 });
 app.get(['/api/v1/audit-logs','/api/v1/audit-logs/recent'],async(req,res)=>{
  const context=req.instanceContext||await instanceContext(pool,databases,req.session);
  try {requirePermission(context.member,'audit:view');}catch(error){await audit(pool,req.session,context.instance.id,'audit.read','denied',{reason:error.code});throw error;}
  res.json(await databases.withRuntime(context.instance,db=>readAuditLogs({catalog:pool,db,instance:context.instance,query:req.query,recent:req.path.endsWith('/recent')})));
 });
 app.get('/api/v1/administration/members',async(req,res)=>{
  const context=await administrationContext(req,'administration.members-list');
  res.json(await administrationDb(req,context,'administration.members-list','withRuntime',listCompanyMembers));
 });
 app.get('/api/v1/administration/roles',async(req,res)=>{
  const context=await administrationContext(req,'administration.roles-list');
  res.json({...await administrationDb(req,context,'administration.roles-list','withRuntime',listRoleAdministration),currentMemberId:context.member.id});
 });
 app.post('/api/v1/administration/roles',async(req,res)=>{
  const context=await administrationContext(req,'administration.role-create');
  const invalid=!req.body||typeof req.body!=='object'||Array.isArray(req.body)||Object.keys(req.body).some(key=>!['name','grants'].includes(key));
  res.status(201).json(await administrationDb(req,context,'administration.role-create','withAdmin',db=>createCustomRole(db,{...req.body,actorId:context.member.id,_invalidRequest:invalid})));
 });
 app.put('/api/v1/administration/roles/:roleId/grants',async(req,res)=>{
  const context=await administrationContext(req,'administration.role-grants-replace');
  const invalid=!req.body||typeof req.body!=='object'||Array.isArray(req.body)||Object.keys(req.body).some(key=>!['version','grants'].includes(key));
  res.json(await administrationDb(req,context,'administration.role-grants-replace','withAdmin',db=>replaceRoleGrants(db,{...req.body,actorId:context.member.id,roleId:req.params.roleId,_invalidRequest:invalid})));
 });
 app.put('/api/v1/administration/members/:memberId/roles',async(req,res)=>{
  const context=await administrationContext(req,'administration.member-roles-replace');
  const invalid=!req.body||typeof req.body!=='object'||Array.isArray(req.body)||Object.keys(req.body).some(key=>!['version','roleIds'].includes(key));
  res.json(await administrationDb(req,context,'administration.member-roles-replace','withAdmin',db=>replaceMemberRoles(db,{...req.body,actorId:context.member.id,targetId:req.params.memberId,_invalidRequest:invalid})));
 });
 app.post('/api/v1/administration/invitations',async(req,res)=>{
  const context=await administrationContext(req,'administration.invitation-issue');
  const invalid=!req.body||typeof req.body!=='object'||Array.isArray(req.body)||Object.keys(req.body).some(key=>!['displayName','email','operationId'].includes(key));
  const result=await administrationDb(req,context,'administration.invitation-issue','withAdmin',db=>issueInvitation({...req.body,db,catalog:pool,instance:context.instance,actorId:context.member.id,_invalidRequest:invalid}));
  const acceptanceLink=result.acceptanceToken?origin+'/accept?token='+encodeURIComponent(result.acceptanceToken):undefined;
  const {acceptanceToken,...publicResult}=result;res.status(201).json({...publicResult,acceptanceLink});
 });
 app.post('/api/v1/administration/members/:memberId/deactivate',async(req,res)=>{
  const context=await administrationContext(req,'administration.member-deactivate');
  const invalid=!req.body||typeof req.body!=='object'||Array.isArray(req.body)||Object.keys(req.body).some(key=>key!=='version');
  res.json(await administrationDb(req,context,'administration.member-deactivate','withAdmin',db=>deactivateMember({db,catalog:pool,actorId:context.member.id,targetId:req.params.memberId,version:req.body?.version,_invalidRequest:invalid})));
 });
 app.use('/api/v1',()=>{throw new ApiError('NOT_FOUND',404);});
 app.use(express.static(fileURLToPath(new URL('../../dist',import.meta.url))));
 const sendApp=(_req,res)=>res.sendFile(fileURLToPath(new URL('../../dist/index.html',import.meta.url)));
 app.get('/',sendApp);
 app.get('/recover',sendApp);
 app.get('/accept',sendApp);
 app.get(['/workspace/overview','/workspace/my-requests','/workspace/administration','/workspace/audit-logs'],sendApp);
 app.get('/workspace/:section',(_req,res)=>res.redirect('/?authError=ACCESS_DENIED'));
 app.use((error,req,res,_next)=>{const malformed=error instanceof SyntaxError&&error.status===400&&'body' in error,tooLarge=error?.type==='entity.too.large',known=error instanceof ApiError;
  res.status(malformed||tooLarge?400:error.status||500).json({code:malformed?'INVALID_JSON':tooLarge?'PAYLOAD_TOO_LARGE':known?error.code:'SERVICE_UNAVAILABLE',fields:known?error.fields:undefined,committed:known?error.committed:malformed||tooLarge?false:'unknown',retryable:known?error.retryable:!malformed&&!tooLarge});
 });
 app.locals.drain=async()=>{};
 return app;
}
export function createRecoveryFromEnvironment(env,pool) {
 const providerType=env.OIDC_PROVIDER_TYPE||'local';
 let recoveryProvider,providerRecoveryUrl;
 if(providerType==='local') {
  if(!env.OIDC_RECOVERY_CLIENT_ID||!env.OIDC_RECOVERY_CLIENT_SECRET)throw new Error('Missing local recovery provider configuration');
  recoveryProvider=localRecoveryProvider({issuer:env.OIDC_ISSUER,clientId:env.OIDC_RECOVERY_CLIENT_ID,clientSecret:env.OIDC_RECOVERY_CLIENT_SECRET});
 } else {
  if(!env.OIDC_PROVIDER_RECOVERY_URL||new URL(env.OIDC_PROVIDER_RECOVERY_URL).protocol!=='https:')throw new Error('Missing canonical hosted provider recovery URL');
  providerRecoveryUrl=env.OIDC_PROVIDER_RECOVERY_URL;
 }
 return createRecovery({pool,provider:recoveryProvider,providerType,origin:env.APP_ORIGIN,providerRecoveryUrl});
}
export async function main() {
 if(Number(process.versions.node.split('.')[0])!==24) throw new Error('Node.js 24 is required.');
 for(const name of ['CATALOG_URL','PROVISIONER_URL','APP_ORIGIN','OIDC_ISSUER','OIDC_CLIENT_ID','OIDC_CLIENT_SECRET','TLS_CERT','TLS_KEY']) if(!process.env[name]) throw new Error(`Missing ${name}`);
 const env=process.env,pool=catalogPool(env.CATALOG_URL),databases=new CompanyDatabases(env.PROVISIONER_URL);
 const identityCheck=()=>probeIdentity(env.OIDC_ISSUER);
 const readiness=new Readiness({catalog:pool,databases,identityCheck});await readiness.migrate();
 const sessions=new Sessions(pool), providerType=env.OIDC_PROVIDER_TYPE||'local';
 const identity=await createIdentity({issuer:env.OIDC_ISSUER,clientId:env.OIDC_CLIENT_ID,clientSecret:env.OIDC_CLIENT_SECRET,origin:env.APP_ORIGIN,providerType},pool,sessions,{resolveContinuation:(actor,path)=>resolveIdentityDestination(pool,databases,actor,path,providerType)});
 const recovery=createRecoveryFromEnvironment(env,pool);
 const provisioningJobs=new ProvisioningJobs(pool);
 const app=createApp({pool,databases,sessions,identity,origin:env.APP_ORIGIN,recovery,provisioningJobs,readiness});
 const server=https.createServer({cert:await readFile(env.TLS_CERT),key:await readFile(env.TLS_KEY)},app).listen(Number(env.PORT||3443),env.HOST||'127.0.0.1');
 for(const signal of ['SIGTERM','SIGINT']) process.on(signal,()=>server.close(async()=>{await app.locals.drain();await databases.close();await pool.end();process.exit(0);}));
 return server;
}
if(process.argv[1]===fileURLToPath(import.meta.url)) main().catch(error=>{console.error('API startup failed.',{stage:error?.stage||'configuration',instanceId:error?.instanceId});process.exitCode=1;});
