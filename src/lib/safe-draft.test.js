import test from 'node:test';
import assert from 'node:assert/strict';
import {clearSetupDraft,filterSafeDraft,persistSafeDraft,readSafeDraft,readSetupDraft,writeSafeDraft,writeSetupDraft} from './safe-draft.js';
const MEMBER_A='a'.repeat(64),MEMBER_B='b'.repeat(64);

test('safe drafts retain only bounded ordinary allowlisted text',()=>{
 const values=new Map(),storage={getItem:key=>values.get(key),setItem:(key,value)=>values.set(key,value)};
 const written=writeSafeDraft(MEMBER_A,{workspaceNote:'continue this request',password:'secret',token:'bearer'},storage);
 assert.deepEqual(written,{workspaceNote:'continue this request'});
 assert.deepEqual(readSafeDraft(MEMBER_A,storage),written);
 assert.deepEqual(readSafeDraft(MEMBER_B,storage),{});
 assert.deepEqual(filterSafeDraft({workspaceNote:'x'.repeat(6000)}),{workspaceNote:'x'.repeat(5000)});
});

test('malformed draft storage fails closed',()=>{
 assert.deepEqual(readSafeDraft(MEMBER_A,{getItem:()=>'{broken'}),{});
 assert.deepEqual(readSafeDraft('not-a-server-scope',{getItem:()=>'{"workspaceNote":"leak"}'}),{});
 const descriptor=Object.getOwnPropertyDescriptor(globalThis,'sessionStorage');
 Object.defineProperty(globalThis,'sessionStorage',{configurable:true,get(){throw new Error('blocked');}});
 try { assert.deepEqual(readSafeDraft(MEMBER_A),{});assert.deepEqual(writeSafeDraft(MEMBER_A,{workspaceNote:'text'}),{}); }
 finally { if(descriptor)Object.defineProperty(globalThis,'sessionStorage',descriptor);else delete globalThis.sessionStorage; }
 assert.deepEqual(filterSafeDraft(null),{});
});

test('setup drafts are scoped, bounded, and removable without crossing identities',()=>{
 const values=new Map(),storage={getItem:key=>values.get(key),setItem:(key,value)=>values.set(key,value),removeItem:key=>values.delete(key)};
 assert.deepEqual(writeSetupDraft(MEMBER_A,{companyName:'Example Company',operationId:'operation',secret:'no'},storage),{companyName:'Example Company',operationId:'operation'});
 assert.deepEqual(readSetupDraft(MEMBER_A,storage),{companyName:'Example Company',operationId:'operation'});assert.deepEqual(readSetupDraft(MEMBER_B,storage),{});
 assert.equal(clearSetupDraft(MEMBER_A,storage),true);assert.deepEqual(readSetupDraft(MEMBER_A,storage),{});
 assert.equal(persistSafeDraft(MEMBER_A,{workspaceNote:'saved'},storage),true);
 assert.equal(persistSafeDraft(MEMBER_A,{workspaceNote:'blocked'},{setItem(){throw new Error('blocked');}}),false);
});
