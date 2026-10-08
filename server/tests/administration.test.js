import test from 'node:test';
import assert from 'node:assert/strict';
import {acceptInvitation,assertAdministrationContinuity,changeMemberAccess,createCustomRole,deactivateMember,issueInvitation,prepareInvitation,replaceMemberRoles,replaceRoleGrants} from '../app/administration.js';

const admin=(overrides={})=>({id:'admin',role:'company_admin',active:true,verified:true,recovery_enabled:true,...overrides});

test('continuity requires an active verified effective administrator with recovery',()=>{
 assert.equal(assertAdministrationContinuity([admin()]),true);
 for(const member of [admin({role:'employee'}),admin({active:false}),admin({verified:false})]) assert.throws(()=>assertAdministrationContinuity([member]),{code:'FINAL_ADMIN_REQUIRED'});
 assert.throws(()=>assertAdministrationContinuity([admin({recovery_enabled:false})]),error=>error.code==='RECOVERY_PATH_REQUIRED'&&/Enable recovery/.test(error.fields.repair));
 assert.equal(assertAdministrationContinuity([admin({active:false}),admin({id:'replacement'})]),true);
});

test('owner command rolls back a lockout and records actor, subject, outcome, and reason',async()=>{
 const queries=[],members=[admin()];
 const db={query:async(sql,params)=>{queries.push({sql:String(sql),params});if(String(sql).startsWith('SELECT id'))return {rows:members};return {rows:[]};}};
 await assert.rejects(changeMemberAccess(db,{actorId:'admin',targetId:'admin',changes:{active:false}}),{code:'FINAL_ADMIN_REQUIRED'});
 assert.ok(queries.some(item=>item.sql==='ROLLBACK'));
 const audit=queries.find(item=>item.sql.startsWith('INSERT INTO audit'));
 assert.deepEqual(audit.params.slice(0,5),['admin','admin','administration.access-change','denied','FINAL_ADMIN_REQUIRED']);
 assert.equal(queries.some(item=>item.sql.startsWith('UPDATE members')),false);
});

test('owner command locks membership rows and commits a safe replacement-admin change',async()=>{
 const queries=[],members=[admin(),admin({id:'replacement'})];
 const db={query:async(sql,params)=>{queries.push({sql:String(sql),params});if(String(sql).startsWith('SELECT id'))return {rows:members};return {rows:[]};}};
 assert.deepEqual(await changeMemberAccess(db,{actorId:'replacement',targetId:'admin',changes:{role:'employee',recoveryEnabled:false}}),{committed:true});
 assert.ok(queries.some(item=>item.sql.includes('FOR UPDATE')));
 assert.ok(queries.some(item=>item.sql.startsWith('UPDATE members')));
 assert.ok(queries.some(item=>item.sql==='COMMIT'));
});

test('owner command rejects untyped booleans and unknown roles before continuity evaluation',async()=>{
 const queries=[],db={query:async(sql)=>{queries.push(String(sql));return {rows:[admin()]};}};
 await assert.rejects(changeMemberAccess(db,{actorId:'admin',targetId:'admin',changes:{active:'false'}}),{code:'INVALID_FIELDS'});
 await assert.rejects(changeMemberAccess(db,{actorId:'admin',targetId:'admin',changes:{role:'owner'}}),{code:'INVALID_FIELDS'});
 await assert.rejects(changeMemberAccess(db,{actorId:'admin',targetId:'admin',changes:{}}),{code:'INVALID_FIELDS'});
 assert.equal(queries.length,3);assert.ok(queries.every(sql=>sql.startsWith('INSERT INTO audit')));
});

test('custom roles validate the permission catalog and commit grants with an atomic audit',async()=>{
 const events=[],role={id:'generated',key:null,name:'Requester',built_in:false,version:1};
 const db={query:async(sql,params=[])=>{sql=String(sql);events.push({sql,params});if(sql.startsWith('SELECT key FROM permissions'))return {rows:[{key:'requests:own'}]};if(sql.startsWith('SELECT 1 FROM roles'))return {rows:[],rowCount:0};if(sql.startsWith('INSERT INTO roles'))return {rows:[role]};return {rows:[],rowCount:0};}};
 const result=await createCustomRole(db,{actorId:'admin',name:'  Requester  ',grants:['requests:own']});assert.equal(result.name,'Requester');assert.deepEqual(result.grants,['requests:own']);assert.ok(events.some(item=>item.sql.startsWith('INSERT INTO role_permissions')));assert.ok(events.some(item=>item.sql.includes("'administration.role-created'")));assert.ok(events.some(item=>item.sql==='COMMIT'));
 await assert.rejects(createCustomRole(db,{actorId:'admin',name:'Unknown',grants:['unknown:grant']}),{code:'INVALID_FIELDS'});const denied=events.find(item=>item.sql.startsWith('INSERT INTO audit')&&item.params?.[3]==='denied');assert.equal(denied.params[4],'INVALID_FIELDS');assert.equal(events.filter(item=>item.sql==='BEGIN').length,1);
});

