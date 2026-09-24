import test from 'node:test';
import assert from 'node:assert/strict';
import {acceptInvitation,assertAdministrationContinuity,changeMemberAccess,deactivateMember,issueInvitation,prepareInvitation} from '../app/administration.js';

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
 const audit=queries.find(item=>item.sql.includes("'denied'"));
 assert.deepEqual(audit.params,['admin','admin','FINAL_ADMIN_REQUIRED']);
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
 assert.deepEqual(queries,[]);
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
 assert.equal(fixture.catalogEvents.some(item=>item.sql.includes("state='active'")),false);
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
