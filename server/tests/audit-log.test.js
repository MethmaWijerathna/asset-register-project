import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {createServer} from 'node:http';
import {readAuditLogs,projectAudit,parseAuditQuery} from '../app/audit-log.js';
import {createApp} from '../app/index.js';
import {instanceContext} from '../app/instance-context.js';
import {issueRecoveryProof} from '../app/recovery.js';
import {ApiError} from '../app/errors.js';
import {acceptInvitation,changeMemberAccess,createCustomRole,deactivateMember,issueInvitation,replaceMemberRoles,replaceRoleGrants} from '../app/administration.js';

const instance={id:'11111111-1111-4111-8111-111111111111',company_name:'Example',state:'active'};
const target='22222222-2222-4222-8222-222222222222';
const row=(overrides={})=>({id:'1',instant:'2026-09-29T12:00:00.123456Z',source:'company',action:'administration.role-created',outcome:'committed',presentation:{actorName:'Historical actor'},details:{roleId:target,after:{name:'Historical role',grants:[]}},...overrides});
const encodeCursor=overrides=>Buffer.from(JSON.stringify({company:createHash('sha256').update(instance.id).digest('base64url'),source:'company',id:'1',instant:'2026-09-29T12:00:00.123456Z',...overrides})).toString('base64url');

test('bound infrastructure failures retain the original error and attempt a safe catalog audit',async()=>{
 const calls=[],failure=Error('database offline');
 const pool={query:async(sql,params)=>{calls.push({sql:String(sql),params});return {rows:String(sql).startsWith('SELECT * FROM instances')?[instance]:[]};}};
 const databases={migrate:async()=>{throw failure;}};
 await assert.rejects(instanceContext(pool,databases,{issuer:'issuer',subject:'member'}),error=>error===failure);
 await assert.rejects(issueRecoveryProof({pool,databases,issuer:'issuer',subject:'member'}),error=>error===failure);
 assert.ok(calls.some(call=>call.params?.includes('workspace.access')&&call.params?.includes('failed')));
 assert.ok(calls.some(call=>call.params?.includes('identity.recovery-issued')&&call.params?.includes('failed')));
});

test('projection preserves safe legacy subjects, empty grants and actor/entity separation without secret payloads',()=>{
 const entry=projectAudit(row({details:{roleId:target,after:{name:'Historical role',grants:[],password:'PASSWORD_CANARY'},email:'EMAIL_CANARY',token:'TOKEN_CANARY'}}),instance);
 assert.equal(entry.entity.id,target);assert.equal(entry.entity.name,'Historical role');assert.deepEqual(entry.after,{name:'Historical role',grants:[]});assert.equal(entry.actor.name,'Historical actor');
 const affected=projectAudit(row({details:{after:{effectiveGrants:[{memberId:target,effectiveGrants:['audit:view'],password:'PASSWORD_CANARY'}]}}}),instance);
 assert.deepEqual(affected.after,{effectiveGrants:[{memberId:target,effectiveGrants:['audit:view']}]});
 assert.doesNotMatch(JSON.stringify(entry),/CANARY/);assert.match(entry.id,/^[A-Za-z0-9_-]{43}$/);assert.notEqual(entry.id,projectAudit(row(),{...instance,id:target}).id);
 const invitation=projectAudit(row({action:'administration.invitation-accepted',subject_id:target,details:{invitationId:instance.id}}),instance);
 assert.equal(invitation.entity.type,'invitation');assert.equal(invitation.entity.id,instance.id);assert.notEqual(invitation.entity.id,invitation.actor.id);
 const missing=projectAudit(row({action:'administration.member-roles-replaced',outcome:'denied',presentation:{entityType:'role'},details:{targetId:target,after:{active:false}}}),instance);
 assert.equal(missing.entity.type,'member');assert.equal(missing.entity.id,target);assert.equal(missing.after,null);
});

test('malformed, blank, control and overlong legacy values have honest constrained fallbacks',()=>{
 for(const name of ['   ','\u00a0','bad\u0085name','bad\u0001name','😀'.repeat(121)]) {
  const entry=projectAudit(row({source:'catalog',action:'SECRET_ACTION_CANARY',outcome:'SECRET_OUTCOME_CANARY',issuer:name,subject:name,actor_id:null,presentation:{actorName:name,entityName:name},details:{}}),instance);
  assert.equal(entry.actor.name,'Unknown actor');assert.equal(entry.entity.name,'Unknown identity');assert.equal(entry.action,'unknown');assert.equal(entry.outcome,'unknown');
 }
 const unicode='😀'.repeat(120);assert.equal(projectAudit(row({presentation:{actorName:unicode}}),instance).actor.name,unicode);
 assert.match(projectAudit(row({action:'company.initialized',presentation:{},details:{}}),instance).entity.name,/Example.*current name/);
});