test('role grant replacement rolls back and sanitizes the audit when it would remove the final effective admin',async()=>{
 const roleId='10000000-0000-4000-8000-000000000005',events=[];let snapshots=0;
 const db={query:async(sql,params=[])=>{sql=String(sql);events.push({sql,params});if(sql.startsWith('SELECT key FROM permissions'))return {rows:[{key:'company:admin'}]};if(sql.startsWith('SELECT id,key,name'))return {rows:[{id:roleId,key:'company_admin',name:'Company admin',built_in:true,version:2}]};if(sql.startsWith('SELECT permission_key'))return {rows:[{permission_key:'company:admin'}]};if(sql.startsWith('SELECT m.id,m.active'))return {rows:[{id:'admin',active:true,verified:true,recovery_enabled:true,grants:snapshots++?[]:['company:admin']}]};return {rows:[]};}};
 await assert.rejects(replaceRoleGrants(db,{actorId:'admin',roleId,version:2,grants:[]}),error=>error.code==='FINAL_ADMIN_REQUIRED'&&/Keep at least one/.test(error.fields.repair));assert.ok(events.some(item=>item.sql==='ROLLBACK'));const audit=events.find(item=>item.sql.startsWith('INSERT INTO audit'));assert.equal(audit.params[3],'denied');assert.equal(audit.params[4],'FINAL_ADMIN_REQUIRED');const details=JSON.parse(audit.params[5]);assert.deepEqual(details.before.grants,['company:admin']);assert.deepEqual(details.before.effectiveGrants[0].effectiveGrants,['company:admin']);assert.deepEqual(details.proposed.grants,[]);assert.deepEqual(details.proposed.effectiveGrants[0].effectiveGrants,[]);assert.equal(events.some(item=>item.sql.startsWith('UPDATE roles')),false);assert.ok(events.findIndex(item=>item.sql==='SELECT id FROM roles ORDER BY id FOR UPDATE')<events.findIndex(item=>item.sql==='SELECT id FROM members ORDER BY id FOR UPDATE'));
});

test('role grant replacement commits versioned grants and before/after effective-grant audit context',async()=>{
 const roleId='10000000-0000-4000-8000-000000000005',events=[];let snapshots=0;
 const db={query:async(sql,params=[])=>{sql=String(sql);events.push({sql,params});if(sql.startsWith('SELECT key FROM permissions'))return {rows:[{key:'company:admin'},{key:'workspace:view'}]};if(sql.startsWith('SELECT id,key,name'))return {rows:[{id:roleId,version:2}]};if(sql.startsWith('SELECT permission_key'))return {rows:[{permission_key:'company:admin'}]};if(sql.startsWith('SELECT member_id'))return {rows:[{member_id:'20000000-0000-4000-8000-000000000001'}]};if(sql.startsWith('SELECT m.id,m.active'))return {rows:[{id:'admin',active:true,verified:true,recovery_enabled:true,grants:snapshots++?['company:admin','workspace:view']:['company:admin']}]};return {rows:[]};}};
 assert.deepEqual(await replaceRoleGrants(db,{actorId:'admin',roleId,version:2,grants:['workspace:view','company:admin']}),{committed:true,version:3});assert.ok(events.some(item=>item.sql==='COMMIT'));assert.deepEqual(events.find(item=>item.sql.startsWith('UPDATE members SET version')).params,[['20000000-0000-4000-8000-000000000001']]);const audit=events.find(item=>item.sql.includes("'administration.role-grants-replaced','committed'")),details=JSON.parse(audit.params[1]);assert.deepEqual(details.before.effectiveGrants[0].effectiveGrants,['company:admin']);assert.deepEqual(details.after.effectiveGrants[0].effectiveGrants,['company:admin','workspace:view']);
});

