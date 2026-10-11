export async function probeIdentity(issuer,{timeoutMs=5000,fetchImpl=fetch}={}) {
 const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),timeoutMs);
 try {
  const response=await fetchImpl(issuer.replace(/\/$/,'')+'/.well-known/openid-configuration',{signal:controller.signal});
  if(!response.ok)throw new Error('Identity unavailable');
 } finally {clearTimeout(timer);}
}

export class Readiness {
 constructor({catalog,databases,identityCheck=async()=>true}) {
  this.catalog=catalog;this.databases=databases;this.identityCheck=identityCheck;
  this.ready=false;this.failure={stage:'startup'};
 }
 async migrate() {
  this.ready=false;this.failure={stage:'catalog-migration'};
  try {
   const {migrateCatalog}=await import('./catalog.js');
   await migrateCatalog(this.catalog);
   this.failure={stage:'provisioner'};await this.databases.ping();
   const active=(await this.catalog.query("SELECT * FROM instances WHERE state='active' ORDER BY id")).rows;
   for(const instance of active) {
    this.failure={stage:'company-migration',instanceId:instance.id};
    await this.databases.migrate(instance);
   }
   this.failure={stage:'identity'};await this.identityCheck();
   this.failure=null;this.ready=true;
  } catch(cause) {
   throw Object.assign(new Error('Readiness gate failed.'),{code:'READINESS_GATE_FAILED',...this.failure,cause});
  }
 }
 async status() {
  if(!this.ready)return {status:'not-ready',...this.failure};
  try {await this.catalog.query('SELECT 1');await this.databases.ping();await this.identityCheck();return {status:'ready'};}
  catch {return {status:'not-ready',stage:'dependency'};}
 }
}