test('filters and cursors reject PostgreSQL-invalid dates, controls, duplicate values and oversized ids',()=>{
 for(const query of [{from:'0000-01-01'},{to:'9999-12-31'},{from:'2026-02-30'},{from:'2026-10-02',to:'2026-10-01'},{search:'x\u0085'},{search:'😀'.repeat(201)},{search:['one','two']},{limit:'101'},{companyId:target}])assert.throws(()=>parseAuditQuery(query,instance),{code:'INVALID_FILTER'});
 for(const changes of [{id:'9223372036854775808'},{instant:'0000-01-01T00:00:00.000000Z'},{instant:'2026-02-30T00:00:00.000000Z'},{company:'foreign'},{source:'other'}])assert.throws(()=>parseAuditQuery({cursor:encodeCursor(changes)},instance),{code:'INVALID_CURSOR'});
 assert.equal(parseAuditQuery({search:'😀'.repeat(200),to:'9999-12-30'},instance).limit,25);
 assert.throws(()=>parseAuditQuery({limit:'21'},instance,{recent:true}),{code:'INVALID_FILTER'});
});

test('mixed-source reader orders microseconds and source ties and searches only exact visible text',async()=>{
 const statements=[];
 const company=[row({id:'8',instant:'2026-09-29T12:00:00.123457Z'}),row({id:'7',actor_name:'Renamed actor',reason:'SECRET_REASON_CANARY'})];
 const catalogRows=[row({id:'100',source:'catalog',action:'company.provision',outcome:'failed',reason:'INITIALIZATION_FAILED',presentation:{entityName:'Catalog Company'},details:{}})];
 const db={query:async(sql,params)=>{statements.push({sql,params});return {rows:company};}},catalog={query:async(sql,params)=>{statements.push({sql,params});return {rows:catalogRows};}};
 const read=query=>readAuditLogs({db,catalog,instance,query});
 const page=await read({limit:'2'});assert.deepEqual(page.entries.map(entry=>entry.id),company.map(entry=>projectAudit(entry,instance).id));assert.ok(page.nextCursor);
 assert.deepEqual((await readAuditLogs({db,catalog,instance,recent:true,query:{limit:'2'}})).entries,page.entries);
 assert.equal((await read({search:'Historical actor'})).entries.length,2);
 assert.equal((await read({search:'Renamed actor'})).entries.length,0);
 assert.equal((await read({search:'SECRET_REASON_CANARY'})).entries.length,0);
 assert.equal((await read({search:'INITIALIZATION FAILED'})).entries.length,1);
 assert.equal((await read({search:'company provision'})).entries.length,1);
 assert.equal((await read({search:'Catalog Company'})).entries.length,1);
 await read({from:'2026-09-29',to:'2026-09-29'});
 assert.ok(statements.some(({params})=>params.includes('2026-09-29T00:00:00.000Z')&&params.includes('2026-09-30T00:00:00.000Z')));
 assert.ok(statements.filter(({sql})=>sql.includes('a.issuer')).every(({sql,params})=>sql.includes('a.instance_id=$1')&&params[0]===instance.id));
 assert.ok(statements.every(({sql})=>sql.includes('LIMIT 200')));
});