test('duplicate names, stale role versions, and invalid grants are denied, audited, and never partially written',async()=>{
 const roleId='10000000-0000-4000-8000-000000000005';
 const duplicateEvents=[],duplicateDb={query:async(sql,params=[])=>{sql=String(sql);duplicateEvents.push({sql,params});if(sql.startsWith('SELECT key FROM permissions'))return {rows:[{key:'company:admin'}]};if(sql.startsWith('SELECT 1 FROM roles'))return {rows:[{one:1}],rowCount:1};return {rows:[]};}};
 await assert.rejects(createCustomRole(duplicateDb,{actorId:'admin',name:'Company admin',grants:['company:admin']}),{code:'DUPLICATE_ROLE_NAME'});assert.ok(duplicateEvents.some(item=>item.sql==='ROLLBACK'));assert.equal(duplicateEvents.some(item=>item.sql.startsWith('INSERT INTO roles')),false);assert.ok(duplicateEvents.some(item=>item.params?.[3]==='denied'&&item.params?.[4]==='DUPLICATE_ROLE_NAME'));
 const staleEvents=[],staleDb={query:async(sql,params=[])=>{sql=String(sql);staleEvents.push({sql,params});if(sql.startsWith('SELECT key FROM permissions'))return {rows:[{key:'company:admin'}]};if(sql.startsWith('SELECT id,key,name'))return {rows:[{id:roleId,version:3}]};if(sql.startsWith('SELECT permission_key'))return {rows:[{permission_key:'company:admin'}]};return {rows:[]};}};
 await assert.rejects(replaceRoleGrants(staleDb,{actorId:'admin',roleId,version:2,grants:['company:admin']}),{code:'STALE_WRITE'});assert.equal(staleEvents.some(item=>item.sql.startsWith('DELETE FROM role_permissions')),false);assert.ok(staleEvents.some(item=>item.sql==='ROLLBACK'));assert.ok(staleEvents.some(item=>item.params?.[3]==='denied'&&item.params?.[4]==='STALE_WRITE'));
 const invalidEvents=[],invalidDb={query:async(sql,params=[])=>{invalidEvents.push({sql:String(sql),params});if(String(sql).startsWith('SELECT key FROM permissions'))return {rows:[{key:'company:admin'}]};return {rows:[]};}};
 await assert.rejects(replaceRoleGrants(invalidDb,{actorId:'admin',roleId,version:2,grants:['unvalidated-secret-like-grant']}),{code:'INVALID_FIELDS'});assert.equal(invalidEvents.some(item=>item.sql==='BEGIN'),false);assert.equal(invalidEvents.some(item=>item.sql.startsWith('DELETE FROM role_permissions')),false);const invalidAudit=invalidEvents.find(item=>item.params?.[3]==='denied'&&item.params?.[4]==='INVALID_FIELDS');assert.equal(invalidAudit.params[5].includes('unvalidated-secret-like-grant'),false);
 await assert.rejects(createCustomRole(invalidDb,{actorId:'admin',name:'Role',grants:[],unexpected:true}),{code:'INVALID_FIELDS'});assert.ok(invalidEvents.filter(item=>item.params?.[3]==='denied'&&item.params?.[4]==='INVALID_FIELDS').length>=2);
});

function memberRoleDb({version=4,known=true,snapshot,afterGrants=['requests:own']}={}) {
 const events=[],targetId='20000000-0000-4000-8000-000000000001',employeeId='10000000-0000-4000-8000-000000000001',adminId='10000000-0000-4000-8000-000000000005';
 const db={query:async(sql,params=[])=>{sql=String(sql);events.push({sql,params});if(sql.startsWith('SELECT id,version FROM members'))return {rows:[{id:targetId,version}]};if(sql.startsWith('SELECT COALESCE(array_agg(DISTINCT mr.role_id)'))return {rows:[{role_ids:[adminId],grants:['company:admin']}]};if(sql.startsWith('SELECT id FROM roles WHERE id=ANY'))return {rows:known?(params[0]||[]).map(id=>({id})):[]};if(sql.startsWith('SELECT DISTINCT permission_key'))return {rows:(params[0]||[]).includes(adminId)?[{permission_key:'company:admin'}]:[{permission_key:'requests:own'}]};if(sql.startsWith('SELECT m.id,m.active'))return {rows:snapshot||[{id:'other-admin',active:true,verified:true,recovery_enabled:true,grants:['company:admin']},{id:targetId,active:true,verified:true,recovery_enabled:false,grants:afterGrants}]};if(sql.startsWith('SELECT COALESCE(array_agg(DISTINCT rp.permission_key)'))return {rows:[{grants:afterGrants}]};return {rows:[]};}};
 return {db,events,targetId,employeeId,adminId};
}

