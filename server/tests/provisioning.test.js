import test from 'node:test';
import assert from 'node:assert/strict';
import { validateCompany,publicInstance,Provisioning } from '../platform/provisioning.js';
test('Company validation preserves input, normalizes spacing, and rejects invalid names',()=>{
 const original='  Example Company  ';
 assert.equal(validateCompany(original),'Example Company');assert.equal(original,'  Example Company  ');
 assert.equal(validateCompany('Example   Company'),'Example Company');
 for(const value of [null,{},'', ' ', 'a','x'.repeat(121),'Bad\nCompany','Bad\u0000Company']) assert.throws(()=>validateCompany(value),{code:'INVALID_COMPANY_NAME'});
});
test('status never exposes database routing or credentials and reports activation commit',()=>{
 const source={id:'id',company_name:'Company',operation_id:'op',state:'failed',database_name:'secret-db',runtime_password:'secret',issuer:'private',subject:'private'};
 const status=publicInstance(source);
 assert.equal(status.committed,false);assert.equal(JSON.stringify(status).includes('secret'),false);
 assert.equal(publicInstance({...source,state:'active'}).committed,true);
 assert.equal(publicInstance(null),null);
});
test('failed provisioning status write preserves the initialization failure and attempts an audit',async()=>{
 const original=Error('initialization failed'),queries=[];
 const instance={id:'11111111-1111-4111-8111-111111111111',company_name:'Example',operation_id:'22222222-2222-4222-8222-222222222222',state:'pending'};
 const client={query:async(sql,params)=>{queries.push({sql:String(sql),params});if(String(sql).startsWith('SELECT * FROM instances'))return {rows:[instance]};if(String(sql).includes('pg_try_advisory_lock'))return {rows:[{locked:true}]};if(String(sql).includes("SET state='failed'"))throw Error('status unavailable');return {rows:[]};},release:()=>{}};
 const provisioning=new Provisioning({connect:async()=>client},{initialize:async()=>{throw original;}});
 await assert.rejects(provisioning.resume({issuer:'issuer',subject:'member'},instance.operation_id),error=>error===original);
 assert.ok(queries.some(call=>call.params?.includes('company.provision')&&call.params?.includes('failed')));
});
