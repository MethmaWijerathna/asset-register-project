import https from 'node:https';
import {readFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {catalogPool} from '../platform/catalog.js';
import {CompanyDatabases} from '../platform/company-db.js';
import {Provisioning} from '../platform/provisioning.js';
import {ProvisioningJobs} from '../platform/jobs.js';
import {Readiness,probeIdentity} from '../platform/readiness.js';

const delay=ms=>new Promise(resolve=>setTimeout(resolve,ms));
export async function processProvisioningJob({catalog,jobs,provisioning},job) {
 let renewal=Promise.resolve(),leaseLost;
 const intervalMs=Math.max(100,Math.floor((jobs.leaseSeconds||30)*1000/3));
 let timer=typeof jobs.renew==='function'?setInterval(()=>{
  renewal=renewal.then(async()=>{
   try {if(!await jobs.renew(job)){leaseLost=Object.assign(new Error('Provisioning lease lost'),{code:'LEASE_LOST'});clearInterval(timer);}}
   catch {/* A later renewal or the completion CAS determines ownership. */}
  });
 },intervalMs):null;
 timer?.unref?.();
 try {
  const instance=(await catalog.query('SELECT * FROM instances WHERE id=$1',[job.instance_id])).rows[0];
  if(!instance)throw Object.assign(new Error('Missing Instance'),{code:'INSTANCE_NOT_FOUND'});
  const result=await provisioning.resume({issuer:instance.issuer,subject:instance.subject},instance.operation_id);
  if(result.state!=='active')throw Object.assign(new Error('Provisioning did not activate'),{code:result.failureCode||'INITIALIZATION_FAILED'});
  if(timer)clearInterval(timer);await renewal;if(leaseLost)throw leaseLost;
  if(!await jobs.complete(job))throw Object.assign(new Error('Provisioning lease lost'),{code:'LEASE_LOST'});
  return true;
 } catch(error) {if(timer)clearInterval(timer);await renewal;if(error?.code!=='LEASE_LOST')await jobs.fail(job,error?.code||'PROVISIONING_FAILED');return false;}
}
export async function runWorker({catalog,databases,jobs,readiness,signal,pollMs=500,provisioning=new Provisioning(catalog,databases)}) {
 while(!signal.aborted) {
  const job=await jobs.lease();
  if(!job){await delay(pollMs);continue;}
  await processProvisioningJob({catalog,jobs,provisioning},job);
 }
}
export function createWorkerHealthHandler(readiness) {
 return async(req,res)=>{
  const body=req.url==='/health'?{status:'ok'}:req.url==='/ready'?await readiness.status():null;
  res.writeHead(body?(body.status==='not-ready'?503:200):404,{'content-type':'application/json','cache-control':'no-store'});res.end(JSON.stringify(body||{code:'NOT_FOUND'}));
 };
}
export async function main() {
 if(Number(process.versions.node.split('.')[0])!==24)throw new Error('Node.js 24 is required.');
 for(const name of ['CATALOG_URL','PROVISIONER_URL','OIDC_ISSUER','TLS_CERT','TLS_KEY'])if(!process.env[name])throw new Error(`Missing ${name}`);
 const catalog=catalogPool(process.env.CATALOG_URL),databases=new CompanyDatabases(process.env.PROVISIONER_URL);
 const identityCheck=()=>probeIdentity(process.env.OIDC_ISSUER);
 const readiness=new Readiness({catalog,databases,identityCheck});await readiness.migrate();
 const jobs=new ProvisioningJobs(catalog),controller=new AbortController();
 const work=runWorker({catalog,databases,jobs,readiness,signal:controller.signal});
 const server=https.createServer({cert:await readFile(process.env.TLS_CERT),key:await readFile(process.env.TLS_KEY)},createWorkerHealthHandler(readiness)).listen(Number(process.env.WORKER_HEALTH_PORT||3444),process.env.WORKER_HEALTH_HOST||'0.0.0.0');
 const shutdown=async()=>{controller.abort();await work;await new Promise(resolve=>server.close(resolve));await databases.close();await catalog.end();};
 for(const sig of ['SIGTERM','SIGINT'])process.once(sig,()=>shutdown().catch(()=>{}));
 return {server,work,shutdown};
}
if(process.argv[1]===fileURLToPath(import.meta.url))main().catch(error=>{console.error('Worker startup failed.',{stage:error?.stage||'configuration',instanceId:error?.instanceId});process.exitCode=1;});