test('member role replacement commits a versioned union with before/after audit and deterministic locks',async()=>{
 const fixture=memberRoleDb({afterGrants:['requests:own']}),result=await replaceMemberRoles(fixture.db,{actorId:'admin',targetId:fixture.targetId,version:4,roleIds:[fixture.employeeId]});assert.deepEqual(result,{committed:true,version:5,effectiveGrants:['requests:own']});assert.ok(fixture.events.some(item=>item.sql.startsWith('DELETE FROM member_roles')));assert.ok(fixture.events.some(item=>item.sql.startsWith('UPDATE members SET version')));assert.ok(fixture.events.some(item=>item.sql==='COMMIT'));const audit=fixture.events.find(item=>item.sql.includes("'administration.member-roles-replaced','committed'")),details=JSON.parse(audit.params[2]);assert.deepEqual(details.before.effectiveGrants,['company:admin']);assert.deepEqual(details.after.effectiveGrants,['requests:own']);assert.ok(fixture.events.findIndex(item=>item.sql==='SELECT id FROM roles ORDER BY id FOR UPDATE')<fixture.events.findIndex(item=>item.sql==='SELECT id FROM members ORDER BY id FOR UPDATE'));
});

test('member role replacement denies empty, duplicate, unknown, stale, and continuity-breaking sets without partial writes',async()=>{
 const cases=[
  {name:'empty',args:f=>({version:4,roleIds:[]}),code:'INVALID_FIELDS'},
  {name:'duplicate',args:f=>({version:4,roleIds:[f.employeeId,f.employeeId]}),code:'INVALID_FIELDS'},
  {name:'unknown',fixture:{known:false},args:()=>({version:4,roleIds:['30000000-0000-4000-8000-000000000001']}),code:'INVALID_FIELDS'},
  {name:'stale',fixture:{version:5},args:f=>({version:4,roleIds:[f.employeeId]}),code:'STALE_WRITE'},
  {name:'continuity',fixture:{snapshot:[{id:'sole-admin',active:true,verified:true,recovery_enabled:true,grants:['requests:own']}]},args:f=>({version:4,roleIds:[f.employeeId]}),code:'FINAL_ADMIN_REQUIRED'}
 ];
 for(const entry of cases){const fixture=memberRoleDb(entry.fixture),args=entry.args(fixture);await assert.rejects(replaceMemberRoles(fixture.db,{actorId:'admin',targetId:fixture.targetId,...args}),{code:entry.code},entry.name);const audit=fixture.events.find(item=>item.sql.startsWith('INSERT INTO audit'));assert.equal(audit.params[3],'denied',entry.name);assert.equal(audit.params[4],entry.code,entry.name);assert.equal(fixture.events.some(item=>item.sql.startsWith('UPDATE members SET version')),false,entry.name);assert.equal(fixture.events.some(item=>item.sql.includes("'committed'")),false,entry.name);if(fixture.events.some(item=>item.sql==='BEGIN'))assert.ok(fixture.events.some(item=>item.sql==='ROLLBACK'),entry.name);}
 const continuity=memberRoleDb({snapshot:[{id:'sole-admin',active:true,verified:true,recovery_enabled:true,grants:['requests:own']} ]});await assert.rejects(replaceMemberRoles(continuity.db,{actorId:'admin',targetId:continuity.targetId,version:4,roleIds:[continuity.employeeId]}),{code:'FINAL_ADMIN_REQUIRED'});const details=JSON.parse(continuity.events.find(item=>item.params?.[4]==='FINAL_ADMIN_REQUIRED').params[5]);assert.deepEqual(details.before.effectiveGrants,['company:admin']);assert.deepEqual(details.proposed.effectiveGrants,['requests:own']);
});

