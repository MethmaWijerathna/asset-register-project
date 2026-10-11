import test from 'node:test';
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {ProvisioningJobs} from '../platform/jobs.js';
import {Readiness,probeIdentity} from '../platform/readiness.js';
import {createWorkerHealthHandler,processProvisioningJob,runWorker} from '../worker/index.js';

test('queue enqueue is idempotent and stores only an Instance ID',async()=>{
 const calls=[],catalog={query:async(sql,params)=>{calls.push({sql,params});return {rows:[],rowCount:1};}};
 await new ProvisioningJobs(catalog).enqueue('instance-1');
 assert.match(calls[0].sql,/ON CONFLICT\(instance_id\)/);assert.deepEqual(calls[0].params,['instance-1',5,false]);
 assert.match(calls[0].sql,/state='failed' AND \$3 THEN 0/);
 assert.equal(JSON.stringify(calls).includes('database_name'),false);
 await new ProvisioningJobs(catalog).retry('instance-1');assert.deepEqual(calls[1].params,['instance-1',5,true]);
});

test('leases use skip-locked expiry recovery and bounded failure state',async()=>{
 const calls=[],catalog={query:async(sql,params)=>{calls.push({sql,params});if(String(sql).includes('RETURNING j.instance_id'))return {rows:[{instance_id:'i',attempts:5,max_attempts:5,lease_token:params[0]}]};if(String(sql).includes('RETURNING instance_id,state'))return {rows:[{state:'failed',attempts:5,max_attempts:5,last_error_code:params[3]}]};return {rows:[],rowCount:1};}};
 const jobs=new ProvisioningJobs(catalog,{leaseSeconds:7,maxAttempts:5}),job=await jobs.lease();
 assert.match(calls[0].sql,/FOR UPDATE SKIP LOCKED/);assert.match(calls[0].sql,/attempts < max_attempts/);assert.match(calls[0].sql,/last_error_code=COALESCE\(last_error_code,'LEASE_EXPIRED'\)/);assert.match(calls[0].sql,/UPDATE instances SET state='failed'/);assert.equal(calls[0].params[1],7);
 assert.deepEqual(await jobs.fail(job,'INITIALIZATION_FAILED'),{state:'failed',attempts:5,max_attempts:5,last_error_code:'INITIALIZATION_FAILED'});
 assert.match(calls[1].sql,/UPDATE instances SET state='pending'/);
 assert.equal(JSON.stringify(calls).includes('password'),false);
});

test('running work renews only the matching lease',async()=>{
 const calls=[],catalog={query:async(sql,params)=>{calls.push({sql,params});return {rows:[{leased_until:new Date()}],rowCount:1};}};
 const jobs=new ProvisioningJobs(catalog,{leaseSeconds:9});
 assert.equal(await jobs.renew({instance_id:'i',lease_token:'lease'}),true);
 assert.match(calls[0].sql,/lease_token=\$2 AND state='running'/);assert.deepEqual(calls[0].params,['i','lease',9]);
});

test('worker heartbeats a short lease while provisioning is still running',async()=>{
 let renewed=0,completed=false;
 const catalog={query:async()=>({rows:[{id:'i',issuer:'issuer',subject:'subject',operation_id:'operation'}]})};
 const jobs={leaseSeconds:0.3,renew:async()=>{renewed++;return true;},complete:async()=>{completed=true;return true;},fail:async()=>assert.fail('must not fail')};
 const provisioning={resume:async()=>{await new Promise(resolve=>setTimeout(resolve,240));return {state:'active'};}};
 assert.equal(await processProvisioningJob({catalog,jobs,provisioning},{instance_id:'i',lease_token:'lease'}),true);
 assert.ok(renewed>=1);assert.equal(completed,true);
});

test('worker shutdown drains its leased job before stopping',async()=>{
 const controller=new AbortController();let leased=false,release,completed=false,settled=false;
 const resumeGate=new Promise(resolve=>{release=resolve;});
 const catalog={query:async()=>({rows:[{id:'i',issuer:'issuer',subject:'subject',operation_id:'operation'}]})};
 const jobs={leaseSeconds:30,lease:async()=>leased?null:(leased=true,{instance_id:'i',lease_token:'lease'}),renew:async()=>true,complete:async()=>{completed=true;return true;},fail:async()=>assert.fail('must not fail')};
 const provisioning={resume:async()=>{controller.abort();await resumeGate;return {state:'active'};}};
 const work=runWorker({catalog,databases:{},jobs,signal:controller.signal,pollMs:1,provisioning}).then(()=>{settled=true;});
 await new Promise(resolve=>setTimeout(resolve,20));assert.equal(settled,false);assert.equal(completed,false);
 release();await work;assert.equal(completed,true);assert.equal(settled,true);
});

test('worker resolves catalog routing and completes one active result',async()=>{
 const calls=[],instance={id:'i',issuer:'issuer',subject:'subject',operation_id:'operation',database_name:'catalog-only'};
 const catalog={query:async(sql,params)=>{calls.push({sql,params});return {rows:[instance]};}};
 let identity,operation,completed=false;
 const provisioning={resume:async(i,o)=>{identity=i;operation=o;return {state:'active'};}};
 const jobs={complete:async()=>{completed=true;return true;},fail:async()=>assert.fail('must not fail')};
 assert.equal(await processProvisioningJob({catalog,jobs,provisioning},{instance_id:'i',lease_token:'lease'}),true);
 assert.deepEqual(identity,{issuer:'issuer',subject:'subject'});assert.equal(operation,'operation');assert.equal(completed,true);
 assert.deepEqual(calls[0].params,['i']);
});

