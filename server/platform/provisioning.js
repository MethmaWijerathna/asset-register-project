import { randomUUID, randomBytes } from 'node:crypto';
import { binding } from './catalog.js';
import { audit } from './audit.js';
import { ApiError } from '../app/errors.js';
export const publicInstance = row => row ? { id:row.id, companyName:row.company_name, operationId:row.operation_id, state:row.state, failureCode:row.failure_code, reservationCommitted:true, committed:row.state==='active' } : null;
export function validateCompany(name) {
 if(typeof name!=='string'||/[\u0000-\u001f\u007f]/.test(name)) throw new ApiError('INVALID_COMPANY_NAME',400,{companyName:'Enter a name without control characters.'});
 const normalized=name.trim().replace(/ {2,}/g,' ');
 if(normalized.length<2||normalized.length>120) throw new ApiError('INVALID_COMPANY_NAME',400,{companyName:'Enter between 2 and 120 characters.'});
 return normalized;
}
export class Provisioning {
 constructor(catalog, databases) { this.catalog=catalog; this.databases=databases; }
 async create(identity, companyName, operationId) {
  companyName=validateCompany(companyName);
  if(!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(operationId||'')) throw new ApiError('INVALID_OPERATION');
  const id=randomUUID(), locator='af_'+id.replaceAll('-','');
  await this.catalog.query("INSERT INTO instances(id,company_name,database_name,runtime_role,runtime_password,operation_id,issuer,subject,state) VALUES($1,$2,$3,$4,$5,$6,$7,$8,'pending') ON CONFLICT DO NOTHING",[id,companyName,locator,locator+'_run',randomBytes(32).toString('hex'),operationId,identity.issuer,identity.subject]);
  await this.catalog.query("INSERT INTO identity_bindings(issuer,subject,instance_id,state) SELECT issuer,subject,id,'active' FROM instances WHERE issuer=$1 AND subject=$2 ON CONFLICT (issuer,subject) DO NOTHING",[identity.issuer,identity.subject]);
  const row=await binding(this.catalog,identity);
  if(!row||row.operation_id!==operationId) { await audit(this.catalog,identity,row?.id,'company.create','denied'); throw new ApiError('INSTANCE_BOUND',403); }
  return publicInstance(row);
 }
 async resume(identity, operationId) {
  const client=await this.catalog.connect();
  let locked=false, row;
  try {
   row=await binding(client,identity);
   if(!row||row.operation_id!==operationId) throw new ApiError('ACCESS_DENIED',403);
   // Session advisory lock survives commits but releases on process/connection failure.
   locked=(await client.query('SELECT pg_try_advisory_lock(hashtextextended($1,0)) AS locked',[row.id])).rows[0].locked;
   if(!locked||row.state==='active') return publicInstance(row);
   await client.query("UPDATE instances SET state='pending',failure_code=NULL,updated_at=now() WHERE id=$1",[row.id]);
   try {
    await this.databases.initialize(row);
    await client.query('BEGIN');
    await client.query("UPDATE instances SET state='active',failure_code=NULL,updated_at=now() WHERE id=$1",[row.id]);
    await audit(client,identity,row.id,'company.activated','committed');
    await client.query('COMMIT');
   } catch(error) {
    await client.query('ROLLBACK');
    await client.query("UPDATE instances SET state='failed',failure_code='INITIALIZATION_FAILED',updated_at=now() WHERE id=$1",[row.id]);
    await audit(client,identity,row.id,'company.provision','failed');
   }
   return publicInstance(await binding(client,identity));
  } finally {
   try { if(locked) await client.query('SELECT pg_advisory_unlock(hashtextextended($1,0))',[row.id]); }
   finally { client.release(); }
  }
 }
}