test('invitation issue validates first, commits a seven-day hashed invitation, and reveals the secret only on first handoff',async()=>{
 const now=new Date('2026-09-23T00:00:00Z'),queries=[],operationId='11111111-1111-4111-8111-111111111111';let stored;
 const db={query:async(sql,params=[])=>{queries.push({sql:String(sql),params});if(String(sql).startsWith('SELECT * FROM invitations'))return {rows:stored?[stored]:[]};if(String(sql).startsWith('SELECT 1 FROM members'))return {rows:[],rowCount:0};if(String(sql).startsWith('INSERT INTO invitations')){stored={id:params[0],operation_id:params[1],inviter_id:params[2],display_name:params[3],email:params[4],token_hash:params[5],expires_at:params[6]};return {rows:[stored]};}return {rows:[]};}};
 const routes=[],catalog={query:async(sql,params)=>{routes.push({sql:String(sql),params});return {rows:[]};}},instance={id:'company',company_name:'Example Company'};
 const first=await issueInvitation({db,catalog,instance,actorId:'admin',displayName:'  New  Person ',email:'NEW@EXAMPLE.TEST',operationId,now});
 assert.equal(first.companyName,'Example Company');assert.equal(first.email,'new@example.test');assert.equal(new Date(first.expiresAt)-now,7*24*60*60*1000);assert.ok(first.acceptanceToken);assert.notEqual(stored.token_hash,first.acceptanceToken);assert.equal(routes[0].params.includes(first.acceptanceToken),false);
 const second=await issueInvitation({db,catalog,instance,actorId:'admin',displayName:'New Person',email:'new@example.test',operationId,now});assert.equal(second.acceptanceToken,undefined);assert.equal(queries.filter(item=>item.sql.startsWith('INSERT INTO invitations')).length,1);
 await assert.rejects(issueInvitation({db,catalog,instance,actorId:'admin',displayName:'X',email:'bad',operationId:'bad',now}),{code:'INVALID_FIELDS'});
});

test('invitation route failure rolls the Company invitation back and reports a safe retry',async()=>{
 const events=[],row={id:'invite',operation_id:'11111111-1111-4111-8111-111111111111',display_name:'Invitee',email:'invitee@example.test',token_hash:'hash',expires_at:new Date()};
 const db={query:async(sql)=>{events.push(String(sql));if(String(sql).startsWith('SELECT * FROM invitations'))return {rows:[]};if(String(sql).startsWith('SELECT 1 FROM members'))return {rows:[],rowCount:0};if(String(sql).startsWith('INSERT INTO invitations'))return {rows:[row]};return {rows:[]};}};
 await assert.rejects(issueInvitation({db,catalog:{query:async()=>{throw new Error('catalog down');}},instance:{id:'company',company_name:'Example'},actorId:'admin',displayName:'Invitee',email:'invitee@example.test',operationId:row.operation_id}),error=>error.code==='INVITATION_ROUTE_UNAVAILABLE'&&!error.committed&&error.retryable);
 assert.ok(events.includes('ROLLBACK'));assert.equal(events.includes('COMMIT'),false);assert.ok(events.some(sql=>sql.includes("'administration.invitation-issued'")));
});

test('an ambiguous Company commit is reconciled before the invitation route or one-time handoff is lost',async()=>{
 const row={id:'invite',operation_id:'11111111-1111-4111-8111-111111111111',display_name:'Invitee',email:'invitee@example.test',token_hash:'hash',expires_at:new Date('2026-09-30T00:00:00Z')};let committed=false;
 const db={query:async(sql,params=[])=>{sql=String(sql);if(sql.startsWith('SELECT * FROM invitations'))return {rows:[]};if(sql.startsWith('SELECT 1 FROM'))return {rows:[],rowCount:0};if(sql.startsWith('INSERT INTO invitations'))return {rows:[{...row,id:params[0],token_hash:params[5],expires_at:params[6]}]};if(sql==='COMMIT'){committed=true;throw new Error('connection lost after commit');}return {rows:[]};},freshQuery:async()=>({rows:committed?[row]:[]})};
 const catalogEvents=[],catalog={query:async(sql)=>{catalogEvents.push(String(sql));return {rows:[{token_hash:'created'}],rowCount:1};}};
 const result=await issueInvitation({db,catalog,instance:{id:'company',company_name:'Example'},actorId:'admin',displayName:'Invitee',email:'invitee@example.test',operationId:row.operation_id,now:new Date('2026-09-23T00:00:00Z')});
 assert.equal(result.committed,true);assert.ok(result.acceptanceToken);assert.equal(catalogEvents.some(sql=>sql.startsWith('DELETE FROM invitation_routes')),false);
});

