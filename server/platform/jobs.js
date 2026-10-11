import {randomUUID} from 'node:crypto';

const RETRY_SECONDS=[1,5,30,120,300];

export class ProvisioningJobs {
 constructor(catalog,{leaseSeconds=30,maxAttempts=5}={}) {
  this.catalog=catalog;this.leaseSeconds=leaseSeconds;this.maxAttempts=maxAttempts;
 }
 async enqueue(instanceId,db=this.catalog,resetFailed=false) {
  await db.query(`INSERT INTO provisioning_jobs(instance_id,max_attempts)
   VALUES($1,$2) ON CONFLICT(instance_id) DO UPDATE SET
   state=CASE WHEN provisioning_jobs.state='failed' AND $3 THEN 'queued' ELSE provisioning_jobs.state END,
   attempts=CASE WHEN provisioning_jobs.state='failed' AND $3 THEN 0 ELSE provisioning_jobs.attempts END,
   available_at=CASE WHEN provisioning_jobs.state='failed' AND $3 THEN now() ELSE provisioning_jobs.available_at END,
   last_error_code=CASE WHEN provisioning_jobs.state='failed' AND $3 THEN NULL ELSE provisioning_jobs.last_error_code END,
   updated_at=now()`,[instanceId,this.maxAttempts,resetFailed]);
 }
 async retry(instanceId) { await this.enqueue(instanceId,this.catalog,true); }
 async lease() {
  const token=randomUUID(),result=await this.catalog.query(`WITH exhausted AS (
    UPDATE provisioning_jobs SET state='failed',lease_token=NULL,leased_until=NULL,
     last_error_code=COALESCE(last_error_code,'LEASE_EXPIRED'),updated_at=now()
    WHERE state='running' AND leased_until <= now() AND attempts >= max_attempts
    RETURNING instance_id
   ), terminal AS (
    UPDATE instances SET state='failed',failure_code='INITIALIZATION_FAILED',updated_at=now()
    FROM exhausted WHERE instances.id=exhausted.instance_id
   ), candidate AS (
    SELECT instance_id FROM provisioning_jobs
    WHERE attempts < max_attempts AND ((state IN ('queued','retry') AND available_at <= now())
       OR (state='running' AND leased_until <= now()))
    ORDER BY available_at,created_at FOR UPDATE SKIP LOCKED LIMIT 1
   ) UPDATE provisioning_jobs j SET state='running',attempts=j.attempts+1,
    lease_token=$1,leased_until=now()+($2 * interval '1 second'),updated_at=now()
   FROM candidate WHERE j.instance_id=candidate.instance_id
   RETURNING j.instance_id,j.attempts,j.max_attempts,j.lease_token,j.leased_until`,[token,this.leaseSeconds]);
  return result.rows[0]||null;
 }
 async renew(job) {
  const result=await this.catalog.query(`UPDATE provisioning_jobs SET
   leased_until=now()+($3 * interval '1 second'),updated_at=now()
   WHERE instance_id=$1 AND lease_token=$2 AND state='running'
   RETURNING leased_until`,[job.instance_id,job.lease_token,this.leaseSeconds]);
  return result.rowCount===1;
 }
 async complete(job) {
  const result=await this.catalog.query(`UPDATE provisioning_jobs SET state='completed',lease_token=NULL,
   leased_until=NULL,last_error_code=NULL,updated_at=now() WHERE instance_id=$1 AND lease_token=$2 RETURNING instance_id`,[job.instance_id,job.lease_token]);
  return result.rowCount===1;
 }
 async fail(job,code='PROVISIONING_FAILED') {
  const seconds=RETRY_SECONDS[Math.min(Math.max(job.attempts-1,0),RETRY_SECONDS.length-1)];
  const result=await this.catalog.query(`WITH updated AS (UPDATE provisioning_jobs SET
   state=CASE WHEN attempts>=max_attempts THEN 'failed' ELSE 'retry' END,
   available_at=CASE WHEN attempts>=max_attempts THEN available_at ELSE now()+($3 * interval '1 second') END,
   lease_token=NULL,leased_until=NULL,last_error_code=$4,updated_at=now()
   WHERE instance_id=$1 AND lease_token=$2
   RETURNING instance_id,state,attempts,max_attempts,last_error_code
  ), pending AS (
   UPDATE instances SET state='pending',failure_code=NULL,updated_at=now()
   FROM updated WHERE instances.id=updated.instance_id AND updated.state='retry'
  ) SELECT state,attempts,max_attempts,last_error_code FROM updated`,[job.instance_id,job.lease_token,seconds,code]);
  return result.rows[0]||null;
 }
 async inspect(instanceId) {
  return (await this.catalog.query('SELECT instance_id,state,attempts,max_attempts,available_at,leased_until,last_error_code,updated_at FROM provisioning_jobs WHERE instance_id=$1',[instanceId])).rows[0]||null;
 }
 async awaitIdle({timeoutMs=10000,pollMs=20}={}) {
  const deadline=Date.now()+timeoutMs;
  while(Date.now()<deadline) {
   const count=Number((await this.catalog.query("SELECT count(*) AS count FROM provisioning_jobs WHERE state IN ('queued','retry','running')")).rows[0].count);
   if(count===0)return;
   await new Promise(resolve=>setTimeout(resolve,pollMs));
  }
  throw new Error('Timed out waiting for provisioning jobs');
 }
}
