import test from 'node:test';
import assert from 'node:assert/strict';
import {api} from './api.js';

test('browser API client carries the session CSRF token into mutations',async()=>{
 const original=globalThis.fetch,calls=[];
 globalThis.fetch=async(url,options)=>{
  calls.push({url,options});
  const body=calls.length===1?{csrfToken:'exact-session-token',instance:null}:{committed:true};
  return {ok:true,status:200,text:async()=>JSON.stringify(body)};
 };
 try {
  await api('/session');
  await api('/instances',{method:'POST',body:{companyName:'Example',operationId:'operation'}});
  assert.equal(calls[1].url,'/api/v1/instances');
  assert.equal(calls[1].options.headers['X-CSRF-Token'],'exact-session-token');
  assert.equal(calls[1].options.body,JSON.stringify({companyName:'Example',operationId:'operation'}));
 } finally { globalThis.fetch=original; }
});

test('browser API client maps non-JSON responses to a stable service error',async()=>{
 const original=globalThis.fetch;
 globalThis.fetch=async()=>({ok:false,status:502,text:async()=>'<html>Bad gateway</html>'});
 try { await assert.rejects(api('/session'),error=>error.code==='SERVICE_UNAVAILABLE'&&error.status===502); }
 finally { globalThis.fetch=original; }
});

test('browser API client maps non-object JSON responses to a stable service error',async()=>{
 const original=globalThis.fetch;
 globalThis.fetch=async()=>({ok:false,status:502,text:async()=>'null'});
 try { await assert.rejects(api('/session'),error=>error.code==='SERVICE_UNAVAILABLE'&&error.status===502); }
 finally { globalThis.fetch=original; }
});