test('an unexpired invitation blocks a duplicate while an expired invitation permits a new one',async()=>{
 const now=new Date('2026-09-23T00:00:00Z'),operationId='22222222-2222-4222-8222-222222222222',events=[];let open=true;
 const db={query:async(sql,params=[])=>{sql=String(sql);events.push({sql,params});if(sql.startsWith('SELECT * FROM invitations'))return {rows:[]};if(sql.startsWith('SELECT 1 FROM members'))return {rows:[],rowCount:0};if(sql.startsWith('SELECT 1 FROM invitations'))return {rows:open?[{one:1}]:[],rowCount:open?1:0};if(sql.startsWith('INSERT INTO invitations'))return {rows:[{id:params[0],operation_id:params[1],display_name:params[3],email:params[4],token_hash:params[5],expires_at:params[6]}]};return {rows:[],rowCount:0};}};
 const catalog={query:async()=>({rows:[{token_hash:'created'}],rowCount:1})},args={db,catalog,instance:{id:'company',company_name:'Example'},actorId:'admin',displayName:'Invitee',email:'invitee@example.test',operationId,now};
 await assert.rejects(issueInvitation(args),error=>error.code==='INVALID_FIELDS'&&/unexpired invitation/.test(error.fields.email));
 open=false;const issued=await issueInvitation(args);assert.ok(issued.acceptanceToken);assert.ok(events.some(item=>item.sql.startsWith('SELECT pg_advisory_xact_lock')));
});

test('invitation preparation returns an opaque continuation and neutral denial for invalid or expired secrets',async()=>{
 const statements=[],catalog={query:async(sql,params)=>{statements.push({sql:String(sql),params});if(String(sql).startsWith('SELECT r.token_hash'))return {rows:params[0]? [{token_hash:params[0],company_name:'Example Company'}]:[]};return {rows:[]};}};
 const result=await prepareInvitation(catalog,'a'.repeat(32),{now:new Date('2026-09-23T00:00:00Z')});assert.match(result.continueTo,/^\/accept\?continuation=/);assert.equal(result.companyName,'Example Company');assert.equal(result.continuation.includes('a'.repeat(20)),false);assert.equal(JSON.stringify(statements).includes('a'.repeat(32)),false);assert.ok(statements.some(item=>item.sql.startsWith('DELETE FROM invitation_continuations WHERE token_hash=')));
 await assert.rejects(prepareInvitation(catalog,'short'),{code:'INVITATION_INVALID',status:403});
 await assert.rejects(acceptInvitation({catalog,databases:{},identity:{email:'invitee@example.test'},continuation:{value:'not-a-string'}}),{code:'INVITATION_INVALID'});
});

function acceptanceFixture({email='invitee@example.test',foreign=false,failCompanyOnce=false,failBindingOnce=false}={}) {
 const now=new Date('2026-09-23T00:00:00Z'),instance={instance_id:'company',id:'company',company_name:'Example Company',database_name:'af_'+'a'.repeat(32),runtime_role:'af_'+'a'.repeat(32)+'_run',runtime_password:'secret',token_hash:'token-hash',expires_at:new Date(now.getTime()+60000),accepted_at:null};
 let accepted=false,member,companyFailures=failCompanyOnce?1:0,bindingFailures=failBindingOnce?1:0;const catalogEvents=[],companyEvents=[];
 const catalog={query:async(sql,params=[])=>{catalogEvents.push({sql:String(sql),params});if(String(sql).startsWith('SELECT c.token_hash'))return {rows:[{...instance,accepted_at:accepted?now:null}]};if(String(sql).startsWith('SELECT instance_id'))return {rows:[{instance_id:foreign?'foreign':'company',state:'pending'}]};if(String(sql).startsWith("UPDATE identity_bindings")&&bindingFailures-- >0)throw new Error('catalog interrupted');if(String(sql).startsWith('UPDATE invitation_routes'))accepted=true;return {rows:[]};}};
 const invitation={id:'invite',email:'invitee@example.test',display_name:'Invitee',expires_at:instance.expires_at,accepted_at:null,accepted_member_id:null};
 const db={query:async(sql,params=[])=>{companyEvents.push({sql:String(sql),params});if(String(sql).startsWith('SELECT email'))return {rows:[invitation]};if(String(sql).startsWith('SELECT * FROM invitations'))return {rows:[member?{...invitation,accepted_at:now,accepted_member_id:member.id}:invitation]};if(String(sql).startsWith('SELECT * FROM members WHERE id'))return {rows:member?[member]:[]};if(String(sql).startsWith('SELECT * FROM members WHERE issuer'))return {rows:member?[member]:[]};if(String(sql).startsWith('INSERT INTO members')){if(companyFailures-- >0)throw new Error('interrupted');member={id:params[0],issuer:params[1],subject:params[2],display_name:params[3],email:params[4],role:'employee',active:true,verified:true};return {rows:[member]};}return {rows:[]};}};
 return {now,catalog,databases:{withAdmin:async(_instance,run)=>run(db)},identity:{issuer:'issuer',subject:'subject',email},catalogEvents,companyEvents,get member(){return member;}};
}

