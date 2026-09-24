import test from 'node:test';
import assert from 'node:assert/strict';
import { validateCompany,publicInstance } from '../platform/provisioning.js';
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