async function serve(app,run) {const server=createServer(app);await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));try{await run('http://127.0.0.1:'+server.address().port);}finally{server.closeAllConnections();await new Promise(resolve=>server.close(resolve));}}
test('administration connection failure is audited without replacing its stable response',async()=>{
 const calls=[];let runtimeCalls=0;
 const pool={query:async(sql,params)=>{calls.push({sql:String(sql),params});return {rows:String(sql).startsWith('SELECT * FROM instances')?[instance]:[]};}};
 const databases={migrate:async()=>{},withRuntime:async(_instance,run)=>{runtimeCalls++;if(runtimeCalls===2)throw Error('connection unavailable');return run({query:async()=>({rows:[{id:target,active:true,verified:true,grants:['company:admin']}]})});}};
 const sessions={get:async()=>({issuer:'issuer',subject:'member'}),csrf:()=>{}};
 const app=createApp({pool,databases,sessions,identity:{},origin:'https://app.test'});
 await serve(app,async origin=>{const response=await fetch(origin+'/api/v1/administration/members');assert.equal(response.status,500);assert.equal((await response.json()).code,'SERVICE_UNAVAILABLE');});
 assert.ok(calls.some(call=>call.params?.includes('administration.members-list')&&call.params?.includes('failed')));
});
test('page, list and recent independently require audit:view, recheck revocation, and keep audit failures from masking 403',async()=>{
 let grants=['audit:view'],reads=0,failAudit=false;
 const pool={query:async(sql)=>{if(sql.startsWith('SELECT * FROM instances'))return {rows:[instance]};if(sql.startsWith('INSERT INTO audit')&&failAudit)throw Error('audit unavailable');return {rows:[]};}};
 const databases={migrate:async()=>{},withRuntime:async(_instance,run)=>run({query:async(sql)=>{if(sql.startsWith('SELECT id,role'))return {rows:[{id:target,role:'employee',grants}]};reads++;return {rows:[row()]};}})};
 const sessions={get:async()=>({issuer:'issuer',subject:'member'}),csrf:()=>{throw new ApiError('CSRF_REJECTED',403);}};
 const app=createApp({pool,databases,sessions,identity:{},origin:'https://app.test'});
 await serve(app,async origin=>{
  const get=path=>fetch(origin+'/api/v1'+path);
  assert.equal((await get('/workspace?destination=/workspace/audit-logs')).status,200);
  for(const path of ['/audit-logs','/audit-logs/recent'])assert.equal((await get(path)).status,200);
  assert.equal((await get('/audit-logs?search=x&search=y')).status,400);
  grants=['company:admin'];failAudit=true;const priorReads=reads;
  for(const path of ['/workspace?destination=/workspace/audit-logs','/audit-logs','/audit-logs/recent']){const denied=await get(path);assert.equal(denied.status,403);assert.equal((await denied.json()).code,'ACCESS_DENIED');}
  assert.equal(reads,priorReads);
  const csrf=await fetch(origin+'/api/v1/administration/invitations',{method:'POST',headers:{'Content-Type':'application/json'},body:'{}'});assert.equal(csrf.status,403);assert.equal((await csrf.json()).code,'CSRF_REJECTED');
  const routing=await get('/audit-logs?companyId='+target);assert.equal(routing.status,403);
 });
});
test('command validation and transaction-start failures stay audited while rollback and audit failures preserve original errors',async()=>{
 const calls=[],catalog={query:async()=>({rows:[]})};
 const db={query:async(sql,params=[])=>{calls.push({sql,params});return {rows:[]};}};
 await assert.rejects(issueInvitation({db,catalog,instance,actorId:instance.id,displayName:'Attempted invitee',_invalidRequest:true}),{code:'INVALID_FIELDS'});
 assert.equal(JSON.parse(calls.at(-1).params[3]).displayName,'Attempted invitee');
 await assert.rejects(deactivateMember({db,catalog,actorId:instance.id,targetId:target,_invalidRequest:true}),{code:'INVALID_FIELDS'});
 assert.equal(JSON.parse(calls.at(-1).params[5]).targetId,target);
 await assert.rejects(changeMemberAccess(db,{actorId:instance.id,targetId:target,changes:{active:'wrong'}}),{code:'INVALID_FIELDS'});
 assert.ok(calls.every(call=>call.sql.startsWith('INSERT INTO audit')));
 for(const command of [
  db=>changeMemberAccess(db,{actorId:instance.id,targetId:target,changes:{active:false}}),
  db=>createCustomRole(db,{actorId:instance.id,name:'Attempted role',grants:[]}),
  db=>replaceRoleGrants(db,{actorId:instance.id,roleId:target,version:1,grants:[]}),
  db=>replaceMemberRoles(db,{actorId:instance.id,targetId:target,version:1,roleIds:[instance.id]}),
  db=>deactivateMember({db,catalog,actorId:instance.id,targetId:target,version:1})
 ]) {
  const failure=new Error('original failure');let recorded=false;
  const broken={query:async sql=>{if(sql==='BEGIN'||sql.startsWith('SELECT key FROM permissions'))return {rows:[]};if(sql==='ROLLBACK')throw Error('rollback failure');throw failure;},freshQuery:async()=>{recorded=true;throw Error('audit failure');}};
  await assert.rejects(command(broken),error=>error===failure);assert.equal(recorded,true);
 }
});
test('invitation acceptance preflight and invalid identity/continuation outcomes preserve safe attribution without tokens',async()=>{
 const entries=[];const catalog={query:async(sql,params=[])=>{if(sql.startsWith('SELECT * FROM instances'))return {rows:[instance]};if(sql.startsWith('SELECT c.token_hash'))return {rows:[{...instance,instance_id:instance.id,token_hash:'TOKEN_HASH_CANARY',expires_at:new Date(Date.now()+60000)}]};if(sql.startsWith('INSERT INTO audit'))entries.push(params);return {rows:[]};}};
 const identity={issuer:'issuer',subject:'actor',email:'intended@example.test'},databases={withAdmin:async(_instance,run)=>run({query:async()=>({rows:[{id:target,email:'different@example.test',expires_at:new Date(Date.now()+60000)}]})})};
 for(const args of [{identity:{issuer:'issuer',subject:'actor'},continuation:'c'.repeat(32)},{identity,continuation:{}},{identity:{...identity,email:'invalid'},continuation:'c'.repeat(32)},{identity,continuation:'c'.repeat(32)}])await assert.rejects(acceptInvitation({catalog,databases,...args}),{code:'INVITATION_INVALID'});
 assert.equal(entries.length,4);assert.ok(entries.every(params=>params[0]===instance.id&&params[5]==='INVITATION_INVALID'));assert.equal(JSON.parse(entries.at(-1)[6]).entityId,target);assert.doesNotMatch(JSON.stringify(entries),/TOKEN_HASH_CANARY|different@example|cccccccccc/);
});