test('verified invitation acceptance creates exactly one active Employee binding and rejects replay neutrally',async()=>{
 const fixture=acceptanceFixture(),args={...fixture,continuation:'c'.repeat(32)};const result=await acceptInvitation(args);assert.equal(result.companyName,'Example Company');assert.deepEqual(result.member.role,'employee');assert.equal(result.member.active,true);
 assert.equal(fixture.companyEvents.filter(item=>item.sql.startsWith('INSERT INTO members')).length,1);assert.ok(fixture.catalogEvents.some(item=>item.sql.includes("state='active'")));assert.equal(JSON.stringify(fixture.catalogEvents).includes('c'.repeat(32)),false);
 await assert.rejects(acceptInvitation(args),error=>error.code==='INVITATION_INVALID'&&error.status===403&&!error.fields);
});

test('simultaneous acceptance serializes on the catalog route and gives the race loser a neutral denial',async()=>{
 const now=new Date('2026-09-23T00:00:00Z'),route={token_hash:'token-hash',instance_id:'company',id:'company',company_name:'Example Company',database_name:'af_'+'a'.repeat(32),runtime_role:'af_'+'a'.repeat(32)+'_run',runtime_password:'secret',expires_at:new Date(now.getTime()+60000),accepted_at:null};
 let consumed=false,member,tail=Promise.resolve();const acquire=async()=>{let release;const gate=new Promise(resolve=>{release=resolve;}),previous=tail;tail=previous.then(()=>gate);await previous;return release;};
 const catalog={query:async()=>({rows:[]}),connect:async()=>{let release;return {release(){},query:async(sql)=>{sql=String(sql);if(sql.startsWith('SELECT c.token_hash')){release=await acquire();return {rows:consumed?[]:[route]};}if(sql.startsWith('SELECT instance_id'))return {rows:[{instance_id:'company',state:'pending'}]};if(sql.startsWith('UPDATE invitation_continuations'))consumed=true;if(sql==='COMMIT'||sql==='ROLLBACK'){release?.();release=null;}return {rows:[]};}};}};
 const invitation={id:'invite',email:'invitee@example.test',display_name:'Invitee',expires_at:route.expires_at,accepted_at:null};const events=[];
 const db={query:async(sql,params=[])=>{events.push(String(sql));if(String(sql).startsWith('SELECT email'))return {rows:[invitation]};if(String(sql).startsWith('SELECT * FROM invitations'))return {rows:[invitation]};if(String(sql).startsWith('SELECT * FROM members WHERE issuer'))return {rows:member?[member]:[]};if(String(sql).startsWith('INSERT INTO members')){member={id:params[0],issuer:params[1],subject:params[2],email:params[4],role:'employee',active:true,verified:true};return {rows:[member]};}return {rows:[]};}};
 const args={catalog,databases:{withAdmin:async(_instance,run)=>run(db)},identity:{issuer:'issuer',subject:'subject',email:'invitee@example.test'},continuation:'z'.repeat(32),now};
 const results=await Promise.allSettled([acceptInvitation(args),acceptInvitation(args)]);assert.equal(results.filter(item=>item.status==='fulfilled').length,1);assert.equal(results.find(item=>item.status==='rejected').reason.code,'INVITATION_INVALID');assert.equal(events.filter(sql=>sql.startsWith('INSERT INTO members')).length,1);
});

test('mismatch and foreign binding disclose nothing and grant no membership',async()=>{
 const mismatch=acceptanceFixture({email:'other@example.test'});await assert.rejects(acceptInvitation({...mismatch,continuation:'m'.repeat(32)}),{code:'INVITATION_INVALID'});assert.equal(mismatch.companyEvents.some(item=>item.sql.startsWith('INSERT INTO members')),false);assert.equal(mismatch.catalogEvents.some(item=>item.sql.startsWith('INSERT INTO identity_bindings')),false);
 const foreign=acceptanceFixture({foreign:true});await assert.rejects(acceptInvitation({...foreign,continuation:'f'.repeat(32)}),{code:'INVITATION_INVALID'});assert.equal(foreign.companyEvents.some(item=>item.sql.startsWith('INSERT INTO members')),false);
});