test('worker records a secret-free stable failure code',async()=>{
 let failure;
 const catalog={query:async()=>({rows:[{id:'i',issuer:'issuer',subject:'subject',operation_id:'operation'}]})};
 const jobs={complete:async()=>assert.fail('must not complete'),fail:async(_job,code)=>{failure=code;}};
 const provisioning={resume:async()=>{throw Object.assign(new Error('password=canary'),{code:'INITIALIZATION_FAILED'});}};
 assert.equal(await processProvisioningJob({catalog,jobs,provisioning},{instance_id:'i'}),false);assert.equal(failure,'INITIALIZATION_FAILED');assert.equal(failure.includes('canary'),false);
});

test('worker treats a failed completion compare-and-set as a lost lease',async()=>{
 let failed=false;const catalog={query:async()=>({rows:[{issuer:'issuer',subject:'subject',operation_id:'operation'}]})};
 const jobs={complete:async()=>false,fail:async()=>{failed=true;}};
 const provisioning={resume:async()=>({state:'active'})};
 assert.equal(await processProvisioningJob({catalog,jobs,provisioning},{instance_id:'i',lease_token:'old'}),false);assert.equal(failed,false);
});

test('a transient heartbeat error is cleared by a confirmed renewal',async()=>{
 let renewals=0,completed=false;const catalog={query:async()=>({rows:[{issuer:'issuer',subject:'subject',operation_id:'operation'}]})};
 const jobs={leaseSeconds:0.3,renew:async()=>{renewals++;if(renewals===1)throw new Error('temporary database error');return true;},complete:async()=>{completed=true;return true;},fail:async()=>assert.fail('must not fail')};
 const provisioning={resume:async()=>{await new Promise(resolve=>setTimeout(resolve,240));return {state:'active'};}};
 assert.equal(await processProvisioningJob({catalog,jobs,provisioning},{instance_id:'i',lease_token:'lease'}),true);assert.ok(renewals>=2);assert.equal(completed,true);
});

test('a confirmed lost heartbeat lease cannot complete or fail another lease',async()=>{
 let completed=false,failed=false;const catalog={query:async()=>({rows:[{issuer:'issuer',subject:'subject',operation_id:'operation'}]})};
 const jobs={leaseSeconds:0.3,renew:async()=>false,complete:async()=>{completed=true;return true;},fail:async()=>{failed=true;}};
 const provisioning={resume:async()=>{await new Promise(resolve=>setTimeout(resolve,140));return {state:'active'};}};
 assert.equal(await processProvisioningJob({catalog,jobs,provisioning},{instance_id:'i',lease_token:'lease'}),false);assert.equal(completed,false);assert.equal(failed,false);
});

test('readiness migrates every active Company before admitting traffic',async()=>{
 const order=[],catalog={query:async sql=>{const text=String(sql);if(text.startsWith('SELECT * FROM instances'))return {rows:[{id:'a'},{id:'b'}]};if(text==='SELECT 1')return {rows:[{}]};order.push('catalog');return {rows:[]};}};
 const databases={ping:async()=>order.push('provisioner'),migrate:async row=>order.push('company:'+row.id)};const readiness=new Readiness({catalog,databases,identityCheck:async()=>order.push('identity')});
 await readiness.migrate();assert.deepEqual(order.slice(-4),['provisioner','company:a','company:b','identity']);assert.deepEqual(await readiness.status(),{status:'ready'});
});

test('readiness probes the provisioner even when no active Company exists',async()=>{
 let pinged=0;const catalog={query:async sql=>String(sql).startsWith('SELECT * FROM instances')?{rows:[]}:{rows:[]}};
 const readiness=new Readiness({catalog,databases:{ping:async()=>{pinged++;},migrate:async()=>assert.fail()},identityCheck:async()=>{}});
 await readiness.migrate();assert.equal(pinged,1);
});

test('readiness reports the safe Company migration stage without a database locator',async()=>{
 const catalog={query:async sql=>String(sql).startsWith('SELECT * FROM instances')?{rows:[{id:'safe-id',database_name:'secret-db'}]}:{rows:[]}};
 const readiness=new Readiness({catalog,databases:{ping:async()=>{},migrate:async()=>{throw new Error('credential=canary');}}});
 await assert.rejects(readiness.migrate());const status=await readiness.status();assert.deepEqual(status,{status:'not-ready',stage:'company-migration',instanceId:'safe-id'});assert.equal(JSON.stringify(status).includes('secret'),false);
});

test('identity readiness probes abort at their deadline',async()=>{
 const fetchImpl=async(_url,{signal})=>new Promise((_resolve,reject)=>signal.addEventListener('abort',()=>reject(Object.assign(new Error('aborted'),{name:'AbortError'})),{once:true}));
 await assert.rejects(probeIdentity('https://identity.test',{timeoutMs:10,fetchImpl}),{name:'AbortError'});
});

test('worker health HTTP boundaries map liveness, readiness, safe failure, and unknown routes',async()=>{
 let state={status:'ready'};const server=createServer(createWorkerHealthHandler({status:async()=>state}));await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 const origin='http://127.0.0.1:'+server.address().port;
 try {
  let response=await fetch(origin+'/health');assert.equal(response.status,200);assert.deepEqual(await response.json(),{status:'ok'});
  response=await fetch(origin+'/ready');assert.equal(response.status,200);assert.deepEqual(await response.json(),{status:'ready'});
  state={status:'not-ready',stage:'company-migration',instanceId:'safe-id'};response=await fetch(origin+'/ready');assert.equal(response.status,503);const body=await response.json();assert.deepEqual(body,state);assert.equal(JSON.stringify(body).includes('secret'),false);
  response=await fetch(origin+'/unknown');assert.equal(response.status,404);assert.deepEqual(await response.json(),{code:'NOT_FOUND'});
 } finally {await new Promise(resolve=>server.close(resolve));}
});