test('interrupted acceptance remains inactive and a retry converges without a duplicate member',async()=>{
 const fixture=acceptanceFixture({failCompanyOnce:true}),args={...fixture,continuation:'r'.repeat(32)};
 await assert.rejects(acceptInvitation(args),error=>error.code==='INVITATION_ACCEPTANCE_PENDING'&&!error.committed&&error.retryable);
 assert.equal(fixture.catalogEvents.some(item=>item.sql.startsWith('UPDATE identity_bindings')&&item.sql.includes("state='active'")),false);
 const result=await acceptInvitation(args);assert.equal(result.committed,true);assert.equal(fixture.companyEvents.filter(item=>item.sql.startsWith('INSERT INTO members')).length,2);assert.ok(fixture.member);
});

test('post-membership catalog failure reports committed state and retry activates the existing member once',async()=>{
 const fixture=acceptanceFixture({failBindingOnce:true}),args={...fixture,continuation:'b'.repeat(32)};
 await assert.rejects(acceptInvitation(args),error=>error.code==='INVITATION_BINDING_PENDING'&&error.committed&&error.retryable);
 const result=await acceptInvitation(args);assert.equal(result.committed,true);assert.equal(fixture.companyEvents.filter(item=>item.sql.startsWith('INSERT INTO members')).length,1);assert.ok(fixture.catalogEvents.filter(item=>item.sql.includes("state='active'")).length>=2);
});

test('deactivation uses the current version, preserves continuity, revokes every session, and audits without secrets',async()=>{
 const target={id:'employee',issuer:'issuer',subject:'subject',role:'employee',active:true,verified:true,recovery_enabled:false,version:3},events=[];
 const db={query:async(sql,params=[])=>{events.push({sql:String(sql),params});if(String(sql).startsWith('SELECT id,issuer'))return {rows:[admin({version:2}),target]};return {rows:[]};}},catalog={query:async(sql,params)=>{events.push({sql:String(sql),params});return {rows:[]};}};
 assert.deepEqual(await deactivateMember({db,catalog,actorId:'admin',targetId:'employee',version:3}),{committed:true,version:4});assert.ok(events.some(item=>item.sql.startsWith('UPDATE members SET active=false')));assert.ok(events.some(item=>item.sql.startsWith('DELETE FROM sessions')));assert.equal(JSON.stringify(events).includes('token'),false);
 await assert.rejects(deactivateMember({db,catalog,actorId:'admin',targetId:'employee',version:2}),error=>error.code==='STALE_WRITE'&&/Reload/.test(error.fields.repair));assert.ok(events.some(item=>item.sql==='ROLLBACK'));
});

test('a denied-audit failure never replaces the stable deactivation error',async()=>{
 const target={id:'employee',issuer:'issuer',subject:'subject',role:'employee',active:true,verified:true,recovery_enabled:false,version:3};
 const db={query:async sql=>{sql=String(sql);if(sql.startsWith('SELECT id,issuer'))return {rows:[admin({version:2}),target]};if(sql.includes("'denied'"))throw new Error('audit unavailable');return {rows:[]};}};
 await assert.rejects(deactivateMember({db,catalog:{query:async()=>({rows:[]})},actorId:'admin',targetId:'employee',version:2}),error=>error.code==='STALE_WRITE');
});

test('session-revocation failure is committed and retry cleans sessions without another deactivation',async()=>{
 let target={id:'employee',issuer:'issuer',subject:'subject',role:'employee',active:true,verified:true,recovery_enabled:false,version:3},updates=0,deletes=0;
 const db={query:async(sql)=>{sql=String(sql);if(sql.startsWith('SELECT id,issuer'))return {rows:[admin({version:2}),target]};if(sql.startsWith('UPDATE members')){updates++;target={...target,active:false,version:4};}return {rows:[]};}};
 const catalog={query:async sql=>{if(String(sql).startsWith('DELETE FROM sessions')){deletes++;if(deletes===1)throw new Error('catalog unavailable');}return {rows:[]};}};
 await assert.rejects(deactivateMember({db,catalog,actorId:'admin',targetId:'employee',version:3}),error=>error.code==='SESSION_REVOCATION_PENDING'&&error.committed&&error.retryable);
 assert.deepEqual(await deactivateMember({db,catalog,actorId:'admin',targetId:'employee',version:3}),{committed:true,version:4});assert.equal(updates,1);assert.equal(deletes,2);
});
